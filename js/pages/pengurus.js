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

    async function loadPengurus() {
        const grid = document.getElementById('panitiaGrid');
        if (!grid) {
            hidePageLoading();
            return;
        }

        grid.innerHTML = '<p style="color:#64748b; text-align: center; padding: 24px;">Memuat struktur kepanitiaan...</p>';

        try {
            const listPanitia = await PasarAPI.getPanitia();
            const items = Array.isArray(listPanitia) ? listPanitia : [];

            if (!items.length) {
                grid.innerHTML = '<p style="color:#64748b; text-align: center; padding: 28px; background: #f8fafc; border-radius: 16px; border: 1px dashed #cbd5e1;">Belum ada data kepanitiaan yang terdaftar.</p>';
                return;
            }

            // --- LOGIKA PENGELOMPOKAN HIERARKI BAGAN ---
            const tier1 = []; // Penanggung Jawab
            const tier2 = []; // Pembina
            const tier3 = []; // Penasehat & Ketua
            const tier4 = []; // Sekertaris 1, Sekertaris 2, Bendahara, IT Programmer
            const tier5 = []; // Seksi-seksi / Anggota lainnya

            items.forEach(p => {
                const j = (p.jabatan || '').toLowerCase();

                if (j.includes('penanggung jawab')) {
                    tier1.push(p);
                } else if (j.includes('pembina')) {
                    tier2.push(p);
                } else if (j.includes('ketua') || j.includes('penasehat')) {
                    tier3.push(p);
                } else if (
                    j.includes('sekertaris') ||
                    j.includes('sekretaris') ||
                    j.includes('bendahara') ||
                    j.includes('programmer') ||
                    j.includes('it')
                ) {
                    tier4.push(p);
                } else {
                    tier5.push(p);
                }
            });

            // Urutkan Tier 3: Penasehat selalu di kiri (index lebih awal) daripada Ketua
            tier3.sort((a, b) => {
                const jA = (a.jabatan || '').toLowerCase();
                const jB = (b.jabatan || '').toLowerCase();
                const rankA = jA.includes('penasehat') ? 1 : 2;
                const rankB = jB.includes('penasehat') ? 1 : 2;
                return rankA - rankB;
            });

            // Urutkan Tier 4: Sekertaris 1 -> Sekertaris 2 -> Sekertaris (umum) -> Bendahara -> IT Programmer
            tier4.sort((a, b) => {
                function getRank(jabatan) {
                    const j = (jabatan || '').toLowerCase();
                    if (j.includes('1')) return 1;
                    if (j.includes('2')) return 2;
                    if (j.includes('sekertaris') || j.includes('sekretaris')) return 3;
                    if (j.includes('bendahara')) return 4;
                    if (j.includes('programmer') || j.includes('it')) return 5;
                    return 99;
                }
                return getRank(a.jabatan) - getRank(b.jabatan);
            });

            // Urutkan Tier 5: Tabungan & Keamanan di atas -> Parkir -> Lain-lain -> Bantuan (Paling bawah)
            tier5.sort((a, b) => {
                function getRank(jabatan) {
                    const j = (jabatan || '').toLowerCase();
                    if (j.includes('tabungan') || j.includes('keamanan')) return 1;
                    if (j.includes('parkir')) return 2;
                    if (j.includes('bantuan')) return 99; // Ditaruh paling bawah (nilai paling besar)
                    return 3; // Jabatan seksi lainnya berada di tengah-tengah antara parkir dan bantuan
                }
                return getRank(a.jabatan) - getRank(b.jabatan);
            });

            // Fungsi untuk membuat HTML Kartu
            function generateCard(p, isCore = false) {
                let nomor = String(p.no_hp || '').replace(/\D/g, '');
                if (nomor.startsWith('0')) {
                    nomor = '62' + nomor.slice(1);
                }

                const pesanWa = `Halo ${p.nama || 'Pengurus'}, saya ingin bertanya seputar Pasar Tiban Bangetayu Kulon.`;
                const waLink = nomor
                    ? `https://wa.me/${nomor}?text=${encodeURIComponent(pesanWa)}`
                    : '#';

                const inisial = encodeURIComponent((p.nama || 'P').trim().charAt(0).toUpperCase() || 'P');
                const fallbackFoto = `https://placehold.co/150x150/eff6ff/2563eb?text=${inisial}`;
                const fotoUrl = p.foto || fallbackFoto;

                // Tambahkan class 'is-core' untuk jajaran inti level atas
                const coreClass = isCore ? 'is-core' : '';

                return `
                    <article class="panitia-card ${coreClass}">
                        <div class="foto-wrap">
                            <img src="${escapeHtml(fotoUrl)}" alt="${escapeHtml(p.nama || 'Pengurus')}" class="panitia-foto" loading="lazy"
                                onerror="this.onerror=null;this.src='${fallbackFoto}';">
                        </div>
                        <div class="panitia-info">
                            <h4 class="panitia-nama">${escapeHtml(p.nama || '-')}</h4>
                            <div class="panitia-jabatan">${escapeHtml(p.jabatan || '-')}</div>
                            <div class="panitia-bidang">${escapeHtml(p.bidang || '-')}</div>
                        </div>
                        <a href="${waLink}" target="_blank" rel="noopener" class="panitia-btn">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right:6px;"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg>
                            Hubungi
                        </a>
                    </article>
                `;
            }

            // Menyusun HTML ke dalam format Bagan (Org Chart)
            let html = '';
            if (tier1.length) html += `<div class="org-level">${tier1.map(p => generateCard(p, true)).join('')}</div>`;
            if (tier2.length) html += `<div class="org-level">${tier2.map(p => generateCard(p, true)).join('')}</div>`;
            if (tier3.length) html += `<div class="org-level">${tier3.map(p => generateCard(p, true)).join('')}</div>`;
            if (tier4.length) html += `<div class="org-level tier-4-grid">${tier4.map(p => generateCard(p, false)).join('')}</div>`;
            if (tier5.length) html += `<div class="org-level tier-grid">${tier5.map(p => generateCard(p, false)).join('')}</div>`;

            // Ubah class penampung dari grid biasa menjadi struktur bagan
            grid.className = 'org-chart-container';
            grid.innerHTML = html;

        } catch (err) {
            console.error('Gagal memuat data kepanitiaan:', err);
            grid.innerHTML = '<p style="color:#e11d48; text-align: center; padding: 24px;">Gagal memuat struktur kepanitiaan. Silakan muat ulang halaman.</p>';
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
    }

    document.addEventListener('DOMContentLoaded', () => {
        document.body.style.overflow = '';
        initMobileDrawer();
        loadPengurus();
    });
})();