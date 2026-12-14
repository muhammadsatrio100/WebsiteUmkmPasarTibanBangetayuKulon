<?php
require_once 'config.php';

$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';
$type   = $_GET['type'] ?? '';

function uploadBuktiPendaftaran($file) {
    if ($file['error'] !== UPLOAD_ERR_OK) {
        jsonResponse(['error' => 'Upload bukti transfer gagal atau melebihi batas (maks. 2 MB).'], 400);
    }

    $ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
    if (!in_array($ext, ['jpg', 'jpeg', 'png', 'webp'])) {
        jsonResponse(['error' => 'Format gambar harus JPG, PNG, atau WEBP.'], 400);
    }

    if ($file['size'] > 2 * 1024 * 1024) {
        jsonResponse(['error' => 'Ukuran file maksimal 2 MB.'], 400);
    }

    $uploadDir = '../uploads/';
    if (!is_dir($uploadDir)) {
        mkdir($uploadDir, 0777, true);
    }

    $fileName = 'bukti_daftar_' . time() . '_' . rand(100, 999) . '.' . $ext;
    if (move_uploaded_file($file['tmp_name'], $uploadDir . $fileName)) {
        return 'uploads/' . $fileName;
    }

    jsonResponse(['error' => 'Gagal menyimpan file bukti transfer.'], 500);
}

if ($method === 'GET') {
    // 1. Ambil pengaturan biaya pendaftaran & rekening
    if ($type === 'config') {
        $row = $pdo->query('SELECT * FROM pendaftaran_config WHERE id = 1')->fetch();
        if (!$row) {
            jsonResponse([
                'biaya_pendaftaran' => 30000,
                'bank_nama'         => '',
                'no_rekening'       => '',
                'atas_nama'         => ''
            ]);
        }
        $row['biaya_pendaftaran'] = (int)$row['biaya_pendaftaran'];
        jsonResponse($row);
    }

    // 2. Ambil riwayat pembayaran pendaftaran (bisa filter per lapak_id)
    if ($type === 'riwayat') {
        $sql = 'SELECT p.*, l.nomor_lapak, l.nama_pedagang, l.no_hp
                FROM pendaftaran_pembayaran p
                JOIN lapak l ON l.id = p.lapak_id
                WHERE 1=1';
        $params = [];

        if (!empty($_GET['lapak_id'])) {
            $sql .= ' AND p.lapak_id = ?';
            $params[] = (int)$_GET['lapak_id'];
        }
        $sql .= ' ORDER BY p.id DESC';

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        jsonResponse($stmt->fetchAll());
    }

    // 3. Ambil status pendaftaran & status member (per lapak atau semua lapak)
    $cfg = $pdo->query('SELECT biaya_pendaftaran FROM pendaftaran_config WHERE id = 1')->fetch();
    $biaya = (int)($cfg['biaya_pendaftaran'] ?? 30000);

    $sqlLapak = 'SELECT id, nomor_lapak, nama_pedagang, jenis_jualan, no_hp FROM lapak';
    $params = [];
    if (!empty($_GET['lapak_id'])) {
        $sqlLapak .= ' WHERE id = ?';
        $params[] = (int)$_GET['lapak_id'];
    }
    $sqlLapak .= ' ORDER BY nomor_lapak ASC';

    $stmtL = $pdo->prepare($sqlLapak);
    $stmtL->execute($params);
    $lapakList = $stmtL->fetchAll();

    // Ambil semua pembayaran untuk memetakan status tiap lapak
    $payRows = $pdo->query('SELECT * FROM pendaftaran_pembayaran ORDER BY id DESC')->fetchAll();
    $mapPay = [];
    foreach ($payRows as $pr) {
        $lid = (int)$pr['lapak_id'];
        if (!isset($mapPay[$lid])) {
            $mapPay[$lid] = [];
        }
        $mapPay[$lid][] = $pr;
    }

    $result = [];
    foreach ($lapakList as $l) {
        $lid = (int)$l['id'];
        $riwayat = $mapPay[$lid] ?? [];

        $sudahLunas = false;
        $adaMenunggu = false;
        foreach ($riwayat as $r) {
            if ($r['status'] === 'Lunas') {
                $sudahLunas = true;
                break;
            }
            if ($r['status'] === 'Menunggu Verifikasi') {
                $adaMenunggu = true;
            }
        }

        if ($sudahLunas) {
            $statusDaftar = 'Sudah Bayar Pendaftaran';
            $statusMember = 'Member Aktif';
        } elseif ($adaMenunggu) {
            $statusDaftar = 'Menunggu Verifikasi Admin';
            $statusMember = 'Menunggu Aktivasi';
        } else {
            $statusDaftar = 'Belum Bayar Pendaftaran';
            $statusMember = 'Belum Member';
        }

        $result[] = [
            'lapak_id'           => $lid,
            'nomor_lapak'        => $l['nomor_lapak'],
            'nama_pedagang'      => $l['nama_pedagang'],
            'jenis_jualan'       => $l['jenis_jualan'],
            'no_hp'              => $l['no_hp'],
            'biaya_pendaftaran'  => $biaya,
            'status_pendaftaran' => $statusDaftar,
            'status_member'      => $statusMember,
            'is_member'          => $sudahLunas ? 1 : 0,
            'riwayat'            => $riwayat
        ];
    }

    if (!empty($_GET['lapak_id'])) {
        jsonResponse($result[0] ?? null);
    }
    jsonResponse($result);
}

if ($method === 'POST') {
    // 1. Admin simpan pengaturan biaya pendaftaran & rekening
    if ($action === 'config') {
        $d = getJsonInput();
        $biaya      = (int)($d['biaya_pendaftaran'] ?? 0);
        $bankNama   = trim($d['bank_nama'] ?? '');
        $noRekening = trim($d['no_rekening'] ?? '');
        $atasNama   = trim($d['atas_nama'] ?? '');

        if ($biaya < 0) {
            jsonResponse(['error' => 'Biaya pendaftaran tidak valid.'], 400);
        }

        $stmt = $pdo->prepare('
            INSERT INTO pendaftaran_config (id, biaya_pendaftaran, bank_nama, no_rekening, atas_nama)
            VALUES (1, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
              biaya_pendaftaran = VALUES(biaya_pendaftaran),
              bank_nama         = VALUES(bank_nama),
              no_rekening       = VALUES(no_rekening),
              atas_nama         = VALUES(atas_nama)
        ');
        $stmt->execute([$biaya, $bankNama, $noRekening, $atasNama]);
        jsonResponse(['success' => true]);
    }

    // 2. Pelapak upload bukti transfer pendaftaran
    if ($action === 'upload_bukti') {
        $lapakId    = (int)($_POST['lapak_id'] ?? 0);
        $keterangan = trim($_POST['keterangan'] ?? 'Transfer Biaya Pendaftaran');

        if (!$lapakId || empty($_FILES['bukti_transfer']['name'])) {
            jsonResponse(['error' => 'File bukti transfer wajib dipilih.'], 400);
        }

        $cfg = $pdo->query('SELECT biaya_pendaftaran FROM pendaftaran_config WHERE id = 1')->fetch();
        $nominal = (int)($cfg['biaya_pendaftaran'] ?? 30000);
        $buktiPath = uploadBuktiPendaftaran($_FILES['bukti_transfer']);

        $stmt = $pdo->prepare('
            INSERT INTO pendaftaran_pembayaran (lapak_id, tanggal, nominal, metode, bukti_transfer, status, keterangan)
            VALUES (?, ?, ?, "Transfer", ?, "Menunggu Verifikasi", ?)
        ');
        $stmt->execute([$lapakId, date('Y-m-d'), $nominal, $buktiPath, $keterangan]);

        jsonResponse(['success' => true, 'id' => $pdo->lastInsertId(), 'bukti_transfer' => $buktiPath], 201);
    }

    // 3. Admin catat pembayaran pendaftaran tunai/langsung -> Lunas
    if ($action === 'bayar_tunai') {
        $d = getJsonInput();
        $lapakId    = (int)($d['lapak_id'] ?? 0);
        $tanggal    = trim($d['tanggal'] ?? date('Y-m-d'));
        $nominal    = (int)($d['nominal'] ?? 0);
        $keterangan = trim($d['keterangan'] ?? 'Pembayaran Tunai ke Panitia');

        if (!$lapakId || $nominal <= 0) {
            jsonResponse(['error' => 'Pedagang dan nominal wajib diisi.'], 400);
        }

        $cfg = $pdo->query('SELECT biaya_pendaftaran FROM pendaftaran_config WHERE id = 1')->fetch();
        $biayaWajib = (int)($cfg['biaya_pendaftaran'] ?? 30000);

        if ($nominal !== $biayaWajib) {
            jsonResponse([
                'error' => 'Nominal tidak sesuai biaya pendaftaran yang ditetapkan (Rp ' . number_format($biayaWajib, 0, ',', '.') . ').'
            ], 400);
        }

        $stmt = $pdo->prepare('
            INSERT INTO pendaftaran_pembayaran (lapak_id, tanggal, nominal, metode, bukti_transfer, status, keterangan)
            VALUES (?, ?, ?, "Tunai", "", "Lunas", ?)
        ');
        $stmt->execute([$lapakId, $tanggal, $nominal, $keterangan]);
        jsonResponse(['success' => true, 'id' => $pdo->lastInsertId()], 201);
    }
}

if ($method === 'PUT') {
    // Admin verifikasi bukti transfer -> Lunas / Ditolak
    $d = getJsonInput();
    $id         = (int)($d['id'] ?? 0);
    $status     = trim($d['status'] ?? '');
    $keterangan = isset($d['keterangan']) ? trim($d['keterangan']) : null;

    if (!$id || !in_array($status, ['Menunggu Verifikasi', 'Lunas', 'Ditolak'])) {
        jsonResponse(['error' => 'Data verifikasi tidak valid.'], 400);
    }

    if ($status === 'Ditolak' && ($keterangan === null || $keterangan === '')) {
        $keterangan = 'Ditolak: Nominal transfer tidak sesuai biaya pendaftaran yang ditetapkan.';
    }

    if ($keterangan !== null) {
        $stmt = $pdo->prepare('UPDATE pendaftaran_pembayaran SET status = ?, keterangan = ? WHERE id = ?');
        $stmt->execute([$status, $keterangan, $id]);
    } else {
        $stmt = $pdo->prepare('UPDATE pendaftaran_pembayaran SET status = ? WHERE id = ?');
        $stmt->execute([$status, $id]);
    }

    jsonResponse(['success' => true]);
}

if ($method === 'DELETE') {
    $id = (int)($_GET['id'] ?? 0);
    if (!$id) {
        jsonResponse(['error' => 'ID tidak valid.'], 400);
    }

    $stmtOld = $pdo->prepare('SELECT bukti_transfer FROM pendaftaran_pembayaran WHERE id = ?');
    $stmtOld->execute([$id]);
    $old = $stmtOld->fetch();
    if ($old && !empty($old['bukti_transfer']) && file_exists('../' . $old['bukti_transfer'])) {
        @unlink('../' . $old['bukti_transfer']);
    }

    $pdo->prepare('DELETE FROM pendaftaran_pembayaran WHERE id = ?')->execute([$id]);
    jsonResponse(['success' => true]);
}