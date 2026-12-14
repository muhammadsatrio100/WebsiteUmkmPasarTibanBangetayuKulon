<?php
require_once 'config.php';
date_default_timezone_set('Asia/Jakarta');

// Koordinat Pasar Tiban Bangetayu Kulon, batas radius, & batas jam tepat waktu
define('PASAR_LAT', -6.976338411274615);
define('PASAR_LNG', 110.47612911646847);
define('MAX_RADIUS_METER', 5);           // Radius maksimal 5 meter dari lokasi pasar
define('BATAS_TEPAT_WAKTU', '06:15:00'); // <= 06:15:00 Tepat Waktu, > 06:15:00 Terlambat

$allowedJenis         = ['Pasar Minggu', 'Jumpa Pelapak', 'Jumpa Panitia', 'Kerja Bakti'];
$autoTidakHadirJenis  = ['Jumpa Pelapak', 'Jumpa Panitia', 'Kerja Bakti'];

// Daftar panitia yang disembunyikan khusus kegiatan Pasar Minggu
define('EXCLUDED_PASAR_MINGGU_KEYS', [
    'wiyadi',
    'untung',
    'muhlisin',
    'muhlisinse',
    'ekoagus'
]);

function ensureAbsensiPanitiaSchema(PDO $pdo) {
    $colCheck = $pdo->query("SHOW COLUMNS FROM `absensi_panitia` LIKE 'status'")->fetch();
    if (!$colCheck) {
        $pdo->exec("
            ALTER TABLE `absensi_panitia`
            ADD COLUMN `status` ENUM('Hadir','Tidak Hadir') NOT NULL DEFAULT 'Hadir' AFTER `jenis_kegiatan`
        ");
    }

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `absensi_panitia_rekap_sync` (
            `tanggal` date NOT NULL,
            `jenis_kegiatan` varchar(30) NOT NULL,
            `synced_at` timestamp NOT NULL DEFAULT current_timestamp(),
            PRIMARY KEY (`tanggal`, `jenis_kegiatan`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
    ");
}

/**
 * Jika pada suatu tanggal (< hari ini) ada minimal 1 panitia hadir untuk
 * Jumpa Pelapak / Jumpa Panitia / Kerja Bakti, maka panitia lain yang tidak absen
 * otomatis tercatat 'Tidak Hadir' setelah ganti tanggal.
 */
function sinkronTidakHadirKegiatan(PDO $pdo) {
    $today = date('Y-m-d');

    $stmtDates = $pdo->prepare("
        SELECT DISTINCT a.tanggal, a.jenis_kegiatan
        FROM absensi_panitia a
        LEFT JOIN absensi_panitia_rekap_sync s
          ON s.tanggal = a.tanggal AND s.jenis_kegiatan = a.jenis_kegiatan
        WHERE a.jenis_kegiatan IN ('Jumpa Pelapak', 'Jumpa Panitia', 'Kerja Bakti')
          AND a.status = 'Hadir'
          AND a.tanggal < ?
          AND s.tanggal IS NULL
        ORDER BY a.tanggal ASC
    ");
    $stmtDates->execute([$today]);
    $pending = $stmtDates->fetchAll();

    if (empty($pending)) {
        return;
    }

    $pdo->beginTransaction();
    try {
        $stmtInsertAbsent = $pdo->prepare("
            INSERT IGNORE INTO absensi_panitia
                (panitia_id, tanggal, waktu, jenis_kegiatan, status, latitude, longitude, jarak_meter)
            SELECT p.id, ?, '00:00:00', ?, 'Tidak Hadir', NULL, NULL, NULL
            FROM panitia p
            WHERE NOT EXISTS (
                SELECT 1
                FROM absensi_panitia existing
                WHERE existing.panitia_id = p.id
                  AND existing.tanggal = ?
                  AND existing.jenis_kegiatan = ?
            )
        ");

        $stmtMarkSync = $pdo->prepare("
            INSERT IGNORE INTO absensi_panitia_rekap_sync (tanggal, jenis_kegiatan)
            VALUES (?, ?)
        ");

        foreach ($pending as $row) {
            $tgl   = $row['tanggal'];
            $jenis = $row['jenis_kegiatan'];
            $stmtInsertAbsent->execute([$tgl, $jenis, $tgl, $jenis]);
            $stmtMarkSync->execute([$tgl, $jenis]);
        }

        $pdo->commit();
    } catch (Exception $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
    }
}

/**
 * Jika tidak tersisa satupun panitia 'Hadir' pada (tanggal, jenis_kegiatan),
 * bersihkan catatan 'Tidak Hadir' otomatis agar tidak terjadi catatan palsu.
 */
function bersihkanJikaTidakAdaYangHadir(PDO $pdo, $tanggal, $jenis, $autoTidakHadirJenis) {
    if (!$tanggal || !in_array($jenis, $autoTidakHadirJenis, true)) {
        return;
    }

    $stmtCount = $pdo->prepare("
        SELECT COUNT(*)
        FROM absensi_panitia
        WHERE tanggal = ? AND jenis_kegiatan = ? AND status = 'Hadir'
    ");
    $stmtCount->execute([$tanggal, $jenis]);

    if ((int)$stmtCount->fetchColumn() === 0) {
        $pdo->prepare("DELETE FROM absensi_panitia WHERE tanggal = ? AND jenis_kegiatan = ? AND status = 'Tidak Hadir'")
            ->execute([$tanggal, $jenis]);
        $pdo->prepare("DELETE FROM absensi_panitia_rekap_sync WHERE tanggal = ? AND jenis_kegiatan = ?")
            ->execute([$tanggal, $jenis]);
    }
}

function normalisasiIdentitas($teks) {
    return preg_replace('/[^a-z0-9]/', '', strtolower(trim((string)$teks)));
}

function isDikecualikanPasarMinggu($nama, $username = '') {
    $normNama = normalisasiIdentitas($nama);
    $normUser = normalisasiIdentitas($username);
    return in_array($normNama, EXCLUDED_PASAR_MINGGU_KEYS, true)
        || in_array($normUser, EXCLUDED_PASAR_MINGGU_KEYS, true);
}

function hitungJarakMeter($lat1, $lon1, $lat2, $lon2) {
    $earthRadius = 6371000;
    $dLat = deg2rad($lat2 - $lat1);
    $dLon = deg2rad($lon2 - $lon1);
    $a = sin($dLat / 2) * sin($dLat / 2) +
         cos(deg2rad($lat1)) * cos(deg2rad($lat2)) *
         sin($dLon / 2) * sin($dLon / 2);
    $c = 2 * atan2(sqrt($a), sqrt(1 - $a));
    return round($earthRadius * $c, 1);
}

function hitungTerlambatMenit($tanggal, $waktu, $jenis, $statusDb = 'Hadir') {
    if ($statusDb === 'Tidak Hadir' || $jenis !== 'Pasar Minggu') {
        return 0;
    }
    $batas = strtotime($tanggal . ' ' . BATAS_TEPAT_WAKTU);
    $absen = strtotime($tanggal . ' ' . $waktu);
    if (!$batas || !$absen || $absen <= $batas) {
        return 0;
    }
    $menit = (int)floor(($absen - $batas) / 60);
    return $menit === 0 ? 1 : $menit;
}

function tentukanStatusKehadiran($jenis, $terlambatMenit, $statusDb = 'Hadir') {
    if ($statusDb === 'Tidak Hadir') {
        return 'Tidak Hadir';
    }
    if ($jenis !== 'Pasar Minggu') {
        return 'Hadir';
    }
    return $terlambatMenit > 0 ? 'Terlambat' : 'Tepat Waktu';
}

function normalisasiWaktu($waktu) {
    $w = trim((string)$waktu);
    if (preg_match('/^\d{2}:\d{2}$/', $w)) {
        $w .= ':00';
    }
    if (!preg_match('/^([01]\d|2[0-3]):([0-5]\d):([0-5]\d)$/', $w)) {
        return null;
    }
    return $w;
}

try {
    ensureAbsensiPanitiaSchema($pdo);
} catch (Exception $e) {
    jsonResponse(['error' => 'Gagal menyiapkan skema absensi panitia: ' . $e->getMessage()], 500);
}

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    sinkronTidakHadirKegiatan($pdo);

    $panitiaId = (int)($_GET['panitia_id'] ?? 0);
    $tanggal   = trim($_GET['tanggal'] ?? '');
    $jenis     = trim($_GET['jenis_kegiatan'] ?? '');
    $status    = strtoupper(trim($_GET['status'] ?? 'ALL'));

    $sql = 'SELECT a.*, p.nama AS nama_panitia, p.username AS username_panitia, p.jabatan AS jabatan_panitia
            FROM absensi_panitia a
            LEFT JOIN panitia p ON p.id = a.panitia_id
            WHERE 1=1';
    $params = [];

    if ($panitiaId > 0) {
        $sql .= ' AND a.panitia_id = ?';
        $params[] = $panitiaId;
    }
    if ($tanggal !== '') {
        $sql .= ' AND a.tanggal = ?';
        $params[] = $tanggal;
    }
    if ($jenis !== '' && $jenis !== 'ALL') {
        $sql .= ' AND a.jenis_kegiatan = ?';
        $params[] = $jenis;
    }

    $sql .= ' ORDER BY a.tanggal DESC, (a.status = "Tidak Hadir") ASC, a.waktu DESC, a.id DESC';
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    $hasil = [];
    foreach ($rows as $r) {
        // Sembunyikan data Pasar Minggu untuk panitia yang dikecualikan
        if (
            $r['jenis_kegiatan'] === 'Pasar Minggu' &&
            isDikecualikanPasarMinggu($r['nama_panitia'] ?? '', $r['username_panitia'] ?? '')
        ) {
            continue;
        }

        $statusDb = ($r['status'] ?? 'Hadir') === 'Tidak Hadir' ? 'Tidak Hadir' : 'Hadir';
        $menit    = hitungTerlambatMenit($r['tanggal'], $r['waktu'], $r['jenis_kegiatan'], $statusDb);

        $r['status']           = $statusDb;
        $r['terlambat_menit']  = $menit;
        $r['is_terlambat']     = $statusDb === 'Hadir' && $menit > 0;
        $r['is_tidak_hadir']   = $statusDb === 'Tidak Hadir';
        $r['status_kehadiran'] = tentukanStatusKehadiran($r['jenis_kegiatan'], $menit, $statusDb);

        if ($status === 'TEPAT' && ($r['jenis_kegiatan'] !== 'Pasar Minggu' || $r['is_terlambat'] || $r['is_tidak_hadir'])) {
            continue;
        }
        if ($status === 'TERLAMBAT' && ($r['jenis_kegiatan'] !== 'Pasar Minggu' || !$r['is_terlambat'] || $r['is_tidak_hadir'])) {
            continue;
        }
        if ($status === 'HADIR' && ($r['jenis_kegiatan'] === 'Pasar Minggu' || $r['is_tidak_hadir'])) {
            continue;
        }
        if ($status === 'TIDAK_HADIR' && !$r['is_tidak_hadir']) {
            continue;
        }

        $hasil[] = $r;
    }

    jsonResponse($hasil);
}

if ($method === 'POST') {
    $d = getJsonInput();
    $panitiaId = (int)($d['panitia_id'] ?? 0);
    $jenis     = $d['jenis_kegiatan'] ?? '';
    $byAdmin   = !empty($d['by_admin']);
    $lat       = isset($d['latitude']) && $d['latitude'] !== null ? (float)$d['latitude'] : null;
    $lng       = isset($d['longitude']) && $d['longitude'] !== null ? (float)$d['longitude'] : null;
    $jarak     = null;

    if (!$panitiaId || !in_array($jenis, $allowedJenis, true)) {
        jsonResponse(['error' => 'Data panitia atau jenis kegiatan tidak valid.'], 400);
    }

    // Pastikan panitia yang dikecualikan tidak tercatat di kegiatan Pasar Minggu
    if ($jenis === 'Pasar Minggu') {
        $stmtP = $pdo->prepare('SELECT nama, username FROM panitia WHERE id = ?');
        $stmtP->execute([$panitiaId]);
        $infoPanitia = $stmtP->fetch();
        if ($infoPanitia && isDikecualikanPasarMinggu($infoPanitia['nama'] ?? '', $infoPanitia['username'] ?? '')) {
            jsonResponse(['error' => 'Panitia ini dikecualikan dari absensi kegiatan Pasar Minggu.'], 400);
        }
    }

    $tanggalSekarang = (!empty($d['tanggal']) && $byAdmin) ? trim($d['tanggal']) : date('Y-m-d');
    $waktuSekarang   = date('H:i:s');

    // Validasi GPS hanya wajib jika panitia absen mandiri (bukan dicatat lewat Admin)
    if ($jenis === 'Pasar Minggu' && !$byAdmin) {
        if ($lat === null || $lng === null) {
            jsonResponse(['error' => 'Lokasi GPS wajib diaktifkan untuk absensi Pasar Minggu.'], 400);
        }

        $jarak = hitungJarakMeter($lat, $lng, PASAR_LAT, PASAR_LNG);
        if ($jarak > MAX_RADIUS_METER) {
            jsonResponse([
                'error' => "Anda berada di luar area pasar ($jarak meter dari lokasi). Maksimal radius " . MAX_RADIUS_METER . " meter."
            ], 400);
        }
    }

    // Cek apakah sudah ada data pada tanggal & kegiatan yang sama
    $stmtCek = $pdo->prepare('SELECT id, status FROM absensi_panitia WHERE panitia_id = ? AND tanggal = ? AND jenis_kegiatan = ?');
    $stmtCek->execute([$panitiaId, $tanggalSekarang, $jenis]);
    $existing = $stmtCek->fetch();

    if ($existing && ($existing['status'] ?? 'Hadir') === 'Hadir') {
        jsonResponse(['error' => "Sudah tercatat melakukan absensi $jenis pada tanggal ini."], 400);
    }

    $terlambatMenit  = hitungTerlambatMenit($tanggalSekarang, $waktuSekarang, $jenis, 'Hadir');
    $statusKehadiran = tentukanStatusKehadiran($jenis, $terlambatMenit, 'Hadir');

    try {
        if ($existing && ($existing['status'] ?? '') === 'Tidak Hadir') {
            // Upgrade otomatis dari Tidak Hadir -> Hadir (misal absen susulan lewat admin)
            $stmtUpd = $pdo->prepare("
                UPDATE absensi_panitia
                SET status = 'Hadir', waktu = ?, latitude = ?, longitude = ?, jarak_meter = ?
                WHERE id = ?
            ");
            $stmtUpd->execute([$waktuSekarang, $lat, $lng, $jarak, $existing['id']]);
            $recordId = $existing['id'];
        } else {
            $stmt = $pdo->prepare("
                INSERT INTO absensi_panitia (panitia_id, tanggal, waktu, jenis_kegiatan, status, latitude, longitude, jarak_meter)
                VALUES (?, ?, ?, ?, 'Hadir', ?, ?, ?)
            ");
            $stmt->execute([$panitiaId, $tanggalSekarang, $waktuSekarang, $jenis, $lat, $lng, $jarak]);
            $recordId = $pdo->lastInsertId();
        }

        // Jika admin mencatat kegiatan untuk tanggal lampau (< hari ini), langsung sinkronkan rekan lain
        if ($tanggalSekarang < date('Y-m-d') && in_array($jenis, $autoTidakHadirJenis, true)) {
            sinkronTidakHadirKegiatan($pdo);
        }

        $pesan = "Absensi $jenis berhasil dicatat pada $waktuSekarang WIB.";
        if ($jenis === 'Pasar Minggu') {
            $pesan .= $terlambatMenit > 0
                ? " (Terlambat $terlambatMenit menit)"
                : " (Tepat Waktu)";
        }

        jsonResponse([
            'success'          => true,
            'id'               => $recordId,
            'waktu'            => $waktuSekarang,
            'status'           => 'Hadir',
            'message'          => $pesan,
            'terlambat_menit'  => $terlambatMenit,
            'is_terlambat'     => $terlambatMenit > 0,
            'is_tidak_hadir'   => false,
            'status_kehadiran' => $statusKehadiran,
            'jarak_meter'      => $jarak
        ], 201);
    } catch (PDOException $e) {
        if ($e->getCode() == 23000) {
            jsonResponse(['error' => "Sudah melakukan absensi $jenis pada tanggal ini."], 400);
        }
        jsonResponse(['error' => 'Gagal menyimpan absensi: ' . $e->getMessage()], 500);
    }
}

if ($method === 'PUT') {
    $d = getJsonInput();
    $id       = (int)($d['id'] ?? 0);
    $tanggal  = trim((string)($d['tanggal'] ?? ''));
    $jenis    = trim((string)($d['jenis_kegiatan'] ?? ''));
    $statusDb = trim((string)($d['status'] ?? 'Hadir'));
    if (!in_array($statusDb, ['Hadir', 'Tidak Hadir'], true)) {
        $statusDb = 'Hadir';
    }

    $waktu = $statusDb === 'Tidak Hadir'
        ? '00:00:00'
        : normalisasiWaktu($d['waktu'] ?? '');

    if (!$id || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $tanggal) || $waktu === null || !in_array($jenis, $allowedJenis, true)) {
        jsonResponse(['error' => 'Data edit absensi panitia tidak lengkap atau format waktu tidak valid.'], 400);
    }

    $cek = $pdo->prepare('
        SELECT a.id, a.tanggal, a.jenis_kegiatan, p.nama, p.username
        FROM absensi_panitia a
        LEFT JOIN panitia p ON p.id = a.panitia_id
        WHERE a.id = ?
    ');
    $cek->execute([$id]);
    $rowCek = $cek->fetch();
    if (!$rowCek) {
        jsonResponse(['error' => 'Data absensi panitia tidak ditemukan.'], 404);
    }

    if ($jenis === 'Pasar Minggu' && isDikecualikanPasarMinggu($rowCek['nama'] ?? '', $rowCek['username'] ?? '')) {
        jsonResponse(['error' => 'Panitia ini dikecualikan dari absensi kegiatan Pasar Minggu.'], 400);
    }

    $terlambatMenit  = hitungTerlambatMenit($tanggal, $waktu, $jenis, $statusDb);
    $statusKehadiran = tentukanStatusKehadiran($jenis, $terlambatMenit, $statusDb);

    try {
        $stmt = $pdo->prepare('UPDATE absensi_panitia SET tanggal = ?, waktu = ?, jenis_kegiatan = ?, status = ? WHERE id = ?');
        $stmt->execute([$tanggal, $waktu, $jenis, $statusDb, $id]);

        bersihkanJikaTidakAdaYangHadir($pdo, $rowCek['tanggal'], $rowCek['jenis_kegiatan'], $autoTidakHadirJenis);
        bersihkanJikaTidakAdaYangHadir($pdo, $tanggal, $jenis, $autoTidakHadirJenis);

        jsonResponse([
            'success'          => true,
            'message'          => 'Data absensi panitia berhasil diperbarui.',
            'waktu'            => $waktu,
            'status'           => $statusDb,
            'terlambat_menit'  => $terlambatMenit,
            'is_terlambat'     => $statusDb === 'Hadir' && $terlambatMenit > 0,
            'is_tidak_hadir'   => $statusDb === 'Tidak Hadir',
            'status_kehadiran' => $statusKehadiran
        ]);
    } catch (PDOException $e) {
        if ($e->getCode() === '23000') {
            jsonResponse(['error' => 'Absensi untuk panitia, tanggal, dan jenis kegiatan tersebut sudah ada.'], 409);
        }
        jsonResponse(['error' => 'Gagal memperbarui absensi panitia: ' . $e->getMessage()], 500);
    }
}

if ($method === 'DELETE') {
    $action = $_GET['action'] ?? '';

    // Hapus massal riwayat absensi panitia yang lebih dari 1 tahun lalu
    if ($action === 'prune') {
        $cutoffDate = date('Y-m-d', strtotime('-1 year'));
        $stmt = $pdo->prepare('DELETE FROM absensi_panitia WHERE tanggal < ?');
        $stmt->execute([$cutoffDate]);
        $pdo->prepare('DELETE FROM absensi_panitia_rekap_sync WHERE tanggal < ?')->execute([$cutoffDate]);

        jsonResponse([
            'success' => true,
            'deleted' => $stmt->rowCount(),
            'cutoff'  => $cutoffDate,
            'message' => $stmt->rowCount() > 0
                ? "{$stmt->rowCount()} data absensi panitia sebelum {$cutoffDate} berhasil dihapus."
                : "Tidak ada data absensi panitia sebelum {$cutoffDate}."
        ]);
    }

    $id = (int)($_GET['id'] ?? 0);
    if (!$id) {
        jsonResponse(['error' => 'ID absensi tidak valid.'], 400);
    }

    $stmtInfo = $pdo->prepare('SELECT tanggal, jenis_kegiatan FROM absensi_panitia WHERE id = ?');
    $stmtInfo->execute([$id]);
    $info = $stmtInfo->fetch();

    $stmt = $pdo->prepare('DELETE FROM absensi_panitia WHERE id = ?');
    $stmt->execute([$id]);

    if ($info) {
        bersihkanJikaTidakAdaYangHadir($pdo, $info['tanggal'], $info['jenis_kegiatan'], $autoTidakHadirJenis);
    }

    jsonResponse(['success' => true, 'message' => 'Data absensi panitia berhasil dihapus.']);
}