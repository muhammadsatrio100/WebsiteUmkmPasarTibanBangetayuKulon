document.addEventListener('DOMContentLoaded', () => {
    let allEvents = [];
    let activeStatus = 'ALL';
    let selectedRating = 5;

    const grid = document.getElementById('eventGrid');
    const searchInput = document.getElementById('searchEventInput');
    const modal = document.getElementById('modalDetailEvent');
    const modalTitle = document.getElementById('detailEventTitle');
    const modalBody = document.getElementById('detailEventBody');

    // Toggle Mobile Drawer
    const btnMobileMenu = document.getElementById('btnMobileMenu');
    const mobileDrawer = document.getElementById('mobileDrawer');
    const drawerOverlay = document.getElementById('drawerOverlay');
    const btnCloseDrawer = document.getElementById('btnCloseDrawer');

    function openDrawer() {
        mobileDrawer?.classList.add('active');
        drawerOverlay?.classList.add('active');
        mobileDrawer?.setAttribute('aria-hidden', 'false');
        btnMobileMenu?.setAttribute('aria-expanded', 'true');
        document.body.style.overflow = 'hidden';
    }

    function closeDrawer() {
        mobileDrawer?.classList.remove('active');
        drawerOverlay?.classList.remove('active');
        mobileDrawer?.setAttribute('aria-hidden', 'true');
        btnMobileMenu?.setAttribute('aria-expanded', 'false');
        if (modal?.classList.contains('hidden')) {
            document.body.style.overflow = '';
        }
    }

    btnMobileMenu?.addEventListener('click', openDrawer);
    btnCloseDrawer?.addEventListener('click', closeDrawer);
    drawerOverlay?.addEventListener('click', closeDrawer);

    function notify(type, message) {
        if (window.PasarToast && typeof PasarToast[type] === 'function') {
            PasarToast[type](message);
        } else {
            alert(message);
        }
    }

    function statusClass(status) {
        if (status === 'Sedang Berlangsung') return 'status-berlangsung';
        if (status === 'Akan Datang') return 'status-akan-datang';
        return 'status-selesai';
    }

    function formatTanggalIndo(tgl) {
        if (!tgl) return '-';
        const d = new Date(tgl + 'T00:00:00');
        return d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    }

    function renderStars(num) {
        const n = Math.max(0, Math.min(5, Math.round(Number(num) || 0)));
        return '★'.repeat(n) + '☆'.repeat(5 - n);
    }

    function renderTags(hastagStr) {
        if (!hastagStr) return '';
        return hastagStr
            .split(/[\s,]+/)
            .filter(Boolean)
            .map(tag => `<span class="event-tag">${tag.startsWith('#') ? tag : '#' + tag}</span>`)
            .join('');
    }

    function closeModal() {
        modal?.classList.add('hidden');
        document.body.style.overflow = '';
    }

    async function loadRatingsList(eventId) {
        const listEl = document.getElementById('eventRatingList');
        if (!listEl) return;
        listEl.innerHTML = '<p style="font-size:0.85rem;color:#64748b;">Memuat ulasan...</p>';

        try {
            const ratings = await PasarAPI.getEventRatings(eventId);
            if (!Array.isArray(ratings) || !ratings.length) {
                listEl.innerHTML = '<p style="font-size:0.85rem;color:#64748b;">Belum ada ulasan pengunjung. Jadilah yang pertama memberi rating!</p>';
                return;
            }
            listEl.innerHTML = ratings.map(r => `
                <div class="rating-item">
                    <div class="rating-item-top">
                        <strong style="font-size:0.88rem;color:#0f172a;">${r.nama_pengunjung}</strong>
                        <span class="rating-stars-text">${renderStars(r.rating)}</span>
                    </div>
                    ${r.komentar ? `<p class="rating-item-comment">${r.komentar}</p>` : ''}
                </div>
            `).join('');
        } catch {
            listEl.innerHTML = '<p style="font-size:0.85rem;color:#be123c;">Gagal memuat ulasan.</p>';
        }
    }

    function openDetail(ev) {
        if (!modal || !modalTitle || !modalBody) return;
        selectedRating = 5;
        const bolehRating = ev.status_event === 'Sedang Berlangsung' || ev.status_event === 'Selesai';

        modalTitle.textContent = ev.nama_event;
        modalBody.innerHTML = `
            ${ev.poster ? `<img src="${ev.poster}" alt="${ev.nama_event}" class="event-detail-poster">` : ''}

            <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:14px;">
                <span class="event-status-inline ${statusClass(ev.status_event)}">${ev.status_event}</span>
                ${ev.total_rating > 0
                ? `<span class="event-rating-pill" style="margin:0;">★ ${ev.avg_rating} (${ev.total_rating} ulasan)</span>`
                : `<span style="font-size:0.82rem;color:#64748b;">Belum ada rating</span>`}
            </div>

            <div class="event-detail-meta-grid">
                <div class="event-detail-meta-card">
                    <small>Tanggal</small>
                    <strong>${formatTanggalIndo(ev.tanggal)}</strong>
                </div>
                <div class="event-detail-meta-card">
                    <small>Jam Event</small>
                    <strong>${ev.jam_event}</strong>
                </div>
                <div class="event-detail-meta-card">
                    <small>Lokasi</small>
                    <strong>${ev.lokasi}</strong>
                </div>
            </div>

            ${ev.deskripsi ? `<p style="color:#334155;line-height:1.65;margin-bottom:14px;white-space:pre-line;">${ev.deskripsi}</p>` : ''}
            ${ev.sponsorship ? `<div class="event-sponsor"><strong>Didukung oleh (Sponsorship):</strong> ${ev.sponsorship}</div>` : ''}
            ${ev.hastag ? `<div class="event-tags">${renderTags(ev.hastag)}</div>` : ''}

            <div class="event-rating-section">
                <div class="event-rating-header">
                    <h4>Rating & Ulasan Pengunjung</h4>
                </div>

                ${bolehRating ? `
                    <form id="formEventRating" class="event-rating-form">
                        <div style="font-size:0.85rem;font-weight:600;color:#334155;margin-bottom:6px;">Beri Rating Event Ini:</div>
                        <div class="star-picker" id="starPicker">
                            ${[1, 2, 3, 4, 5].map(n => `<button type="button" class="star-btn active" data-val="${n}" aria-label="${n} bintang">★</button>`).join('')}
                        </div>
                        <div class="form-group" style="margin-bottom:10px;">
                            <input type="text" id="ratingNama" class="input-control" placeholder="Nama Anda (Opsional)">
                        </div>
                        <div class="form-group" style="margin-bottom:10px;">
                            <textarea id="ratingKomentar" class="input-control" rows="2" placeholder="Tulis kesan atau ulasan singkat (Opsional)..."></textarea>
                        </div>
                        <button type="submit" id="btnKirimRating" class="btn btn-primary btn-sm">Kirim Rating</button>
                    </form>
                ` : `
                    <div style="background:#eff6ff;border:1px solid #bfdbfe;color:#1e40af;border-radius:10px;padding:10px 12px;font-size:0.85rem;margin-bottom:14px;">
                        Rating pengunjung akan dibuka saat event <strong>Sedang Berlangsung</strong> atau sudah <strong>Selesai</strong>.
                    </div>
                `}

                <div id="eventRatingList" class="rating-list"></div>
            </div>
        `;

        modal.classList.remove('hidden');
        document.body.style.overflow = 'hidden';

        if (bolehRating) {
            const starBtns = modalBody.querySelectorAll('#starPicker .star-btn');
            starBtns.forEach(btn => {
                btn.addEventListener('click', () => {
                    selectedRating = Number(btn.dataset.val);
                    starBtns.forEach(b => b.classList.toggle('active', Number(b.dataset.val) <= selectedRating));
                });
            });

            const formRating = document.getElementById('formEventRating');
            formRating?.addEventListener('submit', async (e) => {
                e.preventDefault();
                const btn = document.getElementById('btnKirimRating');
                if (btn) { btn.disabled = true; btn.textContent = 'Mengirim...'; }

                try {
                    await PasarAPI.submitEventRating({
                        event_id: ev.id,
                        nama_pengunjung: document.getElementById('ratingNama')?.value.trim() || '',
                        rating: selectedRating,
                        komentar: document.getElementById('ratingKomentar')?.value.trim() || ''
                    });
                    notify('success', 'Terima kasih! Rating Anda berhasil dikirim.');
                    formRating.reset();
                    await loadEvents(false);
                    const updatedEv = allEvents.find(item => Number(item.id) === Number(ev.id));
                    if (updatedEv) openDetail(updatedEv);
                } catch (err) {
                    notify('error', err.message || 'Gagal mengirim rating.');
                } finally {
                    if (btn) { btn.disabled = false; btn.textContent = 'Kirim Rating'; }
                }
            });
        }

        loadRatingsList(ev.id);
    }

    function renderEvents() {
        if (!grid) return;
        const keyword = (searchInput?.value || '').trim().toLowerCase();

        const filtered = allEvents.filter(ev => {
            const matchStatus = activeStatus === 'ALL' || ev.status_event === activeStatus;
            const matchKeyword = !keyword ||
                (ev.nama_event || '').toLowerCase().includes(keyword) ||
                (ev.lokasi || '').toLowerCase().includes(keyword) ||
                (ev.hastag || '').toLowerCase().includes(keyword) ||
                (ev.sponsorship || '').toLowerCase().includes(keyword);
            return matchStatus && matchKeyword;
        });

        if (!filtered.length) {
            grid.innerHTML = '<div class="event-empty">Belum ada event yang sesuai dengan filter saat ini.</div>';
            return;
        }

        grid.innerHTML = filtered.map(ev => `
            <article class="event-card">
                <div class="event-poster-wrap" data-id="${ev.id}">
                    <img src="${ev.poster || 'https://placehold.co/600x380/eff6ff/2563eb?text=Event+Pasar+Tiban'}" alt="${ev.nama_event}" loading="lazy">
                    <span class="event-status-badge ${statusClass(ev.status_event)}">${ev.status_event}</span>
                </div>
                <div class="event-body">
                    <h2 class="event-title">${ev.nama_event}</h2>
                    ${ev.total_rating > 0
                ? `<div class="event-rating-pill">★ ${ev.avg_rating} <span>(${ev.total_rating} ulasan)</span></div>`
                : ''}
                    <div class="event-meta">
                        <div class="event-meta-item"><span>&#128197;</span> <span>${formatTanggalIndo(ev.tanggal)}</span></div>
                        <div class="event-meta-item"><span>&#128337;</span> <span>${ev.jam_event}</span></div>
                        <div class="event-meta-item"><span>&#128205;</span> <span>${ev.lokasi}</span></div>
                    </div>
                    ${ev.deskripsi ? `<p class="event-desc">${ev.deskripsi}</p>` : ''}
                    ${ev.sponsorship ? `<div class="event-sponsor"><strong>Sponsor:</strong> ${ev.sponsorship}</div>` : ''}
                    ${ev.hastag ? `<div class="event-tags">${renderTags(ev.hastag)}</div>` : ''}
                </div>
                <div class="event-footer">
                    <button type="button" class="btn btn-outline btn-sm btn-block btn-detail-event" data-id="${ev.id}">Lihat Detail Event</button>
                </div>
            </article>
        `).join('');

        grid.querySelectorAll('.btn-detail-event, .event-poster-wrap').forEach(el => {
            el.addEventListener('click', () => {
                const ev = allEvents.find(item => Number(item.id) === Number(el.dataset.id));
                if (ev) openDetail(ev);
            });
        });
    }

    async function loadEvents(showLoading = true) {
        if (showLoading && grid) {
            grid.innerHTML = '<div class="event-empty">Memuat daftar event...</div>';
        }
        try {
            const data = await PasarAPI.getEvents();
            allEvents = Array.isArray(data) ? data : [];
            renderEvents();
        } catch {
            if (grid) grid.innerHTML = '<div class="event-empty" style="color:#be123c;">Gagal memuat daftar event.</div>';
        }
    }

    document.querySelectorAll('#eventFilterPills .event-pill').forEach(pill => {
        pill.addEventListener('click', () => {
            document.querySelectorAll('#eventFilterPills .event-pill').forEach(p => p.classList.remove('active'));
            pill.classList.add('active');
            activeStatus = pill.dataset.status;
            renderEvents();
        });
    });

    searchInput?.addEventListener('input', renderEvents);

    document.getElementById('btnCloseDetailEvent')?.addEventListener('click', closeModal);
    modal?.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeModal();
            closeDrawer();
        }
    });

    loadEvents();
});