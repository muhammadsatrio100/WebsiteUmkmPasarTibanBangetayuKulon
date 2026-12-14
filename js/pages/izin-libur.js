(function () {
    let allLapak = [];
    let currentLiburList = [];
    let selectedLapak = null;
    let lockedSchedule = null;
    let isFormOpen = true;

    function notify(type, message) {
        if (window.PasarToast && typeof PasarToast[type] === 'function') {
            PasarToast[type](message);
        } else {
            alert(message);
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

    function hidePageLoading() {
        document.getElementById('pageLoadingOverlay')?.classList.add('is-hidden');
    }

    function applyRetribusiNominal(nominal) {
        const nilai = nominal !== null && nominal !== undefined ? Number(nominal) : 10000;
        const formatted = PasarAPI.formatRupiah(Number.isNaN(nilai) ? 10000 : nilai);
        document.querySelectorAll('.il-retribusi-nominal').forEach(el => {
            el.textContent = formatted;
        });
    }

    function normCode(str) {
        return String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    }

    function normText(str) {
        return String(str || '').toLowerCase().trim().replace(/\s+/g, ' ');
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

    function toIsoLocal(dateObj) {
        const y = dateObj.getFullYear();
        const m = String(dateObj.getMonth() + 1).padStart(2, '0');
        const d = String(dateObj.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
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

    function getFallbackSchedule() {
        const now = new Date();
        const day = now.getDay();
        const addDays = day === 0 ? 7 : 7 - day;
        const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + addDays);
        const deadline = new Date(target.getFullYear(), target.getMonth(), target.getDate() - 2, 19, 0, 0);

        const formSunday = toIsoLocal(target);
        const deadlineDate = toIsoLocal(deadline);
        const open = now.getTime() <= deadline.getTime();
        const formSundayLabel = formatTanggalIndo(formSunday);
        const deadlineLabel = `${formatTanggalIndo(deadlineDate)} pukul 19.00 WIB`;

        return {
            form_sunday: formSunday,
            form_sunday_label: formSundayLabel,
            deadline_date: deadlineDate,
            deadline_label: deadlineLabel,
            is_open: open,
            status_message: open
                ? `Pengajuan izin libur dibuka untuk jadwal ${formSundayLabel} sampai ${deadlineLabel}.`
                : `Batas pengajuan izin libur untuk ${formSundayLabel} telah ditutup pada ${deadlineLabel}.`
        };
    }

    function setVerifyState(state, html) {
        const box = document.getElementById('ilVerifyBox');
        const btn = document.getElementById('btnSubmitIzinLibur');
        const hiddenId = document.getElementById('ilLapakId');

        if (box) {
            box.className = `il-verify-box is-${state}`;
            box.innerHTML = html;
        }
        if (hiddenId) {
            hiddenId.value = state === 'valid' && selectedLapak ? selectedLapak.id : '';
        }
        if (btn) {
            btn.disabled = !(isFormOpen && state === 'valid' && selectedLapak);
        }
    }

    function applyScheduleUI(schedule) {
        lockedSchedule = schedule;
        isFormOpen = Boolean(schedule.is_open);

        const hiddenTgl = document.getElementById('ilTanggal');
        const displayTgl = document.getElementById('ilTanggalDisplay');
        const badgeEl = document.getElementById('ilTanggalBadge');
        const deadlineEl = document.getElementById('ilDeadlineInfo');
        const closedBanner = document.getElementById('ilClosedBanner');

        if (hiddenTgl) hiddenTgl.value = schedule.form_sunday;
        if (displayTgl) displayTgl.value = schedule.form_sunday_label || formatTanggalIndo(schedule.form_sunday);
        if (badgeEl) badgeEl.textContent = `Jadwal Pasar Minggu: ${schedule.form_sunday_label || formatTanggalIndo(schedule.form_sunday)}`;
        if (deadlineEl) {
            deadlineEl.textContent = `Batas pengajuan maksimal: ${schedule.deadline_label || 'Jumat pukul 19.00 WIB'}`;
            deadlineEl.classList.toggle('is-closed', !isFormOpen);
        }

        const inputNo = document.getElementById('ilNomorLapak');
        const inputNama = document.getElementById('ilNamaPedagang');
        const inputAlasan = document.getElementById('ilAlasan');
        const btnSubmit = document.getElementById('btnSubmitIzinLibur');

        if (!isFormOpen) {
            if (closedBanner) {
                closedBanner.innerHTML = `<strong>&#128274; Form Izin Libur Ditutup</strong><div>${escapeHtml(schedule.status_message)}</div>`;
                closedBanner.classList.remove('hidden');
            }
            if (inputNo) inputNo.disabled = true;
            if (inputNama) inputNama.disabled = true;
            if (inputAlasan) inputAlasan.disabled = true;
            if (btnSubmit) {
                btnSubmit.disabled = true;
                btnSubmit.textContent = 'Batas Izin Jumat 19.00 WIB Telah Berakhir';
            }
            setVerifyState('error', 'Pengajuan izin untuk jadwal Minggu ini sudah ditutup karena melewati batas <strong>Jumat pukul 19.00 WIB</strong>.');
        } else {
            closedBanner?.classList.add('hidden');
            if (inputNo) inputNo.disabled = false;
            if (inputNama) inputNama.disabled = false;
            if (inputAlasan) inputAlasan.disabled = false;
            if (btnSubmit) btnSubmit.textContent = 'Kirim Izin Libur';
        }
    }

    function hideSuggestions() {
        document.getElementById('suggestNomorLapak')?.classList.add('hidden');
        document.getElementById('suggestNamaPedagang')?.classList.add('hidden');
    }

    function applySelectedLapak(lapak) {
        if (!isFormOpen) return;

        selectedLapak = lapak;
        const inputNo = document.getElementById('ilNomorLapak');
        const inputNama = document.getElementById('ilNamaPedagang');
        if (inputNo) inputNo.value = lapak.nomor_lapak;
        if (inputNama) inputNama.value = lapak.nama_pedagang;

        hideSuggestions();

        const sudahLibur = currentLiburList.some(item => Number(item.lapak_id) === Number(lapak.id));
        if (sudahLibur) {
            setVerifyState(
                'multi',
                `<strong>&#10003; Data terdaftar di database:</strong> Lapak <strong>${escapeHtml(lapak.nomor_lapak)}</strong> &mdash; ${escapeHtml(lapak.nama_pedagang)} (${escapeHtml(lapak.jenis_jualan)}).<br>
                 <span style="color:#b45309;">Lapak ini sudah tercatat izin libur pada jadwal Minggu tersebut.</span>`
            );
            const btn = document.getElementById('btnSubmitIzinLibur');
            if (btn) btn.disabled = true;
            return;
        }

        setVerifyState(
            'valid',
            `<strong>&#10003; Terdaftar di Database:</strong> Lapak <strong>${escapeHtml(lapak.nomor_lapak)}</strong> &mdash; <strong>${escapeHtml(lapak.nama_pedagang)}</strong> (${escapeHtml(lapak.jenis_jualan)}). Silakan klik tombol di bawah untuk konfirmasi izin libur.`
        );
    }

    function renderSuggestions(containerEl, matches) {
        if (!containerEl || !isFormOpen) return;
        if (!matches.length) {
            containerEl.innerHTML = '';
            containerEl.classList.add('hidden');
            return;
        }

        const sorted = [...matches].sort((a, b) => compareNomorLapak(a.nomor_lapak, b.nomor_lapak));

        containerEl.innerHTML = sorted.slice(0, 10).map(l => `
            <button type="button" class="il-suggest-item" data-lapak-id="${l.id}">
                <div class="il-suggest-top">
                    <span class="il-suggest-no">${escapeHtml(l.nomor_lapak)}</span>
                    <strong>${escapeHtml(l.nama_pedagang)}</strong>
                </div>
                <span class="il-suggest-sub">${escapeHtml(l.jenis_jualan || '-')}</span>
            </button>
        `).join('');
        containerEl.classList.remove('hidden');

        containerEl.querySelectorAll('.il-suggest-item').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = Number(btn.dataset.lapakId);
                const found = allLapak.find(l => Number(l.id) === id);
                if (found) applySelectedLapak(found);
            });
        });
    }

    function handleNomorInput() {
        if (!isFormOpen) return;
        const inputNo = document.getElementById('ilNomorLapak');
        const inputNama = document.getElementById('ilNamaPedagang');
        const suggestNo = document.getElementById('suggestNomorLapak');
        const raw = (inputNo?.value || '').trim();
        const key = normCode(raw);

        document.getElementById('suggestNamaPedagang')?.classList.add('hidden');
        selectedLapak = null;

        if (!key) {
            if (inputNama) inputNama.value = '';
            hideSuggestions();
            setVerifyState('idle', 'Ketik <strong>Nomor Lapak</strong> atau <strong>Nama Pelapak</strong> untuk mengecek data di database.');
            return;
        }

        const exact = allLapak.find(l => normCode(l.nomor_lapak) === key);
        const partials = allLapak.filter(l =>
            normCode(l.nomor_lapak).includes(key) ||
            String(l.nomor_lapak || '').toLowerCase().includes(raw.toLowerCase())
        );

        if (exact) {
            if (inputNama) inputNama.value = exact.nama_pedagang;
            renderSuggestions(suggestNo, partials.length > 1 ? partials : []);
            applySelectedLapak(exact);
            return;
        }

        if (inputNama) inputNama.value = '';
        renderSuggestions(suggestNo, partials);

        if (partials.length) {
            setVerifyState(
                'multi',
                `Ditemukan <strong>${partials.length} nomor lapak</strong> yang mirip. Klik salah satu dari daftar saran untuk memilih.`
            );
        } else {
            setVerifyState(
                'error',
                `<strong>&#10005; Nomor lapak "${escapeHtml(raw)}" tidak terdaftar di database.</strong> Periksa kembali nomor lapak Anda atau ketik Nama Pelapak.`
            );
        }
    }

    function handleNamaInput() {
        if (!isFormOpen) return;
        const inputNo = document.getElementById('ilNomorLapak');
        const inputNama = document.getElementById('ilNamaPedagang');
        const suggestNama = document.getElementById('suggestNamaPedagang');
        const raw = (inputNama?.value || '').trim();
        const key = normText(raw);

        document.getElementById('suggestNomorLapak')?.classList.add('hidden');
        selectedLapak = null;

        if (!key) {
            if (inputNo) inputNo.value = '';
            hideSuggestions();
            setVerifyState('idle', 'Ketik <strong>Nomor Lapak</strong> atau <strong>Nama Pelapak</strong> untuk mengecek data di database.');
            return;
        }

        const exactMatches = allLapak.filter(l => normText(l.nama_pedagang) === key);
        const partialMatches = allLapak.filter(l => normText(l.nama_pedagang).includes(key));

        if (exactMatches.length === 1) {
            applySelectedLapak(exactMatches[0]);
            return;
        }

        if (exactMatches.length > 1) {
            if (inputNo) inputNo.value = '';
            const sortedExact = [...exactMatches].sort((a, b) => compareNomorLapak(a.nomor_lapak, b.nomor_lapak));
            renderSuggestions(suggestNama, sortedExact);
            setVerifyState(
                'multi',
                `Nama <strong>${escapeHtml(raw)}</strong> memiliki <strong>${sortedExact.length} lapak</strong> (${sortedExact.map(l => escapeHtml(l.nomor_lapak)).join(', ')}). Klik nomor lapak yang akan izin libur.`
            );
            return;
        }

        if (partialMatches.length === 1) {
            const tunggal = partialMatches[0];
            if (inputNo) inputNo.value = tunggal.nomor_lapak;
            renderSuggestions(suggestNama, partialMatches);
            selectedLapak = tunggal;
            const sudahLibur = currentLiburList.some(item => Number(item.lapak_id) === Number(tunggal.id));
            if (sudahLibur) {
                setVerifyState(
                    'multi',
                    `<strong>&#10003; Ditemukan di database:</strong> Lapak <strong>${escapeHtml(tunggal.nomor_lapak)}</strong> &mdash; ${escapeHtml(tunggal.nama_pedagang)}. Lapak ini sudah izin libur di jadwal Minggu tersebut.`
                );
                const btn = document.getElementById('btnSubmitIzinLibur');
                if (btn) btn.disabled = true;
            } else {
                setVerifyState(
                    'valid',
                    `<strong>&#10003; Ditemukan di Database:</strong> Lapak <strong>${escapeHtml(tunggal.nomor_lapak)}</strong> &mdash; <strong>${escapeHtml(tunggal.nama_pedagang)}</strong> (${escapeHtml(tunggal.jenis_jualan)}).`
                );
            }
            return;
        }

        if (inputNo) inputNo.value = '';
        renderSuggestions(suggestNama, partialMatches);

        if (partialMatches.length > 1) {
            setVerifyState(
                'multi',
                `Ditemukan <strong>${partialMatches.length} pelapak</strong> yang cocok. Silakan klik nama &amp; nomor lapak Anda pada daftar.`
            );
        } else {
            setVerifyState(
                'error',
                `<strong>&#10005; Nama "${escapeHtml(raw)}" tidak ditemukan di database pelapak.</strong> Pastikan ejaan sesuai data pendaftaran atau ketik Nomor Lapak.`
            );
        }
    }

    async function loadLapakLiburByDate() {
        const tanggal = lockedSchedule?.form_sunday || document.getElementById('ilTanggal')?.value || '';
        const container = document.getElementById('lapakLiburList');
        const labelEl = document.getElementById('ilListTanggalLabel');
        const countEl = document.getElementById('ilTotalCount');

        if (labelEl) labelEl.textContent = lockedSchedule?.form_sunday_label || formatTanggalIndo(tanggal);
        if (container) container.innerHTML = '<div class="il-empty">Memuat daftar lapak libur...</div>';

        try {
            const list = await PasarAPI.getLapakLibur({ tanggal });
            currentLiburList = (Array.isArray(list) ? list : [])
                .sort((a, b) => compareNomorLapak(a.nomor_lapak, b.nomor_lapak));

            if (countEl) {
                countEl.innerHTML = `<strong class="il-count-num">${currentLiburList.length}</strong><span class="il-count-label">Lapak</span>`;
            }

            if (!container) return;
            if (!currentLiburList.length) {
                container.innerHTML = '<div class="il-empty">Belum ada pelapak yang mengajukan izin libur untuk jadwal Minggu ini.</div>';
            } else {
                container.innerHTML = currentLiburList.map(item => `
                    <article class="il-item-card">
                        <div class="il-item-top">
                            <span class="il-item-no">Lapak ${escapeHtml(item.nomor_lapak)}</span>
                            <span class="il-item-badge">LIBUR</span>
                        </div>
                        <div class="il-item-body">
                            <div class="il-item-name">${escapeHtml(item.nama_pedagang)}</div>
                            <div class="il-item-sub">${escapeHtml(item.jenis_jualan || '-')}</div>
                        </div>
                        ${item.alasan ? `<div class="il-item-reason"><span>Alasan:</span> ${escapeHtml(item.alasan)}</div>` : ''}
                    </article>
                `).join('');
            }

            if (selectedLapak && isFormOpen) {
                applySelectedLapak(selectedLapak);
            }
        } catch (err) {
            if (container) {
                container.innerHTML = `<div class="il-empty" style="color:#be123c;">Gagal memuat daftar libur: ${escapeHtml(err.message)}</div>`;
            }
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
            btnMenu?.setAttribute('aria-expanded', String(open));
            document.body.style.overflow = open ? 'hidden' : '';
        }

        btnMenu?.addEventListener('click', () => toggleDrawer(true));
        btnClose?.addEventListener('click', () => toggleDrawer(false));
        overlay.addEventListener('click', () => toggleDrawer(false));
        document.querySelectorAll('.drawer-item, .drawer-login').forEach(link => {
            link.addEventListener('click', () => toggleDrawer(false));
        });
    }

    document.addEventListener('DOMContentLoaded', async () => {
        initMobileDrawer();

        try {
            const [lapakData, info, absensiCfg] = await Promise.all([
                PasarAPI.getLapak(),
                PasarAPI.getLapakLiburInfo().catch(() => null),
                PasarAPI.getAbsensiConfig ? PasarAPI.getAbsensiConfig().catch(() => null) : Promise.resolve(null)
            ]);

            applyRetribusiNominal(absensiCfg?.retribusi_jualan ?? 10000);
            allLapak = (Array.isArray(lapakData) ? lapakData : [])
                .sort((a, b) => compareNomorLapak(a.nomor_lapak, b.nomor_lapak));
            const schedule = info && info.form_sunday ? info : getFallbackSchedule();
            applyScheduleUI(schedule);
            await loadLapakLiburByDate();
        } catch (err) {
            applyRetribusiNominal(10000);
            applyScheduleUI(getFallbackSchedule());
            notify('error', 'Gagal memuat data lapak: ' + err.message);
        } finally {
            hidePageLoading();
        }

        document.getElementById('ilNomorLapak')?.addEventListener('input', handleNomorInput);
        document.getElementById('ilNamaPedagang')?.addEventListener('input', handleNamaInput);

        document.addEventListener('click', (e) => {
            if (!e.target.closest('.il-autocomplete')) {
                hideSuggestions();
            }
        });

        const form = document.getElementById('formIzinLibur');
        form?.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (!isFormOpen) {
                return notify('error', lockedSchedule?.status_message || 'Batas pengajuan izin libur telah berakhir.');
            }
            if (!selectedLapak) {
                return notify('warning', 'Pastikan nomor lapak dan nama sudah cocok dengan data di database.');
            }

            const alasan = document.getElementById('ilAlasan')?.value.trim() || '';
            const btn = document.getElementById('btnSubmitIzinLibur');

            if (btn) {
                btn.disabled = true;
                btn.textContent = 'Menyimpan Izin Libur...';
            }

            try {
                const res = await PasarAPI.createLapakLibur({
                    lapak_id: selectedLapak.id,
                    alasan
                });

                notify('success', res.message || 'Izin libur berhasil dicatat!');
                selectedLapak = null;
                document.getElementById('ilNomorLapak').value = '';
                document.getElementById('ilNamaPedagang').value = '';
                document.getElementById('ilAlasan').value = '';
                setVerifyState('idle', 'Izin libur Anda sudah tersimpan. Status lapak otomatis tampil <strong>Libur</strong> di web pengunjung dan terkunci <strong>Izin</strong> di absensi.');
                await loadLapakLiburByDate();
            } catch (err) {
                notify('error', err.message || 'Gagal mengajukan izin libur.');
                if (btn && selectedLapak && isFormOpen) btn.disabled = false;
            } finally {
                if (btn && isFormOpen) btn.textContent = 'Kirim Izin Libur';
            }
        });
    });
})();