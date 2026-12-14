<?php
require_once 'config.php';

$method = $_SERVER['REQUEST_METHOD'];
$type = $_GET['type'] ?? '';
$action = $_GET['action'] ?? '';

function ensureRamadhanTables(PDO $pdo): void {
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `ramadhan_config` (
          `id` int(11) NOT NULL AUTO_INCREMENT,
          `is_open` tinyint(1) NOT NULL DEFAULT 0,
          `judul` varchar(120) NOT NULL DEFAULT 'Lapak Ramadhan',
          `tarif_retribusi` int(11) NOT NULL DEFAULT 5000,
          `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    ");

    try {
        $pdo->exec("ALTER TABLE `ramadhan_config` ADD COLUMN `tarif_retribusi` int(11) NOT NULL DEFAULT 5000 AFTER `judul`");
    } catch (Exception $e) {}

    $pdo->exec("
        INSERT INTO `ramadhan_config` (`id`, `is_open`, `judul`, `tarif_retribusi`)
        SELECT 1, 0, 'Lapak Ramadhan', 5000
        WHERE NOT EXISTS (SELECT 1 FROM `ramadhan_config` WHERE `id` = 1);
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `ramadhan_pendaftar` (
          `id` int(11) NOT NULL AUTO_INCREMENT,
          `nama_lengkap` varchar(120) NOT NULL,
          `jenis_jualan` varchar(120) NOT NULL,
          `alamat` text NOT NULL,
          `no_hp` varchar(25) NOT NULL,
          `nomor_lapak` varchar(30) DEFAULT NULL,
          `status_validasi` enum('Menunggu','Disetujui','Ditolak') NOT NULL DEFAULT 'Menunggu',
          `status_lapak` varchar(30) NOT NULL DEFAULT 'Menunggu Validasi',
          `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    ");

    try {
        $pdo->exec("ALTER TABLE `ramadhan_pendaftar` ADD COLUMN `nomor_lapak` varchar(30) DEFAULT NULL AFTER `no_hp`");
    } catch (Exception $e) {}

    try {
        $pdo->exec("ALTER TABLE `ramadhan_pendaftar` ADD COLUMN `status_validasi` enum('Menunggu','Disetujui','Ditolak') NOT NULL DEFAULT 'Menunggu' AFTER `nomor_lapak`");
    } catch (Exception $e) {}

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `ramadhan_absensi` (
          `id` int(11) NOT NULL AUTO_INCREMENT,
          `pendaftar_id` int(11) NOT NULL,
          `tanggal` date NOT NULL,
          `status` enum('Berangkat','Izin','Kosong') NOT NULL DEFAULT 'Berangkat',
          `catatan` varchar(255) DEFAULT NULL,
          `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (`id`),
          UNIQUE KEY `uniq_ramadhan_absen` (`pendaftar_id`, `tanggal`),
          CONSTRAINT `fk_ramadhan_absensi_pendaftar`
            FOREIGN KEY (`pendaftar_id`) REFERENCES `ramadhan_pendaftar` (`id`) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    ");

    try {
        $pdo->exec("ALTER TABLE `ramadhan_absensi` ADD COLUMN `is_lunas` tinyint(1) NOT NULL DEFAULT 0 AFTER `status`");
    } catch (Exception $e) {}
}

function getRamadhanConfigRow(PDO $pdo): array {
    $stmt = $pdo->query('SELECT id, is_open, judul, tarif_retribusi, updated_at FROM ramadhan_config WHERE id = 1');
    $cfg = $stmt->fetch() ?: [
        'id' => 1,
        'is_open' => 0,
        'judul' => 'Lapak Ramadhan',
        'tarif_retribusi' => 5000
    ];
    $cfg['is_open'] = (int)$cfg['is_open'] === 1;
    $cfg['tarif_retribusi'] = (int)($cfg['tarif_retribusi'] ?? 0);
    return $cfg;
}

function hitungHangusRamadhan(PDO $pdo, int $pendaftarId): bool {
    $stmt = $pdo->prepare('SELECT status FROM ramadhan_absensi WHERE pendaftar_id = ? ORDER BY tanggal DESC, id DESC');
    $stmt->execute([$pendaftarId]);
    $rows = $stmt->fetchAll();

    $streakTidakBerangkat = 0;
    foreach ($rows as $r) {
        if (($r['status'] ?? '') !== 'Berangkat') {
            $streakTidakBerangkat++;
            if ($streakTidakBerangkat >= 3) {
                return true;
            }
        } else {
            break;
        }
    }
    return false;
}

function sinkronStatusRamadhan(PDO $pdo, int $pendaftarId): void {
    $stmt = $pdo->prepare('SELECT nomor_lapak, status_validasi FROM ramadhan_pendaftar WHERE id = ?');
    $stmt->execute([$pendaftarId]);
    $row = $stmt->fetch();
    if (!$row) return;

    $validasi = $row['status_validasi'] ?? 'Menunggu';
    $noLapak = trim((string)($row['nomor_lapak'] ?? ''));

    if ($validasi === 'Ditolak') {
        $statusLapak = 'Ditolak';
    } elseif ($validasi !== 'Disetujui' || $noLapak === '') {
        $statusLapak = 'Menunggu Validasi';
    } else {
        $statusLapak = hitungHangusRamadhan($pdo, $pendaftarId) ? 'Hangus' : 'Aktif';
    }

    $upd = $pdo->prepare('UPDATE ramadhan_pendaftar SET status_lapak = ? WHERE id = ?');
    $upd->execute([$statusLapak, $pendaftarId]);
}

try {
    ensureRamadhanTables($pdo);

    if ($method === 'GET') {
        if ($type === 'config') {
            jsonResponse(getRamadhanConfigRow($pdo));
        }

        if ($type === 'absensi') {
            $tanggal = trim($_GET['tanggal'] ?? '');
            $pendaftarId = (int)($_GET['pendaftar_id'] ?? 0);
            $cfg = getRamadhanConfigRow($pdo);
            $tarif = (int)$cfg['tarif_retribusi'];

            $sql = '
                SELECT a.id, a.pendaftar_id, a.tanggal, a.status, a.is_lunas, a.catatan,
                       p.nama_lengkap, p.jenis_jualan, p.nomor_lapak, p.status_validasi, p.status_lapak
                FROM ramadhan_absensi a
                JOIN ramadhan_pendaftar p ON p.id = a.pendaftar_id
                WHERE 1=1
            ';
            $params = [];

            if ($tanggal !== '') {$sql .= ' AND a.tanggal = ?';
                $params[] =$tanggal;
            }
            if ($pendaftarId > 0) {$sql .= ' AND a.pendaftar_id = ?';
                $params[] =$pendaftarId;
            }

            $sql .= ' ORDER BY a.tanggal DESC, p.nomor_lapak ASC, p.nama_lengkap ASC, a.id DESC';$stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            $rows =$stmt->fetchAll();

            foreach ($rows as &$r) {
                $r['tarif_retribusi'] =$tarif;
                $statusKehadiran =$r['status'] ?? '';
                // Update logika tagihan: Berangkat dan Kosong wajib bayar
                $r['tagihan'] = ($statusKehadiran === 'Kosong' || $statusKehadiran === 'Berangkat') ?$tarif : 0;
            }
            jsonResponse($rows);
        }

        $stmt =$pdo->query('
            SELECT id, nama_lengkap, jenis_jualan, alamat, no_hp, nomor_lapak, status_validasi, status_lapak, created_at
            FROM ramadhan_pendaftar
            ORDER BY
                CASE status_validasi
                    WHEN \'Menunggu\' THEN 0
                    WHEN \'Disetujui\' THEN 1
                    ELSE 2
                END,
                id DESC
        ');
        jsonResponse($stmt->fetchAll());
    }

    if ($method === 'POST' || $method === 'PUT') {$d = getJsonInput();

        if ($action === 'config') {
            $isOpen = !empty($d['is_open']) ? 1 : 0;
            $judul = trim($d['judul'] ?? 'Lapak Ramadhan') ?: 'Lapak Ramadhan';
            $tarif = max(0, (int)($d['tarif_retribusi'] ?? 5000));

            $stmt =$pdo->prepare('UPDATE ramadhan_config SET is_open = ?, judul = ?, tarif_retribusi = ? WHERE id = 1');
            $stmt->execute([$isOpen, $judul,$tarif]);
            jsonResponse([
                'success' => true,
                'is_open' => $isOpen === 1,
                'judul' =>$judul,
                'tarif_retribusi' => $tarif
            ]);
        }

        if ($action === 'absensi') {
            $tanggal = trim($d['tanggal'] ?? '');
            $items =$d['items'] ?? [];

            if ($tanggal === '' || !is_array($items)) {
                jsonResponse(['error' => 'Tanggal dan daftar absensi wajib diisi.'], 400);
            }

            $allowedStatus = ['Berangkat', 'Izin', 'Kosong'];$pdo->beginTransaction();
            try {
                $stmtCek =$pdo->prepare('SELECT status_validasi, nomor_lapak FROM ramadhan_pendaftar WHERE id = ?');
                $stmtUpsert =$pdo->prepare('
                    INSERT INTO ramadhan_absensi (pendaftar_id, tanggal, status, catatan)
                    VALUES (?, ?, ?, ?)
                    ON DUPLICATE KEY UPDATE status = VALUES(status), catatan = VALUES(catatan)
                ');

                $touchedIds = [];
                foreach ($items as $item) {$pid = (int)($item['pendaftar_id'] ?? 0);$status = trim($item['status'] ?? 'Berangkat');$catatan = isset($item['catatan']) ? trim((string)$item['catatan']) : null;

                    if ($pid <= 0 || !in_array($status,$allowedStatus, true)) {
                        continue;
                    }

                    $stmtCek->execute([$pid]);
                    $pelapak =$stmtCek->fetch();
                    if (!$pelapak || ($pelapak['status_validasi'] ?? '') !== 'Disetujui' || trim((string)($pelapak['nomor_lapak'] ?? '')) === '') {
                        continue;
                    }

                    $stmtUpsert->execute([$pid,$tanggal, $status,$catatan]);
                    $touchedIds[$pid] = true;
                }

                foreach (array_keys($touchedIds) as$pid) {
                    sinkronStatusRamadhan($pdo, (int)$pid);
                }

                $pdo->commit();
                jsonResponse(['success' => true]);
            } catch (Exception $e) {$pdo->rollBack();
                jsonResponse(['error' => 'Gagal menyimpan absensi Ramadhan: ' . $e->getMessage()], 500);
            }
        }

        if ($method === 'PUT' ||$action === 'validasi') {
            $id = (int)($d['id'] ?? 0);
            if ($id <= 0) {
                jsonResponse(['error' => 'ID pendaftar tidak valid.'], 400);
            }

            $nomorLapak = trim((string)($d['nomor_lapak'] ?? ''));
            $statusValidasi = trim((string)($d['status_validasi'] ?? 'Disetujui'));
            if (!in_array($statusValidasi, ['Menunggu', 'Disetujui', 'Ditolak'], true)) {$statusValidasi = 'Menunggu';
            }

            if ($statusValidasi === 'Disetujui' &&$nomorLapak === '') {
                jsonResponse(['error' => 'Nomor lapak wajib ditentukan sebelum menyetujui pelapak Ramadhan.'], 400);
            }

            $stmt =$pdo->prepare('UPDATE ramadhan_pendaftar SET nomor_lapak = ?, status_validasi = ? WHERE id = ?');
            $stmt->execute([$nomorLapak !== '' ?$nomorLapak : null, $statusValidasi,$id]);
            sinkronStatusRamadhan($pdo,$id);

            jsonResponse(['success' => true]);
        }

        // POST default: pendaftaran pelapak Ramadhan dari pengunjung
        $cfg = getRamadhanConfigRow($pdo);
        if (!$cfg['is_open']) {
            jsonResponse(['error' => 'Pendaftaran Lapak Ramadhan sedang ditutup oleh admin.'], 403);
        }

        $nama = trim($d['nama_lengkap'] ?? '');
        $jualan = trim($d['jenis_jualan'] ?? '');
        $alamat = trim($d['alamat'] ?? '');
        $noHp = trim($d['no_hp'] ?? '');

        if ($nama === '' ||$jualan === '' || $alamat === '' ||$noHp === '') {
            jsonResponse(['error' => 'Nama lengkap, jenis jualan, alamat, dan nomor WA wajib diisi.'], 400);
        }

        $stmt = $pdo->prepare('
            INSERT INTO ramadhan_pendaftar (nama_lengkap, jenis_jualan, alamat, no_hp, nomor_lapak, status_validasi, status_lapak)
            VALUES (?, ?, ?, ?, NULL, \'Menunggu\', \'Menunggu Validasi\')
        ');$stmt->execute([$nama,$jualan, $alamat,$noHp]);
        jsonResponse([
            'success' => true,
            'id' => (int)$pdo->lastInsertId(),
            'status_validasi' => 'Menunggu'
        ]);
    }

    if ($method === 'DELETE') {
        $id = (int)($_GET['id'] ?? 0);
        if ($id <= 0) {
            jsonResponse(['error' => 'ID tidak valid.'], 400);
        }

        if ($type === 'absensi') {
            $stmtGet =$pdo->prepare('SELECT pendaftar_id FROM ramadhan_absensi WHERE id = ?');
            $stmtGet->execute([$id]);
            $abs =$stmtGet->fetch();

            $pdo->prepare('DELETE FROM ramadhan_absensi WHERE id = ?')->execute([$id]);
            if ($abs && !empty($abs['pendaftar_id'])) {
                sinkronStatusRamadhan($pdo, (int)$abs['pendaftar_id']);
            }
            jsonResponse(['success' => true]);
        }

        $pdo->prepare('DELETE FROM ramadhan_pendaftar WHERE id = ?')->execute([$id]);
        jsonResponse(['success' => true]);
    }

    jsonResponse(['error' => 'Metode tidak diizinkan.'], 405);
} catch (Exception $e) {
    jsonResponse(['error' => 'Kesalahan server: ' . $e->getMessage()], 500);
}