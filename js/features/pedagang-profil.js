window.PedagangProfil = (function () {
    function notify(type, message) {
        if (window.PasarToast && typeof PasarToast[type] === 'function') {
            PasarToast[type](message);
        } else {
            alert(message);
        }
    }

    function resetPasswordToggle() {
        const inputPass = document.getElementById('profilPassword');
        const btnToggle = document.getElementById('btnToggleProfilPass');
        if (!inputPass || !btnToggle) return;

        inputPass.type = 'password';
        btnToggle.setAttribute('aria-pressed', 'false');
        btnToggle.setAttribute('aria-label', 'Tampilkan password');

        const iconEye = btnToggle.querySelector('.icon-eye');
        const iconEyeOff = btnToggle.querySelector('.icon-eye-off');
        if (iconEye && iconEyeOff) {
            iconEye.classList.remove('hidden');
            iconEyeOff.classList.add('hidden');
        }
    }

    function initPasswordToggle() {
        const inputPass = document.getElementById('profilPassword');
        const btnToggle = document.getElementById('btnToggleProfilPass');
        if (!inputPass || !btnToggle) return;

        const iconEye = btnToggle.querySelector('.icon-eye');
        const iconEyeOff = btnToggle.querySelector('.icon-eye-off');

        btnToggle.addEventListener('click', () => {
            const isHidden = inputPass.type === 'password';
            inputPass.type = isHidden ? 'text' : 'password';
            btnToggle.setAttribute('aria-pressed', String(isHidden));
            btnToggle.setAttribute('aria-label', isHidden ? 'Sembunyikan password' : 'Tampilkan password');

            if (iconEye && iconEyeOff) {
                iconEye.classList.toggle('hidden', isHidden);
                iconEyeOff.classList.toggle('hidden', !isHidden);
            }
        });
    }

    function init(lapak, onProfileUpdated) {
        const form = document.getElementById('formProfilPedagang');
        if (!form) return;

        initPasswordToggle();

        // Isi form dengan data saat ini
        document.getElementById('profilNomorLapak').value = lapak.nomor_lapak;
        document.getElementById('profilNama').value = lapak.nama_pedagang;
        document.getElementById('profilJenisJualan').value = lapak.jenis_jualan;
        document.getElementById('profilNoWa').value = lapak.no_hp;

        form.addEventListener('submit', async (e) => {
            e.preventDefault();

            const passwordInput = document.getElementById('profilPassword');
            const newPassword = passwordInput ? passwordInput.value.trim() : '';

            const payload = {
                id: Number(lapak.id),
                nama_pedagang: document.getElementById('profilNama').value.trim(),
                jenis_jualan: document.getElementById('profilJenisJualan').value.trim(),
                no_hp: document.getElementById('profilNoWa').value.trim()
            };

            // Sertakan password hanya jika diisi
            if (newPassword !== '') {
                if (newPassword.length < 6) {
                    return notify('warning', 'Password baru minimal 6 karakter.');
                }
                payload.password = newPassword;
            }

            const submitBtn = form.querySelector('button[type="submit"]');
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.textContent = 'Menyimpan...';
            }

            try {
                await PasarAPI.updateLapak(payload);

                // Perbarui nama di session browser
                const session = PasarAPI.getSession();
                if (session) {
                    session.nama = payload.nama_pedagang;
                    PasarAPI.saveSession(session);
                }

                // Kosongkan kembali input password & sembunyikan ikon setelah berhasil
                if (passwordInput) passwordInput.value = '';
                resetPasswordToggle();

                // Perbarui tampilan banner profil secara langsung
                const updatedLapak = { ...lapak, ...payload };
                if (onProfileUpdated) onProfileUpdated(updatedLapak);

                notify('success', newPassword ? 'Profil dan password berhasil diperbarui!' : 'Profil berhasil diperbarui!');
            } catch (err) {
                notify('error', 'Gagal memperbarui profil: ' + err.message);
            } finally {
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.textContent = 'Simpan Perubahan';
                }
            }
        });
    }

    return { init };
})();