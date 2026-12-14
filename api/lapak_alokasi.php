<?php
require_once 'config.php';
date_default_timezone_set('Asia/Jakarta');

function ensureAlokasiTables(PDO $pdo) {
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `lapak_libur` (
            `id` int(11) NOT NULL AUTO_INCREMENT,
            `lapak_id` int(11) NOT NULL,
            `tanggal` date NOT NULL,
            `alasan` varchar(255) DEFAULT '',
            `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
            PRIMARY KEY (`id`),
            UNIQUE KEY `uq_lapak_libur` (`lapak_id`, `tanggal`),
            KEY `idx_lapak_id` (`lapak_id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `lapak_alokasi` (
            `id` int(11) NOT NULL AUTO_INCREMENT,
            `lapak_libur_id` int(11) NOT NULL,
            `lapak_id` int(11) NOT NULL,
            `tanggal` date NOT NULL,
            `sumber` ENUM('Waiting List','Pelapak Luar') NOT NULL DEFAULT 'Waiting List',
            `waiting_list_id` int(11) DEFAULT NULL,
            `nama_pengganti` varchar(120) NOT NULL,
            `jenis_jualan` varchar(120) DEFAULT '',
            `no_hp` varchar(30) DEFAULT '',
            `alamat` varchar(255) DEFAULT '',
            `status` ENUM('Ditawarkan','Terisi') NOT NULL DEFAULT 'Terisi',
            `catatan` varchar(255) DEFAULT '',
            `diproses_oleh` varchar(100) DEFAULT '',
            `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
            `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
            PRIMARY KEY (`id`),
            UNIQUE KEY `uq_alokasi_libur` (`lapak_libur_id`),
            KEY `idx_alokasi_tanggal` (`tanggal`),
            KEY `idx_alokasi_wl` (`waiting_list_id`, `tanggal`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
    ");
}

function getActivePasarSunday() {
    if ((int)date('w') === 0) {
        return date('Y-m-d');
    }
    return date('Y-m-d', strtotime('next sunday'));
}

try {
    ensureAlokasiTables($pdo);
} catch (Exception $e) {
    jsonResponse(['error' => 'Gagal menyiapkan tabel alokasi lapak: ' . $e->getMessage()], 500);
}

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $tanggal = trim((string)($_GET['tanggal'] ?? ''));
    if ($tanggal === '' || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $tanggal)) {
        $tanggal = getActivePasarSunday();
    }

    $filterStatus = trim((string)($_GET['status'] ?? ''));
    $filterSumber = trim((string)($_GET['sumber'] ?? ''));

    $sql = "SELECT
                ll.id AS lapak_libur_id,
                ll.lapak_id,
                ll.tanggal,
                ll.alasan AS alasan_libur,
                l.nomor_lapak,
                l.nama_pedagang AS nama_pemilik,
                l.jenis_jualan AS jualan_pemilik,
                l.no_hp AS hp_pemilik,
                la.id AS alokasi_id,
                la.sumber,
                la.waiting_list_id,
                la.nama_pengganti,
                la.jenis_jualan AS jualan_pengganti,
                la.no_hp AS hp_pengganti,
                la.alamat AS alamat_pengganti,
                COALESCE(la.status, 'Kosong') AS status_alokasi,
                la.catatan,
                la.diproses_oleh,
                la.updated_at
            FROM lapak_libur ll
            JOIN lapak l ON l.id = ll.lapak_id
            LEFT JOIN lapak_alokasi la ON la.lapak_libur_id = ll.id
            WHERE ll.tanggal = ?";
    $params = [$tanggal];

    if ($filterStatus !== '' && $filterStatus !== 'ALL') {
        $sql .= " AND COALESCE(la.status, 'Kosong') = ?";
        $params[] = $filterStatus;
    }

    if ($filterSumber !== '' && $filterSumber !== 'ALL') {
        $sql .= " AND la.sumber = ?";
        $params[] = $filterSumber;
    }

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    // Urutkan dari nomor lapak terkecil ke terbesar (numerik)
    usort($rows, function ($a, $b) {
        $strA = trim((string)($a['nomor_lapak'] ?? ''));
        $strB = trim((string)($b['nomor_lapak'] ?? ''));
        $numA = preg_replace('/\D+/', '', $strA);
        $numB = preg_replace('/\D+/', '', $strB);

        if ($numA !== '' && $numB !== '' && (int)$numA !== (int)$numB) {
            return (int)$numA <=> (int)$numB;
        }
        return strnatcasecmp($strA, $strB);
    });

    jsonResponse($rows);
}

if ($method === 'POST') {
    $d = getJsonInput();
    if (!is_array($d)) {
        $d = [];
    }

    $lapakLiburId  = (int)($d['lapak_libur_id'] ?? 0);
    $sumber        = trim((string)($d['sumber'] ?? 'Waiting List'));
    $waitingListId = !empty($d['waiting_list_id']) ? (int)$d['waiting_list_id'] : null;
    $namaPengganti = trim((string)($d['nama_pengganti'] ?? ''));
    $jenisJualan   = trim((string)($d['jenis_jualan'] ?? ''));
    $noHp          = trim((string)($d['no_hp'] ?? ''));
    $alamat        = trim((string)($d['alamat'] ?? ''));
    $status        = trim((string)($d['status'] ?? 'Terisi'));
    $catatan       = trim((string)($d['catatan'] ?? ''));
    $diprosesOleh  = trim((string)($d['diproses_oleh'] ?? 'Panitia'));

    if (!in_array($sumber, ['Waiting List', 'Pelapak Luar'], true)) {
        $sumber = 'Pelapak Luar';
    }
    if (!in_array($status, ['Ditawarkan', 'Terisi'], true)) {
        $status = 'Terisi';
    }
    if ($sumber === 'Pelapak Luar') {
        $waitingListId = null;
    }

    if (!$lapakLiburId || $namaPengganti === '') {
        jsonResponse(['error' => 'Lapak libur dan nama pelapak pengganti wajib diisi.'], 400);
    }

    // Pastikan data izin libur masih ada
    $stmtLibur = $pdo->prepare('
        SELECT ll.id, ll.lapak_id, ll.tanggal, l.nomor_lapak
        FROM lapak_libur ll
        JOIN lapak l ON l.id = ll.lapak_id
        WHERE ll.id = ?
    ');
    $stmtLibur->execute([$lapakLiburId]);
    $libur = $stmtLibur->fetch();
    if (!$libur) {
        jsonResponse(['error' => 'Data lapak libur tidak ditemukan atau sudah dibatalkan.'], 404);
    }

    // Cegah 1 pelapak Waiting List ditempatkan di 2 lapak berbeda pada tanggal yang sama
    if ($sumber === 'Waiting List' && $waitingListId) {
        $stmtDup = $pdo->prepare('
            SELECT la.id, l.nomor_lapak
            FROM lapak_alokasi la
            JOIN lapak l ON l.id = la.lapak_id
            WHERE la.waiting_list_id = ?
              AND la.tanggal = ?
              AND la.lapak_libur_id <> ?
            LIMIT 1
        ');
        $stmtDup->execute([$waitingListId, $libur['tanggal'], $lapakLiburId]);
        $dup = $stmtDup->fetch();
        if ($dup) {
            jsonResponse([
                'error' => "Pelapak waiting list ini sudah dialokasikan di Lapak {$dup['nomor_lapak']} pada tanggal {$libur['tanggal']}."
            ], 409);
        }
    }

    try {
        $stmtCek = $pdo->prepare('SELECT id FROM lapak_alokasi WHERE lapak_libur_id = ? LIMIT 1');
        $stmtCek->execute([$lapakLiburId]);
        $existing = $stmtCek->fetch();

        if ($existing) {
            $stmtUpd = $pdo->prepare('
                UPDATE lapak_alokasi
                SET sumber = ?, waiting_list_id = ?, nama_pengganti = ?, jenis_jualan = ?,
                    no_hp = ?, alamat = ?, status = ?, catatan = ?, diproses_oleh = ?
                WHERE id = ?
            ');
            $stmtUpd->execute([
                $sumber, $waitingListId, $namaPengganti, $jenisJualan,
                $noHp, $alamat, $status, $catatan, $diprosesOleh, $existing['id']
            ]);
            $alokasiId = $existing['id'];
        } else {
            $stmtIns = $pdo->prepare('
                INSERT INTO lapak_alokasi
                    (lapak_libur_id, lapak_id, tanggal, sumber, waiting_list_id, nama_pengganti, jenis_jualan, no_hp, alamat, status, catatan, diproses_oleh)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ');
            $stmtIns->execute([
                $lapakLiburId, $libur['lapak_id'], $libur['tanggal'], $sumber, $waitingListId,
                $namaPengganti, $jenisJualan, $noHp, $alamat, $status, $catatan, $diprosesOleh
            ]);
            $alokasiId = $pdo->lastInsertId();
        }

        jsonResponse([
            'success' => true,
            'id'      => (int)$alokasiId,
            'message' => "Alokasi Lapak {$libur['nomor_lapak']} untuk {$namaPengganti} ({$status}) berhasil disimpan."
        ]);
    } catch (Exception $e) {
        jsonResponse(['error' => 'Gagal menyimpan alokasi lapak: ' . $e->getMessage()], 500);
    }
}

if ($method === 'PUT') {
    $d = getJsonInput();
    if (!is_array($d)) {
        $d = [];
    }

    $id           = (int)($d['id'] ?? 0);
    $status       = trim((string)($d['status'] ?? ''));
    $diprosesOleh = trim((string)($d['diproses_oleh'] ?? ''));

    if (!$id || !in_array($status, ['Ditawarkan', 'Terisi'], true)) {
        jsonResponse(['error' => 'ID alokasi atau status tidak valid.'], 400);
    }

    $cek = $pdo->prepare('SELECT id FROM lapak_alokasi WHERE id = ? LIMIT 1');
    $cek->execute([$id]);
    if (!$cek->fetch()) {
        jsonResponse(['error' => 'Data alokasi tidak ditemukan.'], 404);
    }

    if ($diprosesOleh !== '') {
        $stmt = $pdo->prepare('UPDATE lapak_alokasi SET status = ?, diproses_oleh = ? WHERE id = ?');
        $stmt->execute([$status, $diprosesOleh, $id]);
    } else {
        $stmt = $pdo->prepare('UPDATE lapak_alokasi SET status = ? WHERE id = ?');
        $stmt->execute([$status, $id]);
    }

    jsonResponse([
        'success' => true,
        'status'  => $status,
        'message' => "Status alokasi berhasil diubah menjadi {$status}."
    ]);
}

if ($method === 'DELETE') {
    $id           = (int)($_GET['id'] ?? 0);
    $lapakLiburId = (int)($_GET['lapak_libur_id'] ?? 0);

    if (!$id && !$lapakLiburId) {
        jsonResponse(['error' => 'ID alokasi tidak valid.'], 400);
    }

    if ($id) {
        $stmt = $pdo->prepare('DELETE FROM lapak_alokasi WHERE id = ?');
        $stmt->execute([$id]);
    } else {
        $stmt = $pdo->prepare('DELETE FROM lapak_alokasi WHERE lapak_libur_id = ?');
        $stmt->execute([$lapakLiburId]);
    }

    if ($stmt->rowCount() === 0) {
        jsonResponse(['error' => 'Data alokasi tidak ditemukan atau sudah dikosongkan.'], 404);
    }

    jsonResponse([
        'success' => true,
        'message' => 'Alokasi pengganti dibatalkan. Status lapak kembali kosong/tersedia.'
    ]);
}

jsonResponse(['error' => 'Metode tidak diizinkan.'], 405);