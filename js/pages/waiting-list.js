(function () {
    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function hidePageLoading() {
        const loader = document.getElementById('pageLoadingOverlay');
        if (!loader) return;
        loader.classList.add('is-hidden');
    }

    async function loadWaitingList() {
        const grid = document.getElementById('waitingListGrid');
        const count = document.getElementById('wlTotalCount');

        if (grid) grid.innerHTML = '<div class="wl-empty">Memuat daftar antrian...</div>';

        try {
            const list = await PasarAPI.getWaitingList();
            const items = Array.isArray(list) ? list : [];

            if (count) count.textContent = `${items.length} Calon Pelapak`;

            if (!grid) return;
            if (!items.length) {
                grid.innerHTML = '<div class="wl-empty">Belum ada antrian saat ini. Jadilah yang pertama!</div>';
                return;
            }

            grid.innerHTML = items.map(w => `
                <div class="wl-card">
                    <div class="wl-card-header">
                        <h4 class="wl-name">${escapeHtml(w.nama_lengkap)}</h4>
                        <span class="wl-queue-number">Antrian #${escapeHtml(w.nomor_urut)}</span>
                    </div>
                    <p class="wl-product">${escapeHtml(w.jenis_jualan)}</p>
                </div>
            `).join('');
        } catch (err) {
            console.error('Gagal memuat waiting list:', err);
            if (grid) grid.innerHTML = '<div class="wl-empty" style="color:#e11d48; border-color:#fda4af;">Gagal memuat antrian data.</div>';
        } finally {
            hidePageLoading();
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
        document.body.style.overflow = '';
        initMobileDrawer();
        loadWaitingList();

        const form = document.getElementById('formWaitingList');
        if (form) {
            form.addEventListener('submit', async (e) => {
                e.preventDefault();
                const btn = document.getElementById('btnSubmitWl');
                if (btn) {
                    btn.disabled = true;
                    btn.textContent = 'Mendaftar...';
                }

                try {
                    const res = await PasarAPI.joinWaitingList({
                        nama_lengkap: document.getElementById('wlNama').value,
                        jenis_jualan: document.getElementById('wlJualan').value,
                        alamat: document.getElementById('wlAlamat').value,
                        no_hp: document.getElementById('wlHp').value
                    });

                    form.reset();
                    alert(`Pendaftaran Berhasil!\n\nAnda masuk ke dalam antrian WAITING LIST dengan Nomor Urut: ${res.nomor_urut}.\n\nPanitia akan menghubungi nomor WA Anda jika ada lapak yang tersedia.`);
                    loadWaitingList();
                } catch (err) {
                    alert('Gagal mendaftar: ' + err.message);
                } finally {
                    if (btn) {
                        btn.disabled = false;
                        btn.textContent = 'Kirim Pendaftaran Antrian';
                    }
                }
            });
        }
    });
})();