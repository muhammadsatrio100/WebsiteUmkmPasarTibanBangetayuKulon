window.AdminPanitia = (function () {
    let panitiaCache = [];
    let currentPreviewUrl = null;
    const DEFAULT_AVATAR = 'https://placehold.co/240x240/eff6ff/2563eb?text=Foto+Panitia';

    const ICON_EYE_OPEN = `
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"
            stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
            <circle cx="12" cy="12" r="3"></circle>
        </svg>`;

    const ICON_EYE_OFF = `
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"
            stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"></path>
            <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"></path>
            <line x1="1" y1="1" x2="23" y2="23"></line>
        </svg>`;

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

    function formatWaLink(noHp) {
        let num = String(noHp || '').replace(/\D/g, '');
        if (num.startsWith('0')) num = '62' + num.slice(1);
        return num ? `https://wa.me/${num}` : '#';
    }

    function resetForm() {
        const form = document.getElementById('formAdminPanitia');
        if (form) form.reset();

        const idEl = document.getElementById('panitiaId');
        if (idEl) idEl.value = '';

        const titleEl = document.getElementById('formPanitiaTitle');
        if (titleEl) titleEl.textContent = 'Tambah Panitia Baru';

        const btnSubmit = document.getElementById('btnSubmitPanitia');
        if (btnSubmit) btnSubmit.textContent = 'Simpan Panitia';

        const btnBatal = document.getElementById('btnBatalEditPanitia');
        if (btnBatal) btnBatal.classList.add('hidden');

        if (currentPreviewUrl) {
            URL.revokeObjectURL(currentPreviewUrl);
            currentPreviewUrl = null;
        }

        const passInput = document.getElementById('panitiaPassword');
        if (passInput) {
            passInput.type = 'password';
            passInput.placeholder = 'Default: panitia123 (jika kosong)';
        }

        const btnTogglePass = document.getElementById('btnTogglePassPanitiaForm');
        if (btnTogglePass) {
            btnTogglePass.innerHTML = ICON_EYE_OPEN;
            btnTogglePass.setAttribute('aria-label', 'Tampilkan password');
        }

        const preview = document.getElementById('adminPanitiaFotoPreview');
        if (preview) preview.src = DEFAULT_AVATAR;

        const fotoInfo = document.getElementById('panitiaFotoInfo');
        if (fotoInfo) fotoInfo.textContent = 'Belum ada foto dipilih';

        document.getElementById('btnHapusPreviewFotoPanitia')?.classList.add('hidden');
    }

    function renderTable() {
        const tbody = document.getElementById('tbodyCrudPanitia');
        if (!tbody) return;

        tbody.innerHTML = panitiaCache.length ? panitiaCache.map(p => `
            <tr>
                <td>
                    ${p.foto
                ? `<a href="${p.foto}" target="_blank" rel="noopener">
                               <img src="${p.foto}" alt="${p.nama}" style="width:48px;height:48px;object-fit:cover;border-radius:50%;border:2px solid #bfdbfe;">
                           </a>`
                : `<div style="width:48px;height:48px;border-radius:50%;background:#eff6ff;color:#2563eb;display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:0.9rem;">
                               ${(p.nama || 'P').trim().slice(0, 2).toUpperCase()}
                           </div>`}
                </td>
                <td>
                    <strong>${p.nama}</strong>
                    <div style="font-size:0.78rem;color:#64748b;">@${p.username || '-'}</div>
                </td>
                <td><strong>${p.jabatan || '-'}</strong></td>
                <td>${p.bidang || '-'}</td>
                <td>
                    <a href="${formatWaLink(p.no_hp)}" target="_blank" rel="noopener" style="color:#16a34a;font-weight:700;text-decoration:none;">
                        ${p.no_hp || '-'}
                    </a>
                </td>
                <td>${p.alamat ? p.alamat : '<span style="color:#94a3b8;">-</span>'}</td>
                <td>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                        <button type="button" class="btn btn-outline btn-sm" onclick="AdminPanitia.edit(${p.id})">Edit</button>
                        <button type="button" class="btn btn-outline btn-sm" onclick="AdminPanitia.openResetPassword(${p.id})">Password</button>
                        <button type="button" class="btn btn-danger btn-sm" onclick="AdminPanitia.hapus(${p.id})">Hapus</button>
                    </div>
                </td>
            </tr>
        `).join('') : '<tr><td colspan="7" style="text-align:center;color:#64748b;">Belum ada data panitia.</td></tr>';
    }

    async function loadPanitia() {
        try {
            const data = await PasarAPI.getPanitia();
            panitiaCache = Array.isArray(data) ? data : [];
            renderTable();
        } catch (err) {
            notify('error', 'Gagal memuat data panitia: ' + err.message);
        }
    }

    function edit(id) {
        const p = panitiaCache.find(item => Number(item.id) === Number(id));
        if (!p) return;

        const setVal = (elId, val) => { const el = document.getElementById(elId); if (el) el.value = val || ''; };
        setVal('panitiaId', p.id);
        setVal('panitiaNama', p.nama);
        setVal('panitiaJabatan', p.jabatan);
        setVal('panitiaBidang', p.bidang);
        setVal('panitiaNoHp', p.no_hp);
        setVal('panitiaAlamat', p.alamat);
        setVal('panitiaUsername', p.username);
        setVal('panitiaPassword', '');

        const passInput = document.getElementById('panitiaPassword');
        if (passInput) {
            passInput.type = 'password';
            passInput.placeholder = 'Kosongkan jika tidak mengubah password';
        }
        const btnTogglePass = document.getElementById('btnTogglePassPanitiaForm');
        if (btnTogglePass) {
            btnTogglePass.innerHTML = ICON_EYE_OPEN;
            btnTogglePass.setAttribute('aria-label', 'Tampilkan password');
        }

        if (currentPreviewUrl) {
            URL.revokeObjectURL(currentPreviewUrl);
            currentPreviewUrl = null;
        }

        const preview = document.getElementById('adminPanitiaFotoPreview');
        if (preview) {
            preview.src = p.foto || DEFAULT_AVATAR;
        }

        const fotoInfo = document.getElementById('panitiaFotoInfo');
        if (fotoInfo) {
            fotoInfo.textContent = p.foto ? 'Foto tersimpan saat ini' : 'Belum ada foto';
        }
        document.getElementById('btnHapusPreviewFotoPanitia')?.classList.add('hidden');

        const titleEl = document.getElementById('formPanitiaTitle');
        if (titleEl) titleEl.textContent = 'Edit Data Panitia';

        const btnSubmit = document.getElementById('btnSubmitPanitia');
        if (btnSubmit) btnSubmit.textContent = 'Simpan Perubahan';

        const btnBatal = document.getElementById('btnBatalEditPanitia');
        if (btnBatal) btnBatal.classList.remove('hidden');

        document.getElementById('formAdminPanitia')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    async function hapus(id) {
        const p = panitiaCache.find(item => Number(item.id) === Number(id));
        const yakin = await askConfirm({
            title: 'Hapus Data Panitia?',
            message: `Yakin ingin menghapus panitia "${p ? p.nama : 'ini'}" secara permanen?`,
            confirmText: 'Ya, Hapus',
            cancelText: 'Batal',
            danger: true
        });
        if (!yakin) return;

        try {
            await PasarAPI.deletePanitia(id);
            notify('success', 'Data panitia berhasil dihapus.');
            await loadPanitia();
        } catch (err) {
            notify('error', 'Gagal menghapus panitia: ' + err.message);
        }
    }

    function openResetPassword(id) {
        const p = panitiaCache.find(item => Number(item.id) === Number(id));
        if (!p) return;

        document.getElementById('resetPassPanitiaId').value = p.id;
        document.getElementById('resetPassPanitiaNama').value = `${p.nama} (@${p.username || '-'})`;
        document.getElementById('resetPassPanitiaBaru').value = '';
        document.getElementById('resetPassPanitiaKonfirmasi').value = '';

        const toggle = document.getElementById('toggleLihatPassPanitia');
        if (toggle) toggle.checked = false;
        document.getElementById('resetPassPanitiaBaru').type = 'password';
        document.getElementById('resetPassPanitiaKonfirmasi').type = 'password';

        document.getElementById('modalResetPasswordPanitia')?.classList.remove('hidden');
    }

    function closeResetPassword() {
        document.getElementById('modalResetPasswordPanitia')?.classList.add('hidden');
    }

    async function submitResetPassword(e) {
        e.preventDefault();
        const id = Number(document.getElementById('resetPassPanitiaId')?.value || 0);
        const passBaru = document.getElementById('resetPassPanitiaBaru')?.value.trim() || '';
        const passKonfirm = document.getElementById('resetPassPanitiaKonfirmasi')?.value.trim() || '';

        if (passBaru.length < 4) {
            return notify('warning', 'Password baru minimal 4 karakter.');
        }
        if (passBaru !== passKonfirm) {
            return notify('warning', 'Konfirmasi password tidak cocok.');
        }

        const btn = document.getElementById('btnSubmitResetPassPanitia');
        if (btn) {
            btn.disabled = true;
            btn.textContent = 'Menyimpan...';
        }

        try {
            const res = await PasarAPI.resetPasswordPanitia(id, passBaru);
            notify('success', res.message || 'Password panitia berhasil diperbarui.');
            closeResetPassword();
        } catch (err) {
            notify('error', 'Gagal mengubah password: ' + err.message);
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.textContent = 'Simpan Password';
            }
        }
    }

    function init() {
        const form = document.getElementById('formAdminPanitia');
        const fileInput = document.getElementById('panitiaFoto');
        const preview = document.getElementById('adminPanitiaFotoPreview');
        const fotoInfo = document.getElementById('panitiaFotoInfo');
        const btnHapusPreview = document.getElementById('btnHapusPreviewFotoPanitia');

        if (fileInput && preview) {
            fileInput.addEventListener('change', () => {
                const file = fileInput.files && fileInput.files[0];
                if (!file) return;
                if (file.size > 2 * 1024 * 1024) {
                    notify('warning', 'Ukuran foto maksimal 2 MB.');
                    fileInput.value = '';
                    return;
                }
                if (currentPreviewUrl) URL.revokeObjectURL(currentPreviewUrl);
                currentPreviewUrl = URL.createObjectURL(file);
                preview.src = currentPreviewUrl;

                if (fotoInfo) fotoInfo.textContent = `Preview: ${file.name}`;
                if (btnHapusPreview) btnHapusPreview.classList.remove('hidden');
            });

            preview.addEventListener('click', () => {
                if (preview.src && preview.src !== DEFAULT_AVATAR) {
                    window.open(preview.src, '_blank', 'noopener');
                }
            });
        }

        if (btnHapusPreview) {
            btnHapusPreview.addEventListener('click', () => {
                if (fileInput) fileInput.value = '';
                if (currentPreviewUrl) {
                    URL.revokeObjectURL(currentPreviewUrl);
                    currentPreviewUrl = null;
                }
                if (preview) preview.src = DEFAULT_AVATAR;
                if (fotoInfo) fotoInfo.textContent = 'Belum ada foto dipilih';
                btnHapusPreview.classList.add('hidden');
            });
        }

        const btnTogglePass = document.getElementById('btnTogglePassPanitiaForm');
        const passInputForm = document.getElementById('panitiaPassword');
        if (btnTogglePass && passInputForm) {
            btnTogglePass.addEventListener('click', () => {
                const isHidden = passInputForm.type === 'password';
                passInputForm.type = isHidden ? 'text' : 'password';
                btnTogglePass.innerHTML = isHidden ? ICON_EYE_OFF : ICON_EYE_OPEN;
                btnTogglePass.setAttribute('aria-label', isHidden ? 'Sembunyikan password' : 'Tampilkan password');
            });
        }

        document.getElementById('btnBatalEditPanitia')?.addEventListener('click', resetForm);
        document.getElementById('btnCloseResetPassPanitia')?.addEventListener('click', closeResetPassword);
        document.getElementById('btnBatalResetPassPanitia')?.addEventListener('click', closeResetPassword);
        document.getElementById('formResetPasswordPanitia')?.addEventListener('submit', submitResetPassword);
        document.getElementById('toggleLihatPassPanitia')?.addEventListener('change', (e) => {
            const type = e.target.checked ? 'text' : 'password';
            const p1 = document.getElementById('resetPassPanitiaBaru');
            const p2 = document.getElementById('resetPassPanitiaKonfirmasi');
            if (p1) p1.type = type;
            if (p2) p2.type = type;
        });

        if (form) {
            form.addEventListener('submit', async (e) => {
                e.preventDefault();
                const id = document.getElementById('panitiaId')?.value || '';
                const fd = new FormData();
                if (id) fd.append('id', id);
                fd.append('nama', document.getElementById('panitiaNama')?.value.trim() || '');
                fd.append('jabatan', document.getElementById('panitiaJabatan')?.value.trim() || '');
                fd.append('bidang', document.getElementById('panitiaBidang')?.value.trim() || '');
                fd.append('no_hp', document.getElementById('panitiaNoHp')?.value.trim() || '');
                fd.append('alamat', document.getElementById('panitiaAlamat')?.value.trim() || '');
                fd.append('username', document.getElementById('panitiaUsername')?.value.trim() || '');
                fd.append('password', document.getElementById('panitiaPassword')?.value.trim() || '');

                if (fileInput && fileInput.files && fileInput.files[0]) {
                    fd.append('foto', fileInput.files[0]);
                }

                const btn = document.getElementById('btnSubmitPanitia');
                if (btn) {
                    btn.disabled = true;
                    btn.textContent = 'Menyimpan...';
                }

                try {
                    if (id) {
                        await PasarAPI.updatePanitia(fd);
                        notify('success', 'Data panitia berhasil diperbarui!');
                    } else {
                        await PasarAPI.createPanitia(fd);
                        notify('success', 'Panitia baru berhasil ditambahkan!');
                    }
                    resetForm();
                    await loadPanitia();
                } catch (err) {
                    notify('error', 'Gagal menyimpan panitia: ' + err.message);
                } finally {
                    if (btn) {
                        btn.disabled = false;
                        btn.textContent = id ? 'Simpan Perubahan' : 'Simpan Panitia';
                    }
                }
            });
        }

        loadPanitia();
    }

    return { init, edit, hapus, openResetPassword };
})();