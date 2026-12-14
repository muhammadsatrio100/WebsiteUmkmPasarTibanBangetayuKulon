window.PedagangTestimoni = (function () {
    let currentLapakId = null;
    let sudahAdaTestimoni = false;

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

    async function renderList() {
        const container = document.getElementById('listTestimoniSaya');
        const submitBtn = document.querySelector('#formTestimoni button[type="submit"]');
        if (!container) return;

        container.innerHTML = '<p style="color:#64748b">Memuat testimoni...</p>';

        try {
            const data = await PasarAPI.getTestimoni(currentLapakId);
            sudahAdaTestimoni = data.length >= 1;

            // Kunci tombol jika sudah mengirim 1 testimoni
            if (submitBtn) {
                submitBtn.disabled = sudahAdaTestimoni;
                submitBtn.style.opacity = sudahAdaTestimoni ? '0.6' : '1';
                submitBtn.style.cursor = sudahAdaTestimoni ? 'not-allowed' : 'pointer';
                submitBtn.textContent = sudahAdaTestimoni
                    ? 'Testimoni Sudah Dikirim (1/1)'
                    : 'Kirim Testimoni (0/1)';
            }

            container.innerHTML = data.length ? data.map(t => `
        <div style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:14px;margin-bottom:12px;">
          <div style="color:#f59e0b;margin-bottom:6px;">${'★'.repeat(t.rating)}</div>
          <p style="font-size:0.9rem;color:#334155;margin-bottom:10px;line-height:1.5;">"${t.isi_testimoni}"</p>
          <button type="button" class="btn btn-danger btn-sm" onclick="PedagangTestimoni.hapus(${t.id})">Hapus</button>
        </div>
      `).join('') : '<p style="color:#64748b">Belum ada testimoni yang dikirim.</p>';
        } catch (err) {
            container.innerHTML = '<p style="color:#e11d48">Gagal memuat testimoni.</p>';
            notify('error', 'Gagal memuat testimoni: ' + err.message);
        }
    }

    async function hapus(id) {
        const yakin = await askConfirm({
            title: 'Hapus Testimoni?',
            message: 'Testimoni yang dihapus akan hilang dari halaman publik. Anda bisa mengirim testimoni baru setelahnya.',
            confirmText: 'Ya, Hapus',
            cancelText: 'Batal',
            danger: true
        });
        if (!yakin) return;

        try {
            await PasarAPI.deleteTestimoni(id);
            notify('success', 'Testimoni berhasil dihapus.');
            renderList();
        } catch (err) {
            notify('error', err.message || 'Gagal menghapus testimoni.');
        }
    }

    function init(lapakId) {
        currentLapakId = lapakId;
        const form = document.getElementById('formTestimoni');
        if (!form) return;

        form.addEventListener('submit', async (e) => {
            e.preventDefault();

            if (sudahAdaTestimoni) {
                return notify('warning', 'Setiap lapak hanya boleh mengirim 1 testimoni. Hapus testimoni lama jika ingin menggantinya.');
            }

            const isi = document.getElementById('isiTestimoni').value.trim();
            if (!isi) {
                return notify('warning', 'Isi testimoni tidak boleh kosong.');
            }

            const submitBtn = form.querySelector('button[type="submit"]');
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.textContent = 'Mengirim...';
            }

            try {
                await PasarAPI.createTestimoni({
                    lapak_id: currentLapakId,
                    rating: Number(document.getElementById('ratingTesti').value),
                    isi_testimoni: isi
                });
                form.reset();
                notify('success', 'Testimoni berhasil dikirim!');
                renderList();
            } catch (err) {
                notify('error', err.message || 'Gagal mengirim testimoni.');
                renderList();
            }
        });

        renderList();
    }

    return { init, hapus };
})();