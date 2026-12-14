<?php
require_once 'config.php';
date_default_timezone_set('Asia/Jakarta');

$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';

function uploadFotoPanitia($file) {
    if ($file['error'] !== UPLOAD_ERR_OK) {
        jsonResponse(['error' => 'Upload foto gagal atau melebihi batas (maks. 2 MB).'], 400);
    }

    $ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
    if (!in_array($ext, ['jpg', 'jpeg', 'png', 'webp'], true)) {
        jsonResponse(['error' => 'Format foto harus JPG, PNG, atau WEBP.'], 400);
    }

    if ($file['size'] > 2 * 1024 * 1024) {
        jsonResponse(['error' => 'Ukuran file foto maksimal 2 MB.'], 400);
    }

    $uploadDir = '../uploads/';
    if (!is_dir($uploadDir)) {
        mkdir($uploadDir, 0777, true);
    }

    $fileName = 'panitia_' . time() . '_' . rand(100, 999) . '.' . $ext;
    if (move_uploaded_file($file['tmp_name'], $uploadDir . $fileName)) {
        return 'uploads/' . $fileName;
    }

    jsonResponse(['error' => 'Gagal menyimpan file foto.'], 500);
}

if ($method === 'GET') {
    $stmt = $pdo->query('
        SELECT id, username, nama, jabatan, bidang, no_hp, alamat, foto
        FROM panitia
        ORDER BY nama ASC
    ');
    jsonResponse($stmt->fetchAll());
}

if ($method === 'POST') {
    // 1. Admin ubah / reset password panitia
    if ($action === 'reset_password') {
        $d = getJsonInput();
        $id          = (int)($d['id'] ?? 0);
        $newPassword = trim((string)($d['password'] ?? ''));

        if (!$id || strlen($newPassword) < 4) {
            jsonResponse(['error' => 'Password baru minimal 4 karakter.'], 400);
        }

        // Catatan: Jika api/auth.php memakai password plain-text, ganti password_hash(...) menjadi $newPassword
        $hashed = password_hash($newPassword, PASSWORD_DEFAULT);

        $stmt = $pdo->prepare('UPDATE panitia SET password = ? WHERE id = ?');
        $stmt->execute([$hashed, $id]);

        if ($stmt->rowCount() === 0) {
            $cek = $pdo->prepare('SELECT id FROM panitia WHERE id = ?');
            $cek->execute([$id]);
            if (!$cek->fetch()) {
                jsonResponse(['error' => 'Data panitia tidak ditemukan.'], 404);
            }
        }

        jsonResponse(['success' => true, 'message' => 'Password panitia berhasil diperbarui.']);
    }

    $id       = (int)($_POST['id'] ?? 0);
    $nama     = trim($_POST['nama'] ?? '');
    $jabatan  = trim($_POST['jabatan'] ?? '');
    $bidang   = trim($_POST['bidang'] ?? '');
    $noHp     = trim($_POST['no_hp'] ?? '');
    $alamat   = trim($_POST['alamat'] ?? '');
    $username = trim($_POST['username'] ?? '');
    $password = trim($_POST['password'] ?? '');

    if ($nama === '' || $jabatan === '' || $bidang === '' || $noHp === '') {
        jsonResponse(['error' => 'Nama lengkap, jabatan, bidang kepengurusan, dan nomor WA wajib diisi.'], 400);
    }

    // Buat username otomatis jika dikosongkan
    if ($username === '') {
        $slug = strtolower(preg_replace('/[^a-zA-Z0-9]/', '', explode(' ', $nama)[0] ?? 'panitia'));
        $username = ($slug ?: 'panitia') . substr(preg_replace('/\D/', '', $noHp), -4);
    }

    // 2. Update Panitia
    if ($action === 'update' && $id > 0) {
        $stmtOld = $pdo->prepare('SELECT foto FROM panitia WHERE id = ?');
        $stmtOld->execute([$id]);
        $old = $stmtOld->fetch();
        if (!$old) {
            jsonResponse(['error' => 'Data panitia tidak ditemukan.'], 404);
        }

        $fotoPath = $old['foto'] ?? '';
        if (!empty($_FILES['foto']['name'])) {
            $fotoPath = uploadFotoPanitia($_FILES['foto']);
            if (!empty($old['foto']) && file_exists('../' . $old['foto'])) {
                @unlink('../' . $old['foto']);
            }
        }

        try {
            if ($password !== '') {
                $hashed = password_hash($password, PASSWORD_DEFAULT);
                $stmt = $pdo->prepare('
                    UPDATE panitia
                    SET username = ?, nama = ?, jabatan = ?, bidang = ?, no_hp = ?, alamat = ?, foto = ?, password = ?
                    WHERE id = ?
                ');
                $stmt->execute([$username, $nama, $jabatan, $bidang, $noHp, $alamat, $fotoPath, $hashed, $id]);
            } else {
                $stmt = $pdo->prepare('
                    UPDATE panitia
                    SET username = ?, nama = ?, jabatan = ?, bidang = ?, no_hp = ?, alamat = ?, foto = ?
                    WHERE id = ?
                ');
                $stmt->execute([$username, $nama, $jabatan, $bidang, $noHp, $alamat, $fotoPath, $id]);
            }
            jsonResponse(['success' => true]);
        } catch (PDOException $e) {
            if ($e->getCode() === '23000') {
                jsonResponse(['error' => 'Username sudah digunakan oleh panitia lain.'], 409);
            }
            jsonResponse(['error' => 'Gagal memperbarui panitia: ' . $e->getMessage()], 500);
        }
    }

    // 3. Tambah Panitia Baru
    if ($password === '') {
        $password = 'panitia123';
    }
    $hashed = password_hash($password, PASSWORD_DEFAULT);

    $fotoPath = '';
    if (!empty($_FILES['foto']['name'])) {
        $fotoPath = uploadFotoPanitia($_FILES['foto']);
    }

    try {
        $stmt = $pdo->prepare('
            INSERT INTO panitia (username, nama, jabatan, bidang, no_hp, alamat, foto, password)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ');
        $stmt->execute([$username, $nama, $jabatan, $bidang, $noHp, $alamat, $fotoPath, $hashed]);
        jsonResponse(['success' => true, 'id' => $pdo->lastInsertId()], 201);
    } catch (PDOException $e) {
        if ($e->getCode() === '23000') {
            jsonResponse(['error' => 'Username sudah terdaftar. Gunakan username lain.'], 409);
        }
        jsonResponse(['error' => 'Gagal menambahkan panitia: ' . $e->getMessage()], 500);
    }
}

if ($method === 'DELETE') {
    $id = (int)($_GET['id'] ?? 0);
    if (!$id) {
        jsonResponse(['error' => 'ID panitia tidak valid.'], 400);
    }

    $stmtOld = $pdo->prepare('SELECT foto FROM panitia WHERE id = ?');
    $stmtOld->execute([$id]);
    $old = $stmtOld->fetch();
    if ($old && !empty($old['foto']) && file_exists('../' . $old['foto'])) {
        @unlink('../' . $old['foto']);
    }

    $pdo->prepare('DELETE FROM panitia WHERE id = ?')->execute([$id]);
    jsonResponse(['success' => true]);
}