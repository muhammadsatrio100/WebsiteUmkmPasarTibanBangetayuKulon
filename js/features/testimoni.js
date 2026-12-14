(function () {
    function notify(type, message) {
        if (window.PasarToast && typeof PasarToast[type] === 'function') {
            PasarToast[type](message);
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

    function getInitials(nama) {
        return String(nama || '?')
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map(w => w[0] || '')
            .join('')
            .toUpperCase() || '?';
    }

    function renderStars(n) {
        const rating = Math.max(1, Math.min(5, Number(n) || 5));
        return '★'.repeat(rating) + '☆'.repeat(5 - rating);
    }

    async function initTestimoni() {
        const grid = document.getElementById('testimoniGrid');
        if (!grid) return;

        grid.innerHTML = '<p style="color:#64748b;grid-column:1/-1;text-align:center;padding:24px 0;">Memuat testimoni pedagang...</p>';

        try {
            const data = await PasarAPI.getTestimoni();
            const list = Array.isArray(data) ? data : [];

            grid.innerHTML = list.length ? list.map(t => {
                const nama = escapeHtml(t.nama_pedagang || 'Pedagang');
                const isi = escapeHtml(t.isi_testimoni || '-');
                const lapak = escapeHtml(t.nomor_lapak || '-');
                const jenis = escapeHtml(t.jenis_jualan || 'Umum');
                const rating = Math.max(1, Math.min(5, Number(t.rating) || 5));

                return `
        <article class="testi-card">
          <div class="testi-stars" aria-label="Rating ${rating} dari 5">${renderStars(rating)}</div>
          <p class="testi-quote">"${isi}"</p>
          <div class="testi-author">
            <div class="testi-avatar" aria-hidden="true">${escapeHtml(getInitials(t.nama_pedagang))}</div>
            <div>
              <strong>${nama}</strong>
              <small>Lapak ${lapak} &bull; ${jenis}</small>
            </div>
          </div>
        </article>
      `;
            }).join('') : '<p style="color:#64748b;grid-column:1/-1;text-align:center;padding:24px 0;">Belum ada testimoni pedagang.</p>';
        } catch (err) {
            console.error('Gagal memuat testimoni:', err);
            grid.innerHTML = '<p style="color:#e11d48;grid-column:1/-1;text-align:center;padding:24px 0;">Gagal memuat testimoni. Silakan muat ulang halaman.</p>';
            notify('error', 'Gagal memuat testimoni. Periksa koneksi internet Anda.');
        }
    }

    function initMobileDrawer() {
        const btnMenu = document.getElementById('btnMobileMenu');
        const btnClose = document.getElementById('btnCloseDrawer');
        const drawer = document.getElementById('mobileDrawer');
        const overlay = document.getElementById('drawerOverlay');

        if (!drawer || !overlay) return;

        function toggleDrawer(open) {
            drawer.classList.toggle('open', open);
            overlay.classList.toggle('open', open);
            drawer.setAttribute('aria-hidden', String(!open));
            if (btnMenu) btnMenu.setAttribute('aria-expanded', String(open));
            document.body.style.overflow = open ? 'hidden' : '';
        }

        if (btnMenu) btnMenu.addEventListener('click', () => toggleDrawer(true));
        if (btnClose) btnClose.addEventListener('click', () => toggleDrawer(false));
        overlay.addEventListener('click', () => toggleDrawer(false));

        document.querySelectorAll('.drawer-item, .drawer-login').forEach(link => {
            link.addEventListener('click', () => toggleDrawer(false));
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && drawer.classList.contains('open')) {
                toggleDrawer(false);
            }
        });
    }

    document.addEventListener('DOMContentLoaded', () => {
        initTestimoni();
        initMobileDrawer();
    });
})();