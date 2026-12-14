<?php
require_once 'config.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['error' => 'Method not allowed'], 405);
}

$input = getJsonInput();
$role  = $input['role'] ?? '';
$idVal = trim($input['identifier'] ?? '');
$passInput = trim($input['password'] ?? ''); 

// Enkripsi SHA-256 untuk Admin dan Pedagang
$passSha256 = hash('sha256', $passInput);

if ($role === 'admin') {
    $stmt = $pdo->prepare('SELECT id, username, nama FROM admins WHERE username = ? AND password = ?');
    $stmt->execute([$idVal, $passSha256]);
    $admin = $stmt->fetch();

    if ($admin) {
        jsonResponse([
            'success' => true,
            'session' => [
                'role' => 'admin',
                'id'   => (int)$admin['id'],
                'nama' => $admin['nama']
            ]
        ]);
    }
} elseif ($role === 'pedagang') {
    $stmt = $pdo->prepare('SELECT id, nomor_lapak, nama_pedagang FROM lapak WHERE (nomor_lapak = ? OR no_hp = ?) AND password = ?');
    $stmt->execute([$idVal, $idVal, $passSha256]);
    $pedagang = $stmt->fetch();

    if ($pedagang) {
        jsonResponse([
            'success' => true,
            'session' => [
                'role'    => 'pedagang',
                'lapakId' => (int)$pedagang['id'],
                'nama'    => $pedagang['nama_pedagang']
            ]
        ]);
    }
} elseif ($role === 'panitia') {
    // Ambil data user beserta hash bcrypt dari database
    $stmt = $pdo->prepare('SELECT id, username, nama, password FROM panitia WHERE username = ?');
    $stmt->execute([$idVal]);
    $panitia = $stmt->fetch();

    // Verifikasi input password (teks biasa) dengan hash $2y$10$... dari database
    if ($panitia && password_verify($passInput, $panitia['password'])) {
        jsonResponse([
            'success' => true,
            'session' => [
                'role'      => 'panitia',
                'panitiaId' => (int)$panitia['id'],
                'nama'      => $panitia['nama']
            ]
        ]);
    }
}

jsonResponse(['success' => false, 'error' => 'Username/Nomor Lapak atau password salah.'], 401);