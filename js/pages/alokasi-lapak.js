(function () {
    let currentSession = null;
    let alokasiRows = [];
    let waitingListData = [];
    let activeStatusFilter = 'ALL';
    let activeModalSource = 'Waiting List';
    let selectedLiburId = null;
    let nextSundayDefault = '';
    let retribusiNominal = 10000;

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

    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function getActorName() {
        if (currentSession) {
            return currentSession.nama || currentSession.username || 'Panitia';
        }
        return 'Panitia (Link Grup)';
    }

    function formatTanggalIndo(tgl) {
        if (!tgl) return '-';
        const d = new Date(`${tgl}T00:00:00`);
        if (Number.isNaN(d.getTime())) return tgl;
        return d.toLocaleDateString('id-ID', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric'
        });
    }

    function formatWaNumber(noHp) {
        let digits = String(noHp || '').replace(/\D/g, '');
        if (!digits) return '';
        if (digits.startsWith('0')) {
            digits = '62' + digits.slice(1);
        }
        return digits;
    }

    function buildWaOfferUrl(row, customData = null) {
        const hp = formatWaNumber(customData ? customData.no_hp : row.hp_pengganti);
        if (!hp) return '';

        const nama = (customData ? customData.nama_pengganti : row.nama_pengganti) || 'Bapak/Ibu';
        const tglLabel = formatTanggalIndo(row.tanggal);
        const retribText = PasarAPI.formatRupiah(retribusiNominal);

        const pesan = [
            `Halo *${nama}*,`,
            `Kami dari Panitia *Pasar Tiban Bangetayu Kulon* menawarkan penempatan sementara di *Lapak ${row.nomor_lapak}* (pemilik sedang izin libur) untuk jadwal:`,
            '',
            `Tanggal: *${tglLabel}*`,
            `Retribusi: *${retribText}*`,
            '',
            'Apakah berkenan mengisi lapak tersebut minggu ini? Mohon konfirmasinya ya. Terima kasih.'
        ].join('\n');

        return `https://wa.me/${hp}?text=${encodeURIComponent(pesan)}`;
    }

    function compareNomorLapak(noA, noB) {
        const strA = String(noA || '').trim();
        const strB = String(noB || '').trim();
        const numA = parseInt(strA.replace(/\D/g, ''), 10);
        const numB = parseInt(strB.replace(/\D/g, ''), 10);
        if (!Number.isNaN(numA) && !Number.isNaN(numB) && numA !== numB) {
            return numA - numB;
        }
        return strA.localeCompare(strB, 'id', { numeric: true, sensitivity: 'base' });
    }

    function initAccessMode() {
        const session = PasarAPI.getSession();
        const badge = document.getElementById('alUserBadge');
        const btnBack = document.getElementById('btnBackDashboard');
        const btnLogout = document.getElementById('btnLogoutAlokasi');

        if (session && ['admin', 'panitia'].includes(String(session.role || '').toLowerCase())) {
            currentSession = session;
            const roleLabel = session.role === 'admin' ? 'Admin' : 'Panitia';
            if (badge) {
                badge.textContent = `${roleLabel}: ${session.nama || session.username || 'Pengurus'}`;
            }
            if (btnBack) {
                btnBack.href = session.role === 'admin' ? 'admin.html' : 'panitia.html';
                btnBack.textContent = session.role === 'admin' ? 'Dashboard Admin' : 'Portal Panitia';
            }
            btnLogout?.classList.remove('hidden');
            btnLogout?.addEventListener('click', () => {
                PasarAPI.clearSession();
                window.location.href = 'login.html';
            });
        } else {
            currentSession = null;
            if (badge) badge.textContent = 'Mode Link Grup Panitia';
            if (btnBack) {
                btnBack.href = 'panitia.html';
                btnBack.textContent = 'Portal Panitia';
            }
            btnLogout?.classList.add('hidden');
        }
    }

    function copyGroupLink() {
        const url = `${window.location.origin}${window.location.pathname}`;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(url)
                .then(() => notify('success', 'Link alokasi lapak berhasil disalin untuk grup panitia.'))
                .catch(() => notify('info', 'Link: ' + url));
        } else {
            notify('info', 'Link: ' + url);
        }
    }

    function getUsedWaitingListMap(excludeLiburId = null) {
        const used = new Map();
        alokasiRows.forEach(r => {
            if (r.sumber === 'Waiting List' && r.waiting_list_id && Number(r.lapak_libur_id) !== Number(excludeLiburId)) {
                used.set(Number(r.waiting_list_id), r.nomor_lapak);
            }
        });
        return used;
    }

    function updateStats() {
        const total = alokasiRows.length;
        const kosong = alokasiRows.filter(r => r.status_alokasi === 'Kosong').length;
        const tawar = alokasiRows.filter(r => r.status_alokasi === 'Ditawarkan').length;
        const terisi = alokasiRows.filter(r => r.status_alokasi === 'Terisi').length;

        document.getElementById('alStatTotal').textContent = total;
        document.getElementById('alStatKosong').textContent = kosong;
        document.getElementById('alStatDitawarkan').textContent = tawar;
        document.getElementById('alStatTerisi').textContent = terisi;
    }

    function getFilteredRows() {
        const filterSumber = document.getElementById('alFilterSumber')?.value || 'ALL';
        const q = (document.getElementById('alSearch')?.value || '').trim().toLowerCase();

        return alokasiRows.filter(r => {
            if (activeStatusFilter !== 'ALL' && r.status_alokasi !== activeStatusFilter) return false;
            if (filterSumber !== 'ALL' && r.sumber !== filterSumber) return false;

            if (!q) return true;
            const hay = [
                r.nomor_lapak,
                r.nama_pemilik,
                r.jualan_pemilik,
                r.alasan_libur,
                r.nama_pengganti,
                r.jualan_pengganti,
                r.hp_pengganti,
                r.catatan
            ].join(' ').toLowerCase();
            return hay.includes(q);
        });
    }

    function renderLeftLiburList() {
        const container = document.getElementById('alLiburCardsList');
        const countInfo = document.getElementById('alCountInfo');
        if (!container) return;

        const filtered = getFilteredRows();
        if (countInfo) {
            countInfo.textContent = `Menampilkan ${filtered.length} dari ${alokasiRows.length} lapak libur`;
        }

        if (!filtered.length) {
            container.innerHTML = `
                <div class="al-empty-box">
                    ${alokasiRows.length
                    ? 'Tidak ada lapak yang sesuai dengan filter pencarian.'
                    : 'Belum ada lapak yang mengajukan izin libur pada tanggal ini.'}
                </div>
            `;
            return;
        }

        container.innerHTML = filtered.map(r => {
            const lid = Number(r.lapak_libur_id);
            const isSelected = lid === Number(selectedLiburId);
            const st = r.status_alokasi || 'Kosong';
            const stCls = st === 'Terisi' ? 'is-terisi' : (st === 'Ditawarkan' ? 'is-ditawarkan' : 'is-kosong');
            const stLabel = st === 'Kosong' ? 'Masih Kosong' : st;
            const hasPengganti = Boolean(r.alokasi_id && r.nama_pengganti);

            return `
                <button type="button" class="al-libur-card ${isSelected ? 'is-active' : ''}" data-libur-id="${lid}">
                    <div class="al-libur-card-top">
                        <span class="al-no-badge">Lapak ${escapeHtml(r.nomor_lapak)}</span>
                        <span class="al-status-badge ${stCls}">${escapeHtml(stLabel)}</span>
                    </div>
                    <div class="al-libur-owner">${escapeHtml(r.nama_pemilik)}</div>
                    <div class="al-sub-text">${escapeHtml(r.jualan_pemilik || '-')}</div>
                    ${r.alasan_libur ? `<div><span class="al-reason-tag">Alasan: ${escapeHtml(r.alasan_libur)}</span></div>` : ''}
                    <div class="al-libur-pengganti-line ${hasPengganti ? '' : 'is-empty'}">
                        ${hasPengganti
                    ? `Pengganti: ${escapeHtml(r.nama_pengganti)} (${escapeHtml(r.jualan_pengganti || '-')}) &bull; ${escapeHtml(r.sumber || '')}`
                    : 'Belum ada pengganti &mdash; klik untuk mengisi'}
                    </div>
                </button>
            `;
        }).join('');

        container.querySelectorAll('.al-libur-card').forEach(card => {
            card.addEventListener('click', () => {
                selectLiburForRightPanel(Number(card.dataset.liburId));
            });
        });
    }

    function setModalSource(source) {
        activeModalSource = source;
        document.querySelectorAll('.al-source-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.source === source);
        });

        const picker = document.getElementById('panelWaitingListPicker');
        if (picker) {
            picker.classList.toggle('hidden', source !== 'Waiting List');
        }

        if (source === 'Pelapak Luar') {
            document.getElementById('alModalWlId').value = '';
        } else {
            renderWaitingListPicker();
        }
    }

    function updateRightWaButton(activeRow) {
        const btnWa = document.getElementById('btnTawarWaModal');
        if (!btnWa || !activeRow) return;

        const nama = document.getElementById('alNamaPengganti')?.value.trim() || '';
        const hp = document.getElementById('alHpPengganti')?.value.trim() || '';
        const waUrl = formatWaNumber(hp)
            ? buildWaOfferUrl(activeRow, { nama_pengganti: nama, no_hp: hp })
            : '';

        if (waUrl) {
            btnWa.classList.remove('hidden');
            btnWa.onclick = () => window.open(waUrl, '_blank', 'noopener');
        } else {
            btnWa.classList.add('hidden');
        }
    }

    function renderWaitingListPicker() {
        const container = document.getElementById('alWlListContainer');
        const availCountEl = document.getElementById('alWlAvailableCount');
        if (!container) return;

        const selectedWlId = Number(document.getElementById('alModalWlId')?.value || 0);
        const usedMap = getUsedWaitingListMap(selectedLiburId);
        const q = (document.getElementById('alSearchWl')?.value || '').trim().toLowerCase();

        const availableTotal = waitingListData.filter(w => !usedMap.has(Number(w.id))).length;
        if (availCountEl) availCountEl.textContent = availableTotal;

        const filtered = waitingListData
            .map((w, idx) => ({ ...w, _rank: idx + 1 }))
            .filter(w => {
                if (!q) return true;
                const nama = w.nama_lengkap || w.nama || '';
                const jualan = w.jenis_jualan || '';
                const alamat = w.alamat || '';
                const hp = w.no_hp || w.no_wa || '';
                return `${nama} ${jualan} ${alamat} ${hp}`.toLowerCase().includes(q);
            });

        if (!filtered.length) {
            container.innerHTML = '<div style="text-align:center;color:#64748b;font-size:0.82rem;padding:12px;">Tidak ada data waiting list yang cocok.</div>';
            return;
        }

        container.innerHTML = filtered.map(w => {
            const wid = Number(w.id);
            const usedLapak = usedMap.get(wid);
            const isSelected = wid === selectedWlId;
            const nama = w.nama_lengkap || w.nama || '-';
            const jualan = w.jenis_jualan || '-';
            const hp = w.no_hp || w.no_wa || '';

            return `
                <button type="button" class="al-wl-item ${isSelected ? 'is-selected' : ''}"
                    data-wl-id="${wid}" ${usedLapak ? 'disabled' : ''}>
                    <div style="min-width:0;">
                        <div>
                            <span class="al-wl-rank">#${w._rank}</span>
                            <strong>${escapeHtml(nama)}</strong>
                        </div>
                        <div class="al-sub-text">${escapeHtml(jualan)}${hp ? ' &bull; ' + escapeHtml(hp) : ''}</div>
                    </div>
                    <span style="font-size:0.72rem;font-weight:700;color:${usedLapak ? '#64748b' : (isSelected ? '#1d4ed8' : '#16a34a')};white-space:nowrap;">
                        ${usedLapak ? `Di Lapak ${escapeHtml(usedLapak)}` : (isSelected ? 'Terpilih' : 'Pilih')}
                    </span>
                </button>
            `;
        }).join('');

        container.querySelectorAll('.al-wl-item:not(:disabled)').forEach(btn => {
            btn.addEventListener('click', () => {
                const wid = Number(btn.dataset.wlId);
                const found = waitingListData.find(item => Number(item.id) === wid);
                if (!found) return;

                document.getElementById('alModalWlId').value = wid;
                document.getElementById('alNamaPengganti').value = found.nama_lengkap || found.nama || '';
                document.getElementById('alJualanPengganti').value = found.jenis_jualan || '';
                document.getElementById('alHpPengganti').value = found.no_hp || found.no_wa || '';
                document.getElementById('alAlamatPengganti').value = found.alamat || '';

                renderWaitingListPicker();
                const activeRow = alokasiRows.find(r => Number(r.lapak_libur_id) === Number(selectedLiburId));
                updateRightWaButton(activeRow);
            });
        });
    }

    function selectLiburForRightPanel(lapakLiburId, preserveCardSelection = false) {
        const row = alokasiRows.find(r => Number(r.lapak_libur_id) === Number(lapakLiburId));
        const emptyState = document.getElementById('alEmptyRightState');
        const form = document.getElementById('formAlokasiLapak');
        const infoEl = document.getElementById('alSelectedLapakInfo');
        const badgeEl = document.getElementById('alSelectedStatusBadge');

        if (!row) {
            selectedLiburId = null;
            emptyState?.classList.remove('hidden');
            form?.classList.add('hidden');
            if (infoEl) infoEl.textContent = 'Pilih lapak libur di sebelah kiri';
            if (badgeEl) {
                badgeEl.className = 'al-status-badge is-kosong';
                badgeEl.textContent = 'Belum Dipilih';
            }
            return;
        }

        selectedLiburId = Number(row.lapak_libur_id);
        if (!preserveCardSelection) {
            renderLeftLiburList();
        }

        emptyState?.classList.add('hidden');
        form?.classList.remove('hidden');

        const st = row.status_alokasi || 'Kosong';
        const stCls = st === 'Terisi' ? 'is-terisi' : (st === 'Ditawarkan' ? 'is-ditawarkan' : 'is-kosong');
        if (badgeEl) {
            badgeEl.className = `al-status-badge ${stCls}`;
            badgeEl.textContent = st === 'Kosong' ? 'Masih Kosong' : st;
        }
        if (infoEl) {
            infoEl.textContent = `Mengatur pengganti untuk Lapak ${row.nomor_lapak}`;
        }

        document.getElementById('alModalLiburId').value = row.lapak_libur_id;
        document.getElementById('alExistingAlokasiId').value = row.alokasi_id || '';
        document.getElementById('alSelectedSummary').innerHTML = `
            <div><strong>Lapak ${escapeHtml(row.nomor_lapak)}</strong> &mdash; Pemilik: <strong>${escapeHtml(row.nama_pemilik)}</strong> (${escapeHtml(row.jualan_pemilik || '-')})</div>
            <div class="al-sub-text">Jadwal: ${escapeHtml(formatTanggalIndo(row.tanggal))}${row.alasan_libur ? ' &bull; Alasan libur: ' + escapeHtml(row.alasan_libur) : ''}</div>
        `;

        const hasExisting = Boolean(row.alokasi_id && row.nama_pengganti);
        const existingBar = document.getElementById('alExistingActions');
        const btnQuickTerisi = document.getElementById('btnQuickTerisi');
        const btnQuickWa = document.getElementById('btnQuickWa');
        const btnQuickKosongkan = document.getElementById('btnQuickKosongkan');

        if (hasExisting) {
            existingBar?.classList.remove('hidden');
            if (btnQuickTerisi) {
                btnQuickTerisi.classList.toggle('hidden', st !== 'Ditawarkan');
                btnQuickTerisi.onclick = () => tandaiTerisi(row.alokasi_id);
            }
            const waLink = buildWaOfferUrl(row);
            if (btnQuickWa) {
                btnQuickWa.classList.toggle('hidden', !waLink);
                if (waLink) btnQuickWa.href = waLink;
            }
            if (btnQuickKosongkan) {
                btnQuickKosongkan.onclick = () => kosongkanAlokasi(row.alokasi_id, row.nomor_lapak);
            }
        } else {
            existingBar?.classList.add('hidden');
        }

        const initSource = hasExisting
            ? (row.sumber || 'Waiting List')
            : (waitingListData.length ? 'Waiting List' : 'Pelapak Luar');

        document.getElementById('alModalWlId').value = row.waiting_list_id || '';
        document.getElementById('alNamaPengganti').value = row.nama_pengganti || '';
        document.getElementById('alJualanPengganti').value = row.jualan_pengganti || '';
        document.getElementById('alHpPengganti').value = row.hp_pengganti || '';
        document.getElementById('alAlamatPengganti').value = row.alamat_pengganti || '';
        document.getElementById('alStatusAlokasi').value = hasExisting && st !== 'Kosong' ? st : 'Terisi';
        document.getElementById('alCatatan').value = row.catatan || '';
        document.getElementById('alSearchWl').value = '';

        setModalSource(initSource);
        renderWaitingListPicker();
        updateRightWaButton(row);
    }

    async function loadAlokasiData() {
        const tgl = document.getElementById('alTanggal')?.value || nextSundayDefault;
        const tglLabel = document.getElementById('alTanggalLabel');
        const btnJump = document.getElementById('btnAlMingguTerdekat');
        const container = document.getElementById('alLiburCardsList');

        if (tglLabel) tglLabel.textContent = formatTanggalIndo(tgl);
        if (btnJump && nextSundayDefault) {
            btnJump.classList.toggle('hidden', tgl === nextSundayDefault);
        }
        if (container) {
            container.innerHTML = '<div class="al-empty-box">Memuat daftar lapak libur...</div>';
        }

        try {
            const [rows, wlList] = await Promise.all([
                PasarAPI.getLapakAlokasi({ tanggal: tgl }),
                PasarAPI.getWaitingList().catch(() => [])
            ]);

            alokasiRows = (Array.isArray(rows) ? rows : [])
                .sort((a, b) => compareNomorLapak(a.nomor_lapak, b.nomor_lapak));
            waitingListData = Array.isArray(wlList) ? wlList : [];

            updateStats();

            if (!alokasiRows.length) {
                selectedLiburId = null;
            } else if (!alokasiRows.some(r => Number(r.lapak_libur_id) === Number(selectedLiburId))) {
                selectedLiburId = Number(alokasiRows[0].lapak_libur_id);
            }

            renderLeftLiburList();
            selectLiburForRightPanel(selectedLiburId, true);
        } catch (err) {
            if (container) {
                container.innerHTML = `<div class="al-empty-box" style="color:#be123c;">Gagal memuat data: ${escapeHtml(err.message)}</div>`;
            }
            notify('error', 'Gagal memuat data alokasi lapak: ' + err.message);
        }
    }

    async function submitAlokasi(e) {
        e.preventDefault();
        const lapakLiburId = Number(document.getElementById('alModalLiburId')?.value || 0);
        const namaPengganti = document.getElementById('alNamaPengganti')?.value.trim() || '';
        const jenisJualan = document.getElementById('alJualanPengganti')?.value.trim() || '';
        const noHp = document.getElementById('alHpPengganti')?.value.trim() || '';
        const alamat = document.getElementById('alAlamatPengganti')?.value.trim() || '';
        const status = document.getElementById('alStatusAlokasi')?.value || 'Terisi';
        const catatan = document.getElementById('alCatatan')?.value.trim() || '';
        const wlId = activeModalSource === 'Waiting List'
            ? (Number(document.getElementById('alModalWlId')?.value || 0) || null)
            : null;

        if (!lapakLiburId || !namaPengganti || !jenisJualan) {
            return notify('warning', 'Nama pelapak pengganti dan jenis jualan wajib diisi.');
        }

        const btn = document.getElementById('btnSubmitAlokasi');
        if (btn) {
            btn.disabled = true;
            btn.textContent = 'Menyimpan...';
        }

        try {
            const res = await PasarAPI.saveLapakAlokasi({
                lapak_libur_id: lapakLiburId,
                sumber: activeModalSource,
                waiting_list_id: wlId,
                nama_pengganti: namaPengganti,
                jenis_jualan: jenisJualan,
                no_hp: noHp,
                alamat,
                status,
                catatan,
                diproses_oleh: getActorName()
            });
            notify('success', res.message || 'Pelapak pengganti berhasil disimpan!');
            await loadAlokasiData();
        } catch (err) {
            notify('error', err.message || 'Gagal menyimpan pelapak pengganti.');
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.textContent = 'Simpan Pengganti';
            }
        }
    }

    async function tandaiTerisi(alokasiId) {
        try {
            const res = await PasarAPI.updateStatusLapakAlokasi({
                id: alokasiId,
                status: 'Terisi',
                diproses_oleh: getActorName()
            });
            notify('success', res.message || 'Status diubah menjadi Terisi.');
            await loadAlokasiData();
        } catch (err) {
            notify('error', err.message || 'Gagal mengubah status.');
        }
    }

    async function kosongkanAlokasi(alokasiId, nomorLapak) {
        const yakin = await askConfirm({
            title: `Kosongkan Lapak ${nomorLapak}?`,
            message: 'Pelapak pengganti akan dihapus dari alokasi ini dan status lapak kembali Kosong/Tersedia.',
            confirmText: 'Ya, Kosongkan',
            cancelText: 'Batal',
            danger: true
        });
        if (!yakin) return;

        try {
            const res = await PasarAPI.deleteLapakAlokasi(alokasiId);
            notify('success', res.message || 'Alokasi dikosongkan.');
            await loadAlokasiData();
        } catch (err) {
            notify('error', err.message || 'Gagal mengosongkan alokasi.');
        }
    }

    function shareLapakKosongWa() {
        const kosongList = alokasiRows.filter(r => r.status_alokasi === 'Kosong');
        if (!kosongList.length) {
            return notify('info', 'Semua lapak libur sudah ditawarkan atau terisi.');
        }

        const tgl = document.getElementById('alTanggal')?.value || nextSundayDefault;
        const daftar = kosongList
            .map((r, i) => `${i + 1}. *Lapak ${r.nomor_lapak}* (sebelumnya: ${r.jualan_pemilik || '-'})`)
            .join('\n');

        const pesan = [
            '*INFO LAPAK SEMENTARA TERSEDIA*',
            'Pasar Tiban Bangetayu Kulon',
            `Jadwal: *${formatTanggalIndo(tgl)}*`,
            `Retribusi: *${PasarAPI.formatRupiah(retribusiNominal)}*`,
            '',
            `Tersedia *${kosongList.length} lapak kosong sementara* (pemilik izin libur):`,
            daftar,
            '',
            'Bagi pelapak Waiting List atau pelapak luar yang berminat menempati sementara minggu ini, silakan segera konfirmasi ke panitia.'
        ].join('\n');

        window.open(`https://wa.me/?text=${encodeURIComponent(pesan)}`, '_blank', 'noopener');
    }

    function shareRekapAlokasiWa() {
        if (!alokasiRows.length) {
            return notify('info', 'Belum ada data lapak libur pada tanggal ini.');
        }

        const tgl = document.getElementById('alTanggal')?.value || nextSundayDefault;
        const terisi = alokasiRows.filter(r => r.status_alokasi === 'Terisi');
        const tawar = alokasiRows.filter(r => r.status_alokasi === 'Ditawarkan');
        const kosong = alokasiRows.filter(r => r.status_alokasi === 'Kosong');

        const lines = [
            '*REKAP ALOKASI LAPAK LIBUR*',
            'Pasar Tiban Bangetayu Kulon',
            `Tanggal: *${formatTanggalIndo(tgl)}*`,
            `Total Libur: *${alokasiRows.length}* | Terisi: *${terisi.length}* | Ditawarkan: *${tawar.length}* | Kosong: *${kosong.length}*`,
            ''
        ];

        if (terisi.length) {
            lines.push('🟢 *SUDAH TERISI*');
            terisi.forEach((r, i) => {
                lines.push(`${i + 1}. *Lapak ${r.nomor_lapak}* → ${r.nama_pengganti} (${r.jualan_pengganti || '-'}) [${r.sumber}]`);
            });
            lines.push('');
        }

        if (tawar.length) {
            lines.push('🟡 *SEDANG DITAWARKAN*');
            tawar.forEach((r, i) => {
                lines.push(`${i + 1}. *Lapak ${r.nomor_lapak}* → ${r.nama_pengganti} (${r.jualan_pengganti || '-'}) [${r.sumber}]`);
            });
            lines.push('');
        }

        if (kosong.length) {
            lines.push('🟠 *MASIH KOSONG*');
            kosong.forEach((r, i) => {
                lines.push(`${i + 1}. *Lapak ${r.nomor_lapak}* (Pemilik: ${r.nama_pemilik})`);
            });
        }

        window.open(`https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`, '_blank', 'noopener');
    }

    document.addEventListener('DOMContentLoaded', async () => {
        initAccessMode();

        document.getElementById('btnCopyLinkAlokasi')?.addEventListener('click', copyGroupLink);

        try {
            const [info, cfg] = await Promise.all([
                PasarAPI.getLapakLiburInfo().catch(() => null),
                PasarAPI.getAbsensiConfig().catch(() => null)
            ]);

            if (cfg && cfg.retribusi_jualan !== undefined) {
                retribusiNominal = Number(cfg.retribusi_jualan) || 10000;
            }
            const retLabel = document.getElementById('alRetribusiLabel');
            if (retLabel) retLabel.textContent = PasarAPI.formatRupiah(retribusiNominal);

            const now = new Date();
            const add = now.getDay() === 0 ? 0 : 7 - now.getDay();
            const fallback = new Date(now.getFullYear(), now.getMonth(), now.getDate() + add);
            const fallbackIso = `${fallback.getFullYear()}-${String(fallback.getMonth() + 1).padStart(2, '0')}-${String(fallback.getDate()).padStart(2, '0')}`;

            nextSundayDefault = info?.next_sunday || fallbackIso;
            const tglInput = document.getElementById('alTanggal');
            if (tglInput) tglInput.value = nextSundayDefault;
        } catch {
            // Gunakan fallback
        }

        await loadAlokasiData();

        document.getElementById('alTanggal')?.addEventListener('change', loadAlokasiData);
        document.getElementById('btnAlMingguTerdekat')?.addEventListener('click', () => {
            const tglInput = document.getElementById('alTanggal');
            if (tglInput && nextSundayDefault) {
                tglInput.value = nextSundayDefault;
                loadAlokasiData();
            }
        });

        document.querySelectorAll('#alStatusPills .al-pill').forEach(pill => {
            pill.addEventListener('click', () => {
                document.querySelectorAll('#alStatusPills .al-pill').forEach(p => p.classList.remove('active'));
                pill.classList.add('active');
                activeStatusFilter = pill.dataset.status;
                renderLeftLiburList();
            });
        });

        document.getElementById('alFilterSumber')?.addEventListener('change', renderLeftLiburList);
        document.getElementById('alSearch')?.addEventListener('input', renderLeftLiburList);
        document.getElementById('btnShareKosongWa')?.addEventListener('click', shareLapakKosongWa);
        document.getElementById('btnShareRekapWa')?.addEventListener('click', shareRekapAlokasiWa);

        document.querySelectorAll('.al-source-btn').forEach(btn => {
            btn.addEventListener('click', () => setModalSource(btn.dataset.source));
        });
        document.getElementById('alSearchWl')?.addEventListener('input', renderWaitingListPicker);
        document.getElementById('alNamaPengganti')?.addEventListener('input', () => {
            const row = alokasiRows.find(r => Number(r.lapak_libur_id) === Number(selectedLiburId));
            updateRightWaButton(row);
        });
        document.getElementById('alHpPengganti')?.addEventListener('input', () => {
            const row = alokasiRows.find(r => Number(r.lapak_libur_id) === Number(selectedLiburId));
            updateRightWaButton(row);
        });
        document.getElementById('btnResetFormPengganti')?.addEventListener('click', () => {
            if (selectedLiburId) selectLiburForRightPanel(selectedLiburId, true);
        });
        document.getElementById('formAlokasiLapak')?.addEventListener('submit', submitAlokasi);
    });
})();