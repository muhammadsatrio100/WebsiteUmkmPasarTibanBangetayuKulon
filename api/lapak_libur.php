<?php
require_once 'config.php';
date_default_timezone_set('Asia/Jakarta');

function ensureLapakLiburTable(PDO $pdo) {
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `lapak_libur` (
            `id` int(11) NOT NULL AUTO_INCREMENT,
            `lapak_id` int(11) NOT NULL,
            `tanggal` date NOT NULL,
            `alasan` varchar(255) DEFAULT '',
            `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
            PRIMARY KEY (`id`),
            UNIQUE KEY `uq_lapak_libur` (`lapak_id`, `tanggal`),
            KEY `idx_lapak_id` (`lapak_id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
    ");
}

function formatTanggalIndo($tgl) {
    $ts = strtotime($tgl);
    if (!$ts) return $tgl;
    $hari = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    $bulan = [
        1 => 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    return $hari[(int)date('w', $ts)] . ', ' . date('j', $ts) . ' ' . $bulan[(int)date('n', $ts)] . ' ' . date('Y', $ts);
}

function getLiburSchedule() {
    $nowTs      = time();
    $today      = date('Y-m-d', $nowTs);
    $dayOfWeek  = (int)date('w', $nowTs); // 0=Minggu ... 6=Sabtu

    if ($dayOfWeek === 0) {
        $displaySunday = $today;
        $formSunday    = date('Y-m-d', strtotime($today . ' +7 days'));
    } else {
        $displaySunday = date('Y-m-d', strtotime('next sunday', $nowTs));
        $formSunday    = $displaySunday;
    }

    $deadlineDate  = date('Y-m-d', strtotime($formSunday . ' -2 days')); // Jumat
    $deadlineAt    = $deadlineDate . ' 19:00:00';
    $deadlineTs    = strtotime($deadlineAt);
    $isOpen        = $nowTs <= $deadlineTs;

    $formSundayLabel = formatTanggalIndo($formSunday);
    $deadlineLabel   = formatTanggalIndo($deadlineDate) . ' pukul 19.00 WIB';

    if ($isOpen) {
        $statusMessage = $dayOfWeek === 0
            ? "Pengajuan izin untuk hari ini sudah ditutup. Form saat ini dibuka untuk jadwal {$formSundayLabel} (maksimal {$deadlineLabel})."
            : "Pengajuan izin libur dibuka untuk jadwal {$formSundayLabel} sampai {$deadlineLabel}.";
    } else {
        $statusMessage = "Batas pengajuan izin libur untuk {$formSundayLabel} telah ditutup pada {$deadlineLabel}. Form akan dibuka kembali untuk jadwal Minggu berikutnya mulai hari Minggu.";
    }

    return [
        'today'             => $today,
        'server_time'       => date('Y-m-d H:i:s', $nowTs),
        'next_sunday'       => $displaySunday,
        'next_sunday_label' => formatTanggalIndo($displaySunday),
        'form_sunday'       => $formSunday,
        'form_sunday_label' => $formSundayLabel,
        'deadline_date'     => $deadlineDate,
        'deadline_at'       => $deadlineAt,
        'deadline_label'    => $deadlineLabel,
        'is_open'           => $isOpen,
        'status_message'    => $statusMessage
    ];
}

try {
    ensureLapakLiburTable($pdo);
} catch (Exception $e) {
    jsonResponse(['error' => 'Gagal menyiapkan tabel lapak libur: ' . $e->getMessage()], 500);
}

$method   = $_SERVER['REQUEST_METHOD'];
$type     = $_GET['type'] ?? '';
$schedule = getLiburSchedule();

if ($method === 'GET') {
    if ($type === 'info') {
        jsonResponse($schedule);
    }

    $showAll = !empty($_GET['all']);
    $tanggal = trim($_GET['tanggal'] ?? '');
    $lapakId = (int)($_GET['lapak_id'] ?? 0);

    $sql = 'SELECT ll.id, ll.lapak_id, ll.tanggal, ll.alasan, ll.created_at,
                   l.nomor_lapak, l.nama_pedagang, l.jenis_jualan, l.no_hp
            FROM lapak_libur ll
            JOIN lapak l ON l.id = ll.lapak_id
            WHERE 1=1';
    $params = [];

    if (!$showAll) {
        $targetTanggal = $tanggal !== '' ? $tanggal : $schedule['next_sunday'];
        $sql .= ' AND ll.tanggal = ?';
        $params[] = $targetTanggal;
    }

    if ($lapakId > 0) {
        $sql .= ' AND ll.lapak_id = ?';
        $params[] = $lapakId;
    }

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    // Urutkan dari nomor lapak terkecil ke terbesar (numerik)
    usort($rows, function ($a, $b) {
        if ($a['tanggal'] !== $b['tanggal']) {
            return strcmp($b['tanggal'], $a['tanggal']);
        }
        $strA = trim((string)($a['nomor_lapak'] ?? ''));
        $strB = trim((string)($b['nomor_lapak'] ?? ''));
        $numA = preg_replace('/\D+/', '', $strA);
        $numB = preg_replace('/\D+/', '', $strB);

        if ($numA !== '' && $numB !== '' && (int)$numA !== (int)$numB) {
            return (int)$numA <=> (int)$numB;
        }
        return strnatcasecmp($strA, $strB);
    });

    jsonResponse($rows);
}

if ($method === 'POST') {
    if (!$schedule['is_open']) {
        jsonResponse(['error' => $schedule['status_message']], 403);
    }

    $d = getJsonInput();
    if (!is_array($d)) {
        $d = [];
    }

    $lapakId = (int)($d['lapak_id'] ?? 0);
    $alasan  = trim((string)($d['alasan'] ?? ''));
    $tanggal = $schedule['form_sunday'];

    if (!$lapakId) {
        jsonResponse(['error' => 'Data lapak wajib dipilih dari database.'], 400);
    }

    $stmtLapak = $pdo->prepare('SELECT id, nomor_lapak, nama_pedagang, jenis_jualan FROM lapak WHERE id = ?');
    $stmtLapak->execute([$lapakId]);
    $lapak = $stmtLapak->fetch();
    if (!$lapak) {
        jsonResponse(['error' => 'Data pelapak/nomor lapak tidak ditemukan di database.'], 404);
    }

    $stmtCek = $pdo->prepare('SELECT id FROM lapak_libur WHERE lapak_id = ? AND tanggal = ?');
    $stmtCek->execute([$lapakId, $tanggal]);
    if ($stmtCek->fetch()) {
        jsonResponse([
            'error' => "Lapak {$lapak['nomor_lapak']} ({$lapak['nama_pedagang']}) sudah tercatat izin libur untuk {$schedule['form_sunday_label']}."
        ], 409);
    }

    $pdo->beginTransaction();
    try {
        $stmtIns = $pdo->prepare('INSERT INTO lapak_libur (lapak_id, tanggal, alasan) VALUES (?, ?, ?)');
        $stmtIns->execute([$lapakId, $tanggal, $alasan]);
        $liburId = $pdo->lastInsertId();

        $stmtCheckAbsen = $pdo->prepare("SELECT id FROM absensi WHERE lapak_id = ? AND tanggal = ? AND jenis = 'Jualan' LIMIT 1");
        $stmtCheckAbsen->execute([$lapakId, $tanggal]);
        $existingAbsen = $stmtCheckAbsen->fetch();

        if ($existingAbsen) {
            $pdo->prepare("UPDATE absensi SET status = 'Izin', is_lunas = 1 WHERE id = ?")
                ->execute([$existingAbsen['id']]);
        } else {
            $pdo->prepare("INSERT INTO absensi (lapak_id, tanggal, jenis, status, is_lunas) VALUES (?, ?, 'Jualan', 'Izin', 1)")
                ->execute([$lapakId, $tanggal]);
        }

        $pdo->commit();
        jsonResponse([
            'success'       => true,
            'id'            => $liburId,
            'lapak_id'      => (int)$lapak['id'],
            'nomor_lapak'   => $lapak['nomor_lapak'],
            'nama_pedagang' => $lapak['nama_pedagang'],
            'tanggal'       => $tanggal,
            'message'       => "Izin libur Lapak {$lapak['nomor_lapak']} ({$lapak['nama_pedagang']}) untuk {$schedule['form_sunday_label']} berhasil dicatat."
        ], 201);
    } catch (Exception $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        jsonResponse(['error' => 'Gagal menyimpan izin libur: ' . $e->getMessage()], 500);
    }
}

if ($method === 'DELETE') {
    $id = (int)($_GET['id'] ?? 0);
    if (!$id) {
        jsonResponse(['error' => 'ID izin libur tidak valid.'], 400);
    }

    $stmtGet = $pdo->prepare('SELECT lapak_id, tanggal FROM lapak_libur WHERE id = ?');
    $stmtGet->execute([$id]);
    $row = $stmtGet->fetch();
    if (!$row) {
        jsonResponse(['error' => 'Data izin libur tidak ditemukan.'], 404);
    }

    $pdo->beginTransaction();
    try {
        $pdo->prepare('DELETE FROM lapak_libur WHERE id = ?')->execute([$id]);
        $pdo->prepare("DELETE FROM absensi WHERE lapak_id = ? AND tanggal = ? AND jenis = 'Jualan' AND status = 'Izin'")
            ->execute([$row['lapak_id'], $row['tanggal']]);

        $pdo->commit();
        jsonResponse(['success' => true, 'message' => 'Izin libur dibatalkan dan kunci absensi dibuka.']);
    } catch (Exception $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        jsonResponse(['error' => 'Gagal membatalkan izin libur: ' . $e->getMessage()], 500);
    }
}

jsonResponse(['error' => 'Metode tidak diizinkan.'], 405);