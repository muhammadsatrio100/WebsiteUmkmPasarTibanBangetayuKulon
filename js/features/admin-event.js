window.AdminEvent = (function () {
    let eventsCache = [];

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

    function renderStatusBadge(status) {
        if (status === 'Sedang Berlangsung') {
            return '<span class="event-status-inline status-berlangsung">Sedang Berlangsung</span>';
        }
        if (status === 'Akan Datang') {
            return '<span class="event-status-inline status-akan-datang">Akan Datang</span>';
        }
        return '<span class="event-status-inline status-selesai">Selesai</span>';
    }

    function resetForm() {
        const form = document.getElementById('formAdminEvent');
        if (form) form.reset();
        const idEl = document.getElementById('eventId');
        if (idEl) idEl.value = '';
        const titleEl = document.getElementById('formEventTitle');
        if (titleEl) titleEl.textContent = 'Tambah Event Baru';
        const btnSubmit = document.getElementById('btnSubmitEvent');
        if (btnSubmit) btnSubmit.textContent = 'Simpan Event';
        const btnBatal = document.getElementById('btnBatalEditEvent');
        if (btnBatal) btnBatal.classList.add('hidden');

        const preview = document.getElementById('adminEventPosterPreview');
        if (preview) preview.src = 'https://placehold.co/400x240/eff6ff/2563eb?text=Preview+Poster+Event';
    }

    function renderTable() {
        const tbody = document.getElementById('tbodyAdminEvent');
        if (!tbody) return;

        tbody.innerHTML = eventsCache.length ? eventsCache.map(ev => `
            <tr>
                <td>
                    ${ev.poster
                ? `<a href="${ev.poster}" target="_blank" rel="noopener">
                               <img src="${ev.poster}" alt="${ev.nama_event}" style="width:64px;height:44px;object-fit:cover;border-radius:8px;border:1px solid #cbd5e1;">
                           </a>`
                : '<span style="color:#94a3b8;font-size:0.8rem;">Tanpa poster</span>'}
                </td>
                <td>
                    <strong>${ev.nama_event}</strong>
                    ${ev.hastag ? `<div style="font-size:0.78rem;color:#2563eb;margin-top:2px;">${ev.hastag}</div>` : ''}
                </td>
                <td>
                    <div>${ev.tanggal}</div>
                    <small style="color:#64748b;">${ev.jam_event}</small>
                </td>
                <td>
                    <div>${ev.lokasi}</div>
                    ${ev.sponsorship ? `<small style="color:#475569;">Sponsor: ${ev.sponsorship}</small>` : ''}
                </td>
                <td>${renderStatusBadge(ev.status_event)}</td>
                <td>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                        <button type="button" class="btn btn-outline btn-sm" onclick="AdminEvent.edit(${ev.id})">Edit</button>
                        <button type="button" class="btn btn-danger btn-sm" onclick="AdminEvent.hapus(${ev.id})">Hapus</button>
                    </div>
                </td>
            </tr>
        `).join('') : '<tr><td colspan="6" style="text-align:center;color:#64748b;">Belum ada event terdaftar.</td></tr>';
    }

    async function loadEvents() {
        try {
            const data = await PasarAPI.getEvents();
            eventsCache = Array.isArray(data) ? data : [];
            renderTable();
        } catch (err) {
            notify('error', 'Gagal memuat daftar event: ' + err.message);
        }
    }

    function edit(id) {
        const ev = eventsCache.find(item => Number(item.id) === Number(id));
        if (!ev) return;

        const setVal = (elId, val) => { const el = document.getElementById(elId); if (el) el.value = val || ''; };
        setVal('eventId', ev.id);
        setVal('eventNama', ev.nama_event);
        setVal('eventTanggal', ev.tanggal);
        setVal('eventJam', ev.jam_event);
        setVal('eventLokasi', ev.lokasi);
        setVal('eventSponsor', ev.sponsorship);
        setVal('eventHastag', ev.hastag);
        setVal('eventDeskripsi', ev.deskripsi);

        const preview = document.getElementById('adminEventPosterPreview');
        if (preview) {
            preview.src = ev.poster || 'https://placehold.co/400x240/eff6ff/2563eb?text=Preview+Poster+Event';
        }

        const titleEl = document.getElementById('formEventTitle');
        if (titleEl) titleEl.textContent = 'Edit Event';
        const btnSubmit = document.getElementById('btnSubmitEvent');
        if (btnSubmit) btnSubmit.textContent = 'Simpan Perubahan';
        const btnBatal = document.getElementById('btnBatalEditEvent');
        if (btnBatal) btnBatal.classList.remove('hidden');

        document.getElementById('formAdminEvent')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    async function hapus(id) {
        const yakin = await askConfirm({
            title: 'Hapus Event?',
            message: 'Event beserta posternya akan dihapus permanen dari dashboard pengunjung.',
            confirmText: 'Ya, Hapus',
            cancelText: 'Batal',
            danger: true
        });
        if (!yakin) return;

        try {
            await PasarAPI.deleteEvent(id);
            notify('success', 'Event berhasil dihapus.');
            await loadEvents();
        } catch (err) {
            notify('error', 'Gagal menghapus event: ' + err.message);
        }
    }

    async function hapusEventLama() {
        const yakin = await askConfirm({
            title: 'Hapus Riwayat Event Lama?',
            message: 'Semua event yang tanggalnya lebih lama dari 6 bulan yang lalu beserta posternya akan dihapus permanen. Lanjutkan?',
            confirmText: 'Ya, Hapus Permanen',
            cancelText: 'Batal',
            danger: true
        });
        if (!yakin) return;

        const btn = document.getElementById('btnPruneEvents');
        if (btn) {
            btn.disabled = true;
            btn.textContent = 'Menghapus...';
        }

        try {
            const res = await PasarAPI.pruneEvents();
            notify(res.deleted > 0 ? 'success' : 'info', res.message || 'Proses selesai.');
            await loadEvents();
        } catch (err) {
            notify('error', 'Gagal menghapus riwayat event: ' + err.message);
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.textContent = 'Hapus Event > 6 Bulan Lalu';
            }
        }
    }

    function init() {
        const form = document.getElementById('formAdminEvent');
        const fileInput = document.getElementById('eventPoster');
        const preview = document.getElementById('adminEventPosterPreview');

        if (fileInput && preview) {
            fileInput.addEventListener('change', () => {
                const file = fileInput.files && fileInput.files[0];
                if (!file) return;
                if (file.size > 2 * 1024 * 1024) {
                    notify('warning', 'Ukuran poster maksimal 2 MB.');
                    fileInput.value = '';
                    return;
                }
                preview.src = URL.createObjectURL(file);
            });
        }

        document.getElementById('btnBatalEditEvent')?.addEventListener('click', resetForm);
        document.getElementById('btnPruneEvents')?.addEventListener('click', hapusEventLama);

        if (form) {
            form.addEventListener('submit', async (e) => {
                e.preventDefault();
                const id = document.getElementById('eventId')?.value || '';
                const fd = new FormData();
                if (id) fd.append('id', id);
                fd.append('nama_event', document.getElementById('eventNama')?.value.trim() || '');
                fd.append('tanggal', document.getElementById('eventTanggal')?.value || '');
                fd.append('jam_event', document.getElementById('eventJam')?.value.trim() || '');
                fd.append('lokasi', document.getElementById('eventLokasi')?.value.trim() || '');
                fd.append('sponsorship', document.getElementById('eventSponsor')?.value.trim() || '');
                fd.append('hastag', document.getElementById('eventHastag')?.value.trim() || '');
                fd.append('deskripsi', document.getElementById('eventDeskripsi')?.value.trim() || '');

                if (fileInput && fileInput.files && fileInput.files[0]) {
                    fd.append('poster', fileInput.files[0]);
                }

                const btn = document.getElementById('btnSubmitEvent');
                if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }

                try {
                    if (id) {
                        await PasarAPI.updateEvent(fd);
                        notify('success', 'Event berhasil diperbarui!');
                    } else {
                        await PasarAPI.createEvent(fd);
                        notify('success', 'Event baru berhasil ditambahkan!');
                    }
                    resetForm();
                    await loadEvents();
                } catch (err) {
                    notify('error', 'Gagal menyimpan event: ' + err.message);
                } finally {
                    if (btn) {
                        btn.disabled = false;
                        btn.textContent = id ? 'Simpan Perubahan' : 'Simpan Event';
                    }
                }
            });
        }

        loadEvents();
    }

    return { init, edit, hapus };
})();