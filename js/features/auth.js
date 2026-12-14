window.AuthFeature = (function () {
    function notify(type, message) {
        if (window.PasarToast && typeof PasarToast[type] === 'function') {
            PasarToast[type](message);
        }
    }

    async function askConfirm(options) {
        if (window.PasarConfirm && typeof PasarConfirm.open === 'function') {
            return await PasarConfirm.open(options);
        }
        return confirm(options.message || 'Apakah Anda yakin?');
    }

    function requireRole(expectedRole) {
        const session = PasarAPI.getSession();
        if (!session || session.role !== expectedRole) {
            window.location.href = 'login.html';
            return null;
        }
        return session;
    }

    async function logout() {
        const yakin = await askConfirm({
            title: 'Keluar dari Portal?',
            message: 'Anda perlu login kembali untuk mengakses dashboard.',
            confirmText: 'Ya, Logout',
            cancelText: 'Tetap di Sini',
            danger: true
        });
        if (!yakin) return;

        PasarAPI.clearSession();
        window.location.href = 'login.html';
    }

    function initLoginPage() {
        const form = document.getElementById('loginForm');
        if (!form) return;

        const roleInput = document.getElementById('loginRole');
        const labelId = document.getElementById('labelIdentifier');
        const inputId = document.getElementById('identifier');
        const passwordInput = document.getElementById('password');
        const btnTogglePassword = document.getElementById('btnTogglePassword');
        const iconEyeOpen = document.getElementById('iconEyeOpen');
        const iconEyeClose = document.getElementById('iconEyeClose');
        const hint = document.getElementById('loginHint');
        const errorBox = document.getElementById('loginError');

        // Toggle lihat / sembunyikan password
        if (passwordInput && btnTogglePassword) {
            btnTogglePassword.addEventListener('click', () => {
                const isHidden = passwordInput.type === 'password';
                passwordInput.type = isHidden ? 'text' : 'password';

                if (iconEyeOpen && iconEyeClose) {
                    iconEyeOpen.style.display = isHidden ? 'none' : 'block';
                    iconEyeClose.style.display = isHidden ? 'block' : 'none';
                }

                btnTogglePassword.setAttribute(
                    'aria-label',
                    isHidden ? 'Sembunyikan password' : 'Lihat password'
                );
            });
        }

        document.querySelectorAll('.role-tab').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.role-tab').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                const role = btn.dataset.role;
                roleInput.value = role;
                if (errorBox) errorBox.classList.add('hidden');

                if (role === 'admin') {
                    labelId.textContent = 'Username Admin';
                    inputId.placeholder = 'admin';
                    hint.innerHTML = 'Demo Admin: <b>admin</b> / <b>admin123</b>';
                } else if (role === 'pedagang') {
                    labelId.textContent = 'Nomor Lapak / No. HP';
                    inputId.placeholder = 'Contoh: A-01';
                    hint.innerHTML = 'Demo Pedagang: <b>A-01</b> / <b>123456</b>';
                } else {
                    labelId.textContent = 'Username Panitia';
                    inputId.placeholder = 'Contoh: panitia1';
                    hint.innerHTML = 'Demo Panitia: <b>panitia1</b> / <b>123456</b>';
                }
            });
        });

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (errorBox) errorBox.classList.add('hidden');

            const role = roleInput.value;
            const idVal = inputId.value.trim();
            const passVal = passwordInput.value.trim();

            if (!idVal || !passVal) {
                const msg = 'Username/Nomor Lapak dan password wajib diisi.';
                if (errorBox) {
                    errorBox.textContent = msg;
                    errorBox.classList.remove('hidden');
                }
                notify('warning', msg);
                return;
            }

            const submitBtn = form.querySelector('button[type="submit"]');
            const originalText = submitBtn ? submitBtn.textContent : '';
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.textContent = 'Memproses...';
            }

            try {
                const res = await PasarAPI.login(role, idVal, passVal);
                if (res.success) {
                    PasarAPI.saveSession(res.session);
                    notify('success', 'Login berhasil! Mengalihkan ke dashboard...');

                    const target = {
                        admin: 'admin.html',
                        pedagang: 'pedagang.html',
                        panitia: 'panitia.html'
                    };
                    setTimeout(() => {
                        window.location.href = target[role] || 'login.html';
                    }, 350);
                }
            } catch (err) {
                const errMsg = err.message || 'Login gagal. Periksa kredensial Anda.';
                if (errorBox) {
                    errorBox.textContent = errMsg;
                    errorBox.classList.remove('hidden');
                }
                notify('error', errMsg);
            } finally {
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.textContent = originalText || 'Masuk';
                }
            }
        });
    }

    document.addEventListener('DOMContentLoaded', initLoginPage);

    return { requireRole, logout };
})();