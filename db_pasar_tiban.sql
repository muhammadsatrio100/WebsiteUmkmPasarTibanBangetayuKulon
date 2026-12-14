-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Generation Time: Dec 14, 2026 at 12:21 AM
-- Server version: 10.4.32-MariaDB
-- PHP Version: 8.2.12

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `db_pasar_tiban`
--

-- --------------------------------------------------------

--
-- Table structure for table `absensi`
--

CREATE TABLE `absensi` (
  `id` int(11) NOT NULL,
  `lapak_id` int(11) NOT NULL,
  `tanggal` date NOT NULL,
  `jenis` varchar(30) NOT NULL DEFAULT 'Jualan',
  `status` enum('Berangkat','Izin','Kosong') NOT NULL,
  `is_lunas` tinyint(1) NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `absensi`
--

INSERT INTO `absensi` (`id`, `lapak_id`, `tanggal`, `jenis`, `status`, `is_lunas`) VALUES
(44, 2, '2026-12-03', 'Jualan', 'Kosong', 0),
(45, 5, '2026-12-03', 'Jualan', 'Berangkat', 1),
(46, 3, '2026-12-03', 'Jualan', 'Izin', 1),
(47, 4, '2026-12-03', 'Jualan', 'Berangkat', 1);

-- --------------------------------------------------------

--
-- Table structure for table `absensi_cicilan`
--

CREATE TABLE `absensi_cicilan` (
  `id` int(11) NOT NULL,
  `lapak_id` int(11) NOT NULL,
  `tanggal` date NOT NULL,
  `nominal` int(11) NOT NULL,
  `keterangan` varchar(255) DEFAULT '',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `absensi_config`
--

CREATE TABLE `absensi_config` (
  `id` int(11) NOT NULL DEFAULT 1,
  `retribusi_jualan` int(11) NOT NULL DEFAULT 10000,
  `denda_jumpa` int(11) NOT NULL DEFAULT 20000,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `absensi_config`
--

INSERT INTO `absensi_config` (`id`, `retribusi_jualan`, `denda_jumpa`, `updated_at`) VALUES
(1, 10000, 20000, '2026-11-23 20:21:22');

-- --------------------------------------------------------

--
-- Table structure for table `absensi_panitia`
--

CREATE TABLE `absensi_panitia` (
  `id` int(11) NOT NULL,
  `panitia_id` int(11) NOT NULL,
  `tanggal` date NOT NULL,
  `waktu` time NOT NULL,
  `jenis_kegiatan` enum('Pasar Minggu','Jumpa Pelapak','Jumpa Panitia','Kerja Bakti') NOT NULL,
  `status` enum('Hadir','Tidak Hadir') NOT NULL DEFAULT 'Hadir',
  `latitude` decimal(10,8) DEFAULT NULL,
  `longitude` decimal(11,8) DEFAULT NULL,
  `jarak_meter` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `absensi_panitia_rekap_sync`
--

CREATE TABLE `absensi_panitia_rekap_sync` (
  `tanggal` date NOT NULL,
  `jenis_kegiatan` varchar(30) NOT NULL,
  `synced_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `admins`
--

CREATE TABLE `admins` (
  `id` int(11) NOT NULL,
  `username` varchar(50) NOT NULL,
  `password` varchar(255) NOT NULL,
  `nama` varchar(100) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `admins`
--

INSERT INTO `admins` (`id`, `username`, `password`, `nama`) VALUES
(1, 'admin', '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9', 'Administrator Pasar');

-- --------------------------------------------------------

--
-- Table structure for table `events`
--

CREATE TABLE `events` (
  `id` int(11) NOT NULL,
  `nama_event` varchar(150) NOT NULL,
  `deskripsi` text DEFAULT NULL,
  `hastag` varchar(255) DEFAULT '',
  `tanggal` date NOT NULL,
  `jam_event` varchar(50) NOT NULL DEFAULT '',
  `lokasi` varchar(150) NOT NULL DEFAULT '',
  `sponsorship` varchar(255) DEFAULT '',
  `poster` varchar(255) DEFAULT '',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `events`
--

INSERT INTO `events` (`id`, `nama_event`, `deskripsi`, `hastag`, `tanggal`, `jam_event`, `lokasi`, `sponsorship`, `poster`, `created_at`, `updated_at`) VALUES
(1, 'Live Musik', 'Event rutin tiap minggu', '#Pasar #PasarRakyat', '2026-11-25', '0600-10.00 WIB', 'Pasar Rakyat Bangetayu Kulon', 'Bank Jateng', 'uploads/event_poster_1795559119_917.png', '2026-11-24 22:25:19', '2026-11-24 22:25:40');

-- --------------------------------------------------------

--
-- Table structure for table `event_ratings`
--

CREATE TABLE `event_ratings` (
  `id` int(11) NOT NULL,
  `event_id` int(11) NOT NULL,
  `nama_pengunjung` varchar(100) NOT NULL DEFAULT 'Pengunjung',
  `rating` tinyint(4) NOT NULL,
  `komentar` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `event_ratings`
--

INSERT INTO `event_ratings` (`id`, `event_id`, `nama_pengunjung`, `rating`, `komentar`, `created_at`) VALUES
(1, 1, 'Nanda Adi', 3, 'Bagus', '2026-11-24 22:44:50');

-- --------------------------------------------------------

--
-- Table structure for table `kaos_cicilan`
--

CREATE TABLE `kaos_cicilan` (
  `id` int(11) NOT NULL,
  `pesanan_id` int(11) NOT NULL,
  `tanggal` date NOT NULL,
  `nominal` int(11) NOT NULL,
  `keterangan` varchar(255) DEFAULT '',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `kaos_cicilan`
--

INSERT INTO `kaos_cicilan` (`id`, `pesanan_id`, `tanggal`, `nominal`, `keterangan`, `created_at`) VALUES
(2, 8, '2026-11-24', 25000, 'cicilan ke 1', '2026-11-24 19:19:53');

-- --------------------------------------------------------

--
-- Table structure for table `kaos_config`
--

CREATE TABLE `kaos_config` (
  `id` int(11) NOT NULL DEFAULT 1,
  `gambar_desain` varchar(255) DEFAULT '',
  `harga_satuan` int(11) NOT NULL DEFAULT 75000,
  `size_chart` text NOT NULL,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `bank_nama` varchar(60) DEFAULT 'BRI',
  `no_rekening` varchar(60) DEFAULT '',
  `atas_nama` varchar(100) DEFAULT '',
  `min_kuota` int(11) NOT NULL DEFAULT 12,
  `wa_panitia` varchar(30) DEFAULT '082141730797'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `kaos_config`
--

INSERT INTO `kaos_config` (`id`, `gambar_desain`, `harga_satuan`, `size_chart`, `updated_at`, `bank_nama`, `no_rekening`, `atas_nama`, `min_kuota`, `wa_panitia`) VALUES
(1, 'uploads/desain_kaos_1795463357_779.jpg', 85000, '{\"S\":{\"p\":65,\"l\":44},\"M\":{\"p\":68,\"l\":47},\"L\":{\"p\":71,\"l\":50},\"XL\":{\"p\":73,\"l\":53},\"XXL\":{\"p\":76,\"l\":56},\"XXXL\":{\"p\":79,\"l\":59},\"XXXXL\":{\"p\":82,\"l\":62}}', '2026-11-23 19:49:17', 'MANDIRI', '1350017786722', 'NANDA ADISAPUTRA', 12, '082141730797');

-- --------------------------------------------------------

--
-- Table structure for table `kaos_pesanan`
--

CREATE TABLE `kaos_pesanan` (
  `id` int(11) NOT NULL,
  `lapak_id` int(11) NOT NULL,
  `ukuran` varchar(10) NOT NULL,
  `lengan` varchar(20) NOT NULL,
  `jumlah` int(11) NOT NULL DEFAULT 1,
  `harga_satuan` int(11) NOT NULL DEFAULT 0,
  `total_harga` int(11) NOT NULL DEFAULT 0,
  `is_jumbo` tinyint(1) NOT NULL DEFAULT 0,
  `status` varchar(30) NOT NULL DEFAULT 'Menunggu',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `bukti_bayar` varchar(255) DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `kaos_pesanan`
--

INSERT INTO `kaos_pesanan` (`id`, `lapak_id`, `ukuran`, `lengan`, `jumlah`, `harga_satuan`, `total_harga`, `is_jumbo`, `status`, `created_at`, `bukti_bayar`) VALUES
(8, 1, 'M', 'Lengan Pendek', 1, 85000, 85000, 0, 'Diproses', '2026-11-24 11:07:19', '');

-- --------------------------------------------------------

--
-- Table structure for table `lapak`
--

CREATE TABLE `lapak` (
  `id` int(11) NOT NULL,
  `nomor_lapak` varchar(20) NOT NULL,
  `nama_pedagang` varchar(100) NOT NULL,
  `jenis_jualan` varchar(100) NOT NULL,
  `no_hp` varchar(20) NOT NULL,
  `password` varchar(255) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `lapak`
--

INSERT INTO `lapak` (`id`, `nomor_lapak`, `nama_pedagang`, `jenis_jualan`, `no_hp`, `password`, `created_at`) VALUES
(2, 'A-02', 'Pak Budi Santoso', 'Pakaian Anak & Daster', '081234567802', '8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92', '2026-11-20 23:52:33'),
(3, 'B-01', 'Mas Andi Pratama', 'Es Teh & Jajanan Kekinian', '081234567803', '8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92', '2026-11-20 23:52:33'),
(4, 'B-02', 'Mbak Rina Lestari', 'Aksesoris HP', '081234567804', '8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92', '2026-11-20 23:52:33'),
(5, 'A-98', 'Ayu', 'Pakaian', '082141730797', '8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92', '2026-11-20 23:56:20');

-- --------------------------------------------------------

--
-- Table structure for table `lapak_libur`
--

CREATE TABLE `lapak_libur` (
  `id` int(11) NOT NULL,
  `lapak_id` int(11) NOT NULL,
  `tanggal` date NOT NULL,
  `alasan` varchar(255) DEFAULT '',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `panitia`
--

CREATE TABLE `panitia` (
  `id` int(11) NOT NULL,
  `username` varchar(50) NOT NULL,
  `nama` varchar(100) NOT NULL,
  `jabatan` varchar(100) NOT NULL DEFAULT 'Panitia',
  `bidang` varchar(120) NOT NULL DEFAULT '',
  `no_hp` varchar(20) NOT NULL,
  `alamat` text DEFAULT NULL,
  `foto` varchar(255) DEFAULT NULL,
  `password` varchar(255) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `pendaftaran_config`
--

CREATE TABLE `pendaftaran_config` (
  `id` int(11) NOT NULL DEFAULT 1,
  `biaya_pendaftaran` int(11) NOT NULL DEFAULT 30000,
  `bank_nama` varchar(50) DEFAULT '',
  `no_rekening` varchar(50) DEFAULT '',
  `atas_nama` varchar(100) DEFAULT '',
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `pendaftaran_config`
--

INSERT INTO `pendaftaran_config` (`id`, `biaya_pendaftaran`, `bank_nama`, `no_rekening`, `atas_nama`, `updated_at`) VALUES
(1, 30000, 'MANDIRI', '1350017786722', 'NANDA ADISAPUTRA', '2026-11-24 21:35:02');

-- --------------------------------------------------------

--
-- Table structure for table `pendaftaran_pembayaran`
--

CREATE TABLE `pendaftaran_pembayaran` (
  `id` int(11) NOT NULL,
  `lapak_id` int(11) NOT NULL,
  `tanggal` date NOT NULL,
  `nominal` int(11) NOT NULL DEFAULT 30000,
  `metode` varchar(30) NOT NULL DEFAULT 'Transfer',
  `bukti_transfer` varchar(255) DEFAULT '',
  `status` varchar(30) NOT NULL DEFAULT 'Menunggu Verifikasi',
  `keterangan` varchar(255) DEFAULT '',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `pendaftaran_pembayaran`
--

INSERT INTO `pendaftaran_pembayaran` (`id`, `lapak_id`, `tanggal`, `nominal`, `metode`, `bukti_transfer`, `status`, `keterangan`, `created_at`) VALUES
(4, 1, '2026-11-24', 30000, 'Tunai', '', 'Lunas', 'Pembayaran Tunai ke Panitia', '2026-11-24 21:35:16');

-- --------------------------------------------------------

--
-- Table structure for table `produk`
--

CREATE TABLE `produk` (
  `id` int(11) NOT NULL,
  `lapak_id` int(11) NOT NULL,
  `nama` varchar(120) NOT NULL,
  `kategori` varchar(50) NOT NULL DEFAULT 'Makanan',
  `varian_lain` varchar(255) DEFAULT '',
  `harga` int(11) NOT NULL,
  `harga_min` int(11) DEFAULT NULL,
  `harga_max` int(11) DEFAULT NULL,
  `deskripsi` text DEFAULT NULL,
  `foto` varchar(255) DEFAULT '',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `produk`
--

INSERT INTO `produk` (`id`, `lapak_id`, `nama`, `kategori`, `varian_lain`, `harga`, `harga_min`, `harga_max`, `deskripsi`, `foto`, `created_at`) VALUES
(3, 3, 'Es Teh Jumbo Bangetayu', 'Minuman', '', 5000, NULL, NULL, 'Teh tubruk asli gula murni.', '', '2026-11-20 23:52:33'),
(11, 2, 'es teh', 'Minuman', '', 3500, NULL, NULL, 'Gudeg adalah makanan tradisional khas Yogyakarta yang terbuat dari nangka muda (gori) yang dimasak dalam waktu lama bersama santan, gula merah, dan berbagai rempah pilihan. Memiliki cita rasa manis dan gurih dengan tekstur nangka yang lembut. Gudeg biasanya disajikan bersama nasi putih, ayam opor, telur pindang, tahu, tempe, dan sambal krecek yang memberikan sensasi pedas. Perpaduan rasa dan aroma rempahnya menjadikan gudeg sebagai salah satu kuliner Nusantara yang kaya akan cita rasa dan menjadi kebanggaan kuliner Indonesia.', 'uploads/produk_1795761994_471.jpg', '2026-11-27 06:46:34');

-- --------------------------------------------------------

--
-- Table structure for table `ramadhan_absensi`
--

CREATE TABLE `ramadhan_absensi` (
  `id` int(11) NOT NULL,
  `pendaftar_id` int(11) NOT NULL,
  `tanggal` date NOT NULL,
  `status` enum('Berangkat','Izin','Kosong') NOT NULL DEFAULT 'Berangkat',
  `is_lunas` tinyint(1) NOT NULL DEFAULT 0,
  `catatan` varchar(255) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `ramadhan_absensi`
--

INSERT INTO `ramadhan_absensi` (`id`, `pendaftar_id`, `tanggal`, `status`, `is_lunas`, `catatan`, `created_at`) VALUES
(1, 1, '2026-12-03', 'Kosong', 0, NULL, '2026-12-02 23:02:24');

-- --------------------------------------------------------

--
-- Table structure for table `ramadhan_config`
--

CREATE TABLE `ramadhan_config` (
  `id` int(11) NOT NULL,
  `is_open` tinyint(1) NOT NULL DEFAULT 0,
  `judul` varchar(120) NOT NULL DEFAULT 'Lapak Ramadhan',
  `tarif_retribusi` int(11) NOT NULL DEFAULT 5000,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `ramadhan_config`
--

INSERT INTO `ramadhan_config` (`id`, `is_open`, `judul`, `tarif_retribusi`, `updated_at`) VALUES
(1, 0, 'Lapak Ramadhan', 5000, '2026-12-02 23:22:36');

-- --------------------------------------------------------

--
-- Table structure for table `ramadhan_pendaftar`
--

CREATE TABLE `ramadhan_pendaftar` (
  `id` int(11) NOT NULL,
  `nama_lengkap` varchar(120) NOT NULL,
  `jenis_jualan` varchar(120) NOT NULL,
  `alamat` text NOT NULL,
  `no_hp` varchar(25) NOT NULL,
  `nomor_lapak` varchar(30) DEFAULT NULL,
  `status_validasi` enum('Menunggu','Disetujui','Ditolak') NOT NULL DEFAULT 'Menunggu',
  `status_lapak` varchar(30) NOT NULL DEFAULT 'Terdaftar',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `ramadhan_pendaftar`
--

INSERT INTO `ramadhan_pendaftar` (`id`, `nama_lengkap`, `jenis_jualan`, `alamat`, `no_hp`, `nomor_lapak`, `status_validasi`, `status_lapak`, `created_at`) VALUES
(1, 'Nanda', 'Takjil', 'Jempono', '082141730797', 'R-01', 'Disetujui', 'Aktif', '2026-12-02 22:38:27');

-- --------------------------------------------------------

--
-- Table structure for table `testimoni`
--

CREATE TABLE `testimoni` (
  `id` int(11) NOT NULL,
  `lapak_id` int(11) NOT NULL,
  `rating` tinyint(4) NOT NULL DEFAULT 5,
  `isi_testimoni` text NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `testimoni`
--

INSERT INTO `testimoni` (`id`, `lapak_id`, `rating`, `isi_testimoni`, `created_at`) VALUES
(3, 3, 5, 'Suasana pasar guyub, bersih, dan aman. Omzet es teh dan jajanan selalu naik tiap pekan.', '2026-11-21 01:46:11'),
(5, 2, 5, 'eee', '2026-11-27 06:47:22');

-- --------------------------------------------------------

--
-- Table structure for table `waiting_list`
--

CREATE TABLE `waiting_list` (
  `id` int(11) NOT NULL,
  `nomor_urut` int(11) NOT NULL,
  `nama_lengkap` varchar(100) NOT NULL,
  `jenis_jualan` varchar(100) NOT NULL,
  `alamat` text NOT NULL,
  `no_hp` varchar(20) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `waiting_list`
--

INSERT INTO `waiting_list` (`id`, `nomor_urut`, `nama_lengkap`, `jenis_jualan`, `alamat`, `no_hp`, `created_at`) VALUES
(3, 1, 'Ayu', 'Es Teh', 'yes yes', '0838939393', '2026-12-02 19:48:51'),
(4, 2, 'Nanda', 'Gorengan', 'jempono', '09383883', '2026-12-03 00:46:19');

--
-- Indexes for dumped tables
--

--
-- Indexes for table `absensi`
--
ALTER TABLE `absensi`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_lapak_tgl_jenis` (`lapak_id`,`tanggal`,`jenis`);

--
-- Indexes for table `absensi_cicilan`
--
ALTER TABLE `absensi_cicilan`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_cicilan_lapak` (`lapak_id`);

--
-- Indexes for table `absensi_config`
--
ALTER TABLE `absensi_config`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `absensi_panitia`
--
ALTER TABLE `absensi_panitia`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `unique_panitia_kegiatan` (`panitia_id`,`tanggal`,`jenis_kegiatan`);

--
-- Indexes for table `absensi_panitia_rekap_sync`
--
ALTER TABLE `absensi_panitia_rekap_sync`
  ADD PRIMARY KEY (`tanggal`,`jenis_kegiatan`);

--
-- Indexes for table `admins`
--
ALTER TABLE `admins`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `username` (`username`);

--
-- Indexes for table `events`
--
ALTER TABLE `events`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_tanggal` (`tanggal`);

--
-- Indexes for table `event_ratings`
--
ALTER TABLE `event_ratings`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_event_id` (`event_id`);

--
-- Indexes for table `kaos_cicilan`
--
ALTER TABLE `kaos_cicilan`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_kaos_cicilan_pesanan` (`pesanan_id`);

--
-- Indexes for table `kaos_config`
--
ALTER TABLE `kaos_config`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `kaos_pesanan`
--
ALTER TABLE `kaos_pesanan`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_lapak_kaos` (`lapak_id`);

--
-- Indexes for table `lapak`
--
ALTER TABLE `lapak`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `nomor_lapak` (`nomor_lapak`);

--
-- Indexes for table `lapak_libur`
--
ALTER TABLE `lapak_libur`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_lapak_libur` (`lapak_id`,`tanggal`);

--
-- Indexes for table `panitia`
--
ALTER TABLE `panitia`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `username` (`username`);

--
-- Indexes for table `pendaftaran_config`
--
ALTER TABLE `pendaftaran_config`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `pendaftaran_pembayaran`
--
ALTER TABLE `pendaftaran_pembayaran`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_lapak_id` (`lapak_id`);

--
-- Indexes for table `produk`
--
ALTER TABLE `produk`
  ADD PRIMARY KEY (`id`),
  ADD KEY `lapak_id` (`lapak_id`);

--
-- Indexes for table `ramadhan_absensi`
--
ALTER TABLE `ramadhan_absensi`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uniq_ramadhan_absen` (`pendaftar_id`,`tanggal`);

--
-- Indexes for table `ramadhan_config`
--
ALTER TABLE `ramadhan_config`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `ramadhan_pendaftar`
--
ALTER TABLE `ramadhan_pendaftar`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `testimoni`
--
ALTER TABLE `testimoni`
  ADD PRIMARY KEY (`id`),
  ADD KEY `lapak_id` (`lapak_id`);

--
-- Indexes for table `waiting_list`
--
ALTER TABLE `waiting_list`
  ADD PRIMARY KEY (`id`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `absensi`
--
ALTER TABLE `absensi`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=48;

--
-- AUTO_INCREMENT for table `absensi_cicilan`
--
ALTER TABLE `absensi_cicilan`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `absensi_panitia`
--
ALTER TABLE `absensi_panitia`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=13;

--
-- AUTO_INCREMENT for table `admins`
--
ALTER TABLE `admins`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `events`
--
ALTER TABLE `events`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `event_ratings`
--
ALTER TABLE `event_ratings`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `kaos_cicilan`
--
ALTER TABLE `kaos_cicilan`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `kaos_pesanan`
--
ALTER TABLE `kaos_pesanan`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=10;

--
-- AUTO_INCREMENT for table `lapak`
--
ALTER TABLE `lapak`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=7;

--
-- AUTO_INCREMENT for table `lapak_libur`
--
ALTER TABLE `lapak_libur`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `panitia`
--
ALTER TABLE `panitia`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `pendaftaran_pembayaran`
--
ALTER TABLE `pendaftaran_pembayaran`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `produk`
--
ALTER TABLE `produk`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=12;

--
-- AUTO_INCREMENT for table `ramadhan_absensi`
--
ALTER TABLE `ramadhan_absensi`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `ramadhan_config`
--
ALTER TABLE `ramadhan_config`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `ramadhan_pendaftar`
--
ALTER TABLE `ramadhan_pendaftar`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT for table `testimoni`
--
ALTER TABLE `testimoni`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=6;

--
-- AUTO_INCREMENT for table `waiting_list`
--
ALTER TABLE `waiting_list`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `absensi`
--
ALTER TABLE `absensi`
  ADD CONSTRAINT `absensi_ibfk_1` FOREIGN KEY (`lapak_id`) REFERENCES `lapak` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `absensi_panitia`
--
ALTER TABLE `absensi_panitia`
  ADD CONSTRAINT `absensi_panitia_ibfk_1` FOREIGN KEY (`panitia_id`) REFERENCES `panitia` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `event_ratings`
--
ALTER TABLE `event_ratings`
  ADD CONSTRAINT `fk_event_ratings_event` FOREIGN KEY (`event_id`) REFERENCES `events` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `lapak_libur`
--
ALTER TABLE `lapak_libur`
  ADD CONSTRAINT `fk_lapak_libur_lapak` FOREIGN KEY (`lapak_id`) REFERENCES `lapak` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `produk`
--
ALTER TABLE `produk`
  ADD CONSTRAINT `produk_ibfk_1` FOREIGN KEY (`lapak_id`) REFERENCES `lapak` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `ramadhan_absensi`
--
ALTER TABLE `ramadhan_absensi`
  ADD CONSTRAINT `fk_ramadhan_absensi_pendaftar` FOREIGN KEY (`pendaftar_id`) REFERENCES `ramadhan_pendaftar` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `testimoni`
--
ALTER TABLE `testimoni`
  ADD CONSTRAINT `testimoni_ibfk_1` FOREIGN KEY (`lapak_id`) REFERENCES `lapak` (`id`) ON DELETE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
