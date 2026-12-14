(function () {
    const DEFAULT_IMG = 'https://placehold.co/400x260/2563eb/ffffff?text=Pasar+Tiban';
    const HANGUS_LOCK_KEY = 'ptbk_hangus_lock_v1';
    const PAGE_SIZE_PRODUK = 8;
    const PAGE_SIZE_LAPAK = 12;

    let cachedProduk = [];
    let cachedLapakSemua = [];
    let cachedRamadhanPendaftar = [];
    let liburByLapakId = new Map();
    let currentProdukPage = 1;
    let currentLapakPage = 1;

    function notify(type, message) {
        if (window.PasarToast && typeof PasarToast[type] === 'function') {
            PasarToast[type](message);
        } else {
            alert(message);
        }
    }

    function hidePageLoading() {
        const loader = document.getElementById('pageLoadingOverlay');
        if (!loader) return;
        loader.classList.add('is-hidden');
    }

    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function formatTglSingkat(tgl) {
        if (!tgl) return '';
        const d = new Date(`${tgl}T00:00:00`);
        if (Number.isNaN(d.getTime())) return tgl;
        return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
    }

    function formatHargaLabel(produk) {
        if (typeof PasarAPI.formatHargaProduk === 'function') {
            return PasarAPI.formatHargaProduk(produk);
        }
        return PasarAPI.formatRupiah(produk.harga);
    }

    function formatWaLink(noHp, produk) {
        let nomor = String(noHp || '').replace(/\D/g, '');
        if (nomor.startsWith('0')) {
            nomor = '62' + nomor.slice(1);
        }

        const hargaText = formatHargaLabel(produk);
        const varianText = produk.varian_lain ? ` (Varian: ${produk.varian_lain})` : '';
        const pesan = `Halo *${produk.nama_pedagang}* (Lapak ${produk.nomor_lapak}), saya ingin pesan *${produk.nama}*${varianText} (${hargaText}) dari katalog Pasar Tiban Bangetayu Kulon.`;
        return `https://wa.me/${nomor}?text=${encodeURIComponent(pesan)}`;
    }

    function renderPaginationControls(container, totalItems, pageSize, currentPage, onPageChange) {
        if (!container) return;

        if (!totalItems || totalItems <= pageSize) {
            container.innerHTML = '';
            return;
        }

        const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
        const safePage = Math.min(Math.max(1, currentPage), totalPages);
        const startItem = (safePage - 1) * pageSize + 1;
        const endItem = Math.min(totalItems, safePage * pageSize);

        const maxVisible = 5;
        let startPage = Math.max(1, safePage - Math.floor(maxVisible / 2));
        let endPage = Math.min(totalPages, startPage + maxVisible - 1);
        if (endPage - startPage + 1 < maxVisible) {
            startPage = Math.max(1, endPage - maxVisible + 1);
        }

        let buttonsHtml = `
            <button type="button" class="page-btn" data-page="${safePage - 1}" ${safePage <= 1 ? 'disabled' : ''} aria-label="Halaman sebelumnya">&laquo;</button>
        `;

        if (startPage > 1) {
            buttonsHtml += `<button type="button" class="page-btn" data-page="1">1</button>`;
            if (startPage > 2) {
                buttonsHtml += `<span class="pagination-info" style="padding:0 4px;">...</span>`;
            }
        }

        for (let i = startPage; i <= endPage; i++) {
            buttonsHtml += `
                <button type="button" class="page-btn ${i === safePage ? 'active' : ''}" data-page="${i}" ${i === safePage ? 'aria-current="page"' : ''}>${i}</button>
            `;
        }

        if (endPage < totalPages) {
            if (endPage < totalPages - 1) {
                buttonsHtml += `<span class="pagination-info" style="padding:0 4px;">...</span>`;
            }
            buttonsHtml += `<button type="button" class="page-btn" data-page="${totalPages}">${totalPages}</button>`;
        }

        buttonsHtml += `
            <button type="button" class="page-btn" data-page="${safePage + 1}" ${safePage >= totalPages ? 'disabled' : ''} aria-label="Halaman berikutnya">&raquo;</button>
        `;

        container.innerHTML = `
            <div class="pagination-info">Menampilkan ${startItem}–${endItem} dari ${totalItems} data (Hal. ${safePage}/${totalPages})</div>
            <div class="pagination-controls">${buttonsHtml}</div>
        `;

        container.querySelectorAll('button[data-page]').forEach(btn => {
            btn.addEventListener('click', () => {
                const targetPage = Number(btn.getAttribute('data-page'));
                if (!Number.isNaN(targetPage) && targetPage >= 1 && targetPage <= totalPages && targetPage !== safePage) {
                    onPageChange(targetPage);
                }
            });
        });
    }

    function isAbsenTidakHadir(status) {
        const st = String(status || '').trim().toLowerCase();
        return st === 'izin' || st === 'kosong';
    }

    function loadHangusLocks() {
        try {
            return JSON.parse(localStorage.getItem(HANGUS_LOCK_KEY) || '{}');
        } catch {
            return {};
        }
    }

    function saveHangusLocks(locks) {
        try {
            localStorage.setItem(HANGUS_LOCK_KEY, JSON.stringify(locks));
        } catch {
            // Abaikan jika storage penuh atau diblokir
        }
    }

    function getLapakIdentitySignature(lapak) {
        const noLapak = String(lapak.nomor_lapak || '').trim().toLowerCase();
        const namaPedagang = String(lapak.nama_pedagang || '').trim().toLowerCase();
        return `${noLapak}|${namaPedagang}`;
    }

    function getAbsenSignature(rowsLapak) {
        return rowsLapak
            .filter(r => isAbsenTidakHadir(r.status))
            .map(r => `${String(r.id || '')}:${String(r.tanggal || '')}:${String(r.status || '').trim().toLowerCase()}`)
            .sort()
            .join(';');
    }

    function hasThreeConsecutiveAbsen(rowsLapak) {
        let streak = 0;
        for (const row of rowsLapak) {
            if (isAbsenTidakHadir(row.status)) {
                streak++;
                if (streak >= 3) return true;
            } else {
                streak = 0;
            }
        }
        return false;
    }

    function getLatestStreakTidakHadir(rowsLapak) {
        let streak = 0;
        for (const row of rowsLapak) {
            if (isAbsenTidakHadir(row.status)) {
                streak++;
            } else {
                break;
            }
        }
        return streak;
    }

    function hitungStatusLapak(lapak, absensiList, locks) {
        const lapakKey = String(lapak.id);
        const currentIdentity = getLapakIdentitySignature(lapak);

        const rowsNewestFirst = absensiList
            .filter(a => String(a.lapak_id) === lapakKey)
            .sort((a, b) => {
                const tglCmp = String(b.tanggal || '').localeCompare(String(a.tanggal || ''));
                if (tglCmp !== 0) return tglCmp;
                return Number(b.id || 0) - Number(a.id || 0);
            });

        const rowsChronological = [...rowsNewestFirst].reverse();
        const pernahTigaKali = Boolean(lapak.hangus) || hasThreeConsecutiveAbsen(rowsChronological);
        const absenSignature = getAbsenSignature(rowsChronological);

        const existingLock = locks[lapakKey];
        let isLockedHangus = false;

        if (existingLock) {
            const samaIdentitasLapak = existingLock.identity === currentIdentity;
            const ketidakhadiranBelumDibatalkan = existingLock.absenSig === absenSignature;

            if (samaIdentitasLapak && ketidakhadiranBelumDibatalkan && pernahTigaKali) {
                isLockedHangus = true;
            } else {
                delete locks[lapakKey];
            }
        }

        if (!isLockedHangus && pernahTigaKali) {
            isLockedHangus = true;
            locks[lapakKey] = {
                identity: currentIdentity,
                absenSig: absenSignature
            };
        }

        if (isLockedHangus) {
            return {
                code: 'HANGUS',
                label: 'Hangus (3x Izin / Tidak Hadir)',
                badgeClass: 'hangus',
                cardClass: 'is-hangus'
            };
        }

        const latestStreak = getLatestStreakTidakHadir(rowsNewestFirst);
        if (latestStreak === 2) {
            return {
                code: 'WARNING',
                label: 'Warning (2x Izin / Tidak Hadir)',
                badgeClass: 'warning',
                cardClass: 'is-warning'
            };
        }

        return {
            code: 'AKTIF',
            label: 'Aktif',
            badgeClass: 'aktif',
            cardClass: ''
        };
    }

    function renderProduk(options = {}) {
        const katalogGrid = document.getElementById('katalogGrid');
        const paginationEl = document.getElementById('katalogPagination');
        if (!katalogGrid) return;

        const q = (document.getElementById('searchProduk')?.value || '').trim().toLowerCase();
        const selectedKategori = (document.getElementById('filterKategori')?.value || 'ALL').trim().toLowerCase();

        let filtered = cachedProduk.filter(p => {
            const kategoriProduk = (p.kategori || 'Makanan').trim();
            const cocokKategori = selectedKategori === 'all' || kategoriProduk.toLowerCase() === selectedKategori;
            const text = `${p.nama} ${kategoriProduk} ${p.varian_lain || ''} ${p.deskripsi} ${p.nama_pedagang} ${p.jenis_jualan} ${p.nomor_lapak}`.toLowerCase();
            return cocokKategori && text.includes(q);
        });

        filtered.sort((a, b) => {
            const lapakA = String(a.nomor_lapak || '');
            const lapakB = String(b.nomor_lapak || '');

            const numA = parseInt(lapakA.replace(/\D/g, ''), 10) || 9999;
            const numB = parseInt(lapakB.replace(/\D/g, ''), 10) || 9999;

            if (numA !== numB) {
                return numA - numB;
            }
            return lapakA.localeCompare(lapakB);
        });

        const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE_PRODUK));
        if (currentProdukPage > totalPages) currentProdukPage = totalPages;

        const startIdx = (currentProdukPage - 1) * PAGE_SIZE_PRODUK;
        const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE_PRODUK);

        katalogGrid.innerHTML = pageItems.length ? pageItems.map(p => {
            const kategori = (p.kategori || 'Makanan').trim();
            const isLibur = liburByLapakId.has(Number(p.lapak_id));
            const varianClean = String(p.varian_lain || '').trim();
            return `
      <article class="product-card" data-product-id="${p.id}">
        <div class="product-img-wrap">
          <img src="${p.foto || DEFAULT_IMG}" alt="${escapeHtml(p.nama)}" loading="lazy"
            onerror="this.onerror=null;this.src='${DEFAULT_IMG}';">
          <span class="product-cat-badge">${escapeHtml(kategori)}</span>
        </div>
        <div class="product-body">
          <h4>${escapeHtml(p.nama)}</h4>
          <div class="product-price">${escapeHtml(formatHargaLabel(p))}</div>
          ${varianClean ? `<p class="product-variants" style="font-size:0.78rem;color:#1e3a8a;font-weight:600;margin:2px 0 4px;">Varian: ${escapeHtml(varianClean)}</p>` : ''}
          <p class="product-desc">${escapeHtml(p.deskripsi || '-')}</p>
          
          <div class="product-meta">
            <span class="lapak-pill">Lapak ${escapeHtml(p.nomor_lapak)}</span>
            ${isLibur ? '<span class="lapak-libur-pill">Libur</span>' : ''}
            <strong class="pedagang-name">${escapeHtml(p.nama_pedagang)}</strong>
          </div>
          <a href="${formatWaLink(p.no_hp, p)}" target="_blank" rel="noopener" class="btn btn-wa btn-block">
            Beli via WhatsApp
          </a>
        </div>
      </article>
    `;
        }).join('') : '<p style="color:#64748b; grid-column: 1 / -1; text-align: center; padding: 20px;">Belum ada produk yang sesuai pencarian atau kategori.</p>';

        renderPaginationControls(paginationEl, filtered.length, PAGE_SIZE_PRODUK, currentProdukPage, (nextPage) => {
            currentProdukPage = nextPage;
            renderProduk({ scrollToSection: true });
        });

        if (options.scrollToSection) {
            document.getElementById('katalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }

    function renderLapak(options = {}) {
        const lapakGrid = document.getElementById('lapakGrid');
        const paginationEl = document.getElementById('lapakPagination');
        if (!lapakGrid) return;

        const selectedStatus = (document.getElementById('filterStatusLapak')?.value || 'ALL').trim().toUpperCase();
        const q = (document.getElementById('searchLapak')?.value || '').trim().toLowerCase();

        let filtered = cachedLapakSemua.filter(l => {
            const cocokStatus = selectedStatus === 'ALL'
                || (selectedStatus === 'LIBUR' ? Boolean(l._libur) : l._status?.code === selectedStatus);
            const teks = `${l.nomor_lapak || ''} ${l.nama_pedagang || ''} ${l.jenis_jualan || ''}`.toLowerCase();
            const cocokCari = !q || teks.includes(q);
            return cocokStatus && cocokCari;
        });

        filtered.sort((a, b) => {
            const lapakA = String(a.nomor_lapak || '');
            const lapakB = String(b.nomor_lapak || '');

            const numA = parseInt(lapakA.replace(/\D/g, ''), 10) || 9999;
            const numB = parseInt(lapakB.replace(/\D/g, ''), 10) || 9999;

            if (numA !== numB) {
                return numA - numB;
            }
            return lapakA.localeCompare(lapakB);
        });

        const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE_LAPAK));
        if (currentLapakPage > totalPages) currentLapakPage = totalPages;

        const startIdx = (currentLapakPage - 1) * PAGE_SIZE_LAPAK;
        const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE_LAPAK);

        lapakGrid.innerHTML = pageItems.length ? pageItems.map(l => {
            const st = l._status || { code: 'AKTIF', label: 'Aktif', badgeClass: 'aktif', cardClass: '' };
            const isLibur = Boolean(l._libur);
            const cardCls = st.code === 'HANGUS'
                ? st.cardClass
                : (isLibur ? 'is-libur' : st.cardClass);

            const tglLibur = isLibur ? formatTglSingkat(l._libur.tanggal) : '';
            const liburBadge = isLibur
                ? `<span class="lapak-status-badge libur">Libur${tglLibur ? ' (' + escapeHtml(tglLibur) + ')' : ''}</span>`
                : '';

            const badgesHtml = isLibur && st.code === 'AKTIF'
                ? liburBadge
                : `<div class="lapak-badge-group"><span class="lapak-status-badge ${st.badgeClass}">${escapeHtml(st.label)}</span>${liburBadge}</div>`;

            return `
      <article class="lapak-card is-clickable ${cardCls}" data-lapak-id="${l.id}" title="Klik untuk melihat rekap kehadiran">
        <h4>Lapak ${escapeHtml(l.nomor_lapak)}</h4>
        <strong>${escapeHtml(l.nama_pedagang)}</strong>
        <p>${escapeHtml(l.jenis_jualan)}</p>
        ${badgesHtml}
        <span class="lapak-card-hint">Lihat Rekap Kehadiran &rarr;</span>
      </article>
    `;
        }).join('') : '<p style="color:#64748b; grid-column: 1 / -1; text-align: center; padding: 20px;">Tidak ada lapak yang sesuai filter atau pencarian.</p>';

        renderPaginationControls(paginationEl, filtered.length, PAGE_SIZE_LAPAK, currentLapakPage, (nextPage) => {
            currentLapakPage = nextPage;
            renderLapak({ scrollToSection: true });
        });

        if (options.scrollToSection) {
            document.getElementById('lapak-aktif')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }

    function renderRamadhanSection(cfg, pendaftarList) {
        const section = document.getElementById('lapakRamadhanSection');
        const grid = document.getElementById('ramadhanGrid');
        const titleEl = document.getElementById('ramadhanSectionTitle');
        const navLink = document.getElementById('navLapakRamadhan');
        const drawerLink = document.getElementById('drawerLapakRamadhan');
        if (!section || !grid) return;

        const isOpen = Boolean(cfg && cfg.is_open);
        const judul = (cfg && cfg.judul) ? cfg.judul : 'Lapak Ramadhan';
        const tarif = Number(cfg?.tarif_retribusi ?? 0);

        if (!isOpen) {
            section.classList.add('hidden');
            navLink?.classList.add('hidden');
            drawerLink?.classList.add('hidden');
            grid.innerHTML = '';
            return;
        }

        section.classList.remove('hidden');
        navLink?.classList.remove('hidden');
        drawerLink?.classList.remove('hidden');

        if (titleEl) titleEl.textContent = tarif > 0 ? `${judul} • Retribusi ${PasarAPI.formatRupiah(tarif)}/hari` : judul;
        if (navLink) navLink.textContent = judul;
        if (drawerLink) drawerLink.textContent = judul;

        cachedRamadhanPendaftar = Array.isArray(pendaftarList) ? pendaftarList : [];

        let sortedRamadhan = [...cachedRamadhanPendaftar];
        sortedRamadhan.sort((a, b) => {
            const lapakA = String(a.nomor_lapak || '');
            const lapakB = String(b.nomor_lapak || '');

            const numA = parseInt(lapakA.replace(/\D/g, ''), 10) || 9999;
            const numB = parseInt(lapakB.replace(/\D/g, ''), 10) || 9999;

            if (numA !== numB) {
                return numA - numB;
            }
            return lapakA.localeCompare(lapakB);
        });

        grid.innerHTML = sortedRamadhan.length
            ? sortedRamadhan.map(p => {
                const isMenunggu = (p.status_validasi || 'Menunggu') !== 'Disetujui' || !p.nomor_lapak;
                const isHangus = p.status_lapak === 'Hangus';
                const cardCls = isHangus ? 'is-hangus' : '';
                const labelLapak = p.nomor_lapak ? `Lapak ${escapeHtml(p.nomor_lapak)}` : 'Menunggu Validasi Admin';
                const statusText = isMenunggu
                    ? '<span class="lapak-status-badge" style="background:#fef3c7;color:#92400e;border:1px solid #fde68a;">Menunggu Validasi</span>'
                    : (isHangus
                        ? '<span class="lapak-status-badge hangus">Hangus (3x Tidak Berangkat)</span>'
                        : '<span class="lapak-status-badge aktif">Aktif</span>');

                return `
                    <article class="lapak-card is-clickable ${cardCls}" data-ramadhan-id="${p.id}" style="${isHangus ? '' : 'border-top: 3px solid #059669;'}" title="Klik untuk melihat rekap kehadiran Ramadhan">
                      <h4 style="${isHangus ? '' : 'color:#059669;'}">${labelLapak}</h4>
                      <strong>${escapeHtml(p.nama_lengkap)}</strong>
                      <p>${escapeHtml(p.jenis_jualan)}</p>
                      ${statusText}
                      <span class="lapak-card-hint" style="${isHangus ? '' : 'color:#059669;'}">Lihat Absensi Ramadhan &rarr;</span>
                    </article>
                `;
            }).join('')
            : '<p style="color:#64748b; grid-column: 1 / -1; text-align: center; padding: 16px;">Belum ada pelapak Ramadhan terdaftar. Silakan klik tombol daftar di atas.</p>';
    }

    async function initLanding() {
        const katalogGrid = document.getElementById('katalogGrid');
        const lapakGrid = document.getElementById('lapakGrid');

        if (katalogGrid) katalogGrid.innerHTML = '<p style="color:#64748b; grid-column: 1 / -1; text-align: center; padding: 20px;">Memuat katalog produk...</p>';
        if (lapakGrid) lapakGrid.innerHTML = '<p style="color:#64748b; grid-column: 1 / -1; text-align: center; padding: 20px;">Memuat daftar lapak...</p>';

        try {
            const [lapakList, produkList, panitiaList, absensiList, ramadhanCfg, ramadhanPendaftar, lapakLiburList] = await Promise.all([
                PasarAPI.getLapak(),
                PasarAPI.getProduk(),
                PasarAPI.getPanitia(),
                PasarAPI.getAbsensi().catch(() => []),
                PasarAPI.getRamadhanConfig ? PasarAPI.getRamadhanConfig().catch(() => ({ is_open: false })) : Promise.resolve({ is_open: false }),
                PasarAPI.getRamadhanPendaftar ? PasarAPI.getRamadhanPendaftar().catch(() => []) : Promise.resolve([]),
                PasarAPI.getLapakLibur ? PasarAPI.getLapakLibur().catch(() => []) : Promise.resolve([])
            ]);

            liburByLapakId = new Map();
            (Array.isArray(lapakLiburList) ? lapakLiburList : []).forEach(lb => {
                liburByLapakId.set(Number(lb.lapak_id), lb);
            });

            const allLapak = Array.isArray(lapakList) ? lapakList : [];
            const allAbsensi = Array.isArray(absensiList) ? absensiList : [];
            const hangusLocks = loadHangusLocks();

            cachedLapakSemua = allLapak.map(l => ({
                ...l,
                _status: hitungStatusLapak(l, allAbsensi, hangusLocks),
                _libur: liburByLapakId.get(Number(l.id)) || null
            }));
            saveHangusLocks(hangusLocks);

            const lapakAktif = cachedLapakSemua.filter(l => l._status.code !== 'HANGUS');
            cachedProduk = Array.isArray(produkList) ? produkList : [];

            const pedagangUnik = new Set(
                lapakAktif.map(l => {
                    const nama = String(l.nama_pedagang || '').trim().toLowerCase();
                    let wa = String(l.no_hp || '').replace(/\D/g, '');
                    if (wa.startsWith('0')) wa = '62' + wa.slice(1);
                    return `${nama}|${wa}`;
                })
            );

            const elLapak = document.getElementById('statLapakAktif');
            if (elLapak) elLapak.textContent = lapakAktif.length;

            const elPedagang = document.getElementById('statJumlahPedagang');
            if (elPedagang) elPedagang.textContent = pedagangUnik.size;

            const elPanitia = document.getElementById('statJumlahPanitia');
            if (elPanitia) elPanitia.textContent = panitiaList.length;

            const elProduk = document.getElementById('statTotalProduk');
            if (elProduk) elProduk.textContent = cachedProduk.length;

            renderProduk();
            renderLapak();
            renderRamadhanSection(ramadhanCfg, ramadhanPendaftar);
        } catch (err) {
            console.error('Gagal memuat data landing page:', err);
            if (katalogGrid) katalogGrid.innerHTML = '<p style="color:#e11d48; grid-column: 1 / -1; text-align: center; padding: 20px;">Gagal memuat katalog produk. Silakan muat ulang halaman.</p>';
            if (lapakGrid) lapakGrid.innerHTML = '<p style="color:#e11d48; grid-column: 1 / -1; text-align: center; padding: 20px;">Gagal memuat daftar lapak.</p>';
            notify('error', 'Gagal memuat data pasar. Periksa koneksi internet Anda.');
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

    function initProductModal() {
        const modal = document.getElementById('productModal');
        const backdrop = document.getElementById('productModalBackdrop');
        const btnClose = document.getElementById('btnCloseProductModal');
        const katalogGrid = document.getElementById('katalogGrid');

        if (!modal || !katalogGrid) return;

        function openModal(produk) {
            const kategori = (produk.kategori || 'Makanan').trim();
            const isLibur = liburByLapakId.has(Number(produk.lapak_id));
            const imgEl = document.getElementById('modalProdukFoto');
            if (imgEl) {
                imgEl.src = produk.foto || DEFAULT_IMG;
                imgEl.alt = produk.nama;
                imgEl.onerror = () => { imgEl.src = DEFAULT_IMG; };
            }

            document.getElementById('modalProdukKategori').textContent = kategori;
            document.getElementById('modalProdukNama').textContent = produk.nama;
            document.getElementById('modalProdukHarga').textContent = formatHargaLabel(produk);

            const varianEl = document.getElementById('modalProdukVarian');
            const varianClean = String(produk.varian_lain || '').trim();
            if (varianEl) {
                if (varianClean) {
                    varianEl.textContent = `Varian lainnya: ${varianClean}`;
                    varianEl.classList.remove('hidden');
                } else {
                    varianEl.textContent = '';
                    varianEl.classList.add('hidden');
                }
            }

            document.getElementById('modalProdukDeskripsi').textContent = produk.deskripsi || 'Tidak ada deskripsi tambahan.';

            document.getElementById('modalProdukLapak').textContent = isLibur
                ? `Lapak ${produk.nomor_lapak} • Libur`
                : `Lapak ${produk.nomor_lapak}`;
            document.getElementById('modalProdukPedagang').textContent = produk.nama_pedagang;
            document.getElementById('modalProdukWa').href = formatWaLink(produk.no_hp, produk);

            modal.classList.add('open');
            modal.setAttribute('aria-hidden', 'false');
            document.body.style.overflow = 'hidden';
        }

        function closeModal() {
            modal.classList.remove('open');
            modal.setAttribute('aria-hidden', 'true');
            document.body.style.overflow = '';
        }

        katalogGrid.addEventListener('click', (e) => {
            if (e.target.closest('.btn-wa')) return;
            const card = e.target.closest('.product-card');
            if (!card) return;

            const id = card.getAttribute('data-product-id');
            const produk = cachedProduk.find(p => String(p.id) === String(id));
            if (produk) openModal(produk);
        });

        if (btnClose) btnClose.addEventListener('click', closeModal);
        if (backdrop) backdrop.addEventListener('click', closeModal);
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && modal.classList.contains('open')) {
                closeModal();
            }
        });
    }

    function initLapakRekapModal() {
        const modal = document.getElementById('lapakRekapModal');
        const backdrop = document.getElementById('lapakRekapBackdrop');
        const btnClose = document.getElementById('btnCloseLapakRekapModal');
        const lapakGrid = document.getElementById('lapakGrid');
        const titleEl = document.getElementById('rekapLapakTitle');
        const subEl = document.getElementById('rekapLapakSub');
        const contentEl = document.getElementById('lapakRekapContent');

        if (!modal || !lapakGrid || !contentEl) return;

        function statusBadge(status) {
            const st = String(status || 'Kosong');
            const lower = st.toLowerCase();
            const cls = lower === 'berangkat'
                ? 'rekap-status-berangkat'
                : (lower === 'izin' ? 'rekap-status-izin' : 'rekap-status-kosong');
            return `<span class="rekap-status-pill ${cls}">${escapeHtml(st)}</span>`;
        }

        function buildSectionHtml(judul, rows, labelNominal) {
            const berangkat = rows.filter(r => r.status === 'Berangkat').length;
            const izin = rows.filter(r => r.status === 'Izin').length;
            const kosong = rows.filter(r => r.status === 'Kosong').length;

            const detailRowsHtml = rows.length
                ? rows.map(r => {
                    const nominal = Number(r.tagihan || 0);
                    const isLunas = r.status === 'Berangkat' || r.status === 'Izin' || Number(r.is_lunas) === 1;
                    const ketBayar = nominal > 0
                        ? `${PasarAPI.formatRupiah(nominal)} (${isLunas ? 'Lunas' : 'Belum Lunas'})`
                        : 'Rp 0';
                    return `
                        <div class="lapak-rekap-row">
                            <div>
                                <strong>${escapeHtml(r.tanggal)}</strong>
                                <div style="font-size:0.75rem;color:#64748b;">${escapeHtml(labelNominal)}: ${escapeHtml(ketBayar)}</div>
                            </div>
                            <div class="lapak-rekap-row-right">
                                ${statusBadge(r.status)}
                            </div>
                        </div>
                    `;
                }).join('')
                : '<p style="color:#64748b;font-size:0.84rem;text-align:center;padding:12px 0;">Belum ada catatan kehadiran.</p>';

            return `
                <div class="lapak-rekap-section">
                    <h4>${escapeHtml(judul)} (${rows.length}x)</h4>
                    <div class="lapak-rekap-summary">
                        <div class="lapak-rekap-stat">
                            <small>Berangkat</small>
                            <strong style="color:#15803d;">${berangkat}x</strong>
                        </div>
                        <div class="lapak-rekap-stat">
                            <small>Izin</small>
                            <strong style="color:#b45309;">${izin}x</strong>
                        </div>
                        <div class="lapak-rekap-stat">
                            <small>Kosong</small>
                            <strong style="color:#be123c;">${kosong}x</strong>
                        </div>
                    </div>
                    <div class="lapak-rekap-list">
                        ${detailRowsHtml}
                    </div>
                </div>
            `;
        }

        async function openRekap(lapak) {
            const stLabel = lapak._status?.label ? ` • Status: ${lapak._status.label}` : '';
            const liburLabel = lapak._libur ? ` • Libur (${formatTglSingkat(lapak._libur.tanggal)})` : '';
            if (titleEl) titleEl.textContent = `Lapak ${lapak.nomor_lapak} — ${lapak.nama_pedagang}`;
            if (subEl) subEl.textContent = `Jenis Jualan: ${lapak.jenis_jualan || '-'}${stLabel}${liburLabel}`;
            contentEl.innerHTML = '<p style="color:#64748b;font-size:0.88rem;text-align:center;padding:16px 0;">Memuat rekapan kehadiran...</p>';

            modal.classList.add('open');
            modal.setAttribute('aria-hidden', 'false');
            document.body.style.overflow = 'hidden';

            try {
                const absensiList = await PasarAPI.getAbsensi({ lapak_id: lapak.id });
                const list = Array.isArray(absensiList) ? absensiList : [];

                const pasarPagiRows = list.filter(a => (a.jenis || 'Jualan') === 'Jualan');
                const jumpaPelapakRows = list.filter(a => a.jenis === 'Jumpa Pelapak');

                contentEl.innerHTML =
                    buildSectionHtml('1. Kehadiran Pasar Pagi (Jualan)', pasarPagiRows, 'Retribusi') +
                    buildSectionHtml('2. Kehadiran Jumpa Pelapak', jumpaPelapakRows, 'Denda');
            } catch (err) {
                contentEl.innerHTML = `<p style="color:#be123c;font-size:0.86rem;text-align:center;padding:12px 0;">Gagal memuat rekapan: ${escapeHtml(err.message)}</p>`;
            }
        }

        function closeRekap() {
            modal.classList.remove('open');
            modal.setAttribute('aria-hidden', 'true');
            document.body.style.overflow = '';
        }

        lapakGrid.addEventListener('click', (e) => {
            const card = e.target.closest('.lapak-card[data-lapak-id]');
            if (!card) return;
            const id = card.getAttribute('data-lapak-id');
            const lapak = cachedLapakSemua.find(l => String(l.id) === String(id));
            if (lapak) openRekap(lapak);
        });

        btnClose?.addEventListener('click', closeRekap);
        backdrop?.addEventListener('click', closeRekap);
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && modal.classList.contains('open')) {
                closeRekap();
            }
        });
    }

    function initRamadhanLanding() {
        const modal = document.getElementById('modalDaftarRamadhan');
        const backdrop = document.getElementById('rmModalBackdrop');
        const btnClose = document.getElementById('btnCloseRmModal');
        const btnOpen = document.getElementById('btnBukaDaftarRamadhan');
        const form = document.getElementById('formDaftarRamadhan');
        const grid = document.getElementById('ramadhanGrid');

        const rekapModal = document.getElementById('lapakRekapModal');
        const rekapTitle = document.getElementById('rekapLapakTitle');
        const rekapSub = document.getElementById('rekapLapakSub');
        const rekapContent = document.getElementById('lapakRekapContent');

        function openModal() {
            if (!modal) return;
            modal.classList.add('open');
            modal.setAttribute('aria-hidden', 'false');
            document.body.style.overflow = 'hidden';
        }

        function closeModal() {
            if (!modal) return;
            modal.classList.remove('open');
            modal.setAttribute('aria-hidden', 'true');
            document.body.style.overflow = '';
        }

        btnOpen?.addEventListener('click', openModal);
        btnClose?.addEventListener('click', closeModal);
        backdrop?.addEventListener('click', closeModal);

        form?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = document.getElementById('btnSubmitRm');
            if (btn) {
                btn.disabled = true;
                btn.textContent = 'Mengirim...';
            }

            try {
                await PasarAPI.daftarRamadhan({
                    nama_lengkap: document.getElementById('rmNama')?.value || '',
                    jenis_jualan: document.getElementById('rmJualan')?.value || '',
                    no_hp: document.getElementById('rmHp')?.value || '',
                    alamat: document.getElementById('rmAlamat')?.value || ''
                });
                closeModal();
                form.reset();
                notify('success', 'Pendaftaran Lapak Ramadhan berhasil dikirim.');
                initLanding();
            } catch (err) {
                notify('error', 'Gagal mendaftar Ramadhan: ' + err.message);
            } finally {
                if (btn) {
                    btn.disabled = false;
                    btn.textContent = 'Kirim Pendaftaran Ramadhan';
                }
            }
        });

        grid?.addEventListener('click', async (e) => {
            const card = e.target.closest('.lapak-card[data-ramadhan-id]');
            if (!card || !rekapModal || !rekapContent) return;

            const id = card.getAttribute('data-ramadhan-id');
            const pelapak = cachedRamadhanPendaftar.find(p => String(p.id) === String(id));
            if (!pelapak) return;

            if (rekapTitle) rekapTitle.textContent = `Absensi Ramadhan — ${pelapak.nama_lengkap}`;
            if (rekapSub) rekapSub.textContent = `Jenis Jualan: ${pelapak.jenis_jualan || '-'}`;
            rekapContent.innerHTML = '<p style="color:#64748b;font-size:0.88rem;text-align:center;padding:16px 0;">Memuat absensi Ramadhan...</p>';

            rekapModal.classList.add('open');
            rekapModal.setAttribute('aria-hidden', 'false');
            document.body.style.overflow = 'hidden';

            try {
                const rows = await PasarAPI.getRamadhanAbsensi({ pendaftar_id: pelapak.id });
                const list = Array.isArray(rows) ? rows : [];
                const berangkat = list.filter(r => r.status === 'Berangkat').length;
                const izin = list.filter(r => r.status === 'Izin').length;
                const kosong = list.filter(r => r.status === 'Kosong').length;

                const detailHtml = list.length
                    ? list.map(r => {
                        const st = String(r.status || 'Kosong');
                        const lower = st.toLowerCase();
                        const cls = lower === 'berangkat'
                            ? 'rekap-status-berangkat'
                            : (lower === 'izin' ? 'rekap-status-izin' : 'rekap-status-kosong');

                        const nominalTagihan = (lower === 'berangkat' || lower === 'kosong') ? (r.tarif_retribusi || 0) : 0;
                        const isLunas = lower === 'berangkat' || Number(r.is_lunas) === 1;
                        const ketBayar = nominalTagihan > 0
                            ? `Retribusi: ${PasarAPI.formatRupiah(nominalTagihan)} (${isLunas ? 'Lunas' : 'Belum Lunas'})`
                            : 'Retribusi: Rp 0';

                        return `
                            <div class="lapak-rekap-row">
                                <div>
                                    <strong>${escapeHtml(r.tanggal)}</strong>
                                    <div style="font-size:0.75rem;color:#64748b;margin-top:2px;">${ketBayar}</div>
                                    ${r.catatan ? `<div style="font-size:0.75rem;color:#64748b;">${escapeHtml(r.catatan)}</div>` : ''}
                                </div>
                                <div class="lapak-rekap-row-right">
                                    <span class="rekap-status-pill ${cls}">${escapeHtml(st)}</span>
                                </div>
                            </div>
                        `;
                    }).join('')
                    : '<p style="color:#64748b;font-size:0.84rem;text-align:center;padding:12px 0;">Belum ada catatan kehadiran Ramadhan.</p>';

                rekapContent.innerHTML = `
                    <div class="lapak-rekap-section">
                        <h4>Rekap Kehadiran Ramadhan (${list.length}x)</h4>
                        <div class="lapak-rekap-summary">
                            <div class="lapak-rekap-stat">
                                <small>Berangkat</small>
                                <strong style="color:#15803d;">${berangkat}x</strong>
                            </div>
                            <div class="lapak-rekap-stat">
                                <small>Izin</small>
                                <strong style="color:#b45309;">${izin}x</strong>
                            </div>
                            <div class="lapak-rekap-stat">
                                <small>Kosong</small>
                                <strong style="color:#be123c;">${kosong}x</strong>
                            </div>
                        </div>
                        <div class="lapak-rekap-list">${detailHtml}</div>
                    </div>
                `;
            } catch (err) {
                rekapContent.innerHTML = `<p style="color:#be123c;font-size:0.86rem;text-align:center;padding:12px 0;">Gagal memuat absensi: ${escapeHtml(err.message)}</p>`;
            }
        });
    }

    document.addEventListener('DOMContentLoaded', () => {
        document.body.style.overflow = '';
        initLanding();
        initMobileDrawer();
        initProductModal();
        initLapakRekapModal();
        initRamadhanLanding();

        const searchInput = document.getElementById('searchProduk');
        if (searchInput) {
            searchInput.addEventListener('input', () => {
                currentProdukPage = 1;
                renderProduk();
            });
        }

        const filterKategori = document.getElementById('filterKategori');
        if (filterKategori) {
            filterKategori.addEventListener('change', () => {
                currentProdukPage = 1;
                renderProduk();
            });
        }

        const filterStatusLapak = document.getElementById('filterStatusLapak');
        if (filterStatusLapak) {
            filterStatusLapak.addEventListener('change', () => {
                currentLapakPage = 1;
                renderLapak();
            });
        }

        const searchLapak = document.getElementById('searchLapak');
        if (searchLapak) {
            searchLapak.addEventListener('input', () => {
                currentLapakPage = 1;
                renderLapak();
            });
        }
    });
})();