<?php
require_once 'config.php';

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $sql = 'SELECT t.id, t.lapak_id, t.rating, t.isi_testimoni, t.created_at,
                   l.nomor_lapak, l.nama_pedagang, l.jenis_jualan
            FROM testimoni t
            JOIN lapak l ON l.id = t.lapak_id';
    $params = [];

    if (!empty($_GET['lapak_id'])) {
        $sql .= ' WHERE t.lapak_id = ?';
        $params[] = (int)$_GET['lapak_id'];
    }
    $sql .= ' ORDER BY t.created_at DESC';

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    jsonResponse($stmt->fetchAll());
}

if ($method === 'POST') {
    $d = getJsonInput();
    $lapakId = (int)($d['lapak_id'] ?? 0);
    $rating  = max(1, min(5, (int)($d['rating'] ?? 5)));
    $isi     = trim($d['isi_testimoni'] ?? '');

    if (!$lapakId || !$isi) {
        jsonResponse(['error' => 'Isi testimoni tidak boleh kosong.'], 400);
    }

    // Batasi maksimal 1 testimoni per lapak
    $stmtCount = $pdo->prepare('SELECT COUNT(*) FROM testimoni WHERE lapak_id = ?');
    $stmtCount->execute([$lapakId]);
    if ((int)$stmtCount->fetchColumn() >= 1) {
        jsonResponse(['error' => 'Setiap lapak hanya boleh mengirim 1 testimoni. Hapus testimoni lama jika ingin menulis ulang.'], 400);
    }

    $stmt = $pdo->prepare('INSERT INTO testimoni (lapak_id, rating, isi_testimoni) VALUES (?, ?, ?)');
    $stmt->execute([$lapakId, $rating, $isi]);
    jsonResponse(['success' => true, 'id' => $pdo->lastInsertId()], 201);
}

if ($method === 'DELETE') {
    $id = (int)($_GET['id'] ?? 0);
    $stmt = $pdo->prepare('DELETE FROM testimoni WHERE id = ?');
    $stmt->execute([$id]);
    jsonResponse(['success' => true]);
}