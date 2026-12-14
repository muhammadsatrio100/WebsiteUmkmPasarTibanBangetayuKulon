window.AdminKaos = (function () {
    const UKURAN_LIST = ['S', 'M', 'L', 'XL', 'XXL', 'XXXL', 'XXXXL'];
    const DEFAULT_DESAIN = 'https://placehold.co/320x200/eff6ff/2563eb?text=Preview+Desain';
    const DEFAULT_WA_PANITIA = '082141730797';

    let pesananCache = [];
    let cicilanCache = [];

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

    function renderBadgeBayar(statusBayar) {
        if (statusBayar === 'Lunas') {
            return '<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:0.75rem;font-weight:700;background:#dcfce7;color:#15803d;">Lunas</span>';
        }
        if (statusBayar === 'Sedang Mengangsur Pembayaran') {
            return '<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:0.75rem;font-weight:700;background:#fef3c7;color:#b45309;">Sedang Mengangsur Pembayaran</span>';
        }
        return '<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:0.75rem;font-weight:700;background:#ffe4e6;color:#be123c;">Belum Dibayar</span>';
    }

    function renderSizeInputs(sizeChart = {}) {
        const tbody = document.getElementById('tbodyAdminSizeChart');
        if (!tbody) return;

        tbody.innerHTML = UKURAN_LIST.map(u => {
            const p = sizeChart[u]?.p ?? '';
            const l = sizeChart[u]?.l ?? '';
            return `
                <tr>
                    <td><strong>${u}</strong></td>
                    <td><input type="number" class="input-control" data-size-p="${u}" value="${p}" min="1" required></td>
                    <td><input type="number" class="input-control" data-size-l="${u}" value="${l}" min="1" required></td>
                </tr>
            `;
        }).join('');
    }

    async function loadConfig() {
        try {
            const cfg = await PasarAPI.getKaosConfig();
            const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };

            setVal('adminKaosHarga', cfg.harga_satuan || 75000);
            setVal('adminKaosBank', cfg.bank_nama || '');
            setVal('adminKaosRekening', cfg.no_rekening || '');
            setVal('adminKaosAtasNama', cfg.atas_nama || '');
            setVal('adminKaosWaPanitia', cfg.wa_panitia || DEFAULT_WA_PANITIA);
            setVal('adminKaosMinKuota', cfg.min_kuota || 12);

            const kuotaEl = document.getElementById('adminKaosKuotaInfo');
            if (kuotaEl) {
                const minK = Number(cfg.min_kuota || 12);
                const terkumpul = Number(cfg.total_terkumpul || 0);
                kuotaEl.textContent = terkumpul >= minK
                    ? `Terkumpul: ${terkumpul} / ${minK} pcs • Siap Diproses`
                    : `Terkumpul: ${terkumpul} / ${minK} pcs • Belum Mencapai Minimal`;
            }

            const imgEl = document.getElementById('adminKaosPreview');
            if (imgEl) {
                imgEl.src = cfg.gambar_desain || DEFAULT_DESAIN;
                imgEl.onerror = () => { imgEl.src = DEFAULT_DESAIN; };
            }
            renderSizeInputs(cfg.size_chart || {});
        } catch (err) {
            notify('error', 'Gagal memuat pengaturan kaos: ' + err.message);
        }
    }

    function updateCicilanPesananOptions() {
        const select = document.getElementById('cicilanKaosPesananId');
        if (!select) return;

        const prevVal = select.value;
        const aktif = pesananCache.filter(p => p.status !== 'Dibatalkan');

        if (!aktif.length) {
            select.innerHTML = '<option value="">Belum ada pesanan kaos</option>';
            return;
        }

        select.innerHTML = aktif.map(p => {
            const sisa = Number(p.sisa_tagihan ?? p.total_harga ?? 0);
            const labelSisa = sisa > 0 ? `Sisa: ${PasarAPI.formatRupiah(sisa)}` : 'Lunas';
            return `<option value="${p.id}">${p.nomor_lapak} - ${p.nama_pedagang} (${p.ukuran} x${p.jumlah} • ${labelSisa})</option>`;
        }).join('');

        if (prevVal && aktif.some(p => String(p.id) === String(prevVal))) {
            select.value = prevVal;
        }
    }

    function renderRiwayatCicilan() {
        const tbody = document.getElementById('tbodyRiwayatCicilanKaos');
        if (!tbody) return;

        tbody.innerHTML = cicilanCache.length ? cicilanCache.map(c => `
            <tr>
                <td>${c.tanggal}</td>
                <td><strong>${c.nomor_lapak || '-'}</strong></td>
                <td>${c.nama_pedagang || '-'}</td>
                <td>${c.ukuran} &bull; ${c.lengan || ''} (${c.jumlah} pcs)</td>
                <td><strong style="color:#16a34a;">${PasarAPI.formatRupiah(c.nominal || 0)}</strong></td>
                <td>${c.keterangan || '-'}</td>
                <td>
                    <button type="button" class="btn btn-danger btn-sm" onclick="AdminKaos.hapusCicilan(${c.id})">Hapus</button>
                </td>
            </tr>
        `).join('') : '<tr><td colspan="7" style="text-align:center;color:#64748b">Belum ada riwayat pembayaran cicilan kaos.</td></tr>';
    }

    async function renderPesanan() {
        const tbody = document.getElementById('tbodyAdminPesananKaos');
        if (!tbody) return;

        try {
            const [list, cicilanList] = await Promise.all([
                PasarAPI.getKaosPesanan(),
                PasarAPI.getKaosCicilan().catch(() => [])
            ]);

            pesananCache = Array.isArray(list) ? list : [];
            cicilanCache = Array.isArray(cicilanList) ? cicilanList : [];

            updateCicilanPesananOptions();
            renderRiwayatCicilan();

            tbody.innerHTML = pesananCache.length ? pesananCache.map(p => {
                const totalHarga = Number(p.total_harga || 0);
                const dibayar = Number(p.total_cicilan || 0);
                const sisa = Number(p.sisa_tagihan ?? Math.max(0, totalHarga - dibayar));
                const isLunas = sisa === 0 && totalHarga > 0;
                const statusBayar = p.status_bayar || (isLunas ? 'Lunas' : (dibayar > 0 ? 'Sedang Mengangsur Pembayaran' : 'Belum Dibayar'));

                return `
                    <tr>
                        <td>${(p.created_at || '').slice(0, 10)}</td>
                        <td><strong>${p.nomor_lapak}</strong></td>
                        <td>${p.nama_pedagang}<br><small style="color:#64748b">${p.no_hp || '-'}</small></td>
                        <td>
                            <strong>${p.ukuran}</strong> &bull; ${p.lengan}
                            ${Number(p.is_jumbo) ? '<br><span style="color:#d97706;font-size:0.78rem;font-weight:600;">Jumbo (konfirmasi biaya)</span>' : ''}
                        </td>
                        <td>${p.jumlah} pcs</td>
                        <td>
                            <strong>${PasarAPI.formatRupiah(totalHarga)}</strong>
                            <div style="font-size:0.78rem;margin-top:4px;line-height:1.45;">
                                ${renderBadgeBayar(statusBayar)}<br>
                                <span style="color:#16a34a;">Bayar: ${PasarAPI.formatRupiah(dibayar)}</span>
                                ${!isLunas ? `<br><span style="color:#be123c;font-weight:700;">Sisa: ${PasarAPI.formatRupiah(sisa)}</span>` : ''}
                            </div>
                        </td>
                        <td>
                            ${p.bukti_bayar
                        ? `<a href="${p.bukti_bayar}" target="_blank" rel="noopener" title="Klik untuk perbesar bukti">
                                       <img src="${p.bukti_bayar}" alt="Bukti bayar" style="width:52px;height:52px;object-fit:cover;border-radius:8px;border:1px solid #cbd5e1;">
                                   </a>`
                        : '<span style="color:#94a3b8;font-size:0.82rem;">Belum ada</span>'}
                        </td>
                        <td>
                            <select class="input-control" style="min-width:120px;padding:6px 8px;"
                                onchange="AdminKaos.ubahStatus(${p.id}, this.value)">
                                ${['Menunggu', 'Diproses', 'Selesai', 'Dibatalkan'].map(s =>
                            `<option value="${s}" ${p.status === s ? 'selected' : ''}>${s}</option>`
                        ).join('')}
                            </select>
                        </td>
                        <td>
                            <div style="display:flex;flex-direction:column;gap:6px;">
                                ${!isLunas && p.status !== 'Dibatalkan'
                        ? `<button type="button" class="btn btn-primary btn-sm" onclick="AdminKaos.verifikasiLunas(${p.id})">Verifikasi Lunas</button>`
                        : ''}
                                <button type="button" class="btn btn-danger btn-sm" onclick="AdminKaos.hapus(${p.id})">Hapus</button>
                            </div>
                        </td>
                    </tr>
                `;
            }).join('') : '<tr><td colspan="9" style="text-align:center;color:#64748b">Belum ada pesanan kaos dari pelapak.</td></tr>';
        } catch (err) {
            notify('error', 'Gagal memuat pesanan kaos: ' + err.message);
        }
    }

    async function verifikasiLunas(id) {
        const p = pesananCache.find(item => Number(item.id) === Number(id));
        const sisa = p ? Number(p.sisa_tagihan || 0) : 0;
        const yakin = await askConfirm({
            title: 'Verifikasi Pembayaran Lunas?',
            message: `Pastikan bukti transfer sudah sesuai. Sistem akan mencatat pelunasan sebesar ${PasarAPI.formatRupiah(sisa)} dan mengubah status menjadi Lunas.`,
            confirmText: 'Ya, Tandai Lunas',
            cancelText: 'Batal'
        });
        if (!yakin) return;

        try {
            await PasarAPI.verifikasiLunasKaos(id);
            notify('success', 'Pembayaran berhasil diverifikasi Lunas!');
            await renderPesanan();
        } catch (err) {
            notify('error', 'Gagal verifikasi lunas: ' + err.message);
        }
    }

    async function simpanCicilan(e) {
        e.preventDefault();
        const pesananId = Number(document.getElementById('cicilanKaosPesananId')?.value || 0);
        const tanggal = document.getElementById('cicilanKaosTanggal')?.value || '';
        const nominal = Number(document.getElementById('cicilanKaosNominal')?.value || 0);
        const keterangan = document.getElementById('cicilanKaosKeterangan')?.value?.trim() || '';

        if (!pesananId || !tanggal || nominal <= 0) {
            return notify('warning', 'Pilih pesanan, tanggal, dan nominal cicilan terlebih dahulu.');
        }

        const btn = e.target.querySelector('button[type="submit"]');
        if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }

        try {
            await PasarAPI.createKaosCicilan({ pesanan_id: pesananId, tanggal, nominal, keterangan });
            notify('success', 'Pembayaran cicilan kaos berhasil dicatat!');
            const nomInput = document.getElementById('cicilanKaosNominal');
            const ketInput = document.getElementById('cicilanKaosKeterangan');
            if (nomInput) nomInput.value = '';
            if (ketInput) ketInput.value = '';
            await renderPesanan();
        } catch (err) {
            notify('error', 'Gagal mencatat cicilan kaos: ' + err.message);
        } finally {
            if (btn) { btn.disabled = false; btn.textContent = 'Catat Cicilan'; }
        }
    }

    async function hapusCicilan(id) {
        const yakin = await askConfirm({
            title: 'Hapus Riwayat Cicilan Kaos?',
            message: 'Yakin ingin menghapus data cicilan kaos ini?',
            confirmText: 'Ya, Hapus',
            cancelText: 'Batal',
            danger: true
        });
        if (!yakin) return;

        try {
            await PasarAPI.deleteKaosCicilan(id);
            notify('success', 'Riwayat cicilan kaos berhasil dihapus.');
            await renderPesanan();
        } catch (err) {
            notify('error', 'Gagal menghapus cicilan kaos: ' + err.message);
        }
    }

    async function ubahStatus(id, status) {
        try {
            await PasarAPI.updateKaosStatus(id, status);
            notify('success', `Status pesanan diubah menjadi "${status}".`);
            loadConfig();
            renderPesanan();
        } catch (err) {
            notify('error', err.message);
            renderPesanan();
        }
    }

    async function hapus(id) {
        const yakin = await askConfirm({
            title: 'Hapus Pesanan Kaos?',
            message: 'Data pesanan ini beserta riwayat cicilannya akan dihapus permanen.',
            confirmText: 'Ya, Hapus',
            cancelText: 'Batal',
            danger: true
        });
        if (!yakin) return;

        try {
            await PasarAPI.deleteKaosPesanan(id);
            notify('success', 'Pesanan kaos berhasil dihapus.');
            loadConfig();
            renderPesanan();
        } catch (err) {
            notify('error', err.message);
        }
    }

    function init() {
        const form = document.getElementById('formKaosConfig');
        if (!form) return;

        const formCicilan = document.getElementById('formCicilanKaos');
        if (formCicilan) {
            formCicilan.addEventListener('submit', simpanCicilan);
        }

        const tglCicilan = document.getElementById('cicilanKaosTanggal');
        if (tglCicilan && !tglCicilan.value) {
            tglCicilan.value = new Date().toISOString().split('T')[0];
        }

        const fileInput = document.getElementById('adminKaosGambar');
        const imgEl = document.getElementById('adminKaosPreview');
        if (fileInput && imgEl) {
            fileInput.addEventListener('change', () => {
                const file = fileInput.files && fileInput.files[0];
                if (file) imgEl.src = URL.createObjectURL(file);
            });
        }

        form.addEventListener('submit', async (e) => {
            e.preventDefault();

            const sizeChart = {};
            UKURAN_LIST.forEach(u => {
                sizeChart[u] = {
                    p: Number(form.querySelector(`[data-size-p="${u}"]`)?.value || 0),
                    l: Number(form.querySelector(`[data-size-l="${u}"]`)?.value || 0)
                };
            });

            const fd = new FormData();
            fd.append('harga_satuan', document.getElementById('adminKaosHarga').value);
            fd.append('bank_nama', document.getElementById('adminKaosBank')?.value.trim() || '');
            fd.append('no_rekening', document.getElementById('adminKaosRekening')?.value.trim() || '');
            fd.append('atas_nama', document.getElementById('adminKaosAtasNama')?.value.trim() || '');
            fd.append('wa_panitia', document.getElementById('adminKaosWaPanitia')?.value.trim() || DEFAULT_WA_PANITIA);
            fd.append('min_kuota', document.getElementById('adminKaosMinKuota')?.value || 12);
            fd.append('size_chart', JSON.stringify(sizeChart));
            if (fileInput && fileInput.files && fileInput.files[0]) {
                fd.append('gambar_desain', fileInput.files[0]);
            }

            const btn = form.querySelector('button[type="submit"]');
            if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }

            try {
                await PasarAPI.saveKaosConfig(fd);
                notify('success', 'Pengaturan kaos, rekening & WA panitia berhasil disimpan!');
                if (fileInput) fileInput.value = '';
                loadConfig();
            } catch (err) {
                notify('error', 'Gagal menyimpan pengaturan: ' + err.message);
            } finally {
                if (btn) { btn.disabled = false; btn.textContent = 'Simpan Pengaturan Kaos'; }
            }
        });

        loadConfig();
        renderPesanan();
    }

    return { init, ubahStatus, hapus, hapusCicilan, verifikasiLunas };
})();