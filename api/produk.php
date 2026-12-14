<?php
require_once 'config.php';

$method = $_SERVER['REQUEST_METHOD'];

$allowedKategori = [
    'Makanan',
    'Minuman',
    'Jajanan Pasar',
    'Pakaian',
    'Mainan',
    'Sembako',
    'Jasa',
    'Perabotan Rumah Tangga'
];

function cleanStr($val): string {
    return is_scalar($val) ? trim((string)$val) : '';
}

function ensureProdukColumns(PDO $pdo) {
    $cols = $pdo->query("SHOW COLUMNS FROM `produk`")->fetchAll(PDO::FETCH_COLUMN);
    if (!in_array('varian_lain', $cols, true)) {
        $pdo->exec("ALTER TABLE `produk` ADD COLUMN `varian_lain` varchar(255) DEFAULT '' AFTER `kategori`");
    }
    if (!in_array('harga_min', $cols, true)) {
        $pdo->exec("ALTER TABLE `produk` ADD COLUMN `harga_min` int(11) DEFAULT NULL AFTER `harga`");
    }
    if (!in_array('harga_max', $cols, true)) {
        $pdo->exec("ALTER TABLE `produk` ADD COLUMN `harga_max` int(11) DEFAULT NULL AFTER `harga_min`");
    }
}

function handleUploadFoto($file) {
    if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        jsonResponse(['error' => 'Upload gambar gagal atau ukuran melebihi batas server (maksimal 2 MB).'], 400);
    }

    $maxSize = 2 * 1024 * 1024; // 2 MB
    $allowedExt = ['jpg', 'jpeg', 'png', 'webp'];
    $ext = strtolower(pathinfo((string)($file['name'] ?? ''), PATHINFO_EXTENSION));

    if (($file['size'] ?? 0) > $maxSize) {
        jsonResponse(['error' => 'Ukuran gambar terlalu besar! Maksimal 2 MB.'], 400);
    }
    if (!in_array($ext, $allowedExt, true)) {
        jsonResponse(['error' => 'Format gambar tidak didukung! Gunakan JPG, PNG, atau WEBP.'], 400);
    }

    $uploadDir = '../uploads/';
    if (!is_dir($uploadDir)) {
        mkdir($uploadDir, 0777, true);
    }

    $fileName = 'produk_' . time() . '_' . rand(100, 999) . '.' . $ext;
    if (move_uploaded_file($file['tmp_name'], $uploadDir . $fileName)) {
        return 'uploads/' . $fileName;
    }

    jsonResponse(['error' => 'Gagal menyimpan file gambar ke server.'], 500);
}

try {
    ensureProdukColumns($pdo);
} catch (Exception $e) {
    jsonResponse(['error' => 'Gagal menyiapkan kolom produk: ' . $e->getMessage()], 500);
}

if ($method === 'GET') {
    $sql = 'SELECT p.*, l.nomor_lapak, l.nama_pedagang, l.jenis_jualan, l.no_hp
            FROM produk p
            JOIN lapak l ON l.id = p.lapak_id';
    $params = [];

    if (!empty($_GET['lapak_id'])) {
        $sql .= ' WHERE p.lapak_id = ?';
        $params[] = (int)$_GET['lapak_id'];
    }
    $sql .= ' ORDER BY p.id DESC';

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    jsonResponse($stmt->fetchAll());
}

if ($method === 'POST') {
    $action     = cleanStr($_GET['action'] ?? '');
    $lapakId    = (int)($_POST['lapak_id'] ?? 0);
    $nama       = cleanStr($_POST['nama'] ?? '');
    $kategori   = cleanStr($_POST['kategori'] ?? '');
    $varianLain = cleanStr($_POST['varian_lain'] ?? '');
    $hargaInput = (int)($_POST['harga'] ?? 0);

    $hargaMinRaw = cleanStr($_POST['harga_min'] ?? '');
    $hargaMaxRaw = cleanStr($_POST['harga_max'] ?? '');
    $hargaMin = ($hargaMinRaw !== '' && is_numeric($hargaMinRaw)) ? max(0, (int)$hargaMinRaw) : null;
    $hargaMax = ($hargaMaxRaw !== '' && is_numeric($hargaMaxRaw)) ? max(0, (int)$hargaMaxRaw) : null;

    if ($hargaMin !== null && $hargaMax !== null && $hargaMax < $hargaMin) {
        [$hargaMin, $hargaMax] = [$hargaMax, $hargaMin];
    }

    if ($hargaMin !== null) {
        $harga = $hargaMin;
    } elseif ($hargaMax !== null) {
        $harga = $hargaMax;
    } else {
        $harga = max(0, $hargaInput);
    }

    $deskripsi = cleanStr($_POST['deskripsi'] ?? '');

    if (!$lapakId || $nama === '') {
        jsonResponse(['error' => 'Nama barang wajib diisi.'], 400);
    }

    if (!in_array($kategori, $allowedKategori, true)) {
        jsonResponse(['error' => 'Kategori barang wajib dipilih dan harus valid.'], 400);
    }

    // ===== MODE UPDATE PRODUK =====
    if ($action === 'update') {
        $id = (int)($_POST['id'] ?? 0);
        if (!$id) {
            jsonResponse(['error' => 'ID produk tidak valid.'], 400);
        }

        $stmtOld = $pdo->prepare('SELECT foto FROM produk WHERE id = ? AND lapak_id = ?');
        $stmtOld->execute([$id, $lapakId]);
        $old = $stmtOld->fetch();

        if (!$old) {
            jsonResponse(['error' => 'Produk tidak ditemukan.'], 404);
        }

        $fotoPath = $old['foto'] ?? '';

        if (!empty($_FILES['foto']['name'])) {
            $newFotoPath = handleUploadFoto($_FILES['foto']);
            if (!empty($fotoPath) && file_exists('../' . $fotoPath)) {
                @unlink('../' . $fotoPath);
            }
            $fotoPath = $newFotoPath;
        }

        $stmt = $pdo->prepare('
            UPDATE produk
            SET nama = ?, kategori = ?, varian_lain = ?, harga = ?, harga_min = ?, harga_max = ?, deskripsi = ?, foto = ?
            WHERE id = ? AND lapak_id = ?
        ');
        $stmt->execute([$nama, $kategori, $varianLain, $harga, $hargaMin, $hargaMax, $deskripsi, $fotoPath, $id, $lapakId]);

        jsonResponse(['success' => true, 'message' => 'Produk berhasil diperbarui.']);
    }

    // ===== MODE TAMBAH PRODUK BARU =====
    $stmtCount = $pdo->prepare('SELECT COUNT(*) FROM produk WHERE lapak_id = ?');
    $stmtCount->execute([$lapakId]);
    if ((int)$stmtCount->fetchColumn() >= 1) {
        jsonResponse(['error' => 'Batas maksimal tercapai! Setiap pedagang hanya boleh mengupload maksimal 1 barang dagangan per lapak.'], 400);
    }

    $fotoPath = '';
    if (!empty($_FILES['foto']['name'])) {
        $fotoPath = handleUploadFoto($_FILES['foto']);
    }

    $stmt = $pdo->prepare('
        INSERT INTO produk (lapak_id, nama, kategori, varian_lain, harga, harga_min, harga_max, deskripsi, foto)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ');
    $stmt->execute([$lapakId, $nama, $kategori, $varianLain, $harga, $hargaMin, $hargaMax, $deskripsi, $fotoPath]);
    jsonResponse(['success' => true, 'id' => $pdo->lastInsertId()], 201);
}

if ($method === 'DELETE') {
    $id = (int)($_GET['id'] ?? 0);
    if (!$id) {
        jsonResponse(['error' => 'ID produk tidak valid.'], 400);
    }

    $stmtImg = $pdo->prepare('SELECT foto FROM produk WHERE id = ?');
    $stmtImg->execute([$id]);
    $row = $stmtImg->fetch();
    if (!$row) {
        jsonResponse(['error' => 'Produk tidak ditemukan.'], 404);
    }

    if (!empty($row['foto']) && file_exists('../' . $row['foto'])) {
        @unlink('../' . $row['foto']);
    }

    $stmt = $pdo->prepare('DELETE FROM produk WHERE id = ?');
    $stmt->execute([$id]);
    jsonResponse(['success' => true]);
}
