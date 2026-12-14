<?php
require_once 'config.php';

$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';
$type   = $_GET['type'] ?? '';

$allowedUkuran = ['S', 'M', 'L', 'XL', 'XXL', 'XXXL', 'XXXXL'];
$jumboUkuran   = ['XXL', 'XXXL', 'XXXXL'];
$allowedLengan = ['Lengan Pendek', 'Lengan Panjang'];

function uploadKaosImage($file, $prefix) {
    if ($file['error'] !== UPLOAD_ERR_OK) {
        jsonResponse(['error' => 'Upload gambar gagal atau ukuran melebihi batas (maks. 2 MB).'], 400);
    }

    $ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
    if (!in_array($ext, ['jpg', 'jpeg', 'png', 'webp'])) {
        jsonResponse(['error' => 'Format gambar harus JPG, PNG, atau WEBP.'], 400);
    }

    if ($file['size'] > 2 * 1024 * 1024) {
        jsonResponse(['error' => 'Ukuran file gambar maksimal 2 MB.'], 400);
    }

    $uploadDir = '../uploads/';
    if (!is_dir($uploadDir)) {
        mkdir($uploadDir, 0777, true);
    }

    $fileName = $prefix . '_' . time() . '_' . rand(100, 999) . '.' . $ext;
    if (move_uploaded_file($file['tmp_name'], $uploadDir . $fileName)) {
        return 'uploads/' . $fileName;
    }

    jsonResponse(['error' => 'Gagal menyimpan file gambar ke server.'], 500);
}

if ($method === 'GET') {
    if ($type === 'config') {
        $stmt = $pdo->query('SELECT * FROM kaos_config WHERE id = 1');
        $row = $stmt->fetch();

        // Hitung total kaos yang sudah dipesan (selain Dibatalkan)
        $totalTerkumpul = (int)$pdo->query("SELECT COALESCE(SUM(jumlah), 0) FROM kaos_pesanan WHERE status != 'Dibatalkan'")->fetchColumn();

        if (!$row) {
            jsonResponse([
                'gambar_desain'   => '',
                'harga_satuan'    => 75000,
                'bank_nama'       => '',
                'no_rekening'     => '',
                'atas_nama'       => '',
                'wa_panitia'      => '082141730797',
                'min_kuota'       => 12,
                'total_terkumpul' => $totalTerkumpul,
                'size_chart'      => [
                    'S'     => ['p' => 66, 'l' => 46],
                    'M'     => ['p' => 68, 'l' => 48],
                    'L'     => ['p' => 70, 'l' => 50],
                    'XL'    => ['p' => 72, 'l' => 52],
                    'XXL'   => ['p' => 74, 'l' => 55],
                    'XXXL'  => ['p' => 76, 'l' => 58],
                    'XXXXL' => ['p' => 78, 'l' => 61]
                ]
            ]);
        }

        $row['harga_satuan']    = (int)$row['harga_satuan'];
        $row['min_kuota']       = (int)($row['min_kuota'] ?: 12);
        $row['wa_panitia']      = !empty($row['wa_panitia']) ? $row['wa_panitia'] : '082141730797';
        $row['total_terkumpul'] = $totalTerkumpul;
        $row['size_chart']      = json_decode($row['size_chart'], true) ?: [];
        jsonResponse($row);
    }

    // Ambil riwayat pembayaran cicilan kaos
    if ($type === 'cicilan') {
        $sql = 'SELECT c.id, c.pesanan_id, c.tanggal, c.nominal, c.keterangan, c.created_at,
                       p.lapak_id, p.ukuran, p.lengan, p.jumlah, p.total_harga,
                       l.nomor_lapak, l.nama_pedagang
                FROM kaos_cicilan c
                JOIN kaos_pesanan p ON p.id = c.pesanan_id
                JOIN lapak l ON l.id = p.lapak_id
                WHERE 1=1';
        $params = [];

        if (!empty($_GET['pesanan_id'])) {
            $sql .= ' AND c.pesanan_id = ?';
            $params[] = (int)$_GET['pesanan_id'];
        }
        if (!empty($_GET['lapak_id'])) {
            $sql .= ' AND p.lapak_id = ?';
            $params[] = (int)$_GET['lapak_id'];
        }

        $sql .= ' ORDER BY c.tanggal DESC, c.id DESC';
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        jsonResponse($stmt->fetchAll());
    }

    // Ambil daftar pesanan kaos beserta status pembayaran & sisa tagihan
    $sql = 'SELECT k.*, l.nomor_lapak, l.nama_pedagang, l.no_hp
            FROM kaos_pesanan k
            JOIN lapak l ON l.id = k.lapak_id';
    $params = [];

    if (!empty($_GET['lapak_id'])) {
        $sql .= ' WHERE k.lapak_id = ?';
        $params[] = (int)$_GET['lapak_id'];
    }
    $sql .= ' ORDER BY k.id DESC';

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    // Hitung total cicilan per pesanan
    $mapCicilan = [];
    try {
        $cicilanRows = $pdo->query('SELECT pesanan_id, COALESCE(SUM(nominal), 0) AS total_bayar FROM kaos_cicilan GROUP BY pesanan_id')->fetchAll();
        foreach ($cicilanRows as $cr) {
            $mapCicilan[(int)$cr['pesanan_id']] = (int)$cr['total_bayar'];
        }
    } catch (PDOException $e) {
        $mapCicilan = [];
    }

    foreach ($rows as &$r) {
        $pid        = (int)$r['id'];
        $totalHarga = (int)($r['total_harga'] ?? 0);
        $dibayar    = $mapCicilan[$pid] ?? 0;
        $sisa       = max(0, $totalHarga - $dibayar);

        if ($totalHarga > 0 && $dibayar >= $totalHarga) {
            $statusBayar = 'Lunas';
        } elseif ($dibayar > 0) {
            $statusBayar = 'Sedang Mengangsur Pembayaran';
        } else {
            $statusBayar = 'Belum Dibayar';
        }

        $r['total_harga']   = $totalHarga;
        $r['total_cicilan'] = $dibayar;
        $r['sisa_tagihan']  = $sisa;
        $r['is_lunas']      = ($statusBayar === 'Lunas') ? 1 : 0;
        $r['status_bayar']  = $statusBayar;
    }
    unset($r);

    jsonResponse($rows);
}

if ($method === 'POST') {
    // 1. Admin simpan konfigurasi desain, harga, rekening, WA panitia, minimal kuota, & size chart
    if ($action === 'config') {
        $harga      = (int)($_POST['harga_satuan'] ?? 0);
        $bankNama   = trim($_POST['bank_nama'] ?? '');
        $noRekening = trim($_POST['no_rekening'] ?? '');
        $atasNama   = trim($_POST['atas_nama'] ?? '');
        $waPanitia  = trim($_POST['wa_panitia'] ?? '082141730797');
        $minKuota   = max(1, (int)($_POST['min_kuota'] ?? 12));
        $sizeChart  = $_POST['size_chart'] ?? '{}';

        if ($harga <= 0) {
            jsonResponse(['error' => 'Harga per kaos harus lebih dari 0.'], 400);
        }

        if ($waPanitia === '') {
            $waPanitia = '082141730797';
        }

        $decoded = json_decode($sizeChart, true);
        if (!is_array($decoded)) {
            jsonResponse(['error' => 'Format data ukuran tidak valid.'], 400);
        }

        $stmtOld = $pdo->query('SELECT gambar_desain FROM kaos_config WHERE id = 1');
        $old = $stmtOld->fetch();
        $gambarPath = $old['gambar_desain'] ?? '';

        if (!empty($_FILES['gambar_desain']['name'])) {
            $newPath = uploadKaosImage($_FILES['gambar_desain'], 'desain_kaos');
            if (!empty($gambarPath) && file_exists('../' . $gambarPath)) {
                @unlink('../' . $gambarPath);
            }
            $gambarPath = $newPath;
        }

        $stmt = $pdo->prepare('
            INSERT INTO kaos_config (id, gambar_desain, harga_satuan, bank_nama, no_rekening, atas_nama, wa_panitia, min_kuota, size_chart)
            VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
              gambar_desain = VALUES(gambar_desain),
              harga_satuan  = VALUES(harga_satuan),
              bank_nama     = VALUES(bank_nama),
              no_rekening   = VALUES(no_rekening),
              atas_nama     = VALUES(atas_nama),
              wa_panitia    = VALUES(wa_panitia),
              min_kuota     = VALUES(min_kuota),
              size_chart    = VALUES(size_chart)
        ');
        $stmt->execute([$gambarPath, $harga, $bankNama, $noRekening, $atasNama, $waPanitia, $minKuota, json_encode($decoded)]);
        jsonResponse(['success' => true, 'gambar_desain' => $gambarPath]);
    }

    // 2. Admin catat pembayaran cicilan kaos
    if ($action === 'cicilan') {
        $d = getJsonInput();
        if (!is_array($d)) {
            $d = [];
        }

        $pesananId  = (int)($d['pesanan_id'] ?? 0);
        $tanggal    = is_string($d['tanggal'] ?? null) ? trim($d['tanggal']) : date('Y-m-d');
        $nominal    = (int)($d['nominal'] ?? 0);
        $keterangan = is_string($d['keterangan'] ?? null) ? trim($d['keterangan']) : '';

        if (!$pesananId || !$tanggal || $nominal <= 0) {
            jsonResponse(['error' => 'Pesanan, tanggal, dan nominal cicilan (> 0) wajib diisi.'], 400);
        }

        $cekPesanan = $pdo->prepare('SELECT id FROM kaos_pesanan WHERE id = ?');
        $cekPesanan->execute([$pesananId]);
        if (!$cekPesanan->fetch()) {
            jsonResponse(['error' => 'Pesanan kaos tidak ditemukan.'], 404);
        }

        $stmt = $pdo->prepare('INSERT INTO kaos_cicilan (pesanan_id, tanggal, nominal, keterangan) VALUES (?, ?, ?, ?)');
        $stmt->execute([$pesananId, $tanggal, $nominal, $keterangan]);

        jsonResponse(['success' => true, 'id' => $pdo->lastInsertId()], 201);
    }

    // 2b. Admin verifikasi bukti transfer -> langsung lunasi sisa tagihan
    if ($action === 'verifikasi_lunas') {
        $d = getJsonInput();
        if (!is_array($d)) {
            $d = [];
        }

        $pesananId = (int)($d['pesanan_id'] ?? 0);
        if (!$pesananId) {
            jsonResponse(['error' => 'ID pesanan tidak valid.'], 400);
        }

        $stmt = $pdo->prepare('
            SELECT p.total_harga, COALESCE(SUM(c.nominal), 0) AS total_bayar
            FROM kaos_pesanan p
            LEFT JOIN kaos_cicilan c ON c.pesanan_id = p.id
            WHERE p.id = ?
            GROUP BY p.id
        ');
        $stmt->execute([$pesananId]);
        $info = $stmt->fetch();

        if (!$info) {
            jsonResponse(['error' => 'Pesanan kaos tidak ditemukan.'], 404);
        }

        $sisa = max(0, (int)$info['total_harga'] - (int)$info['total_bayar']);
        if ($sisa <= 0) {
            jsonResponse(['success' => true, 'message' => 'Pesanan ini sudah lunas.']);
        }

        $ins = $pdo->prepare('INSERT INTO kaos_cicilan (pesanan_id, tanggal, nominal, keterangan) VALUES (?, ?, ?, ?)');
        $ins->execute([$pesananId, date('Y-m-d'), $sisa, 'Pelunasan (Verifikasi Bukti Transfer Admin)']);

        jsonResponse(['success' => true, 'nominal_pelunasan' => $sisa]);
    }

    // 3. Pedagang upload / ganti bukti pembayaran susulan
    if ($action === 'upload_bukti') {
        $id      = (int)($_POST['id'] ?? 0);
        $lapakId = (int)($_POST['lapak_id'] ?? 0);

        if (!$id || !$lapakId || empty($_FILES['bukti_bayar']['name'])) {
            jsonResponse(['error' => 'File bukti pembayaran wajib dipilih.'], 400);
        }

        $stmtOld = $pdo->prepare('SELECT bukti_bayar FROM kaos_pesanan WHERE id = ? AND lapak_id = ?');
        $stmtOld->execute([$id, $lapakId]);
        $old = $stmtOld->fetch();

        if (!$old) {
            jsonResponse(['error' => 'Pesanan tidak ditemukan.'], 404);
        }

        $newBukti = uploadKaosImage($_FILES['bukti_bayar'], 'bukti_kaos');
        if (!empty($old['bukti_bayar']) && file_exists('../' . $old['bukti_bayar'])) {
            @unlink('../' . $old['bukti_bayar']);
        }

        $stmt = $pdo->prepare('UPDATE kaos_pesanan SET bukti_bayar = ? WHERE id = ? AND lapak_id = ?');
        $stmt->execute([$newBukti, $id, $lapakId]);
        jsonResponse(['success' => true, 'bukti_bayar' => $newBukti]);
    }

    // 4. Pedagang membuat pesanan kaos baru (FormData + opsional upload bukti bayar)
    $lapakId = (int)($_POST['lapak_id'] ?? 0);
    $ukuran  = trim($_POST['ukuran'] ?? '');
    $lengan  = trim($_POST['lengan'] ?? '');
    $jumlah  = (int)($_POST['jumlah'] ?? 0);

    if (!$lapakId || !in_array($ukuran, $allowedUkuran) || !in_array($lengan, $allowedLengan) || $jumlah < 1) {
        jsonResponse(['error' => 'Data pesanan kaos tidak lengkap atau tidak valid.'], 400);
    }

    $cfg = $pdo->query('SELECT harga_satuan FROM kaos_config WHERE id = 1')->fetch();
    $hargaSatuan = (int)($cfg['harga_satuan'] ?? 75000);
    $totalHarga  = $hargaSatuan * $jumlah;
    $isJumbo     = in_array($ukuran, $jumboUkuran) ? 1 : 0;

    $buktiPath = '';
    if (!empty($_FILES['bukti_bayar']['name'])) {
        $buktiPath = uploadKaosImage($_FILES['bukti_bayar'], 'bukti_kaos');
    }

    $stmt = $pdo->prepare('
        INSERT INTO kaos_pesanan (lapak_id, ukuran, lengan, jumlah, harga_satuan, total_harga, is_jumbo, bukti_bayar, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, "Menunggu")
    ');
    $stmt->execute([$lapakId, $ukuran, $lengan, $jumlah, $hargaSatuan, $totalHarga, $isJumbo, $buktiPath]);

    jsonResponse(['success' => true, 'id' => $pdo->lastInsertId()], 201);
}

if ($method === 'PUT') {
    $input  = json_decode(file_get_contents('php://input'), true) ?: [];
    $id     = (int)($input['id'] ?? 0);
    $status = trim($input['status'] ?? '');

    if (!$id || !in_array($status, ['Menunggu', 'Diproses', 'Selesai', 'Dibatalkan'])) {
        jsonResponse(['error' => 'Status pesanan tidak valid.'], 400);
    }

    $stmt = $pdo->prepare('UPDATE kaos_pesanan SET status = ? WHERE id = ?');
    $stmt->execute([$status, $id]);
    jsonResponse(['success' => true]);
}

if ($method === 'DELETE') {
    $id = (int)($_GET['id'] ?? 0);
    if (!$id) {
        jsonResponse(['error' => 'ID tidak valid.'], 400);
    }

    // Hapus data cicilan kaos
    if ($type === 'cicilan') {
        $stmt = $pdo->prepare('DELETE FROM kaos_cicilan WHERE id = ?');
        $stmt->execute([$id]);
        jsonResponse(['success' => true]);
    }

    // Hapus file fisik bukti pembayaran jika ada
    $stmtImg = $pdo->prepare('SELECT bukti_bayar FROM kaos_pesanan WHERE id = ?');
    $stmtImg->execute([$id]);
    $row = $stmtImg->fetch();
    if ($row && !empty($row['bukti_bayar']) && file_exists('../' . $row['bukti_bayar'])) {
        @unlink('../' . $row['bukti_bayar']);
    }

    // Bersihkan riwayat cicilan terkait pesanan ini
    $pdo->prepare('DELETE FROM kaos_cicilan WHERE pesanan_id = ?')->execute([$id]);

    $stmt = $pdo->prepare('DELETE FROM kaos_pesanan WHERE id = ?');
    $stmt->execute([$id]);
    jsonResponse(['success' => true]);
}