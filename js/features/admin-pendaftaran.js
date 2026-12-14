window.AdminPendaftaran = (function () {
    let statusListCache = [];
    let riwayatCache = [];
    let biayaDefault = 30000;

    function notify(type, message) {
        if (window.PasarToast && typeof PasarToast[type] === 'function') {
            PasarToast[type](message);
        } else {
            alert(message);
        }
    }

    async function askConfirm(options) {
        if (window.PasarConfirm && typeof PasarConfirm.open === 'function') {
            return await PasarConfirm.open(options);
        }
        return confirm(options.message || 'Apakah Anda yakin?');
    }

    function renderBadgeMember(statusMember) {
        if (statusMember === 'Member Aktif') {
            return '<span style="display:inline-block;padding:3px 10px;border-radius:999px;font-size:0.76rem;font-weight:700;background:#dcfce7;color:#15803d;">Member Aktif</span>';
        }
        if (statusMember === 'Menunggu Aktivasi') {
            return '<span style="display:inline-block;padding:3px 10px;border-radius:999px;font-size:0.76rem;font-weight:700;background:#fef3c7;color:#b45309;">Menunggu Aktivasi</span>';
        }
        return '<span style="display:inline-block;padding:3px 10px;border-radius:999px;font-size:0.76rem;font-weight:700;background:#ffe4e6;color:#be123c;">Belum Member</span>';
    }

    function renderBadgeStatusBayar(status) {
        if (status === 'Lunas') {
            return '<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:0.75rem;font-weight:700;background:#dcfce7;color:#15803d;">Lunas</span>';
        }
        if (status === 'Ditolak') {
            return '<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:0.75rem;font-weight:700;background:#ffe4e6;color:#be123c;">Ditolak</span>';
        }
        return '<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:0.75rem;font-weight:700;background:#fef3c7;color:#b45309;">Menunggu Verifikasi</span>';
    }

    async function loadConfig() {
        try {
            const cfg = await PasarAPI.getPendaftaranConfig();
            biayaDefault = Number(cfg.biaya_pendaftaran ?? 30000);

            document.querySelectorAll('.text-biaya-pendaftaran').forEach(el => {
                el.textContent = PasarAPI.formatRupiah(biayaDefault);
            });

            const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
            setVal('adminDaftarBiaya', biayaDefault);
            setVal('adminDaftarBank', cfg.bank_nama || '');
            setVal('adminDaftarRekening', cfg.no_rekening || '');
            setVal('adminDaftarAtasNama', cfg.atas_nama || '');

            const nomTunai = document.getElementById('daftarTunaiNominal');
            if (nomTunai) {
                nomTunai.value = biayaDefault;
            }
        } catch (err) {
            notify('error', 'Gagal memuat pengaturan pendaftaran: ' + err.message);
        }
    }

    function updateLapakOptions() {
        const select = document.getElementById('daftarTunaiLapakId');
        if (!select) return;

        if (!statusListCache.length) {
            select.innerHTML = '<option value="">Belum ada data lapak</option>';
            return;
        }

        select.innerHTML = statusListCache.map(l =>
            `<option value="${l.lapak_id}">${l.nomor_lapak} - ${l.nama_pedagang} (${l.status_member})</option>`
        ).join('');
    }

    function renderStatusMember() {
        const tbody = document.getElementById('tbodyStatusPendaftaran');
        if (!tbody) return;

        tbody.innerHTML = statusListCache.length ? statusListCache.map(l => `
            <tr>
                <td><strong>${l.nomor_lapak}</strong></td>
                <td>${l.nama_pedagang}<br><small style="color:#64748b">${l.no_hp || '-'}</small></td>
                <td>${l.jenis_jualan || '-'}</td>
                <td>${l.status_pendaftaran}</td>
                <td>${renderBadgeMember(l.status_member)}</td>
            </tr>
        `).join('') : '<tr><td colspan="5" style="text-align:center;color:#64748b;">Belum ada data pelapak.</td></tr>';
    }

    function renderRiwayatPembayaran() {
        const tbody = document.getElementById('tbodyRiwayatPendaftaranAdmin');
        if (!tbody) return;

        tbody.innerHTML = riwayatCache.length ? riwayatCache.map(r => `
            <tr>
                <td>${r.tanggal}</td>
                <td><strong>${r.nomor_lapak}</strong></td>
                <td>${r.nama_pedagang}</td>
                <td>${r.metode}</td>
                <td><strong>${PasarAPI.formatRupiah(r.nominal)}</strong></td>
                <td>
                    ${r.bukti_transfer
                ? `<a href="${r.bukti_transfer}" target="_blank" rel="noopener" title="Klik untuk perbesar bukti">
                               <img src="${r.bukti_transfer}" alt="Bukti transfer" style="width:52px;height:52px;object-fit:cover;border-radius:8px;border:1px solid #cbd5e1;">
                           </a>`
                : '<span style="color:#94a3b8;font-size:0.82rem;">Tunai / Tidak ada</span>'}
                </td>
                <td>${renderBadgeStatusBayar(r.status)}<br><small style="color:#64748b;">${r.keterangan || '-'}</small></td>
                <td>
                    <div style="display:flex;flex-direction:column;gap:6px;">
                        ${r.status !== 'Lunas'
                ? `<button type="button" class="btn btn-primary btn-sm" onclick="AdminPendaftaran.verifikasi(${r.id}, 'Lunas')">Verifikasi Lunas</button>`
                : ''}
                        ${r.status === 'Menunggu Verifikasi'
                ? `<button type="button" class="btn btn-outline btn-sm" onclick="AdminPendaftaran.verifikasi(${r.id}, 'Ditolak')">Tolak</button>`
                : ''}
                        <button type="button" class="btn btn-danger btn-sm" onclick="AdminPendaftaran.hapus(${r.id})">Hapus</button>
                    </div>
                </td>
            </tr>
        `).join('') : '<tr><td colspan="8" style="text-align:center;color:#64748b;">Belum ada riwayat pembayaran pendaftaran.</td></tr>';
    }

    async function loadAllData() {
        try {
            const [statusList, riwayatList] = await Promise.all([
                PasarAPI.getPendaftaranStatus(),
                PasarAPI.getPendaftaranRiwayat()
            ]);

            statusListCache = Array.isArray(statusList) ? statusList : [];
            riwayatCache = Array.isArray(riwayatList) ? riwayatList : [];

            updateLapakOptions();
            renderStatusMember();
            renderRiwayatPembayaran();
        } catch (err) {
            notify('error', 'Gagal memuat data pendaftaran: ' + err.message);
        }
    }

    async function verifikasi(id, status) {
        const isLunas = status === 'Lunas';
        const alasanTolak = `Ditolak: Nominal tidak sesuai biaya pendaftaran (${PasarAPI.formatRupiah(biayaDefault)}).`;

        const yakin = await askConfirm({
            title: isLunas ? 'Verifikasi Pembayaran Lunas?' : 'Tolak Pembayaran (Nominal Tidak Sesuai)?',
            message: isLunas
                ? `Pastikan nominal bukti transfer sesuai (${PasarAPI.formatRupiah(biayaDefault)}). Status pelapak akan otomatis menjadi Member Aktif.`
                : `Pembayaran akan ditolak dengan keterangan: "${alasanTolak}" agar pelapak dapat mengupload ulang bukti transfer yang sesuai.`,
            confirmText: isLunas ? 'Ya, Verifikasi Lunas' : 'Ya, Tolak',
            cancelText: 'Batal',
            danger: !isLunas
        });
        if (!yakin) return;

        try {
            await PasarAPI.verifikasiPendaftaran(id, status, isLunas ? null : alasanTolak);
            notify('success', isLunas
                ? 'Pembayaran diverifikasi Lunas! Status pelapak kini Member Aktif.'
                : 'Pembayaran ditolak karena nominal tidak sesuai.');
            await loadAllData();
        } catch (err) {
            notify('error', 'Gagal memperbarui status: ' + err.message);
        }
    }

    async function hapus(id) {
        const yakin = await askConfirm({
            title: 'Hapus Riwayat Pembayaran?',
            message: 'Data pembayaran pendaftaran ini akan dihapus permanen.',
            confirmText: 'Ya, Hapus',
            cancelText: 'Batal',
            danger: true
        });
        if (!yakin) return;

        try {
            await PasarAPI.deletePendaftaran(id);
            notify('success', 'Riwayat pembayaran berhasil dihapus.');
            await loadAllData();
        } catch (err) {
            notify('error', 'Gagal menghapus data: ' + err.message);
        }
    }

    function init() {
        const formConfig = document.getElementById('formPendaftaranConfig');
        if (formConfig) {
            formConfig.addEventListener('submit', async (e) => {
                e.preventDefault();
                const btn = formConfig.querySelector('button[type="submit"]');
                if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }

                try {
                    await PasarAPI.savePendaftaranConfig({
                        biaya_pendaftaran: Number(document.getElementById('adminDaftarBiaya')?.value ?? 0),
                        bank_nama: document.getElementById('adminDaftarBank')?.value.trim() || '',
                        no_rekening: document.getElementById('adminDaftarRekening')?.value.trim() || '',
                        atas_nama: document.getElementById('adminDaftarAtasNama')?.value.trim() || ''
                    });
                    notify('success', 'Pengaturan biaya pendaftaran & rekening berhasil disimpan!');
                    await loadConfig();
                    await loadAllData();
                } catch (err) {
                    notify('error', 'Gagal menyimpan pengaturan: ' + err.message);
                } finally {
                    if (btn) { btn.disabled = false; btn.textContent = 'Simpan Pengaturan'; }
                }
            });
        }

        const formTunai = document.getElementById('formPendaftaranTunai');
        if (formTunai) {
            const tglInput = document.getElementById('daftarTunaiTanggal');
            if (tglInput && !tglInput.value) {
                tglInput.value = new Date().toISOString().split('T')[0];
            }

            formTunai.addEventListener('submit', async (e) => {
                e.preventDefault();
                const lapakId = Number(document.getElementById('daftarTunaiLapakId')?.value || 0);
                const tanggal = document.getElementById('daftarTunaiTanggal')?.value || '';
                const nominal = Number(document.getElementById('daftarTunaiNominal')?.value ?? 0);
                const keterangan = document.getElementById('daftarTunaiKeterangan')?.value.trim() || 'Pembayaran Tunai ke Panitia';

                if (!lapakId || !tanggal || nominal < 0) {
                    return notify('warning', 'Pilih pelapak, tanggal, dan nominal terlebih dahulu.');
                }

                const btn = formTunai.querySelector('button[type="submit"]');
                if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }

                try {
                    await PasarAPI.bayarPendaftaranTunai({ lapak_id: lapakId, tanggal, nominal, keterangan });
                    notify('success', 'Pembayaran tunai pendaftaran berhasil dicatat (Lunas)!');
                    const ketEl = document.getElementById('daftarTunaiKeterangan');
                    if (ketEl) ketEl.value = '';
                    await loadAllData();
                } catch (err) {
                    notify('error', 'Gagal mencatat pembayaran: ' + err.message);
                } finally {
                    if (btn) { btn.disabled = false; btn.textContent = 'Catat Bayar Tunai'; }
                }
            });
        }

        loadConfig();
        loadAllData();
    }

    return { init, verifikasi, hapus };
})();