window.PasarToast = (function () {
    const ICONS = {
        info: 'i',
        success: '✓',
        error: '!',
        warning: '!'
    };

    function getContainer() {
        let container = document.getElementById('pasarToastContainer');
        if (!container) {
            container = document.createElement('div');
            container.id = 'pasarToastContainer';
            container.className = 'toast-container';
            container.setAttribute('aria-live', 'polite');
            container.setAttribute('aria-atomic', 'true');
            document.body.appendChild(container);
        }
        return container;
    }

    function show(message, type = 'info', duration = 3500) {
        const container = getContainer();
        const toast = document.createElement('div');
        toast.className = `toast-item toast-${type}`;
        toast.setAttribute('role', 'status');

        const iconEl = document.createElement('span');
        iconEl.className = 'toast-icon';
        iconEl.textContent = ICONS[type] || ICONS.info;

        const msgEl = document.createElement('div');
        msgEl.className = 'toast-message';
        msgEl.textContent = String(message || '');

        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'toast-close';
        closeBtn.setAttribute('aria-label', 'Tutup notifikasi');
        closeBtn.innerHTML = '&times;';

        toast.appendChild(iconEl);
        toast.appendChild(msgEl);
        toast.appendChild(closeBtn);
        container.appendChild(toast);

        // Trigger animasi masuk
        requestAnimationFrame(() => {
            toast.classList.add('show');
        });

        let timer = null;
        function dismiss() {
            if (timer) clearTimeout(timer);
            toast.classList.remove('show');
            toast.classList.add('hide');
            setTimeout(() => toast.remove(), 240);
        }

        closeBtn.addEventListener('click', dismiss);
        if (duration > 0) {
            timer = setTimeout(dismiss, duration);
        }
    }

    return {
        show,
        info: (msg, dur) => show(msg, 'info', dur),
        success: (msg, dur) => show(msg, 'success', dur),
        error: (msg, dur) => show(msg, 'error', dur),
        warning: (msg, dur) => show(msg, 'warning', dur)
    };
})();