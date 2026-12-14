window.PedagangPendaftaran = (function () {
    let currentLapakId = null;
    let currentNoRek = '';

    function notify(type, message) {
        if (window.PasarToast && typeof PasarToast[type] === 'function') {
            PasarToast[type](message);
        } else {
            alert(message);
        }
    }

    function renderBadgeStatus(status) {
        if (status === 'Lunas') {
            return '<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:0.75rem;font-weight:700;background:#dcfce7;color:#15803d;">Lunas</span>';
        }
        if (status === 'Ditolak') {
            return '<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:0.75rem;font-weight:700;background:#ffe4e6;color:#be123c;">Ditolak</span>';
        }
        return '<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:0.75rem;font-weight:700;background:#fef3c7;color:#b45309;">Menunggu Verifikasi</span>';
    }

    function resetPreview() {
        const input = document.getElementById('daftarBuktiTransfer');
        const wrap = document.getElementById('previewBuktiDaftarWrap');
        const img = document.getElementById('previewBuktiDaftarImg');
        if (input) input.value = '';
        if (img) img.src = '';
        if (wrap) wrap.classList.add('hidden');
    }

    async function loadData() {
        try {
            const [cfg, info] = await Promise.all([
                PasarAPI.getPendaftaranConfig(),
                PasarAPI.getPendaftaranStatus(currentLapakId)
            ]);

            const biaya = Number(cfg.biaya_pendaftaran ?? 30000);
            currentNoRek = cfg.no_rekening || '';

            document.querySelectorAll('.text-biaya-pendaftaran').forEach(el => {
                el.textContent = PasarAPI.formatRupiah(biaya);
            });

            // Update info biaya & rekening
            const biayaEl = document.getElementById('pedagangDaftarBiaya');
            const rekEl = document.getElementById('pedagangDaftarRekening');
            const anEl = document.getElementById('pedagangDaftarAtasNama');
            const btnSalin = document.getElementById('btnSalinRekDaftar');

            if (biayaEl) biayaEl.textContent = PasarAPI.formatRupiah(biaya);
            if (rekEl) {
                rekEl.textContent = currentNoRek
                    ? `${cfg.bank_nama || 'Bank'} • ${currentNoRek}`
                    : 'Belum diatur panitia';
            }
            if (anEl) anEl.textContent = cfg.atas_nama ? `a.n. ${cfg.atas_nama}` : '';
            if (btnSalin) btnSalin.classList.toggle('hidden', !currentNoRek);

            // Update status pendaftaran & status member
            const statusDaftar = info?.status_pendaftaran || 'Belum Bayar Pendaftaran';
            const statusMember = info?.status_member || 'Belum Member';
            const isMember = Number(info?.is_member) === 1;

            const statusDaftarEl = document.getElementById('pedagangStatusDaftarText');
            const statusMemberEl = document.getElementById('pedagangStatusMemberText');
            const bannerMember = document.getElementById('bannerStatusMember');

            if (statusDaftarEl) {
                statusDaftarEl.textContent = statusDaftar;
                statusDaftarEl.style.color = isMember ? '#15803d' : (statusDaftar.includes('Menunggu') ? '#b45309' : '#be123c');
            }
            if (statusMemberEl) {
                statusMemberEl.textContent = statusMember;
                statusMemberEl.style.color = isMember ? '#15803d' : (statusMember.includes('Menunggu') ? '#b45309' : '#be123c');
            }
            if (bannerMember) {
                bannerMember.innerHTML = isMember
                    ? '<span style="display:inline-block;padding:4px 12px;border-radius:999px;font-size:0.8rem;font-weight:700;background:#dcfce7;color:#15803d;">Status: Member Aktif</span>'
                    : `<span style="display:inline-block;padding:4px 12px;border-radius:999px;font-size:0.8rem;font-weight:700;background:#ffe4e6;color:#be123c;">Status: ${statusMember}</span>`;
            }

            // Render riwayat pembayaran pendaftaran
            const riwayat = Array.isArray(info?.riwayat) ? info.riwayat : [];
            const tbody = document.getElementById('tbodyRiwayatPendaftaranSaya');
            if (tbody) {
                tbody.innerHTML = riwayat.length ? riwayat.map(r => `
                    <tr>
                        <td>${r.tanggal}</td>
                        <td>${r.metode}</td>
                        <td><strong>${PasarAPI.formatRupiah(r.nominal)}</strong></td>
                        <td>
                            ${r.bukti_transfer
                        ? `<a href="${r.bukti_transfer}" target="_blank" rel="noopener" title="Klik untuk perbesar">
                                       <img src="${r.bukti_transfer}" alt="Bukti transfer" style="width:48px;height:48px;object-fit:cover;border-radius:8px;border:1px solid #cbd5e1;">
                                   </a>`
                        : '<span style="color:#94a3b8;font-size:0.82rem;">Tunai</span>'}
                        </td>
                        <td>${renderBadgeStatus(r.status)}</td>
                        <td>${r.keterangan || '-'}</td>
                    </tr>
                `).join('') : '<tr><td colspan="6" style="text-align:center;color:#64748b;">Belum ada riwayat pembayaran pendaftaran.</td></tr>';
            }
        } catch (err) {
            notify('error', 'Gagal memuat status pendaftaran: ' + err.message);
        }
    }

    function init(lapakId) {
        currentLapakId = lapakId;
        const form = document.getElementById('formUploadBuktiDaftar');

        document.getElementById('btnSalinRekDaftar')?.addEventListener('click', async () => {
            if (!currentNoRek) return;
            try {
                await navigator.clipboard.writeText(currentNoRek);
                notify('success', 'Nomor rekening berhasil disalin!');
            } catch {
                notify('info', 'No. Rekening: ' + currentNoRek);
            }
        });

        const fileInput = document.getElementById('daftarBuktiTransfer');
        const previewWrap = document.getElementById('previewBuktiDaftarWrap');
        const previewImg = document.getElementById('previewBuktiDaftarImg');
        if (fileInput && previewWrap && previewImg) {
            fileInput.addEventListener('change', () => {
                const file = fileInput.files && fileInput.files[0];
                if (!file) return resetPreview();
                if (file.size > 2 * 1024 * 1024) {
                    notify('warning', 'Ukuran file maksimal 2 MB.');
                    return resetPreview();
                }
                previewImg.src = URL.createObjectURL(file);
                previewWrap.classList.remove('hidden');
            });
        }
        document.getElementById('btnHapusBuktiDaftar')?.addEventListener('click', resetPreview);

        if (form) {
            form.addEventListener('submit', async (e) => {
                e.preventDefault();
                if (!fileInput || !fileInput.files || !fileInput.files[0]) {
                    return notify('warning', 'Silakan pilih file bukti transfer terlebih dahulu.');
                }

                const fd = new FormData();
                fd.append('lapak_id', currentLapakId);
                fd.append('keterangan', document.getElementById('daftarKeterangan')?.value.trim() || 'Transfer Biaya Pendaftaran');
                fd.append('bukti_transfer', fileInput.files[0]);

                const btn = form.querySelector('button[type="submit"]');
                if (btn) { btn.disabled = true; btn.textContent = 'Mengupload...'; }

                try {
                    await PasarAPI.uploadBuktiPendaftaran(fd);
                    notify('success', 'Bukti transfer berhasil diupload! Menunggu verifikasi Admin.');
                    form.reset();
                    resetPreview();
                    await loadData();
                } catch (err) {
                    notify('error', 'Gagal upload bukti transfer: ' + err.message);
                } finally {
                    if (btn) { btn.disabled = false; btn.textContent = 'Upload Bukti Transfer'; }
                }
            });
        }

        loadData();
    }

    return { init };
})();