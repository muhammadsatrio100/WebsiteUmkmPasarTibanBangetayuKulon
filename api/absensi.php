<?php
require_once 'config.php';
date_default_timezone_set('Asia/Jakarta');

$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';
$type   = $_GET['type'] ?? '';

$allowedJenis  = ['Jualan', 'Jumpa Pelapak'];
$allowedStatus = ['Berangkat', 'Izin', 'Kosong'];

function getAbsensiConfig($pdo) {
    $row = $pdo->query('SELECT retribusi_jualan, denda_jumpa FROM absensi_config WHERE id = 1')->fetch();
    return [
        'retribusi_jualan' => (int)($row['retribusi_jualan'] ?? 10000),
        'denda_jumpa'      => (int)($row['denda_jumpa'] ?? 10000)
    ];
}

function getLockedLapakLiburMap(PDO $pdo, $tanggal) {
    $map = [];
    if (!$tanggal) {
        return $map;
    }
    try {
        $stmt = $pdo->prepare('SELECT lapak_id FROM lapak_libur WHERE tanggal = ?');
        $stmt->execute([$tanggal]);
        foreach ($stmt->fetchAll() as $row) {
            $map[(int)$row['lapak_id']] = true;
        }
    } catch (Exception $e) {
        // Abaikan jika tabel lapak_libur belum terbentuk
    }
    return $map;
}

function isLapakTerkunciLibur(PDO $pdo, $lapakId, $tanggal) {
    if (!$lapakId || !$tanggal) {
        return false;
    }
    try {
        $stmt = $pdo->prepare('SELECT id FROM lapak_libur WHERE lapak_id = ? AND tanggal = ? LIMIT 1');
        $stmt->execute([(int)$lapakId, $tanggal]);
        return (bool)$stmt->fetch();
    } catch (Exception $e) {
        return false;
    }
}

if ($method === 'GET') {
    if ($type === 'config') {
        jsonResponse(getAbsensiConfig($pdo));
    }

    // Riwayat pembayaran cicilan
    if ($type === 'cicilan') {
        $sql = 'SELECT c.id, c.lapak_id, c.tanggal, c.nominal, c.keterangan, c.created_at,
                       l.nomor_lapak, l.nama_pedagang
                FROM absensi_cicilan c
                JOIN lapak l ON l.id = c.lapak_id
                WHERE 1=1';
        $params = [];

        if (!empty($_GET['lapak_id'])) {
            $sql .= ' AND c.lapak_id = ?';
            $params[] = (int)$_GET['lapak_id'];
        }

        $sql .= ' ORDER BY c.tanggal DESC, c.id DESC';
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        jsonResponse($stmt->fetchAll());
    }

    $cfg = getAbsensiConfig($pdo);

    $sql = 'SELECT a.id, a.lapak_id, a.tanggal, a.jenis, a.status, a.is_lunas,
                   l.nomor_lapak, l.nama_pedagang, l.jenis_jualan
            FROM absensi a
            JOIN lapak l ON l.id = a.lapak_id
            WHERE 1=1';
    $params = [];

    if (!empty($_GET['status']) && $_GET['status'] !== 'ALL') {
        $sql .= ' AND a.status = ?';
        $params[] = $_GET['status'];
    }
    if (!empty($_GET['jenis']) && $_GET['jenis'] !== 'ALL') {
        $sql .= ' AND a.jenis = ?';
        $params[] = $_GET['jenis'];
    }
    if (!empty($_GET['tanggal'])) {
        $sql .= ' AND a.tanggal = ?';
        $params[] = $_GET['tanggal'];
    }
    if (!empty($_GET['lapak_id'])) {
        $sql .= ' AND a.lapak_id = ?';
        $params[] = (int)$_GET['lapak_id'];
    }

    $sql .= ' ORDER BY a.tanggal DESC, l.nomor_lapak ASC';
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    foreach ($rows as &$r) {
        $jenis = !empty($r['jenis']) ? $r['jenis'] : 'Jualan';
        $r['jenis'] = $jenis;

        if ($jenis === 'Jumpa Pelapak') {
            $r['tagihan'] = ($r['status'] === 'Kosong') ? $cfg['denda_jumpa'] : 0;
        } else {
            $r['tagihan'] = ($r['status'] === 'Izin') ? 0 : $cfg['retribusi_jualan'];
        }

        if ($r['status'] === 'Berangkat' || $r['status'] === 'Izin') {
            $r['is_lunas'] = 1;
        } else {
            $r['is_lunas'] = (int)($r['is_lunas'] ?? 0);
        }
    }
    unset($r);

    jsonResponse($rows);
}

if ($method === 'POST') {
    $d = getJsonInput();
    if (!is_array($d)) {
        $d = [];
    }

    // --- FITUR BULK DELETE ABSENSI ---
    if ($action === 'bulk_delete') {
        $typeDelete = $d['type'] ?? '';
        $tanggal = trim($d['tanggal'] ?? '');

        if ($typeDelete === 'all') {
            $pdo->exec('DELETE FROM absensi');
            jsonResponse(['success' => true, 'message' => 'Seluruh riwayat absensi berhasil dikosongkan.']);
        } elseif ($typeDelete === 'by_date') {
            if ($tanggal === '') {
                jsonResponse(['error' => 'Tanggal wajib dipilih.'], 400);
            }
            $stmt = $pdo->prepare('DELETE FROM absensi WHERE tanggal = ?');
            $stmt->execute([$tanggal]);
            jsonResponse(['success' => true, 'message' => "Riwayat absensi tanggal $tanggal berhasil dihapus."]);
        }

        jsonResponse(['error' => 'Metode hapus tidak dikenali.'], 400);
    }

    // 1. Admin simpan besaran retribusi & denda
    if ($action === 'config') {
        $retribusi = max(0, (int)($d['retribusi_jualan'] ?? 0));
        $denda     = max(0, (int)($d['denda_jumpa'] ?? 0));

        $stmt = $pdo->prepare('
            INSERT INTO absensi_config (id, retribusi_jualan, denda_jumpa)
            VALUES (1, ?, ?)
            ON DUPLICATE KEY UPDATE
              retribusi_jualan = VALUES(retribusi_jualan),
              denda_jumpa = VALUES(denda_jumpa)
        ');
        $stmt->execute([$retribusi, $denda]);

        jsonResponse([
            'success'          => true,
            'retribusi_jualan' => $retribusi,
            'denda_jumpa'      => $denda
        ]);
    }

    // 2. Admin checklist status lunas / belum lunas
    if ($action === 'toggle_lunas') {
        $id      = (int)($d['id'] ?? 0);
        $isLunas = !empty($d['is_lunas']) ? 1 : 0;

        if (!$id) {
            jsonResponse(['error' => 'ID absensi tidak valid'], 400);
        }

        $cek = $pdo->prepare('SELECT status FROM absensi WHERE id = ?');
        $cek->execute([$id]);
        $row = $cek->fetch();
        if (!$row) {
            jsonResponse(['error' => 'Data absensi tidak ditemukan'], 404);
        }

        if ($row['status'] === 'Berangkat' || $row['status'] === 'Izin') {
            $isLunas = 1;
        }

        $stmt = $pdo->prepare('UPDATE absensi SET is_lunas = ? WHERE id = ?');
        $stmt->execute([$isLunas, $id]);
        jsonResponse(['success' => true, 'is_lunas' => $isLunas]);
    }

    // 3. Admin catat pembayaran cicilan
    if ($action === 'cicilan') {
        $lapakId    = (int)($d['lapak_id'] ?? 0);
        $tanggal    = is_string($d['tanggal'] ?? null) ? trim($d['tanggal']) : date('Y-m-d');
        $nominal    = (int)($d['nominal'] ?? 0);
        $keterangan = is_string($d['keterangan'] ?? null) ? trim($d['keterangan']) : '';

        if (!$lapakId || !$tanggal || $nominal <= 0) {
            jsonResponse(['error' => 'Pedagang, tanggal, dan nominal cicilan (> 0) wajib diisi.'], 400);
        }

        $stmt = $pdo->prepare('INSERT INTO absensi_cicilan (lapak_id, tanggal, nominal, keterangan) VALUES (?, ?, ?, ?)');
        $stmt->execute([$lapakId, $tanggal, $nominal, $keterangan]);
        jsonResponse(['success' => true, 'id' => $pdo->lastInsertId()]);
    }

    // 4. Admin simpan / update absensi harian (Jualan / Jumpa Pelapak)
    $tanggal = is_string($d['tanggal'] ?? null) ? trim($d['tanggal']) : '';
    $jenis   = is_string($d['jenis'] ?? null) ? trim($d['jenis']) : 'Jualan';
    $items   = is_array($d['items'] ?? null) ? $d['items'] : [];

    if (empty($items) && is_array($d['jenis'] ?? null)) {
        $items = $d['jenis'];
        $jenis = 'Jualan';
    }

    if (!$tanggal || !in_array($jenis, $allowedJenis, true) || empty($items)) {
        jsonResponse(['error' => 'Data tanggal, jenis absensi, atau daftar pedagang tidak valid'], 400);
    }

    $pdo->beginTransaction();
    try {
        // Ambil daftar lapak yang terkunci izin libur pada tanggal ini (khusus Jualan)
        $lockedLapakMap = ($jenis === 'Jualan') ? getLockedLapakLiburMap($pdo, $tanggal) : [];

        $stmtCheck  = $pdo->prepare('SELECT id, status, is_lunas FROM absensi WHERE lapak_id = ? AND tanggal = ? AND jenis = ? LIMIT 1');
        $stmtInsert = $pdo->prepare('INSERT INTO absensi (lapak_id, tanggal, jenis, status, is_lunas) VALUES (?, ?, ?, ?, ?)');
        $stmtUpdate = $pdo->prepare('UPDATE absensi SET status = ?, is_lunas = ? WHERE id = ?');

        foreach ($items as $item) {
            if (!is_array($item)) {
                continue;
            }
            $lapakId = (int)($item['lapak_id'] ?? 0);
            $status  = is_string($item['status'] ?? null) ? trim($item['status']) : '';
            if (!$lapakId || !in_array($status, $allowedStatus, true)) {
                continue;
            }

            // Paksa tetap 'Izin' jika lapak terkunci izin libur mandiri dari pelapak
            if ($jenis === 'Jualan' && isset($lockedLapakMap[$lapakId])) {
                $status = 'Izin';
            }

            $isLunas = ($status === 'Kosong') ? 0 : 1;

            $stmtCheck->execute([$lapakId, $tanggal, $jenis]);
            $existing = $stmtCheck->fetch();

            if ($existing) {
                if ($status === 'Kosong') {
                    // Jika sebelumnya memang Kosong, pertahankan status lunasnya.
                    // Jika baru diubah dari Berangkat/Izin ke Kosong, otomatis jadi Belum Lunas (0).
                    $finalLunas = ($existing['status'] === 'Kosong') ? (int)$existing['is_lunas'] : 0;
                } else {
                    $finalLunas = 1;
                }
                $stmtUpdate->execute([$status, $finalLunas, $existing['id']]);
            } else {
                $stmtInsert->execute([$lapakId, $tanggal, $jenis, $status, $isLunas]);
            }
        }

        $pdo->commit();
        jsonResponse(['success' => true]);
    } catch (Exception $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        jsonResponse(['error' => 'Gagal menyimpan absensi: ' . $e->getMessage()], 500);
    }
}

if ($method === 'PUT') {
    $d = getJsonInput();
    if (!is_array($d)) {
        $d = [];
    }

    $id      = (int)($d['id'] ?? 0);
    $tanggal = is_string($d['tanggal'] ?? null) ? trim($d['tanggal']) : '';
    $jenis   = is_string($d['jenis'] ?? null) ? trim($d['jenis']) : '';
    $status  = is_string($d['status'] ?? null) ? trim($d['status']) : '';

    if (!$id || !$tanggal || !in_array($jenis, $allowedJenis, true) || !in_array($status, $allowedStatus, true)) {
        jsonResponse(['error' => 'Data edit absensi tidak lengkap atau tidak valid'], 400);
    }

    $stmtOld = $pdo->prepare('SELECT lapak_id, tanggal, jenis FROM absensi WHERE id = ?');
    $stmtOld->execute([$id]);
    $oldRow = $stmtOld->fetch();
    if (!$oldRow) {
        jsonResponse(['error' => 'Data absensi tidak ditemukan.'], 404);
    }

    // Cegah perubahan status selain Izin jika lapak masih terkunci Izin Libur pada tanggal tersebut
    if (
        $jenis === 'Jualan' &&
        $status !== 'Izin' &&
        isLapakTerkunciLibur($pdo, $oldRow['lapak_id'], $tanggal)
    ) {
        jsonResponse([
            'error' => 'Lapak ini sedang terkunci Izin Libur pada tanggal tersebut. Batalkan izin libur terlebih dahulu di panel Kelola Lapak Libur untuk membuka kunci.'
        ], 409);
    }

    $isLunas = ($status === 'Kosong') ? 0 : 1;

    try {
        $stmt = $pdo->prepare('UPDATE absensi SET tanggal = ?, jenis = ?, status = ?, is_lunas = ? WHERE id = ?');
        $stmt->execute([$tanggal, $jenis, $status, $isLunas, $id]);
        jsonResponse(['success' => true]);
    } catch (PDOException $e) {
        if ($e->getCode() === '23000') {
            jsonResponse(['error' => 'Data absensi untuk pedagang, tanggal, dan jenis tersebut sudah ada.'], 409);
        }
        jsonResponse(['error' => 'Gagal mengubah absensi: ' . $e->getMessage()], 500);
    }
}

if ($method === 'DELETE') {
    // Hapus massal riwayat absensi pelapak yang lebih dari 1 tahun lalu
    if ($action === 'prune') {
        $cutoffDate = date('Y-m-d', strtotime('-1 year'));
        $stmt = $pdo->prepare('DELETE FROM absensi WHERE tanggal < ?');
        $stmt->execute([$cutoffDate]);

        jsonResponse([
            'success' => true,
            'deleted' => $stmt->rowCount(),
            'cutoff'  => $cutoffDate,
            'message' => $stmt->rowCount() > 0
                ? "{$stmt->rowCount()} data absensi pelapak sebelum {$cutoffDate} berhasil dihapus."
                : "Tidak ada data absensi pelapak sebelum {$cutoffDate}."
        ]);
    }

    $id = (int)($_GET['id'] ?? 0);
    if (!$id) {
        jsonResponse(['error' => 'ID tidak valid'], 400);
    }

    if ($type === 'cicilan') {
        $stmt = $pdo->prepare('DELETE FROM absensi_cicilan WHERE id = ?');
        $stmt->execute([$id]);
        jsonResponse(['success' => true]);
    }

    $stmt = $pdo->prepare('DELETE FROM absensi WHERE id = ?');
    $stmt->execute([$id]);
    jsonResponse(['success' => true]);
}