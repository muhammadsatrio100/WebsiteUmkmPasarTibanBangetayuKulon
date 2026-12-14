<?php
require_once 'config.php';
date_default_timezone_set('Asia/Jakarta');

$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';
$type   = $_GET['type'] ?? '';

function uploadPosterEvent($file) {
    if ($file['error'] !== UPLOAD_ERR_OK) {
        jsonResponse(['error' => 'Upload poster gagal atau melebihi batas (maks. 2 MB).'], 400);
    }

    $ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
    if (!in_array($ext, ['jpg', 'jpeg', 'png', 'webp'])) {
        jsonResponse(['error' => 'Format poster harus JPG, PNG, atau WEBP.'], 400);
    }

    if ($file['size'] > 2 * 1024 * 1024) {
        jsonResponse(['error' => 'Ukuran file poster maksimal 2 MB.'], 400);
    }

    $uploadDir = '../uploads/';
    if (!is_dir($uploadDir)) {
        mkdir($uploadDir, 0777, true);
    }

    $fileName = 'event_poster_' . time() . '_' . rand(100, 999) . '.' . $ext;
    if (move_uploaded_file($file['tmp_name'], $uploadDir . $fileName)) {
        return 'uploads/' . $fileName;
    }

    jsonResponse(['error' => 'Gagal menyimpan file poster.'], 500);
}

function hitungStatusEvent($tanggal) {
    $today = date('Y-m-d');
    if ($tanggal > $today) return 'Akan Datang';
    if ($tanggal === $today) return 'Sedang Berlangsung';
    return 'Selesai';
}

if ($method === 'GET') {
    // 1. Ambil daftar ulasan & rating untuk 1 event
    if ($type === 'ratings') {
        $eventId = (int)($_GET['event_id'] ?? 0);
        if (!$eventId) {
            jsonResponse(['error' => 'ID event tidak valid.'], 400);
        }
        $stmt = $pdo->prepare('SELECT * FROM event_ratings WHERE event_id = ? ORDER BY id DESC');
        $stmt->execute([$eventId]);
        jsonResponse($stmt->fetchAll());
    }

    // 2. Ambil semua event beserta rata-rata rating & total ulasan
    $rows = $pdo->query('
        SELECT e.*,
               COALESCE(ROUND(AVG(r.rating), 1), 0) AS avg_rating,
               COUNT(r.id) AS total_rating
        FROM events e
        LEFT JOIN event_ratings r ON r.event_id = e.id
        GROUP BY e.id
        ORDER BY e.tanggal DESC, e.id DESC
    ')->fetchAll();

    foreach ($rows as &$r) {
        $r['status_event'] = hitungStatusEvent($r['tanggal']);
        $r['avg_rating']   = (float)$r['avg_rating'];
        $r['total_rating'] = (int)$r['total_rating'];
    }
    unset($r);

    jsonResponse($rows);
}

if ($method === 'POST') {
    // 1. Simpan rating pengunjung (khusus Sedang Berlangsung / Selesai)
    if ($action === 'rating') {
        $d = getJsonInput();
        $eventId  = (int)($d['event_id'] ?? 0);
        $nama     = trim($d['nama_pengunjung'] ?? '');
        $rating   = (int)($d['rating'] ?? 0);
        $komentar = trim($d['komentar'] ?? '');

        if (!$eventId || $rating < 1 || $rating > 5) {
            jsonResponse(['error' => 'Pilih rating bintang 1 sampai 5 terlebih dahulu.'], 400);
        }

        $stmtEv = $pdo->prepare('SELECT tanggal FROM events WHERE id = ?');
        $stmtEv->execute([$eventId]);
        $ev = $stmtEv->fetch();
        if (!$ev) {
            jsonResponse(['error' => 'Event tidak ditemukan.'], 404);
        }

        $status = hitungStatusEvent($ev['tanggal']);
        if ($status === 'Akan Datang') {
            jsonResponse(['error' => 'Rating hanya dapat diberikan saat event sedang berlangsung atau sudah selesai.'], 400);
        }

        if ($nama === '') {
            $nama = 'Pengunjung Pasar Tiban';
        }

        $stmt = $pdo->prepare('
            INSERT INTO event_ratings (event_id, nama_pengunjung, rating, komentar)
            VALUES (?, ?, ?, ?)
        ');
        $stmt->execute([$eventId, $nama, $rating, $komentar]);
        jsonResponse(['success' => true, 'id' => $pdo->lastInsertId()], 201);
    }

    $id          = (int)($_POST['id'] ?? 0);
    $namaEvent   = trim($_POST['nama_event'] ?? '');
    $deskripsi   = trim($_POST['deskripsi'] ?? '');
    $hastag      = trim($_POST['hastag'] ?? '');
    $tanggal     = trim($_POST['tanggal'] ?? '');
    $jamEvent    = trim($_POST['jam_event'] ?? '');
    $lokasi      = trim($_POST['lokasi'] ?? '');
    $sponsorship = trim($_POST['sponsorship'] ?? '');

    if ($namaEvent === '' || $tanggal === '' || $jamEvent === '' || $lokasi === '') {
        jsonResponse(['error' => 'Nama event, tanggal, jam, dan lokasi wajib diisi.'], 400);
    }

    // 2. Update Event
    if ($action === 'update' && $id > 0) {
        $stmtOld = $pdo->prepare('SELECT poster FROM events WHERE id = ?');
        $stmtOld->execute([$id]);
        $old = $stmtOld->fetch();
        if (!$old) {
            jsonResponse(['error' => 'Event tidak ditemukan.'], 404);
        }

        $posterPath = $old['poster'];
        if (!empty($_FILES['poster']['name'])) {
            $posterPath = uploadPosterEvent($_FILES['poster']);
            if (!empty($old['poster']) && file_exists('../' . $old['poster'])) {
                @unlink('../' . $old['poster']);
            }
        }

        $stmt = $pdo->prepare('
            UPDATE events
            SET nama_event = ?, deskripsi = ?, hastag = ?, tanggal = ?, jam_event = ?, lokasi = ?, sponsorship = ?, poster = ?
            WHERE id = ?
        ');
        $stmt->execute([$namaEvent, $deskripsi, $hastag, $tanggal, $jamEvent, $lokasi, $sponsorship, $posterPath, $id]);
        jsonResponse(['success' => true]);
    }

    // 3. Tambah Event Baru
    $posterPath = '';
    if (!empty($_FILES['poster']['name'])) {
        $posterPath = uploadPosterEvent($_FILES['poster']);
    }

    $stmt = $pdo->prepare('
        INSERT INTO events (nama_event, deskripsi, hastag, tanggal, jam_event, lokasi, sponsorship, poster)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ');
    $stmt->execute([$namaEvent, $deskripsi, $hastag, $tanggal, $jamEvent, $lokasi, $sponsorship, $posterPath]);

    jsonResponse(['success' => true, 'id' => $pdo->lastInsertId()], 201);
}

if ($method === 'DELETE') {
    // Hapus massal riwayat event yang lebih dari 6 bulan lalu
    if ($action === 'prune') {
        $cutoffDate = date('Y-m-d', strtotime('-6 months'));

        $stmtSelect = $pdo->prepare('SELECT poster FROM events WHERE tanggal < ?');
        $stmtSelect->execute([$cutoffDate]);
        $oldRows = $stmtSelect->fetchAll();

        $stmt = $pdo->prepare('DELETE FROM events WHERE tanggal < ?');
        $stmt->execute([$cutoffDate]);
        $deletedCount = $stmt->rowCount();

        if ($deletedCount > 0) {
            foreach ($oldRows as $row) {
                $poster = trim((string)($row['poster'] ?? ''));
                if ($poster !== '' && !preg_match('/^https?:\/\//i', $poster) && file_exists('../' . $poster)) {
                    @unlink('../' . $poster);
                }
            }
        }

        jsonResponse([
            'success' => true,
            'deleted' => $deletedCount,
            'cutoff'  => $cutoffDate,
            'message' => $deletedCount > 0
                ? "{$deletedCount} riwayat event sebelum {$cutoffDate} berhasil dihapus."
                : "Tidak ada riwayat event sebelum {$cutoffDate}."
        ]);
    }

    $id = (int)($_GET['id'] ?? 0);
    if (!$id) {
        jsonResponse(['error' => 'ID event tidak valid.'], 400);
    }

    $stmtOld = $pdo->prepare('SELECT poster FROM events WHERE id = ?');
    $stmtOld->execute([$id]);
    $old = $stmtOld->fetch();
    if ($old && !empty($old['poster']) && file_exists('../' . $old['poster'])) {
        @unlink('../' . $old['poster']);
    }

    $pdo->prepare('DELETE FROM events WHERE id = ?')->execute([$id]);
    jsonResponse(['success' => true]);
}