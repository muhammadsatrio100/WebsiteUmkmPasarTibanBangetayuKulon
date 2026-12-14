window.AdminPanitiaAbsensi = (function () {
    const LOGO_PASAR_BASE = 'assets/logo_pasar_rakyat';
    const BATAS_TEPAT_WAKTU = '06:15:00';
    const BATAS_TEPAT_WAKTU_LABEL = '06:15 WIB';

    // Panitia yang disembunyikan khusus kegiatan Pasar Minggu
    const EXCLUDED_PASAR_MINGGU_KEYS = new Set([
        'wiyadi',
        'untung',
        'muhlisin',
        'muhlisinse',
        'ekoagus'
    ]);

    let listPanitia = [];
    let listAbsensi = [];
    let allAbsensi = [];
    let activeFilter = 'BELUM';

    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function normalisasiIdentitas(str) {
        return String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    }

    function isDikecualikanPasarMinggu(panitia) {
        if (!panitia) return false;
        const normNama = normalisasiIdentitas(panitia.nama || panitia.nama_panitia);
        const normUser = normalisasiIdentitas(panitia.username || panitia.username_panitia);
        return EXCLUDED_PASAR_MINGGU_KEYS.has(normNama) || EXCLUDED_PASAR_MINGGU_KEYS.has(normUser);
    }

    function getPanitiaUntukKegiatan(jenis) {
        if (jenis !== 'Pasar Minggu') return listPanitia;
        return listPanitia.filter(p => !isDikecualikanPasarMinggu(p));
    }

    function isAbsensiTersembunyi(absen) {
        if (!absen || absen.jenis_kegiatan !== 'Pasar Minggu') return false;
        const p = listPanitia.find(item => Number(item.id) === Number(absen.panitia_id));
        return isDikecualikanPasarMinggu(p || absen);
    }

    function isTidakHadirRow(absen) {
        if (!absen) return false;
        return Boolean(absen.is_tidak_hadir)
            || absen.status === 'Tidak Hadir'
            || absen.status_kehadiran === 'Tidak Hadir';
    }

    function isHadirRow(absen) {
        return Boolean(absen) && !isTidakHadirRow(absen);
    }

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

    function getTodayStr() {
        const now = new Date();
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, '0');
        const d = String(now.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    function getCutoffDateStr(baseDateStr, monthsBack) {
        const d = new Date(`${baseDateStr}T00:00:00`);
        d.setMonth(d.getMonth() - monthsBack);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    }

    function getInisial(nama) {
        return (nama || 'P')
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map(w => w[0]?.toUpperCase() || '')
            .join('');
    }

    function getNamaPanitiaById(panitiaId, fallbackNama = '') {
        if (fallbackNama) return fallbackNama;
        const found = listPanitia.find(p => Number(p.id) === Number(panitiaId));
        return found ? found.nama : `Panitia #${panitiaId}`;
    }

    function parseDetikWaktu(waktuStr) {
        const parts = String(waktuStr || '').trim().split(':').map(Number);
        if (parts.length < 2 || parts.some(Number.isNaN)) return null;
        return (parts[0] * 3600) + (parts[1] * 60) + (parts[2] || 0);
    }

    function getTerlambatMenit(absen) {
        if (!isHadirRow(absen) || absen.jenis_kegiatan !== 'Pasar Minggu') return 0;

        if (absen.terlambat_menit !== undefined && absen.terlambat_menit !== null && absen.terlambat_menit !== '') {
            return Math.max(0, Number(absen.terlambat_menit) || 0);
        }

        if (window.PasarAPI && typeof PasarAPI.hitungTerlambatPanitia === 'function') {
            return PasarAPI.hitungTerlambatPanitia(absen.waktu, absen.jenis_kegiatan);
        }

        const detikAbsen = parseDetikWaktu(absen.waktu);
        const detikBatas = parseDetikWaktu(BATAS_TEPAT_WAKTU);
        if (detikAbsen === null || detikBatas === null || detikAbsen <= detikBatas) {
            return 0;
        }
        const menit = Math.floor((detikAbsen - detikBatas) / 60);
        return menit === 0 ? 1 : menit;
    }

    function isTerlambat(absen) {
        return getTerlambatMenit(absen) > 0;
    }

    function getRekapData(jenis, tanggal) {
        const targetPanitia = getPanitiaUntukKegiatan(jenis);
        const isPasarMinggu = jenis === 'Pasar Minggu';

        const mapHadirHariIni = new Map();
        const mapTidakHadirHariIni = new Map();

        listAbsensi
            .filter(a => a.jenis_kegiatan === jenis && !isAbsensiTersembunyi(a))
            .forEach(a => {
                const pid = Number(a.panitia_id);
                if (isTidakHadirRow(a)) {
                    mapTidakHadirHariIni.set(pid, a);
                } else {
                    mapHadirHariIni.set(pid, a);
                }
            });

        const cutoff1 = getCutoffDateStr(tanggal, 1);
        const cutoff3 = getCutoffDateStr(tanggal, 3);
        const cutoff6 = getCutoffDateStr(tanggal, 6);
        const cutoff12 = getCutoffDateStr(tanggal, 12);

        const statsMap = new Map();
        allAbsensi.forEach(a => {
            if (isAbsensiTersembunyi(a)) return;
            const tgl = String(a.tanggal || '');
            if (!tgl || tgl > tanggal) return;

            let hitung = false;
            if (isPasarMinggu) {
                hitung = a.jenis_kegiatan === 'Pasar Minggu' && isTerlambat(a);
            } else {
                hitung = a.jenis_kegiatan === jenis && isTidakHadirRow(a);
            }

            if (!hitung) return;

            const pid = Number(a.panitia_id);
            if (!statsMap.has(pid)) {
                statsMap.set(pid, { m1: 0, m3: 0, m6: 0, m12: 0 });
            }
            const st = statsMap.get(pid);
            if (tgl >= cutoff1) st.m1++;
            if (tgl >= cutoff3) st.m3++;
            if (tgl >= cutoff6) st.m6++;
            if (tgl >= cutoff12) st.m12++;
        });

        return targetPanitia.map(p => {
            const pid = Number(p.id);
            const absen = mapHadirHariIni.get(pid) || null;
            const tidakHadirRecord = !absen ? (mapTidakHadirHariIni.get(pid) || null) : null;
            const st = statsMap.get(pid) || { m1: 0, m3: 0, m6: 0, m12: 0 };
            const menitTelat = getTerlambatMenit(absen);
            const telatHariIni = menitTelat > 0;

            return {
                id: pid,
                nama: p.nama || '-',
                jabatan: p.jabatan || 'Panitia',
                absen,
                tidakHadirRecord,
                telatHariIni,
                menitTelat,
                m1: st.m1,
                m3: st.m3,
                m6: st.m6,
                m12: st.m12
            };
        });
    }

    function getGroupedSharePayload(mode, jenis, tanggal) {
        const rekapList = getRekapData(jenis, tanggal);
        const isPasarMinggu = jenis === 'Pasar Minggu';

        // 1. Terlambat (khusus Pasar Minggu): urut dari paling terlambat
        const terlambat = rekapList
            .filter(i => i.absen && i.telatHariIni)
            .sort((a, b) => {
                if (b.menitTelat !== a.menitTelat) return b.menitTelat - a.menitTelat;
                const wCmp = String(b.absen.waktu || '').localeCompare(String(a.absen.waktu || ''));
                if (wCmp !== 0) return wCmp;
                return a.nama.localeCompare(b.nama, 'id');
            });

        // 2. Tepat Waktu / Hadir: urut dari jam kedatangan paling awal
        const tepatWaktu = rekapList
            .filter(i => i.absen && !i.telatHariIni)
            .sort((a, b) => {
                const wCmp = String(a.absen.waktu || '').localeCompare(String(b.absen.waktu || ''));
                if (wCmp !== 0) return wCmp;
                return a.nama.localeCompare(b.nama, 'id');
            });

        // 3. Tidak Hadir: urut jumlah tidak hadir terbanyak (untuk non-Pasar Minggu), lalu abjad
        const tidakHadir = rekapList
            .filter(i => !i.absen)
            .sort((a, b) => {
                if (!isPasarMinggu && b.m12 !== a.m12) return b.m12 - a.m12;
                return a.nama.localeCompare(b.nama, 'id');
            });

        const labelTepat = isPasarMinggu ? 'TEPAT WAKTU' : 'HADIR';
        const sections = [];

        if (mode === 'TERLAMBAT') {
            if (terlambat.length) {
                sections.push({
                    key: 'TERLAMBAT',
                    title: `TERLAMBAT (${terlambat.length} Panitia)`,
                    emoji: '🔴',
                    bg: '#fef2f2',
                    color: '#dc2626',
                    items: terlambat
                });
            }
        } else if (mode === 'TIDAK_HADIR') {
            if (tidakHadir.length) {
                sections.push({
                    key: 'TIDAK_HADIR',
                    title: `TIDAK HADIR (${tidakHadir.length} Panitia)`,
                    emoji: '🔴',
                    bg: '#fef2f2',
                    color: '#dc2626',
                    items: tidakHadir
                });
            }
        } else if (mode === 'SEMUA') {
            if (terlambat.length) {
                sections.push({
                    key: 'TERLAMBAT',
                    title: `TERLAMBAT (${terlambat.length} Panitia)`,
                    emoji: '🔴',
                    bg: '#fef2f2',
                    color: '#dc2626',
                    items: terlambat
                });
            }
            if (tepatWaktu.length) {
                sections.push({
                    key: 'TEPAT',
                    title: `${labelTepat} (${tepatWaktu.length} Panitia)`,
                    emoji: '🟢',
                    bg: '#f0fdf4',
                    color: '#15803d',
                    items: tepatWaktu
                });
            }
            if (tidakHadir.length) {
                sections.push({
                    key: 'TIDAK_HADIR',
                    title: `TIDAK HADIR (${tidakHadir.length} Panitia)`,
                    emoji: isPasarMinggu ? '⚪' : '🔴',
                    bg: isPasarMinggu ? '#f1f5f9' : '#fef2f2',
                    color: isPasarMinggu ? '#475569' : '#dc2626',
                    items: tidakHadir
                });
            }
        } else {
            // Default: HADIR (Yang berangkat — Terlambat dulu, lalu Tepat Waktu / Hadir)
            if (terlambat.length) {
                sections.push({
                    key: 'TERLAMBAT',
                    title: `TERLAMBAT (${terlambat.length} Panitia)`,
                    emoji: '🔴',
                    bg: '#fef2f2',
                    color: '#dc2626',
                    items: terlambat
                });
            }
            if (tepatWaktu.length) {
                sections.push({
                    key: 'TEPAT',
                    title: `${labelTepat} (${tepatWaktu.length} Panitia)`,
                    emoji: '🟢',
                    bg: '#f0fdf4',
                    color: '#15803d',
                    items: tepatWaktu
                });
            }
        }

        const metaByMode = {
            HADIR: {
                cardTitle: 'REKAP PANITIA BERANGKAT',
                waTitle: 'REKAP ABSENSI PANITIA (YANG BERANGKAT)',
                fileSlug: 'berangkat',
                emptyMsg: 'Belum ada panitia yang tercatat berangkat pada kegiatan & tanggal ini.'
            },
            TERLAMBAT: {
                cardTitle: 'DAFTAR PANITIA TERLAMBAT',
                waTitle: 'DAFTAR PANITIA TERLAMBAT',
                fileSlug: 'terlambat',
                emptyMsg: isPasarMinggu
                    ? 'Tidak ada panitia yang terlambat pada kegiatan & tanggal ini.'
                    : `Kegiatan ${jenis} tidak memiliki status terlambat. Pilih mode Yang Berangkat, Khusus Tidak Hadir, atau Semua Panitia.`
            },
            TIDAK_HADIR: {
                cardTitle: 'DAFTAR PANITIA TIDAK HADIR',
                waTitle: 'DAFTAR PANITIA TIDAK HADIR',
                fileSlug: 'tidak-hadir',
                emptyMsg: 'Semua panitia sudah tercatat hadir pada kegiatan & tanggal ini.'
            },
            SEMUA: {
                cardTitle: 'REKAP ABSENSI PANITIA',
                waTitle: 'REKAP ABSENSI PANITIA (LENGKAP)',
                fileSlug: 'lengkap',
                emptyMsg: 'Belum ada data panitia untuk dibagikan.'
            }
        };

        return {
            mode,
            isPasarMinggu,
            meta: metaByMode[mode] || metaByMode.HADIR,
            totalPanitia: rekapList.length,
            hadirCount: terlambat.length + tepatWaktu.length,
            terlambatCount: terlambat.length,
            tepatCount: tepatWaktu.length,
            tidakHadirCount: tidakHadir.length,
            sections
        };
    }

    function getStatusText(item, jenis) {
        if (!item.absen) {
            return item.tidakHadirRecord ? 'Tidak Hadir' : 'Belum Hadir';
        }
        if (jenis !== 'Pasar Minggu') return 'Hadir';
        const menit = getTerlambatMenit(item.absen);
        return menit <= 0 ? 'Tepat Waktu' : `Terlambat ${menit} menit`;
    }

    function renderBadgeOnly(absen) {
        if (isTidakHadirRow(absen)) {
            return '<span class="apa-badge apa-badge-merah">Tidak Hadir</span>';
        }
        if (absen.jenis_kegiatan !== 'Pasar Minggu') {
            return '<span class="apa-badge apa-badge-tepat">Hadir</span>';
        }
        const menit = getTerlambatMenit(absen);
        if (menit <= 0) {
            return '<span class="apa-badge apa-badge-tepat">Tepat Waktu</span>';
        }
        if (menit >= 30) {
            return `<span class="apa-badge apa-badge-merah">Terlambat ${menit} mnt</span>`;
        }
        return `<span class="apa-badge apa-badge-kuning">Terlambat ${menit} mnt</span>`;
    }

    function renderBadgeStatus(absen, jenis) {
        if (isTidakHadirRow(absen)) {
            return '<span class="apa-badge apa-badge-merah">Tidak Hadir (Otomatis)</span>';
        }
        const jamHtml = `<span class="apa-badge apa-badge-jam">${escapeHtml(absen.waktu)} WIB</span>`;
        return `${jamHtml}${renderBadgeOnly({ ...absen, jenis_kegiatan: jenis })}`;
    }

    function populateFilterPanitiaOptions() {
        const select = document.getElementById('apaRiwayatFilterPanitia');
        if (!select) return;

        const prevVal = select.value || 'ALL';
        select.innerHTML = '<option value="ALL">Semua Panitia</option>' +
            listPanitia.map(p =>
                `<option value="${p.id}">${escapeHtml(p.nama)} (${escapeHtml(p.jabatan || 'Panitia')})</option>`
            ).join('');

        if (prevVal === 'ALL' || listPanitia.some(p => String(p.id) === String(prevVal))) {
            select.value = prevVal;
        }
    }

    function renderRiwayatTable() {
        const tbody = document.getElementById('tbodyRiwayatAbsensiPanitia');
        const infoEl = document.getElementById('apaRiwayatCountInfo');
        if (!tbody) return;

        const filterPanitia = document.getElementById('apaRiwayatFilterPanitia')?.value || 'ALL';
        const filterJenis = document.getElementById('apaRiwayatFilterJenis')?.value || 'ALL';
        const filterStatus = document.getElementById('apaRiwayatFilterStatus')?.value || 'ALL';
        const filterTanggal = document.getElementById('apaRiwayatFilterTanggal')?.value || '';

        const visibleAbsensi = allAbsensi.filter(a => !isAbsensiTersembunyi(a));

        const filtered = visibleAbsensi.filter(a => {
            if (filterPanitia !== 'ALL' && String(a.panitia_id) !== String(filterPanitia)) return false;
            if (filterJenis !== 'ALL' && a.jenis_kegiatan !== filterJenis) return false;
            if (filterTanggal && a.tanggal !== filterTanggal) return false;

            if (filterStatus !== 'ALL') {
                const isPasarMinggu = a.jenis_kegiatan === 'Pasar Minggu';
                const tidakHadir = isTidakHadirRow(a);
                const telat = isTerlambat(a);

                if (filterStatus === 'TIDAK_HADIR' && !tidakHadir) return false;
                if (filterStatus === 'TEPAT' && (tidakHadir || !isPasarMinggu || telat)) return false;
                if (filterStatus === 'TERLAMBAT' && (tidakHadir || !isPasarMinggu || !telat)) return false;
                if (filterStatus === 'HADIR' && (tidakHadir || isPasarMinggu)) return false;
            }
            return true;
        });

        if (infoEl) {
            infoEl.textContent = `Menampilkan ${filtered.length} dari ${visibleAbsensi.length} catatan absensi`;
        }

        if (!filtered.length) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#64748b;">Tidak ada riwayat absensi panitia yang sesuai filter.</td></tr>';
            return;
        }

        tbody.innerHTML = filtered.map(a => {
            const nama = getNamaPanitiaById(a.panitia_id, a.nama_panitia);
            const tidakHadir = isTidakHadirRow(a);
            return `
                <tr>
                    <td>${escapeHtml(a.tanggal)}</td>
                    <td>${tidakHadir ? '<span style="color:#94a3b8;">-</span>' : `<strong>${escapeHtml(a.waktu)} WIB</strong>`}</td>
                    <td><strong>${escapeHtml(nama)}</strong></td>
                    <td>${escapeHtml(a.jenis_kegiatan)}</td>
                    <td>${renderBadgeOnly(a)}</td>
                    <td>
                        <div style="display:flex;gap:6px;flex-wrap:wrap;">
                            <button type="button" class="btn btn-outline btn-sm" onclick="AdminPanitiaAbsensi.openEdit(${a.id})">Edit</button>
                            <button type="button" class="btn btn-danger btn-sm" onclick="AdminPanitiaAbsensi.hapus(${a.id})">Hapus</button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    }

    function syncEditWaktuState() {
        const statusSel = document.getElementById('editAbsensiPanitiaStatus');
        const waktuInput = document.getElementById('editAbsensiPanitiaWaktu');
        if (!statusSel || !waktuInput) return;

        const isAlpa = statusSel.value === 'Tidak Hadir';
        waktuInput.disabled = isAlpa;
        waktuInput.required = !isAlpa;
        if (isAlpa) {
            waktuInput.value = '00:00:00';
        } else if (!waktuInput.value || waktuInput.value === '00:00:00') {
            waktuInput.value = '06:00:00';
        }
    }

    function openEdit(id) {
        const item = allAbsensi.find(a => Number(a.id) === Number(id));
        if (!item) {
            return notify('error', 'Data absensi panitia tidak ditemukan.');
        }

        const nama = getNamaPanitiaById(item.panitia_id, item.nama_panitia);
        const statusVal = isTidakHadirRow(item) ? 'Tidak Hadir' : 'Hadir';
        const setVal = (elId, val) => {
            const el = document.getElementById(elId);
            if (el) el.value = val;
        };

        setVal('editAbsensiPanitiaId', item.id);
        setVal('editAbsensiPanitiaNama', nama);
        setVal('editAbsensiPanitiaTanggal', item.tanggal || '');
        setVal('editAbsensiPanitiaWaktu', item.waktu || '06:00:00');
        setVal('editAbsensiPanitiaJenis', item.jenis_kegiatan || 'Pasar Minggu');
        setVal('editAbsensiPanitiaStatus', statusVal);
        syncEditWaktuState();

        const modal = document.getElementById('modalEditAbsensiPanitia');
        if (modal) {
            modal.classList.remove('hidden');
            document.body.style.overflow = 'hidden';
        }
    }

    function closeEdit() {
        const modal = document.getElementById('modalEditAbsensiPanitia');
        if (modal) {
            modal.classList.add('hidden');
            document.body.style.overflow = '';
        }
    }

    async function simpanEdit(e) {
        e.preventDefault();
        const id = Number(document.getElementById('editAbsensiPanitiaId')?.value || 0);
        const tanggal = document.getElementById('editAbsensiPanitiaTanggal')?.value || '';
        const jenis = document.getElementById('editAbsensiPanitiaJenis')?.value || '';
        const status = document.getElementById('editAbsensiPanitiaStatus')?.value || 'Hadir';
        let waktu = status === 'Tidak Hadir'
            ? '00:00:00'
            : (document.getElementById('editAbsensiPanitiaWaktu')?.value || '').trim();

        if (waktu.length === 5) {
            waktu += ':00';
        }

        if (!id || !tanggal || !jenis || (status === 'Hadir' && !waktu)) {
            return notify('warning', 'Lengkapi tanggal, jam kedatangan, dan jenis kegiatan.');
        }

        const btn = document.getElementById('btnSubmitEditAbsensiPanitia');
        if (btn) {
            btn.disabled = true;
            btn.textContent = 'Menyimpan...';
        }

        try {
            const res = await PasarAPI.updateAbsensiPanitia({
                id,
                tanggal,
                waktu,
                jenis_kegiatan: jenis,
                status
            });
            notify('success', res.message || 'Data absensi panitia berhasil diperbarui!');
            closeEdit();
            await loadAbsensiTanggal();
        } catch (err) {
            notify('error', 'Gagal mengubah absensi panitia: ' + err.message);
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.textContent = 'Simpan Perubahan';
            }
        }
    }

    async function hapus(id) {
        const item = allAbsensi.find(a => Number(a.id) === Number(id));
        const nama = item ? getNamaPanitiaById(item.panitia_id, item.nama_panitia) : 'panitia ini';
        const statusInfo = item && isTidakHadirRow(item) ? 'Tidak Hadir' : `${item?.waktu || '-'} WIB`;
        const info = item ? `${nama} (${item.tanggal} • ${statusInfo} • ${item.jenis_kegiatan})` : 'data absensi ini';

        const yakin = await askConfirm({
            title: 'Hapus Absensi Panitia?',
            message: `Yakin ingin menghapus data absensi ${info}?`,
            confirmText: 'Ya, Hapus',
            cancelText: 'Batal',
            danger: true
        });
        if (!yakin) return;

        try {
            await PasarAPI.deleteAbsensiPanitia(id);
            notify('success', 'Data absensi panitia berhasil dihapus.');
            await loadAbsensiTanggal();
        } catch (err) {
            notify('error', err.message || 'Gagal menghapus absensi panitia.');
        }
    }

    function renderRekapCards(jenis, tanggal) {
        const container = document.getElementById('rekapPanitiaCards');
        const subtitleEl = document.getElementById('apaRekapSubtitle');
        const isPasarMinggu = jenis === 'Pasar Minggu';

        if (subtitleEl) {
            subtitleEl.innerHTML = isPasarMinggu
                ? `Batas tepat waktu: <strong>${BATAS_TEPAT_WAKTU_LABEL}</strong> &bull; Angka periode (1 Bln&ndash;1 Thn) = jumlah terlambat`
                : `Rekap Ketidakhadiran <strong>${escapeHtml(jenis)}</strong> &bull; Otomatis tercatat <strong>Tidak Hadir</strong> setelah ganti tanggal jika ada rekan yang absen`;
        }

        if (!container) return;

        const rekapList = getRekapData(jenis, tanggal);
        if (!rekapList.length) {
            container.innerHTML = '<div class="apa-empty">Belum ada data panitia.</div>';
            return;
        }

        const captionPeriode = isPasarMinggu ? 'Rekap Terlambat' : `Rekap Tidak Hadir (${jenis})`;

        container.innerHTML = rekapList.map(item => {
            const isTercatatTidakHadir = !item.absen && Boolean(item.tidakHadirRecord);
            const cardClass = item.absen
                ? (item.telatHariIni ? 'is-telat' : 'is-tepat')
                : (isTercatatTidakHadir ? 'is-telat' : '');

            const jamClass = item.absen
                ? (item.telatHariIni ? 'rekap-text-merah' : 'rekap-text-hijau')
                : (isTercatatTidakHadir ? 'rekap-text-merah' : 'rekap-text-muted');

            const statusLabel = !isPasarMinggu
                ? ' (Hadir)'
                : (item.telatHariIni ? ` (Telat ${item.menitTelat}m)` : ' (Tepat)');

            const jamText = item.absen
                ? `${String(item.absen.waktu).slice(0, 5)} WIB${statusLabel}`
                : (isTercatatTidakHadir ? 'Tidak Hadir' : 'Belum Hadir');

            return `
                <article class="rekap-card ${cardClass}">
                    <div class="rekap-card-top">
                        <div>
                            <div class="rekap-card-name">${escapeHtml(item.nama)}</div>
                            <div class="rekap-card-role">${escapeHtml(item.jabatan)}</div>
                        </div>
                        <div class="rekap-card-jam ${jamClass}">${escapeHtml(jamText)}</div>
                    </div>
                    <div class="rekap-period-caption">${escapeHtml(captionPeriode)}</div>
                    <div class="rekap-periods">
                        <div class="rekap-period-item">
                            <small>1 Bln</small>
                            <strong class="${item.m1 > 0 ? 'rekap-text-merah' : 'rekap-text-hijau'}">${item.m1}x</strong>
                        </div>
                        <div class="rekap-period-item">
                            <small>3 Bln</small>
                            <strong class="${item.m3 > 0 ? 'rekap-text-merah' : 'rekap-text-hijau'}">${item.m3}x</strong>
                        </div>
                        <div class="rekap-period-item">
                            <small>6 Bln</small>
                            <strong class="${item.m6 > 0 ? 'rekap-text-merah' : 'rekap-text-hijau'}">${item.m6}x</strong>
                        </div>
                        <div class="rekap-period-item">
                            <small>1 Thn</small>
                            <strong class="${item.m12 > 0 ? 'rekap-text-merah' : 'rekap-text-hijau'}">${item.m12}x</strong>
                        </div>
                    </div>
                </article>
            `;
        }).join('');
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

    async function generateRekapCardBlob(jenis, tanggal, payload) {
        const logoImg = await loadLogoImage(LOGO_PASAR_BASE);

        return new Promise((resolve, reject) => {
            const { sections, meta, isPasarMinggu, totalPanitia, hadirCount, terlambatCount, tepatCount, tidakHadirCount, mode } = payload;
            const width = 1080;
            const pad = 44;
            const headerH = 200;
            const colHeadH = 54;
            const sectionHeadH = 48;
            const rowH = 74;
            const footerH = 74;

            const totalRows = sections.reduce((sum, sec) => sum + sec.items.length, 0);
            const cardH = colHeadH + (sections.length * sectionHeadH) + (totalRows * rowH);
            const height = headerH + 20 + cardH + footerH + 20;

            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');

            ctx.fillStyle = '#f8fafc';
            ctx.fillRect(0, 0, width, height);

            const grad = ctx.createLinearGradient(0, 0, width, headerH);
            if (mode === 'TERLAMBAT' || (mode === 'TIDAK_HADIR' && !isPasarMinggu)) {
                grad.addColorStop(0, '#b91c1c');
                grad.addColorStop(1, '#dc2626');
            } else if (mode === 'TIDAK_HADIR') {
                grad.addColorStop(0, '#334155');
                grad.addColorStop(1, '#475569');
            } else {
                grad.addColorStop(0, '#1d4ed8');
                grad.addColorStop(1, '#2563eb');
            }
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, width, headerH);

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

            let summaryLine = isPasarMinggu
                ? `Hadir: ${hadirCount}/${totalPanitia}  |  Terlambat: ${terlambatCount}  |  Tepat: ${tepatCount}  |  Batas: ${BATAS_TEPAT_WAKTU_LABEL}`
                : `Hadir: ${hadirCount}/${totalPanitia}  |  Tidak Hadir: ${tidakHadirCount}  |  Periode: Rekap Tidak Hadir`;

            if (mode === 'TERLAMBAT') {
                summaryLine = `Total Terlambat: ${terlambatCount} Panitia  |  Batas Tepat Waktu: ${BATAS_TEPAT_WAKTU_LABEL}`;
            } else if (mode === 'TIDAK_HADIR') {
                summaryLine = `Total Tidak Hadir: ${tidakHadirCount}/${totalPanitia} Panitia`;
            }

            ctx.fillStyle = '#ffffff';
            ctx.font = '800 32px "Plus Jakarta Sans", Arial, sans-serif';
            ctx.fillText(meta.cardTitle, textStartX, 72);

            ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
            ctx.font = '600 21px "Plus Jakarta Sans", Arial, sans-serif';
            ctx.fillText(`Pasar Rakyat Bangetayu Kulon  •  ${jenis}  •  ${tanggal}`, textStartX, 112);

            ctx.fillStyle = '#ffffff';
            ctx.font = '700 19px "Plus Jakarta Sans", Arial, sans-serif';
            ctx.fillText(summaryLine, textStartX, 154);

            const cardY = headerH + 20;
            ctx.save();
            drawRoundRect(ctx, pad, cardY, width - pad * 2, cardH, 20);
            ctx.fillStyle = '#ffffff';
            ctx.fill();
            ctx.clip();

            ctx.fillStyle = '#f1f5f9';
            ctx.fillRect(pad, cardY, width - pad * 2, colHeadH);

            ctx.fillStyle = '#475569';
            ctx.font = '800 17px "Plus Jakarta Sans", Arial, sans-serif';
            ctx.fillText('NAMA PANITIA', pad + 24, cardY + 34);
            ctx.fillText('JAM / STATUS', pad + 390, cardY + 34);
            ctx.textAlign = 'center';
            ctx.fillText('1 BLN', pad + 645, cardY + 34);
            ctx.fillText('3 BLN', pad + 735, cardY + 34);
            ctx.fillText('6 BLN', pad + 825, cardY + 34);
            ctx.fillText('1 THN', pad + 915, cardY + 34);
            ctx.textAlign = 'left';

            let cursorY = cardY + colHeadH;

            sections.forEach((sec) => {
                ctx.fillStyle = sec.bg;
                ctx.fillRect(pad, cursorY, width - pad * 2, sectionHeadH);

                ctx.beginPath();
                ctx.moveTo(pad, cursorY);
                ctx.lineTo(width - pad, cursorY);
                ctx.moveTo(pad, cursorY + sectionHeadH);
                ctx.lineTo(width - pad, cursorY + sectionHeadH);
                ctx.strokeStyle = '#e2e8f0';
                ctx.lineWidth = 1.5;
                ctx.stroke();

                ctx.fillStyle = sec.color;
                ctx.font = '800 19px "Plus Jakarta Sans", Arial, sans-serif';
                ctx.fillText(sec.title.toUpperCase(), pad + 24, cursorY + 31);

                cursorY += sectionHeadH;

                sec.items.forEach((item, idx) => {
                    const y = cursorY;
                    if (idx > 0) {
                        ctx.beginPath();
                        ctx.moveTo(pad, y);
                        ctx.lineTo(width - pad, y);
                        ctx.strokeStyle = '#e2e8f0';
                        ctx.lineWidth = 1.5;
                        ctx.stroke();
                    }

                    ctx.fillStyle = '#0f172a';
                    ctx.font = '700 21px "Plus Jakarta Sans", Arial, sans-serif';
                    ctx.fillText(`${idx + 1}. ${item.nama}`, pad + 24, y + 32);

                    ctx.fillStyle = '#64748b';
                    ctx.font = '500 16px "Plus Jakarta Sans", Arial, sans-serif';
                    ctx.fillText(item.jabatan, pad + 48, y + 58);

                    if (!item.absen) {
                        ctx.fillStyle = item.tidakHadirRecord ? '#dc2626' : '#64748b';
                        ctx.font = '700 19px "Plus Jakarta Sans", Arial, sans-serif';
                        ctx.fillText('Tidak Hadir', pad + 390, y + 44);
                    } else if (item.telatHariIni) {
                        ctx.fillStyle = '#dc2626';
                        ctx.font = '800 20px "Plus Jakarta Sans", Arial, sans-serif';
                        ctx.fillText(`${String(item.absen.waktu).slice(0, 5)} WIB`, pad + 390, y + 32);
                        ctx.font = '700 15px "Plus Jakarta Sans", Arial, sans-serif';
                        ctx.fillText(`Telat ${item.menitTelat} mnt`, pad + 390, y + 56);
                    } else {
                        ctx.fillStyle = '#16a34a';
                        ctx.font = '800 20px "Plus Jakarta Sans", Arial, sans-serif';
                        ctx.fillText(`${String(item.absen.waktu).slice(0, 5)} WIB`, pad + 390, y + 32);
                        ctx.font = '700 15px "Plus Jakarta Sans", Arial, sans-serif';
                        ctx.fillText(isPasarMinggu ? 'Tepat Waktu' : 'Hadir', pad + 390, y + 56);
                    }

                    ctx.textAlign = 'center';
                    ctx.font = '800 21px "Plus Jakarta Sans", Arial, sans-serif';

                    ctx.fillStyle = item.m1 > 0 ? '#dc2626' : '#16a34a';
                    ctx.fillText(`${item.m1}x`, pad + 645, y + 44);

                    ctx.fillStyle = item.m3 > 0 ? '#dc2626' : '#16a34a';
                    ctx.fillText(`${item.m3}x`, pad + 735, y + 44);

                    ctx.fillStyle = item.m6 > 0 ? '#dc2626' : '#16a34a';
                    ctx.fillText(`${item.m6}x`, pad + 825, y + 44);

                    ctx.fillStyle = item.m12 > 0 ? '#dc2626' : '#16a34a';
                    ctx.fillText(`${item.m12}x`, pad + 915, y + 44);

                    ctx.textAlign = 'left';
                    cursorY += rowH;
                });
            });

            ctx.restore();

            drawRoundRect(ctx, pad, cardY, width - pad * 2, cardH, 20);
            ctx.strokeStyle = '#e2e8f0';
            ctx.lineWidth = 2;
            ctx.stroke();

            const footerText = isPasarMinggu
                ? `Keterangan: Hijau = Tepat Waktu / 0x Telat   •   Merah = Terlambat (> ${BATAS_TEPAT_WAKTU_LABEL})`
                : `Keterangan: Kolom 1 Bln - 1 Thn = Jumlah Tidak Hadir (${jenis})   •   Hijau = 0x, Merah = Pernah Tidak Hadir`;

            ctx.fillStyle = '#64748b';
            ctx.font = '600 17px "Plus Jakarta Sans", Arial, sans-serif';
            ctx.fillText(footerText, pad, height - 30);

            canvas.toBlob(blob => {
                if (blob) resolve(blob);
                else reject(new Error('Gagal membuat gambar kartu.'));
            }, 'image/png');
        });
    }

    async function shareKartuWA() {
        if (!listPanitia.length) {
            return notify('warning', 'Belum ada data panitia untuk dibuat kartu.');
        }

        const jenis = document.getElementById('apaJenisKegiatan')?.value || 'Pasar Minggu';
        const tanggal = document.getElementById('apaTanggal')?.value || getTodayStr();
        const mode = document.getElementById('apaShareMode')?.value || 'HADIR';
        const payload = getGroupedSharePayload(mode, jenis, tanggal);

        if (!payload.sections.length) {
            return notify('info', payload.meta.emptyMsg);
        }

        const btn = document.getElementById('btnShareKartuWaPanitia');
        if (btn) {
            btn.disabled = true;
            btn.textContent = 'Membuat Kartu...';
        }

        try {
            const blob = await generateRekapCardBlob(jenis, tanggal, payload);
            const fileName = `rekap-panitia-${payload.meta.fileSlug}-${tanggal}.png`;
            const file = new File([blob], fileName, { type: 'image/png' });

            if (navigator.canShare && navigator.canShare({ files: [file] })) {
                await navigator.share({
                    title: `${payload.meta.waTitle} - ${tanggal}`,
                    text: `${payload.meta.waTitle} Pasar Rakyat Bangetayu Kulon (${jenis} - ${tanggal})`,
                    files: [file]
                });
                notify('success', 'Kartu rekap siap dibagikan ke WA Grup!');
            } else {
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = fileName;
                a.click();
                URL.revokeObjectURL(url);
                notify('success', 'Kartu rekap (PNG) berhasil diunduh! Silakan kirim gambar ke WA Grup.');
            }
        } catch (err) {
            if (err.name !== 'AbortError') {
                notify('error', 'Gagal membuat kartu rekap: ' + err.message);
            }
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '&#128247; Share Kartu WA (PNG)';
            }
        }
    }

    function shareRekapWA() {
        if (!listPanitia.length) {
            return notify('warning', 'Belum ada data panitia untuk dibagikan.');
        }

        const jenis = document.getElementById('apaJenisKegiatan')?.value || 'Pasar Minggu';
        const tanggal = document.getElementById('apaTanggal')?.value || getTodayStr();
        const mode = document.getElementById('apaShareMode')?.value || 'HADIR';
        const payload = getGroupedSharePayload(mode, jenis, tanggal);

        if (!payload.sections.length) {
            return notify('info', payload.meta.emptyMsg);
        }

        const labelStat = payload.isPasarMinggu ? 'Telat' : `Tidak Hadir (${jenis})`;

        const blokSections = payload.sections.map(sec => {
            const daftar = sec.items.map((item, idx) => {
                const statLine = `${labelStat}: 1 Bln (${item.m1}x) | 3 Bln (${item.m3}x) | 6 Bln (${item.m6}x) | 1 Thn (${item.m12}x)`;
                if (!item.absen) {
                    return `${idx + 1}. *${item.nama}* (${item.jabatan})\n   Status: 🔴 Tidak Hadir\n   ${statLine}`;
                }
                const jamSingkat = String(item.absen.waktu).slice(0, 5);
                let jamInfo = `🟢 ${jamSingkat} WIB (Hadir)`;
                if (payload.isPasarMinggu) {
                    jamInfo = item.telatHariIni
                        ? `🔴 ${jamSingkat} WIB (Telat ${item.menitTelat}m)`
                        : `🟢 ${jamSingkat} WIB (Tepat)`;
                }
                return `${idx + 1}. *${item.nama}*\n   Datang: ${jamInfo}\n   ${statLine}`;
            }).join('\n');

            return `${sec.emoji} *${sec.title.toUpperCase()}*\n${daftar}`;
        }).join('\n\n');

        const headerLines = [
            `*${payload.meta.waTitle}*`,
            `Pasar Rakyat Bangetayu Kulon`,
            `Kegiatan: *${jenis}*`,
            `Tanggal: *${tanggal}*`
        ];

        if (mode === 'TERLAMBAT') {
            headerLines.push(`Total Terlambat: *${payload.terlambatCount} Panitia*`);
            headerLines.push(`_(Batas tepat waktu: ${BATAS_TEPAT_WAKTU_LABEL})_`);
        } else if (mode === 'TIDAK_HADIR') {
            headerLines.push(`Total Tidak Hadir: *${payload.tidakHadirCount}/${payload.totalPanitia} Panitia*`);
        } else if (payload.isPasarMinggu) {
            headerLines.push(`Hadir: *${payload.hadirCount}/${payload.totalPanitia} Panitia* (Terlambat: ${payload.terlambatCount} | Tepat: ${payload.tepatCount})`);
            headerLines.push(`_(Batas tepat waktu: ${BATAS_TEPAT_WAKTU_LABEL})_`);
        } else {
            headerLines.push(`Hadir: *${payload.hadirCount}/${payload.totalPanitia} Panitia* | Tidak Hadir: *${payload.tidakHadirCount} Panitia*`);
        }

        const pesan = [...headerLines, ``, blokSections].join('\n');
        window.open(`https://wa.me/?text=${encodeURIComponent(pesan)}`, '_blank', 'noopener');
    }

    function exportCSV() {
        const jenis = document.getElementById('apaJenisKegiatan')?.value || 'Pasar Minggu';
        const tanggal = document.getElementById('apaTanggal')?.value || getTodayStr();
        const isPasarMinggu = jenis === 'Pasar Minggu';
        const rekapList = getRekapData(jenis, tanggal);

        const prefixKolom = isPasarMinggu ? 'Telat' : 'Tidak Hadir';
        const rows = [[
            'Nama Panitia',
            'Jabatan',
            'Tanggal',
            'Kegiatan',
            'Jam Hadir (WIB)',
            'Status',
            `${prefixKolom} 1 Bln`,
            `${prefixKolom} 3 Bln`,
            `${prefixKolom} 6 Bln`,
            `${prefixKolom} 1 Thn`
        ]];

        rekapList.forEach(item => {
            rows.push([
                item.nama,
                item.jabatan,
                tanggal,
                jenis,
                item.absen ? item.absen.waktu : '-',
                getStatusText(item, jenis),
                `${item.m1}x`,
                `${item.m3}x`,
                `${item.m6}x`,
                `${item.m12}x`
            ]);
        });

        const csvContent = rows
            .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
            .join('\n');

        const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `absensi-panitia-${jenis.toLowerCase().replace(/\s+/g, '-')}-${tanggal}.csv`;
        link.click();
        URL.revokeObjectURL(url);
        notify('success', 'Laporan absensi panitia berhasil diunduh (CSV).');
    }

    async function hapusRiwayatPanitiaLama() {
        const yakin = await askConfirm({
            title: 'Hapus Riwayat Kehadiran Panitia?',
            message: 'Semua data absensi panitia yang lebih lama dari 1 tahun yang lalu akan dihapus permanen. Lanjutkan?',
            confirmText: 'Ya, Hapus Permanen',
            cancelText: 'Batal',
            danger: true
        });
        if (!yakin) return;

        const btn = document.getElementById('btnPruneAbsensiPanitia');
        if (btn) {
            btn.disabled = true;
            btn.textContent = 'Menghapus...';
        }

        try {
            const res = await PasarAPI.pruneAbsensiPanitia();
            notify(res.deleted > 0 ? 'success' : 'info', res.message || 'Proses selesai.');
            await loadAbsensiTanggal();
        } catch (err) {
            notify('error', 'Gagal menghapus riwayat panitia: ' + err.message);
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.textContent = 'Hapus Data > 1 Tahun Lalu';
            }
        }
    }

    function render() {
        const container = document.getElementById('adminPanitiaAbsensiList');
        const jenis = document.getElementById('apaJenisKegiatan')?.value || 'Pasar Minggu';
        const tanggal = document.getElementById('apaTanggal')?.value || getTodayStr();
        const keyword = (document.getElementById('apaSearch')?.value || '').trim().toLowerCase();
        if (!container) return;

        const targetPanitia = getPanitiaUntukKegiatan(jenis);
        const mapHadir = new Map();
        const mapTidakHadir = new Map();

        listAbsensi
            .filter(a => a.jenis_kegiatan === jenis && !isAbsensiTersembunyi(a))
            .forEach(a => {
                const pid = Number(a.panitia_id);
                if (isTidakHadirRow(a)) {
                    mapTidakHadir.set(pid, a);
                } else {
                    mapHadir.set(pid, a);
                }
            });

        renderRekapCards(jenis, tanggal);
        renderRiwayatTable();

        const total = targetPanitia.length;
        const hadir = targetPanitia.filter(p => mapHadir.has(Number(p.id))).length;
        const statTotal = document.getElementById('apaStatTotal');
        const statHadir = document.getElementById('apaStatHadir');
        const statBelum = document.getElementById('apaStatBelum');
        if (statTotal) statTotal.textContent = total;
        if (statHadir) statHadir.textContent = hadir;
        if (statBelum) statBelum.textContent = Math.max(0, total - hadir);

        const filtered = targetPanitia.filter(p => {
            const sudahHadir = mapHadir.has(Number(p.id));
            if (activeFilter === 'HADIR' && !sudahHadir) return false;
            if (activeFilter === 'BELUM' && sudahHadir) return false;

            if (!keyword) return true;
            return (
                (p.nama || '').toLowerCase().includes(keyword) ||
                (p.jabatan || '').toLowerCase().includes(keyword) ||
                (p.username || '').toLowerCase().includes(keyword)
            );
        });

        if (!filtered.length) {
            container.innerHTML = activeFilter === 'BELUM'
                ? '<div class="apa-empty">Semua panitia sudah tercatat hadir pada kegiatan ini.</div>'
                : '<div class="apa-empty">Tidak ada panitia yang sesuai dengan filter saat ini.</div>';
            return;
        }

        container.innerHTML = filtered.map(p => {
            const absenHadir = mapHadir.get(Number(p.id));
            const absenAlpa = !absenHadir ? mapTidakHadir.get(Number(p.id)) : null;

            const cardCls = absenHadir ? 'sudah-hadir' : (absenAlpa ? 'tidak-hadir' : '');
            const badgeHtml = absenHadir
                ? `<div class="apa-status-row">${renderBadgeStatus(absenHadir, jenis)}</div>`
                : (absenAlpa ? `<div class="apa-status-row">${renderBadgeStatus(absenAlpa, jenis)}</div>` : '');

            let actionsHtml = `<button type="button" class="apa-btn-hadir" data-panitia-id="${p.id}" data-nama="${escapeHtml(p.nama)}">&#10003; Klik Hadir</button>`;
            if (absenHadir) {
                actionsHtml = `
                    <button type="button" class="apa-btn-edit" data-absen-id="${absenHadir.id}">Edit</button>
                    <button type="button" class="apa-btn-batal" data-absen-id="${absenHadir.id}">Hapus</button>
                `;
            } else if (absenAlpa) {
                actionsHtml = `
                    <button type="button" class="apa-btn-hadir" data-panitia-id="${p.id}" data-nama="${escapeHtml(p.nama)}">&#10003; Ubah Hadir</button>
                    <button type="button" class="apa-btn-batal" data-absen-id="${absenAlpa.id}">Hapus</button>
                `;
            }

            return `
                <article class="apa-card ${cardCls}">
                    <div class="apa-info">
                        <div class="apa-avatar">${escapeHtml(getInisial(p.nama))}</div>
                        <div class="apa-meta">
                            <div class="apa-name">${escapeHtml(p.nama)}</div>
                            <div class="apa-sub">${escapeHtml(p.jabatan || 'Panitia Pasar Tiban')}</div>
                            ${badgeHtml}
                        </div>
                    </div>
                    <div class="apa-actions">${actionsHtml}</div>
                </article>
            `;
        }).join('');

        container.querySelectorAll('.apa-btn-hadir').forEach(btn => {
            btn.addEventListener('click', async () => {
                const panitiaId = Number(btn.dataset.panitiaId);
                const nama = btn.dataset.nama;
                const oldLabel = btn.textContent;

                btn.disabled = true;
                btn.textContent = 'Menyimpan...';

                try {
                    const res = await PasarAPI.submitAbsensiPanitia({
                        panitia_id: panitiaId,
                        jenis_kegiatan: jenis,
                        tanggal,
                        by_admin: true
                    });
                    const terlambat = Number(res.terlambat_menit || 0);
                    notify(terlambat > 0 ? 'warning' : 'success', `${nama}: ${res.message}`);
                    await loadAbsensiTanggal();
                } catch (err) {
                    notify('error', err.message || 'Gagal mencatat absensi.');
                    btn.disabled = false;
                    btn.textContent = oldLabel;
                }
            });
        });

        container.querySelectorAll('.apa-btn-edit').forEach(btn => {
            btn.addEventListener('click', () => {
                openEdit(Number(btn.dataset.absenId));
            });
        });

        container.querySelectorAll('.apa-btn-batal').forEach(btn => {
            btn.addEventListener('click', () => {
                hapus(Number(btn.dataset.absenId));
            });
        });
    }

    async function loadAbsensiTanggal() {
        const tanggal = document.getElementById('apaTanggal')?.value || getTodayStr();
        try {
            const data = await PasarAPI.getAllAbsensiPanitia();
            allAbsensi = Array.isArray(data) ? data : [];
            listAbsensi = allAbsensi.filter(a => a.tanggal === tanggal);
            render();
        } catch (err) {
            notify('error', 'Gagal memuat data absensi panitia: ' + err.message);
        }
    }

    async function init() {
        const tglInput = document.getElementById('apaTanggal');
        if (tglInput && !tglInput.value) {
            tglInput.value = getTodayStr();
        }

        document.getElementById('apaJenisKegiatan')?.addEventListener('change', render);
        document.getElementById('apaTanggal')?.addEventListener('change', loadAbsensiTanggal);
        document.getElementById('apaSearch')?.addEventListener('input', render);
        document.getElementById('btnExportAbsensiPanitia')?.addEventListener('click', exportCSV);
        document.getElementById('btnShareKartuWaPanitia')?.addEventListener('click', shareKartuWA);
        document.getElementById('btnShareWaPanitia')?.addEventListener('click', shareRekapWA);
        document.getElementById('btnPruneAbsensiPanitia')?.addEventListener('click', hapusRiwayatPanitiaLama);

        // Event Filter Riwayat Absensi Panitia
        document.getElementById('apaRiwayatFilterPanitia')?.addEventListener('change', renderRiwayatTable);
        document.getElementById('apaRiwayatFilterJenis')?.addEventListener('change', renderRiwayatTable);
        document.getElementById('apaRiwayatFilterStatus')?.addEventListener('change', renderRiwayatTable);
        document.getElementById('apaRiwayatFilterTanggal')?.addEventListener('change', renderRiwayatTable);
        document.getElementById('btnResetFilterRiwayatPanitia')?.addEventListener('click', () => {
            const fPanitia = document.getElementById('apaRiwayatFilterPanitia');
            const fJenis = document.getElementById('apaRiwayatFilterJenis');
            const fStatus = document.getElementById('apaRiwayatFilterStatus');
            const fTanggal = document.getElementById('apaRiwayatFilterTanggal');
            if (fPanitia) fPanitia.value = 'ALL';
            if (fJenis) fJenis.value = 'ALL';
            if (fStatus) fStatus.value = 'ALL';
            if (fTanggal) fTanggal.value = '';
            renderRiwayatTable();
        });

        // Event Modal Edit Absensi Panitia
        const modalEdit = document.getElementById('modalEditAbsensiPanitia');
        document.getElementById('editAbsensiPanitiaStatus')?.addEventListener('change', syncEditWaktuState);
        document.getElementById('formEditAbsensiPanitia')?.addEventListener('submit', simpanEdit);
        document.getElementById('btnCloseEditAbsensiPanitia')?.addEventListener('click', closeEdit);
        document.getElementById('btnBatalEditAbsensiPanitia')?.addEventListener('click', closeEdit);
        if (modalEdit) {
            modalEdit.addEventListener('click', (e) => {
                if (e.target === modalEdit) closeEdit();
            });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && !modalEdit.classList.contains('hidden')) {
                    closeEdit();
                }
            });
        }

        document.querySelectorAll('#apaFilterStatus .apa-pill').forEach(pill => {
            pill.addEventListener('click', () => {
                document.querySelectorAll('#apaFilterStatus .apa-pill').forEach(p => p.classList.remove('active'));
                pill.classList.add('active');
                activeFilter = pill.dataset.filter;
                render();
            });
        });

        try {
            const dataPanitia = await PasarAPI.getPanitia();
            listPanitia = Array.isArray(dataPanitia) ? dataPanitia : [];
            populateFilterPanitiaOptions();
            await loadAbsensiTanggal();
        } catch (err) {
            const container = document.getElementById('adminPanitiaAbsensiList');
            if (container) {
                container.innerHTML = `<div class="apa-empty" style="color:#be123c;">Gagal memuat daftar panitia: ${escapeHtml(err.message)}</div>`;
            }
        }
    }

    return { init, openEdit, hapus };
})();