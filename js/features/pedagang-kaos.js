window.PedagangKaos = (function () {
    const UKURAN_LIST = ['S', 'M', 'L', 'XL', 'XXL', 'XXXL', 'XXXXL'];
    const JUMBO_SET = new Set(['XXL', 'XXXL', 'XXXXL']);
    const DEFAULT_DESAIN = 'https://placehold.co/400x300/eff6ff/2563eb?text=Belum+Ada+Desain';
    const DEFAULT_WA_PANITIA = '082141730797';

    let currentLapakId = null;
    let hargaSatuan = 0;
    let currentNoRek = '';
    let currentWaPanitia = DEFAULT_WA_PANITIA;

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

    function formatWaNumber(no) {
        let clean = String(no || DEFAULT_WA_PANITIA).replace(/[^0-9]/g, '');
        if (clean.startsWith('0')) clean = '62' + clean.slice(1);
        return clean;
    }

    function buildWaKonfirmasiUrl(p) {
        const wa = formatWaNumber(currentWaPanitia);
        const nama = document.getElementById('infoNamaPedagang')?.textContent || 'Pelapak';
        const detail = document.getElementById('infoDetailLapak')?.textContent || '';
        const dibayar = Number(p.total_cicilan || 0);
        const sisa = Number(p.sisa_tagihan ?? Math.max(0, Number(p.total_harga || 0) - dibayar));
        const pesan = [
            'Halo Panitia Pasar Tiban, saya ingin konfirmasi pembayaran kaos pelapak:',
            `- Nama: ${nama}`,
            `- Info Lapak: ${detail}`,
            `- Ukuran: ${p.ukuran} (${p.lengan})`,
            `- Jumlah: ${p.jumlah} pcs`,
            `- Estimasi Total: ${PasarAPI.formatRupiah(p.total_harga)}`,
            `- Sudah Dibayar: ${PasarAPI.formatRupiah(dibayar)}`,
            `- Sisa Tagihan: ${PasarAPI.formatRupiah(sisa)}`,
            'Bukti pembayaran sudah saya upload di dashboard. Terima kasih.'
        ].join('\n');
        return `https://wa.me/${wa}?text=${encodeURIComponent(pesan)}`;
    }

    function resetBuktiPreview() {
        const input = document.getElementById('kaosBuktiBayar');
        const wrap = document.getElementById('previewBuktiWrap');
        const img = document.getElementById('previewBuktiImg');
        if (input) input.value = '';
        if (img) img.src = '';
        if (wrap) wrap.classList.add('hidden');
    }

    function updateKalkulasi() {
        const ukuran = document.getElementById('kaosUkuran')?.value || '';
        const jumlah = Math.max(1, Number(document.getElementById('kaosJumlah')?.value) || 1);
        const totalEl = document.getElementById('kaosTotalEstimasi');
        const jumboNotice = document.getElementById('kaosJumboNotice');

        if (totalEl) totalEl.textContent = PasarAPI.formatRupiah(hargaSatuan * jumlah);
        if (jumboNotice) jumboNotice.classList.toggle('hidden', !JUMBO_SET.has(ukuran));
    }

    async function loadConfig() {
        try {
            const cfg = await PasarAPI.getKaosConfig();
            hargaSatuan = Number(cfg.harga_satuan || 0);
            currentWaPanitia = cfg.wa_panitia || DEFAULT_WA_PANITIA;
            const minKuota = Number(cfg.min_kuota || 12);
            const terkumpul = Number(cfg.total_terkumpul || 0);

            // Update banner kuota minimal 12 kaos
            const minEl = document.getElementById('kaosMinKuotaText');
            const badgeEl = document.getElementById('kaosKuotaBadge');
            const barEl = document.getElementById('kaosKuotaBar');
            if (minEl) minEl.textContent = minKuota;
            if (badgeEl) {
                badgeEl.textContent = terkumpul >= minKuota
                    ? `Terkumpul: ${terkumpul} / ${minKuota} pcs (Siap Diproses)`
                    : `Terkumpul: ${terkumpul} / ${minKuota} pcs`;
            }
            if (barEl) {
                const pct = Math.min(100, Math.round((terkumpul / minKuota) * 100));
                barEl.style.width = `${pct}%`;
                barEl.style.background = terkumpul >= minKuota ? '#16a34a' : '#2563eb';
            }

            // Update info rekening
            currentNoRek = cfg.no_rekening || '';
            const rekText = document.getElementById('kaosRekeningText');
            const anText = document.getElementById('kaosAtasNamaText');
            const btnSalin = document.getElementById('btnSalinRekening');
            if (rekText) {
                rekText.textContent = currentNoRek
                    ? `${cfg.bank_nama || 'Bank'} • ${currentNoRek}`
                    : 'Belum diatur panitia';
            }
            if (anText) {
                anText.textContent = cfg.atas_nama ? `a.n. ${cfg.atas_nama}` : '';
            }
            if (btnSalin) {
                btnSalin.classList.toggle('hidden', !currentNoRek);
            }

            const imgEl = document.getElementById('kaosDesainPreview');
            if (imgEl) {
                imgEl.src = cfg.gambar_desain || DEFAULT_DESAIN;
                imgEl.onerror = () => { imgEl.src = DEFAULT_DESAIN; };
            }

            const hargaEl = document.getElementById('kaosHargaSatuanText');
            if (hargaEl) hargaEl.textContent = PasarAPI.formatRupiah(hargaSatuan);

            const tbody = document.getElementById('tbodySizeChartPedagang');
            if (tbody) {
                const sc = cfg.size_chart || {};
                tbody.innerHTML = UKURAN_LIST.map(u => {
                    const row = sc[u] || { p: '-', l: '-' };
                    const badge = JUMBO_SET.has(u) ? ' <small style="color:#d97706;">(Jumbo)</small>' : '';
                    return `<tr><td><strong>${u}</strong>${badge}</td><td>${row.p} cm</td><td>${row.l} cm</td></tr>`;
                }).join('');
            }

            updateKalkulasi();
            renderPesanan();
        } catch (err) {
            notify('error', 'Gagal memuat info kaos: ' + err.message);
        }
    }

    function renderCicilanSaya(cicilanList = []) {
        const tbody = document.getElementById('tbodyCicilanKaosSaya');
        if (!tbody) return;

        tbody.innerHTML = cicilanList.length ? cicilanList.map(c => `
            <tr>
                <td>${c.tanggal}</td>
               <td>${c.ukuran} &bull; ${c.lengan || ''} (${c.jumlah} pcs)</td>
                <td><strong style="color:#16a34a;">${PasarAPI.formatRupiah(c.nominal || 0)}</strong></td>
                <td>${c.keterangan || '-'}</td>
            </tr>
        `).join('') : '<tr><td colspan="4" style="text-align:center;color:#64748b">Belum ada riwayat pembayaran cicilan kaos.</td></tr>';
    }

    async function renderPesanan() {
        const tbody = document.getElementById('tbodyPesananKaosSaya');
        if (!tbody) return;

        try {
            const [list, cicilanList] = await Promise.all([
                PasarAPI.getKaosPesanan(currentLapakId),
                PasarAPI.getKaosCicilan({ lapak_id: currentLapakId }).catch(() => [])
            ]);

            renderCicilanSaya(Array.isArray(cicilanList) ? cicilanList : []);

            tbody.innerHTML = list.length ? list.map(p => {
                const totalHarga = Number(p.total_harga || 0);
                const dibayar = Number(p.total_cicilan || 0);
                const sisa = Number(p.sisa_tagihan ?? Math.max(0, totalHarga - dibayar));
                const isLunas = sisa === 0 && totalHarga > 0;
                const statusBayar = p.status_bayar || (isLunas ? 'Lunas' : (dibayar > 0 ? 'Sedang Mengangsur Pembayaran' : 'Belum Dibayar'));

                return `
                    <tr>
                        <td>${(p.created_at || '').slice(0, 10)}</td>
                        <td><strong>${p.ukuran}</strong>${Number(p.is_jumbo) ? '<br><small style="color:#d97706;">Biaya jumbo info panitia</small>' : ''}</td>
                        <td>${p.lengan}</td>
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
                        ? `<a href="${p.bukti_bayar}" target="_blank" rel="noopener" title="Klik untuk perbesar">
                                       <img src="${p.bukti_bayar}" alt="Bukti bayar" style="width:48px;height:48px;object-fit:cover;border-radius:8px;border:1px solid #cbd5e1;">
                                   </a>`
                        : '<span style="color:#94a3b8;font-size:0.82rem;">Belum upload</span>'}
                            ${!isLunas && p.status !== 'Dibatalkan'
                        ? `<div style="margin-top:4px;">
                                       <label style="cursor:pointer;color:#2563eb;font-size:0.78rem;font-weight:600;">
                                           ${p.bukti_bayar ? 'Ganti Bukti' : 'Upload Bukti'}
                                           <input type="file" accept=".jpg,.jpeg,.png,.webp,image/*" style="display:none;"
                                               onchange="PedagangKaos.uploadBukti(${p.id}, this)">
                                       </label>
                                   </div>`
                        : ''}
                        </td>
                        <td><span class="badge badge-aktif">${p.status}</span></td>
                        <td>
                            <div style="display:flex;flex-direction:column;gap:6px;">
                                ${p.bukti_bayar
                        ? `<a href="${buildWaKonfirmasiUrl(p)}" target="_blank" rel="noopener"
                                           class="btn btn-sm" style="background:#16a34a;color:#fff;text-align:center;">
                                           Konfirmasi WA
                                       </a>`
                        : ''}
                                ${p.status === 'Menunggu' && dibayar === 0
                        ? `<button type="button" class="btn btn-danger btn-sm" onclick="PedagangKaos.batal(${p.id})">Batalkan</button>`
                        : (!p.bukti_bayar ? '-' : '')}
                            </div>
                        </td>
                    </tr>
                `;
            }).join('') : '<tr><td colspan="8" style="text-align:center;color:#64748b">Belum ada pesanan kaos.</td></tr>';
        } catch (err) {
            notify('error', 'Gagal memuat riwayat pesanan kaos: ' + err.message);
        }
    }

    async function uploadBukti(id, inputEl) {
        const file = inputEl.files && inputEl.files[0];
        if (!file) return;
        if (file.size > 2 * 1024 * 1024) {
            inputEl.value = '';
            return notify('warning', 'Ukuran bukti pembayaran maksimal 2 MB.');
        }

        const fd = new FormData();
        fd.append('id', id);
        fd.append('lapak_id', currentLapakId);
        fd.append('bukti_bayar', file);

        try {
            await PasarAPI.uploadBuktiKaos(fd);
            notify('success', 'Bukti pembayaran berhasil diupload! Silakan klik Konfirmasi WA.');
            renderPesanan();
        } catch (err) {
            notify('error', 'Gagal upload bukti: ' + err.message);
        }
    }

    async function batal(id) {
        const yakin = await askConfirm({
            title: 'Batalkan Pesanan Kaos?',
            message: 'Pesanan kaos ini akan dihapus dari daftar.',
            confirmText: 'Ya, Batalkan',
            cancelText: 'Tidak',
            danger: true
        });
        if (!yakin) return;

        try {
            await PasarAPI.deleteKaosPesanan(id);
            notify('success', 'Pesanan kaos berhasil dibatalkan.');
            loadConfig();
        } catch (err) {
            notify('error', err.message);
        }
    }

    function init(lapakId) {
        currentLapakId = lapakId;
        const form = document.getElementById('formPesanKaos');
        if (!form) return;

        document.getElementById('kaosUkuran')?.addEventListener('change', updateKalkulasi);
        document.getElementById('kaosJumlah')?.addEventListener('input', updateKalkulasi);

        document.getElementById('btnSalinRekening')?.addEventListener('click', async () => {
            if (!currentNoRek) return;
            try {
                await navigator.clipboard.writeText(currentNoRek);
                notify('success', 'Nomor rekening berhasil disalin!');
            } catch {
                notify('info', 'No. Rekening: ' + currentNoRek);
            }
        });

        const buktiInput = document.getElementById('kaosBuktiBayar');
        const previewWrap = document.getElementById('previewBuktiWrap');
        const previewImg = document.getElementById('previewBuktiImg');
        if (buktiInput && previewWrap && previewImg) {
            buktiInput.addEventListener('change', () => {
                const file = buktiInput.files && buktiInput.files[0];
                if (!file) return resetBuktiPreview();
                if (file.size > 2 * 1024 * 1024) {
                    notify('warning', 'Ukuran bukti pembayaran maksimal 2 MB.');
                    return resetBuktiPreview();
                }
                previewImg.src = URL.createObjectURL(file);
                previewWrap.classList.remove('hidden');
            });
        }
        document.getElementById('btnHapusBukti')?.addEventListener('click', resetBuktiPreview);

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const ukuran = document.getElementById('kaosUkuran').value;
            const lengan = document.getElementById('kaosLengan').value;
            const jumlah = Number(document.getElementById('kaosJumlah').value);

            if (!ukuran) return notify('warning', 'Silakan pilih ukuran kaos.');
            if (!jumlah || jumlah < 1) return notify('warning', 'Jumlah kaos minimal 1.');

            const fd = new FormData();
            fd.append('lapak_id', currentLapakId);
            fd.append('ukuran', ukuran);
            fd.append('lengan', lengan);
            fd.append('jumlah', jumlah);
            if (buktiInput && buktiInput.files && buktiInput.files[0]) {
                fd.append('bukti_bayar', buktiInput.files[0]);
            }

            const btn = form.querySelector('button[type="submit"]');
            if (btn) { btn.disabled = true; btn.textContent = 'Mengirim Pesanan...'; }

            try {
                await PasarAPI.createKaosPesanan(fd);
                notify('success', JUMBO_SET.has(ukuran)
                    ? 'Pesanan kaos terkirim! Biaya tambahan ukuran jumbo akan dikabari panitia.'
                    : 'Pesanan kaos berhasil dikirim!');
                form.reset();
                resetBuktiPreview();
                updateKalkulasi();
                loadConfig();
            } catch (err) {
                notify('error', 'Gagal memesan kaos: ' + err.message);
            } finally {
                if (btn) { btn.disabled = false; btn.textContent = 'Pesan Kaos Sekarang'; }
            }
        });

        loadConfig();
    }

    return { init, batal, uploadBukti };
})();