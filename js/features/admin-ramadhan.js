window.AdminRamadhan = (function () {
    let pendaftarList = [];
    let tarifRetribusi = 5000;

    function notify(type, message) {
        if (window.PasarToast && typeof PasarToast[type] === 'function') {
            PasarToast[type](message);
        } else {
            alert(message);
        }
    }

    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function getTodayIso() {
        const now = new Date();
        const tzOffset = now.getTimezoneOffset() * 60000;
        return new Date(now.getTime() - tzOffset).toISOString().split('T')[0];
    }

    function formatRupiah(num) {
        if (window.PasarAPI && typeof PasarAPI.formatRupiah === 'function') {
            return PasarAPI.formatRupiah(num);
        }
        return 'Rp ' + Number(num || 0).toLocaleString('id-ID');
    }

    async function loadConfig() {
        const toggle = document.getElementById('rmToggleAktif');
        const judulInput = document.getElementById('rmJudulInput');
        const tarifInput = document.getElementById('rmTarifInput');

        try {
            const cfg = await PasarAPI.getRamadhanConfig();
            if (toggle) toggle.checked = Boolean(cfg && cfg.is_open);
            if (judulInput && cfg && cfg.judul) judulInput.value = cfg.judul;
            tarifRetribusi = Number(cfg?.tarif_retribusi ?? 5000);
            if (tarifInput) tarifInput.value = tarifRetribusi;
        } catch (err) {
            notify('error', 'Gagal memuat pengaturan Ramadhan: ' + err.message);
        }
    }

    async function saveConfig() {
        const toggle = document.getElementById('rmToggleAktif');
        const judulInput = document.getElementById('rmJudulInput');
        const tarifInput = document.getElementById('rmTarifInput');
        if (!toggle) return;

        const tarifVal = Math.max(0, Number(tarifInput?.value ?? 5000));
        try {
            await PasarAPI.saveRamadhanConfig({
                is_open: toggle.checked,
                judul: (judulInput?.value || 'Lapak Ramadhan').trim(),
                tarif_retribusi: tarifVal
            });
            tarifRetribusi = tarifVal;
            notify('success', `Pengaturan disimpan (Retribusi: ${formatRupiah(tarifRetribusi)}/hari).`);
        } catch (err) {
            notify('error', 'Gagal menyimpan pengaturan Ramadhan: ' + err.message);
        }
    }

    function getPelapakSiapAbsen() {
        return pendaftarList.filter(p =>
            p.status_validasi === 'Disetujui' && String(p.nomor_lapak || '').trim() !== ''
        );
    }

    async function loadAbsensiForDate() {
        const tanggal = document.getElementById('rmTanggalAbsensi')?.value || getTodayIso();
        const tbody = document.getElementById('tbodyRmAbsensi');
        if (!tbody) return;

        const siapAbsen = getPelapakSiapAbsen();
        if (!siapAbsen.length) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#64748b;">Belum ada pelapak Ramadhan yang divalidasi dan mendapat nomor lapak.</td></tr>';
            return;
        }

        let existingMap = new Map();
        try {
            const rows = await PasarAPI.getRamadhanAbsensi({ tanggal });
            if (Array.isArray(rows)) {
                rows.forEach(r => existingMap.set(Number(r.pendaftar_id), r.status));
            }
        } catch (err) {
            notify('error', 'Gagal memuat absensi Ramadhan: ' + err.message);
        }

        tbody.innerHTML = siapAbsen.map(p => {
            const currentStatus = existingMap.get(Number(p.id)) || 'Berangkat';
            const isHangus = p.status_lapak === 'Hangus';
            const badge = isHangus
                ? '<span class="badge badge-danger">Hangus (3x)</span>'
                : '<span class="badge badge-aktif">Aktif</span>';

            return `
                <tr>
                    <td><strong>${escapeHtml(p.nomor_lapak)}</strong></td>
                    <td><strong>${escapeHtml(p.nama_lengkap)}</strong></td>
                    <td>${escapeHtml(p.jenis_jualan)}</td>
                    <td>${badge}</td>
                    <td>
                        <select class="input-control rm-status-select" data-pendaftar-id="${p.id}" style="width:auto;min-width:140px;">
                            <option value="Berangkat" ${currentStatus === 'Berangkat' ? 'selected' : ''}>Berangkat</option>
                            <option value="Izin" ${currentStatus === 'Izin' ? 'selected' : ''}>Izin</option>
                            <option value="Kosong" ${currentStatus === 'Kosong' ? 'selected' : ''}>Kosong</option>
                        </select>
                    </td>
                </tr>
            `;
        }).join('');
    }

    function renderPendaftarTable() {
        const tbody = document.getElementById('tbodyRmPendaftar');
        if (!tbody) return;

        tbody.innerHTML = pendaftarList.length
            ? pendaftarList.map(p => {
                const valStatus = p.status_validasi || 'Menunggu';
                const lapakStatus = p.status_lapak || 'Menunggu Validasi';
                let badgeHtml = '<span class="badge" style="background:#fef3c7;color:#92400e;">Menunggu Validasi</span>';
                if (valStatus === 'Ditolak' || lapakStatus === 'Ditolak') {
                    badgeHtml = '<span class="badge badge-danger">Ditolak</span>';
                } else if (lapakStatus === 'Hangus') {
                    badgeHtml = '<span class="badge badge-danger">Hangus (3x)</span>';
                } else if (valStatus === 'Disetujui') {
                    badgeHtml = '<span class="badge badge-aktif">Disetujui (Aktif)</span>';
                }

                return `
                    <tr>
                        <td><strong>${escapeHtml(p.nama_lengkap)}</strong></td>
                        <td>${escapeHtml(p.jenis_jualan)}</td>
                        <td>
                            <div>${escapeHtml(p.no_hp)}</div>
                            <small style="color:#64748b;">${escapeHtml(p.alamat)}</small>
                        </td>
                        <td>
                            <input type="text" id="rmNoLapak_${p.id}" class="input-control"
                                value="${escapeHtml(p.nomor_lapak || '')}"
                                placeholder="Mis. R-01" style="width:110px;">
                        </td>
                        <td>${badgeHtml}</td>
                        <td style="display:flex;gap:6px;flex-wrap:wrap;">
                            <button type="button" class="btn btn-primary btn-sm" onclick="AdminRamadhan.validasi(${p.id}, 'Disetujui')">Setujui &amp; Set Lapak</button>
                            <button type="button" class="btn btn-outline btn-sm" onclick="AdminRamadhan.validasi(${p.id}, 'Ditolak')">Tolak</button>
                            <button type="button" class="btn btn-danger btn-sm" onclick="AdminRamadhan.hapus(${p.id})">Hapus</button>
                        </td>
                    </tr>
                `;
            }).join('')
            : '<tr><td colspan="6" style="text-align:center;color:#64748b;">Belum ada pendaftar Lapak Ramadhan.</td></tr>';
    }

    async function loadAll() {
        await loadConfig();
        try {
            const list = await PasarAPI.getRamadhanPendaftar();
            pendaftarList = Array.isArray(list) ? list : [];
            renderPendaftarTable();
            await loadAbsensiForDate();
        } catch (err) {
            notify('error', 'Gagal memuat data pelapak Ramadhan: ' + err.message);
        }
    }

    async function validasi(id, statusValidasi) {
        const inputLapak = document.getElementById(`rmNoLapak_${id}`);
        const nomorLapak = (inputLapak?.value || '').trim();

        if (statusValidasi === 'Disetujui' && !nomorLapak) {
            notify('error', 'Isi nomor lapak terlebih dahulu sebelum menyetujui pelapak.');
            inputLapak?.focus();
            return;
        }

        try {
            await PasarAPI.validasiRamadhan({
                id: Number(id),
                nomor_lapak: nomorLapak,
                status_validasi: statusValidasi
            });
            notify('success', statusValidasi === 'Disetujui'
                ? `Pelapak disetujui dengan Nomor Lapak ${nomorLapak}.`
                : 'Status pendaftar diperbarui.');
            await loadAll();
        } catch (err) {
            notify('error', 'Gagal memvalidasi pelapak: ' + err.message);
        }
    }

    async function simpanAbsensi() {
        const tanggal = document.getElementById('rmTanggalAbsensi')?.value;
        if (!tanggal) {
            notify('error', 'Pilih tanggal absensi terlebih dahulu.');
            return;
        }

        const items = Array.from(document.querySelectorAll('.rm-status-select')).map(sel => ({
            pendaftar_id: Number(sel.dataset.pendaftarId),
            status: sel.value
        }));

        if (!items.length) {
            notify('error', 'Tidak ada pelapak yang siap diabsen.');
            return;
        }

        try {
            await PasarAPI.saveRamadhanAbsensi(tanggal, items);
            notify('success', 'Absensi kehadiran Ramadhan berhasil disimpan.');
            await loadAll();
        } catch (err) {
            notify('error', 'Gagal menyimpan absensi Ramadhan: ' + err.message);
        }
    }

    async function hapus(id) {
        if (!confirm('Hapus data pelapak Ramadhan ini?')) return;
        try {
            await PasarAPI.deleteRamadhanPendaftar(id);
            notify('success', 'Data pelapak Ramadhan dihapus.');
            await loadAll();
        } catch (err) {
            notify('error', 'Gagal menghapus data: ' + err.message);
        }
    }

    function init() {
        const tglInput = document.getElementById('rmTanggalAbsensi');
        if (tglInput && !tglInput.value) {
            tglInput.value = getTodayIso();
        }

        document.getElementById('btnSimpanRmConfig')?.addEventListener('click', saveConfig);
        document.getElementById('rmTanggalAbsensi')?.addEventListener('change', loadAbsensiForDate);
        document.getElementById('btnRmBerangkatSemua')?.addEventListener('click', () => {
            document.querySelectorAll('.rm-status-select').forEach(sel => {
                sel.value = 'Berangkat';
            });
        });
        document.getElementById('btnSimpanRmAbsensi')?.addEventListener('click', simpanAbsensi);

        loadAll();
    }

    return { init, validasi, hapus };
})();