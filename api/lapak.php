<?php
require_once 'config.php';

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $lapakList = $pdo->query('SELECT id, nomor_lapak, nama_pedagang, jenis_jualan, no_hp FROM lapak ORDER BY nomor_lapak ASC')->fetchAll();
    $stmtAbsen = $pdo->prepare('SELECT tanggal, status FROM absensi WHERE lapak_id = ? ORDER BY tanggal DESC LIMIT 3');

    foreach ($lapakList as &$l) {
        $stmtAbsen->execute([$l['id']]);
        $tiga = $stmtAbsen->fetchAll();

        // Hangus jika 3 pertemuan terakhir berturut-turut statusnya bukan 'Berangkat' (Kosong atau Izin)
        $tidakBerangkat = array_filter($tiga, fn($r) => $r['status'] !== 'Berangkat');
        $hangus = (count($tiga) === 3) && (count($tidakBerangkat) === 3);

        $l['hangus'] = $hangus;
        // Menampilkan tanggal beserta statusnya, misal: 2026-11-15 (Izin)
        $l['tanggal_kosong'] = $hangus
            ? array_map(fn($r) => $r['tanggal'] . ' (' . $r['status'] . ')', $tiga)
            : [];
    }
    jsonResponse($lapakList);
}

if ($method === 'POST') {
    $d = getJsonInput();
    $stmt = $pdo->prepare('INSERT INTO lapak (nomor_lapak, nama_pedagang, jenis_jualan, no_hp, password) VALUES (?, ?, ?, ?, ?)');
    $stmt->execute([
        $d['nomor_lapak'],
        $d['nama_pedagang'],
        $d['jenis_jualan'],
        $d['no_hp'],
        hash('sha256', '123456')
    ]);
    jsonResponse(['success' => true, 'id' => $pdo->lastInsertId()], 201);
}

if ($method === 'PUT') {
    $d = getJsonInput();
    $newPassword = trim($d['password'] ?? '');

    if (isset($d['nomor_lapak'])) {
        // Update dari Dashboard Admin (termasuk nomor lapak)
        $stmt = $pdo->prepare('UPDATE lapak SET nomor_lapak = ?, nama_pedagang = ?, jenis_jualan = ?, no_hp = ? WHERE id = ?');
        $stmt->execute([$d['nomor_lapak'], $d['nama_pedagang'], $d['jenis_jualan'], $d['no_hp'], $d['id']]);
    } else {
        // Update Profil dari Portal Pedagang (Nama, Jenis Jualan, Nomor WA, dan opsional Password)
        if ($newPassword !== '') {
            $stmt = $pdo->prepare('UPDATE lapak SET nama_pedagang = ?, jenis_jualan = ?, no_hp = ?, password = ? WHERE id = ?');
            $stmt->execute([
                $d['nama_pedagang'],
                $d['jenis_jualan'],
                $d['no_hp'],
                hash('sha256', $newPassword),
                $d['id']
            ]);
        } else {
            $stmt = $pdo->prepare('UPDATE lapak SET nama_pedagang = ?, jenis_jualan = ?, no_hp = ? WHERE id = ?');
            $stmt->execute([$d['nama_pedagang'], $d['jenis_jualan'], $d['no_hp'], $d['id']]);
        }
    }
    jsonResponse(['success' => true]);
}

if ($method === 'DELETE') {
    $id = $_GET['id'] ?? 0;
    $stmt = $pdo->prepare('DELETE FROM lapak WHERE id = ?');
    $stmt->execute([$id]);
    jsonResponse(['success' => true]);
}