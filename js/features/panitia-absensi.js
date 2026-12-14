window.PanitiaAbsensi = (function () {
    const PASAR_COORDS = {
        lat: -6.976338411274615,
        lng: 110.47612911646847,
        maxMeter: 5
    };

    const BATAS_TEPAT_WAKTU = '06:15:00'; // <= 06:15:00 Tepat Waktu, > 06:15:00 Terlambat

    const EXCLUDED_PASAR_MINGGU_KEYS = new Set([
        'wiyadi',
        'untung',
        'muhlisin',
        'muhlisinse',
        'ekoagus'
    ]);

    const PERIODE = [
        { label: '1 Minggu Terakhir', hari: 7 },
        { label: '1 Bulan Terakhir', hari: 30 },
        { label: '3 Bulan Terakhir', hari: 90 },
        { label: '6 Bulan Terakhir', hari: 180 },
        { label: '1 Tahun Terakhir', hari: 365 }
    ];

    let currentPanitiaId = null;
    let isExcludedPasarMinggu = false;
    let cachedRiwayat = [];

    function normalisasiIdentitas(str) {
        return String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    }

    function cekDikecualikanPasarMinggu(nama) {
        return EXCLUDED_PASAR_MINGGU_KEYS.has(normalisasiIdentitas(nama));
    }

    function isTidakHadirRow(r) {
        if (!r) return false;
        return Boolean(r.is_tidak_hadir)
            || r.status === 'Tidak Hadir'
            || r.status_kehadiran === 'Tidak Hadir';
    }

    function notify(type, message) {
        if (window.PasarToast && typeof PasarToast[type] === 'function') {
            PasarToast[type](message);
        } else {
            alert(message);
        }
    }

    function setBtnLoading(btn, isLoading, loadingText = 'Memproses...') {
        if (!btn) return;
        if (isLoading) {
            if (!btn.dataset.originalText) {
                btn.dataset.originalText = btn.textContent;
            }
            btn.disabled = true;
            btn.textContent = loadingText;
        } else {
            btn.disabled = false;
            if (btn.dataset.originalText) {
                btn.textContent = btn.dataset.originalText;
            }
        }
    }

    function hitungJarakMeter(lat1, lon1, lat2, lon2) {
        const R = 6371000;
        const toRad = (deg) => (deg * Math.PI) / 180;
        const dLat = toRad(lat2 - lat1);
        const dLon = toRad(lon2 - lon1);
        const a =
            Math.sin(dLat / 2) ** 2 +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
        return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
    }

    function parseDetikWaktu(waktuStr) {
        const parts = String(waktuStr || '').trim().split(':').map(Number);
        if (parts.length < 2 || parts.some(Number.isNaN)) return null;
        return (parts[0] * 3600) + (parts[1] * 60) + (parts[2] || 0);
    }

    function getTerlambatMenit(r) {
        if (!r || isTidakHadirRow(r) || r.jenis_kegiatan !== 'Pasar Minggu') return 0;

        if (r.terlambat_menit !== undefined && r.terlambat_menit !== null && r.terlambat_menit !== '') {
            return Math.max(0, Number(r.terlambat_menit) || 0);
        }

        const detikAbsen = parseDetikWaktu(r.waktu);
        const detikBatas = parseDetikWaktu(BATAS_TEPAT_WAKTU);
        if (detikAbsen === null || detikBatas === null || detikAbsen <= detikBatas) {
            return 0;
        }

        const menit = Math.floor((detikAbsen - detikBatas) / 60);
        return menit === 0 ? 1 : menit;
    }

    function renderBadgeStatus(r) {
        if (isTidakHadirRow(r)) {
            return '<div style="margin-top:4px;"><span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:0.74rem;font-weight:700;background:#fee2e2;color:#b91c1c;">Tidak Hadir</span></div>';
        }
        if (r.jenis_kegiatan !== 'Pasar Minggu') {
            return '<div style="margin-top:4px;"><span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:0.74rem;font-weight:700;background:#dcfce7;color:#15803d;">Hadir</span></div>';
        }
        const menit = getTerlambatMenit(r);
        if (menit <= 0) {
            return '<div style="margin-top:4px;"><span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:0.74rem;font-weight:700;background:#dcfce7;color:#15803d;">Tepat Waktu</span></div>';
        }
        if (menit >= 30) {
            return `<div style="margin-top:4px;"><span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:0.74rem;font-weight:700;background:#fee2e2;color:#b91c1c;">Terlambat ${menit} menit</span></div>`;
        }
        return `<div style="margin-top:4px;"><span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:0.74rem;font-weight:700;background:#fef3c7;color:#b45309;">Terlambat ${menit} menit</span></div>`;
    }

    function startClock() {
        const el = document.getElementById('liveClock');
        if (!el) return;
        const update = () => {
            const now = new Date();
            el.textContent = now.toLocaleTimeString('id-ID', { hour12: false });
        };
        update();
        setInterval(update, 1000);
    }

    function getVisibleRiwayat() {
        if (!isExcludedPasarMinggu) return cachedRiwayat;
        return cachedRiwayat.filter(r => r.jenis_kegiatan !== 'Pasar Minggu');
    }

    function filterByHari(data, jumlahHari) {
        if (jumlahHari === 'ALL') return data;
        const batas = new Date();
        batas.setDate(batas.getDate() - Number(jumlahHari));
        const batasStr = batas.toISOString().split('T')[0];
        return data.filter(r => r.tanggal >= batasStr);
    }

    function formatRowRekap(hadir, tidakHadir) {
        const thText = tidakHadir > 0
            ? ` <span style="color:#dc2626;font-size:0.76rem;font-weight:700;">(${tidakHadir}x TH)</span>`
            : '';
        return `<strong>${hadir}x</strong>${thText}`;
    }

    function renderRekap() {
        const grid = document.getElementById('rekapPanitiaGrid');
        if (!grid) return;

        const sourceData = getVisibleRiwayat();

        grid.innerHTML = PERIODE.map(p => {
            const data = filterByHari(sourceData, p.hari);
            const hadirList = data.filter(r => !isTidakHadirRow(r));
            const alpaList = data.filter(r => isTidakHadirRow(r));

            const pasarHadir = hadirList.filter(r => r.jenis_kegiatan === 'Pasar Minggu').length;
            const pelapakHadir = hadirList.filter(r => r.jenis_kegiatan === 'Jumpa Pelapak').length;
            const pelapakAlpa = alpaList.filter(r => r.jenis_kegiatan === 'Jumpa Pelapak').length;
            const panitiaHadir = hadirList.filter(r => r.jenis_kegiatan === 'Jumpa Panitia').length;
            const panitiaAlpa = alpaList.filter(r => r.jenis_kegiatan === 'Jumpa Panitia').length;
            const kerjaHadir = hadirList.filter(r => r.jenis_kegiatan === 'Kerja Bakti').length;
            const kerjaAlpa = alpaList.filter(r => r.jenis_kegiatan === 'Kerja Bakti').length;

            return `
                <div class="rekap-card">
                    <h4>${p.label}</h4>
                    ${isExcludedPasarMinggu ? '' : `<div class="rekap-row"><span>Pasar Minggu</span><strong>${pasarHadir}x</strong></div>`}
                    <div class="rekap-row"><span>Jumpa Pelapak</span><span>${formatRowRekap(pelapakHadir, pelapakAlpa)}</span></div>
                    <div class="rekap-row"><span>Jumpa Panitia</span><span>${formatRowRekap(panitiaHadir, panitiaAlpa)}</span></div>
                    <div class="rekap-row"><span>Kerja Bakti</span><span>${formatRowRekap(kerjaHadir, kerjaAlpa)}</span></div>
                    <div class="rekap-total">
                        <div>Total Hadir: ${hadirList.length}x</div>
                        <div style="font-size:0.8rem;color:${alpaList.length > 0 ? '#dc2626' : '#16a34a'};margin-top:2px;">
                            Tidak Hadir: ${alpaList.length}x
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    function renderTabelRiwayat() {
        const filterVal = document.getElementById('filterPeriodePanitia')?.value || 'ALL';
        const filtered = filterByHari(getVisibleRiwayat(), filterVal);
        const tbody = document.getElementById('tbodyRiwayatPanitia');
        if (!tbody) return;

        tbody.innerHTML = filtered.length ? filtered.map(r => {
            const alpa = isTidakHadirRow(r);
            return `
                <tr>
                    <td>${r.tanggal}</td>
                    <td>
                        ${alpa ? '<strong style="color:#be123c;">-</strong>' : `<strong>${r.waktu} WIB</strong>`}
                        ${renderBadgeStatus(r)}
                    </td>
                    <td><span class="badge ${alpa ? 'badge-kosong' : 'badge-aktif'}">${r.jenis_kegiatan}</span></td>
                    <td>${alpa ? '-' : (r.jarak_meter !== null && r.jarak_meter !== '' ? `${r.jarak_meter}m dari pasar` : 'Tanpa GPS')}</td>
                </tr>
            `;
        }).join('') : '<tr><td colspan="4" style="text-align:center;color:#64748b">Belum ada riwayat kehadiran pada periode ini.</td></tr>';
    }

    async function renderRiwayat() {
        const tbody = document.getElementById('tbodyRiwayatPanitia');
        if (tbody) {
            tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#64748b">Memuat riwayat kehadiran...</td></tr>';
        }

        try {
            cachedRiwayat = await PasarAPI.getAbsensiPanitia(currentPanitiaId);
            renderRekap();
            renderTabelRiwayat();
        } catch (err) {
            if (tbody) {
                tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#e11d48">Gagal memuat riwayat kehadiran.</td></tr>';
            }
            notify('error', 'Gagal memuat riwayat: ' + err.message);
        }
    }

    async function kirimAbsensi(jenis, coords = null, triggerBtn = null) {
        if (jenis === 'Pasar Minggu' && isExcludedPasarMinggu) {
            return notify('info', 'Akun Anda dikecualikan dari absensi kegiatan Pasar Minggu.');
        }

        setBtnLoading(triggerBtn, true, 'Mengirim absensi...');

        try {
            const payload = {
                panitia_id: currentPanitiaId,
                jenis_kegiatan: jenis,
                latitude: coords ? coords.latitude : null,
                longitude: coords ? coords.longitude : null
            };
            const res = await PasarAPI.submitAbsensiPanitia(payload);
            const terlambat = getTerlambatMenit({
                jenis_kegiatan: jenis,
                waktu: res.waktu,
                terlambat_menit: res.terlambat_menit
            });
            notify(terlambat > 0 ? 'warning' : 'success', res.message || `Absensi ${jenis} berhasil dicatat!`);
            renderRiwayat();
        } catch (err) {
            notify('error', err.message || 'Gagal mencatat absensi.');
        } finally {
            setBtnLoading(triggerBtn, false);
        }
    }

    function handleAbsenPasarMinggu(triggerBtn) {
        if (isExcludedPasarMinggu) {
            return notify('info', 'Akun Anda dikecualikan dari absensi kegiatan Pasar Minggu.');
        }

        const gpsEl = document.getElementById('gpsStatus');

        if (!navigator.geolocation) {
            return notify('error', 'Browser Anda tidak mendukung Geolocation.');
        }

        setBtnLoading(triggerBtn, true, 'Mencari GPS...');
        if (gpsEl) gpsEl.textContent = 'Mengambil titik koordinat GPS...';
        notify('info', 'Sedang mengambil titik lokasi GPS Anda...');

        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const { latitude, longitude } = pos.coords;
                const jarak = hitungJarakMeter(latitude, longitude, PASAR_COORDS.lat, PASAR_COORDS.lng);

                if (gpsEl) {
                    gpsEl.textContent = `Jarak Anda: ${jarak.toFixed(1)} meter dari titik pasar (${latitude.toFixed(5)}, ${longitude.toFixed(5)})`;
                }

                if (jarak > PASAR_COORDS.maxMeter) {
                    setBtnLoading(triggerBtn, false);
                    return notify(
                        'error',
                        `Anda berada di luar area pasar (${jarak.toFixed(1)} meter). Maksimal radius ${PASAR_COORDS.maxMeter} meter.`
                    );
                }

                kirimAbsensi('Pasar Minggu', { latitude, longitude }, triggerBtn);
            },
            () => {
                setBtnLoading(triggerBtn, false);
                if (gpsEl) gpsEl.textContent = 'Gagal mengakses GPS. Pastikan izin lokasi aktif.';
                notify('warning', 'Izin lokasi (GPS) wajib diaktifkan untuk absensi Pasar Minggu.');
            },
            { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
        );
    }

    function init(panitiaId) {
        currentPanitiaId = panitiaId;
        const session = PasarAPI.getSession();
        isExcludedPasarMinggu = cekDikecualikanPasarMinggu(session?.nama || '');

        startClock();

        const btnPasar = document.getElementById('btnAbsenPasar');
        const btnPelapak = document.getElementById('btnAbsenPelapak');
        const btnPanitia = document.getElementById('btnAbsenPanitia');
        const btnKerjaBakti = document.getElementById('btnAbsenKerjaBakti');

        if (isExcludedPasarMinggu && btnPasar) {
            btnPasar.closest('.absensi-card')?.classList.add('hidden');
        } else if (btnPasar) {
            btnPasar.addEventListener('click', () => handleAbsenPasarMinggu(btnPasar));
        }

        if (btnPelapak) btnPelapak.addEventListener('click', () => kirimAbsensi('Jumpa Pelapak', null, btnPelapak));
        if (btnPanitia) btnPanitia.addEventListener('click', () => kirimAbsensi('Jumpa Panitia', null, btnPanitia));
        if (btnKerjaBakti) btnKerjaBakti.addEventListener('click', () => kirimAbsensi('Kerja Bakti', null, btnKerjaBakti));

        const filterSelect = document.getElementById('filterPeriodePanitia');
        if (filterSelect) {
            filterSelect.addEventListener('change', renderTabelRiwayat);
        }

        renderRiwayat();
    }

    return { init };
})();