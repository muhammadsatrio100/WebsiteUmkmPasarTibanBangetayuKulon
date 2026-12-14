window.AdminWaitingList = (function () {
    let cacheList = [];

    function notify(type, message) {
        if (window.PasarToast && typeof PasarToast[type] === 'function') {
            PasarToast[type](message);
        } else {
            alert(message);
        }
    }

    // Helper untuk load gambar ke canvas
    function loadLogoImage(basePath) {
        const hasExt = /\.(png|jpe?g|webp|svg)$/i.test(basePath);
        const candidates = hasExt
            ? [basePath]
            : [`${basePath}.png`, `${basePath}.jpg`, `${basePath}.jpeg`, `${basePath}.webp`];

        return new Promise((resolve) => {
            let idx = 0;
            function tryNext() {
                if (idx >= candidates.length) {
                    resolve(null);
                    return;
                }
                const img = new Image();
                img.crossOrigin = 'anonymous';
                img.onload = () => resolve(img);
                img.onerror = () => {
                    idx++;
                    tryNext();
                };
                img.src = candidates[idx];
            }
            tryNext();
        });
    }

    function drawRoundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }

    async function loadData() {
        const tbody = document.getElementById('tbodyWaitingList');
        if (!tbody) return;
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#64748b;">Memuat antrian...</td></tr>';

        try {
            const data = await PasarAPI.getWaitingList();
            cacheList = Array.isArray(data) ? data : [];

            // Update statistik
            const totalCountEl = document.getElementById('wlTotalCount');
            if (totalCountEl) totalCountEl.textContent = cacheList.length;

            tbody.innerHTML = cacheList.length ? cacheList.map(w => `
                <tr>
                    <td><span class="badge badge-izin" style="font-size:0.85rem;padding:6px 12px;">Antrian #${w.nomor_urut}</span></td>
                    <td><strong>${w.nama_lengkap}</strong></td>
                    <td>${w.jenis_jualan}</td>
                    <td><a href="https://wa.me/${String(w.no_hp).replace(/\D/g, '')}" target="_blank" style="color:#16a34a;font-weight:700;text-decoration:none;">${w.no_hp}</a></td>
                    <td>${w.alamat}</td>
                    <td>
                        <div style="display:flex;gap:6px;flex-wrap:wrap;">
                            <button type="button" class="btn btn-primary btn-sm" onclick="AdminWaitingList.terima(${w.id})">Jadikan Pelapak</button>
                            <button type="button" class="btn btn-danger btn-sm" onclick="AdminWaitingList.hapus(${w.id})">Hapus</button>
                        </div>
                    </td>
                </tr>
            `).join('') : '<tr><td colspan="6" style="text-align:center;color:#64748b;">Antrian waiting list saat ini kosong.</td></tr>';
        } catch (err) {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:#be123c;">Gagal memuat daftar antrian: ${err.message}</td></tr>`;
            notify('error', 'Gagal memuat waiting list: ' + err.message);
        }
    }

    async function generateCardBlob() {
        const logoImg = await loadLogoImage('assets/logo_pasar_rakyat');
        const tanggal = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

        return new Promise((resolve, reject) => {
            const width = 1080;
            const pad = 44;
            const headerH = 200;
            const colHeadH = 54;
            const rowH = 88;
            const footerH = 74;
            const boxHeight = cacheList.length > 0 ? (cacheList.length * rowH) : 100;
            const height = headerH + colHeadH + boxHeight + footerH + 40;

            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');

            // Background
            ctx.fillStyle = '#f8fafc';
            ctx.fillRect(0, 0, width, height);

            // Header Gradient
            const grad = ctx.createLinearGradient(0, 0, width, headerH);
            grad.addColorStop(0, '#1d4ed8');
            grad.addColorStop(1, '#2563eb');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, width, headerH);

            // Logo
            let textStartX = pad;
            if (logoImg) {
                const logoBoxSize = 112;
                const logoX = pad;
                const logoY = Math.round((headerH - logoBoxSize) / 2);

                drawRoundRect(ctx, logoX, logoY, logoBoxSize, logoBoxSize, 22);
                ctx.fillStyle = '#ffffff';
                ctx.fill();

                const innerPad = 10;
                const maxW = logoBoxSize - innerPad * 2;
                const maxH = logoBoxSize - innerPad * 2;
                const ratio = Math.min(maxW / logoImg.width, maxH / logoImg.height);
                const drawW = logoImg.width * ratio;
                const drawH = logoImg.height * ratio;
                const drawX = logoX + (logoBoxSize - drawW) / 2;
                const drawY = logoY + (logoBoxSize - drawH) / 2;

                ctx.drawImage(logoImg, drawX, drawY, drawW, drawH);
                textStartX = logoX + logoBoxSize + 24;
            }

            // Teks Header
            ctx.fillStyle = '#ffffff';
            ctx.font = '800 34px "Plus Jakarta Sans", Arial, sans-serif';
            ctx.fillText('REKAP WAITING LIST PELAPAK', textStartX, 72);

            ctx.fillStyle = '#dbeafe';
            ctx.font = '600 21px "Plus Jakarta Sans", Arial, sans-serif';
            ctx.fillText(`Pasar Tiban Bangetayu Kulon  •  ${tanggal}`, textStartX, 112);

            ctx.fillStyle = '#ffffff';
            ctx.font = '700 20px "Plus Jakarta Sans", Arial, sans-serif';
            ctx.fillText(`Total Antrian: ${cacheList.length} Calon Pelapak`, textStartX, 154);

            // Border/Kotak Tabel
            const cardY = headerH + 20;
            const cardH = colHeadH + boxHeight;
            drawRoundRect(ctx, pad, cardY, width - pad * 2, cardH, 20);
            ctx.fillStyle = '#ffffff';
            ctx.fill();
            ctx.strokeStyle = '#e2e8f0';
            ctx.lineWidth = 2;
            ctx.stroke();

            // Header Kolom
            ctx.fillStyle = '#f1f5f9';
            ctx.fillRect(pad + 1, cardY + 1, width - pad * 2 - 2, colHeadH);
            ctx.fillStyle = '#475569';
            ctx.font = '800 18px "Plus Jakarta Sans", Arial, sans-serif';
            ctx.fillText('ANTRIAN', pad + 24, cardY + 34);
            ctx.fillText('NAMA & KONTAK', pad + 150, cardY + 34);
            ctx.fillText('JUALAN & ALAMAT', pad + 550, cardY + 34);

            // Baris Data
            if (cacheList.length === 0) {
                ctx.fillStyle = '#64748b';
                ctx.font = '600 20px "Plus Jakarta Sans", Arial, sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText('Belum ada antrian calon pelapak.', width / 2, cardY + colHeadH + 45);
                ctx.textAlign = 'left';
            } else {
                cacheList.forEach((item, idx) => {
                    const y = cardY + colHeadH + (idx * rowH);
                    if (idx > 0) {
                        ctx.beginPath();
                        ctx.moveTo(pad, y);
                        ctx.lineTo(width - pad, y);
                        ctx.strokeStyle = '#e2e8f0';
                        ctx.lineWidth = 1.5;
                        ctx.stroke();
                    }

                    // Nomor Antrian
                    ctx.fillStyle = '#b45309';
                    ctx.font = '800 24px "Plus Jakarta Sans", Arial, sans-serif';
                    ctx.fillText(`#${item.nomor_urut}`, pad + 24, y + 48);

                    // Nama & WA
                    ctx.fillStyle = '#0f172a';
                    ctx.font = '700 22px "Plus Jakarta Sans", Arial, sans-serif';
                    ctx.fillText(item.nama_lengkap, pad + 150, y + 36);

                    ctx.fillStyle = '#16a34a';
                    ctx.font = '600 17px "Plus Jakarta Sans", Arial, sans-serif';
                    ctx.fillText(item.no_hp, pad + 150, y + 62);

                    // Jualan & Alamat
                    ctx.fillStyle = '#334155';
                    ctx.font = '700 20px "Plus Jakarta Sans", Arial, sans-serif';
                    ctx.fillText(item.jenis_jualan, pad + 550, y + 36);

                    ctx.fillStyle = '#64748b';
                    ctx.font = '500 17px "Plus Jakarta Sans", Arial, sans-serif';
                    let alamat = item.alamat;
                    if (alamat.length > 50) alamat = alamat.substring(0, 48) + '...';
                    ctx.fillText(alamat, pad + 550, y + 62);
                });
            }

            // Footer
            ctx.fillStyle = '#64748b';
            ctx.font = '600 17px "Plus Jakarta Sans", Arial, sans-serif';
            ctx.fillText('Kartu ini dicetak otomatis dari Sistem Monitoring Pasar Tiban', pad, height - 30);

            canvas.toBlob(blob => {
                if (blob) resolve(blob);
                else reject(new Error('Gagal membuat gambar kartu.'));
            }, 'image/png');
        });
    }

    async function shareKartuWA() {
        const btn = document.getElementById('btnShareWlKartu');
        if (btn) {
            btn.disabled = true;
            btn.textContent = 'Membuat Kartu...';
        }

        try {
            const blob = await generateCardBlob();
            const tanggal = new Date().toISOString().split('T')[0];
            const fileName = `waiting-list-${tanggal}.png`;
            const file = new File([blob], fileName, { type: 'image/png' });

            if (navigator.canShare && navigator.canShare({ files: [file] })) {
                await navigator.share({
                    title: `Waiting List Pelapak - ${tanggal}`,
                    text: `Update Data Waiting List Pasar Tiban per ${tanggal}`,
                    files: [file]
                });
                notify('success', 'Kartu rekap siap dibagikan!');
            } else {
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = fileName;
                a.click();
                URL.revokeObjectURL(url);
                notify('success', 'Kartu PNG berhasil diunduh. Silakan kirim ke grup WA.');
            }
        } catch (err) {
            if (err.name !== 'AbortError') {
                notify('error', 'Gagal membuat kartu: ' + err.message);
            }
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '&#128247; Share Kartu WA (PNG)';
            }
        }
    }

    function shareTeksWA() {
        const tanggal = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

        let pesan = `*REKAP WAITING LIST PELAPAK*\nPasar Tiban Bangetayu Kulon\nTanggal: *${tanggal}*\nTotal Antrian: *${cacheList.length}*\n\n`;

        if (cacheList.length === 0) {
            pesan += `_Belum ada antrian saat ini._`;
        } else {
            cacheList.forEach(w => {
                pesan += `*#${w.nomor_urut} - ${w.nama_lengkap}*\nJualan: ${w.jenis_jualan}\nWA: ${w.no_hp}\n\n`;
            });
        }

        window.open(`https://wa.me/?text=${encodeURIComponent(pesan)}`, '_blank', 'noopener');
    }

    async function hapus(id) {
        if (!confirm('Hapus calon pelapak dari antrian? Nomor antrian di bawahnya akan otomatis maju.')) return;
        try {
            await PasarAPI.deleteWaitingList(id);
            notify('success', 'Antrian dihapus dan nomor urut diperbarui.');
            await loadData();
        } catch (err) {
            notify('error', err.message || 'Gagal menghapus antrian.');
        }
    }

    async function terima(id) {
        const item = cacheList.find(w => Number(w.id) === Number(id));
        if (!item) return;

        if (!confirm(`Terima ${item.nama_lengkap} sebagai pelapak resmi? Data akan disalin ke form Tambah Lapak dan antrian ini akan dihapus.`)) return;

        if (window.AdminLapak) {
            document.getElementById('modalTitle').textContent = 'Tambah Lapak dari Waiting List';
            document.getElementById('lapakId').value = '';
            document.getElementById('nomorLapak').value = '';
            document.getElementById('namaPedagang').value = item.nama_lengkap;
            document.getElementById('jenisJualan').value = item.jenis_jualan;
            document.getElementById('noHp').value = item.no_hp;

            document.getElementById('modalLapak').classList.remove('hidden');

            document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
            document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
            document.querySelector('[data-target="tabCrud"]')?.classList.add('active');
            document.getElementById('tabCrud')?.classList.add('active');
        }

        try {
            await PasarAPI.deleteWaitingList(id);
            await loadData();
        } catch (e) {
            console.error(e);
        }
    }

    function init() {
        document.getElementById('btnShareWlKartu')?.addEventListener('click', shareKartuWA);
        document.getElementById('btnShareWlTeks')?.addEventListener('click', shareTeksWA);
        loadData();
    }

    return { init, hapus, terima };
})();