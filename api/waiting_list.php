<?php
require_once 'config.php';
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $stmt = $pdo->query('SELECT * FROM waiting_list ORDER BY nomor_urut ASC');
    jsonResponse($stmt->fetchAll());
}

if ($method === 'POST') {
    $d = getJsonInput();
    $nama   = trim($d['nama_lengkap'] ?? '');
    $jualan = trim($d['jenis_jualan'] ?? '');
    $alamat = trim($d['alamat'] ?? '');
    $noHp   = trim($d['no_hp'] ?? '');

    if (!$nama || !$jualan || !$alamat || !$noHp) {
        jsonResponse(['error' => 'Semua form wajib diisi.'], 400);
    }

    $pdo->beginTransaction();
    try {
        // Cari nomor antrian terakhir
        $maxUrut = (int)$pdo->query('SELECT MAX(nomor_urut) FROM waiting_list')->fetchColumn();
        $newUrut = $maxUrut + 1;

        $stmt = $pdo->prepare('INSERT INTO waiting_list (nomor_urut, nama_lengkap, jenis_jualan, alamat, no_hp) VALUES (?, ?, ?, ?, ?)');
        $stmt->execute([$newUrut, $nama, $jualan, $alamat, $noHp]);
        
        $pdo->commit();
        jsonResponse(['success' => true, 'nomor_urut' => $newUrut]);
    } catch (Exception $e) {
        $pdo->rollBack();
        jsonResponse(['error' => 'Gagal mendaftar: ' . $e->getMessage()], 500);
    }
}

if ($method === 'DELETE') {
    $id = (int)($_GET['id'] ?? 0);
    if (!$id) jsonResponse(['error' => 'ID tidak valid'], 400);

    $pdo->beginTransaction();
    try {
        // Hapus antrian
        $pdo->prepare('DELETE FROM waiting_list WHERE id = ?')->execute([$id]);

        // Atur ulang (Reset) nomor urut antrian sisanya
        $rows = $pdo->query('SELECT id FROM waiting_list ORDER BY nomor_urut ASC')->fetchAll();
        $urut = 1;
        $stmtUpd = $pdo->prepare('UPDATE waiting_list SET nomor_urut = ? WHERE id = ?');
        foreach ($rows as $r) {
            $stmtUpd->execute([$urut, $r['id']]);
            $urut++;
        }

        $pdo->commit();
        jsonResponse(['success' => true]);
    } catch (Exception $e) {
        $pdo->rollBack();
        jsonResponse(['error' => 'Gagal menghapus: ' . $e->getMessage()], 500);
    }
}