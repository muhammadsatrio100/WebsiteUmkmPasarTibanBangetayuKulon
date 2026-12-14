window.PasarConfirm = (function () {
    let activeResolve = null;
    let overlayEl = null;

    function ensureModal() {
        if (overlayEl) return overlayEl;

        overlayEl = document.createElement('div');
        overlayEl.id = 'pasarConfirmModal';
        overlayEl.className = 'confirm-overlay';
        overlayEl.setAttribute('aria-hidden', 'true');
        overlayEl.innerHTML = `
            <div class="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="confirmModalTitle">
                <div id="confirmModalIcon" class="confirm-icon">?</div>
                <h3 id="confirmModalTitle" class="confirm-title">Konfirmasi</h3>
                <p id="confirmModalMessage" class="confirm-message"></p>
                <div class="confirm-actions">
                    <button type="button" id="confirmBtnCancel" class="btn btn-outline">Batal</button>
                    <button type="button" id="confirmBtnOk" class="btn btn-primary">Ya, Lanjutkan</button>
                </div>
            </div>
        `;
        document.body.appendChild(overlayEl);

        const btnCancel = overlayEl.querySelector('#confirmBtnCancel');
        const btnOk = overlayEl.querySelector('#confirmBtnOk');

        btnCancel.addEventListener('click', () => close(false));
        btnOk.addEventListener('click', () => close(true));

        overlayEl.addEventListener('click', (e) => {
            if (e.target === overlayEl) close(false);
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && overlayEl.classList.contains('open')) {
                close(false);
            }
        });

        return overlayEl;
    }

    function close(result) {
        if (!overlayEl || !activeResolve) return;
        overlayEl.classList.remove('open');
        overlayEl.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = '';

        const resolve = activeResolve;
        activeResolve = null;
        resolve(result);
    }

    function open(options = {}) {
        const modal = ensureModal();
        const {
            title = 'Konfirmasi Tindakan',
            message = 'Apakah Anda yakin ingin melanjutkan?',
            confirmText = 'Ya, Lanjutkan',
            cancelText = 'Batal',
            danger = false
        } = typeof options === 'string' ? { message: options } : options;

        const iconEl = modal.querySelector('#confirmModalIcon');
        const titleEl = modal.querySelector('#confirmModalTitle');
        const msgEl = modal.querySelector('#confirmModalMessage');
        const btnCancel = modal.querySelector('#confirmBtnCancel');
        const btnOk = modal.querySelector('#confirmBtnOk');

        iconEl.textContent = danger ? '!' : '?';
        iconEl.classList.toggle('is-danger', Boolean(danger));

        titleEl.textContent = title;
        msgEl.textContent = message;
        btnCancel.textContent = cancelText;
        btnOk.textContent = confirmText;

        btnOk.classList.toggle('btn-danger', Boolean(danger));
        btnOk.classList.toggle('btn-primary', !danger);

        modal.classList.add('open');
        modal.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
        btnOk.focus();

        return new Promise((resolve) => {
            activeResolve = resolve;
        });
    }

    return { open };
})();