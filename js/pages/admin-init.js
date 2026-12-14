document.addEventListener('DOMContentLoaded', () => {
  const session = AuthFeature.requireRole('admin');
  if (!session) return;

  const btnLogout = document.getElementById('btnLogout');
  if (btnLogout) {
    btnLogout.addEventListener('click', AuthFeature.logout);
  }

  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const targetPanel = document.getElementById(btn.dataset.target);
      if (!targetPanel) return;

      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      targetPanel.classList.add('active');
    });
  });

  AdminLapak.init(() => AdminAbsensi.renderAll());
  AdminAbsensi.init(() => AdminLapak.renderTable());

  if (window.AdminPanitiaAbsensi && typeof AdminPanitiaAbsensi.init === 'function') {
    AdminPanitiaAbsensi.init();
  }

  if (window.AdminPanitia && typeof AdminPanitia.init === 'function') {
    AdminPanitia.init();
  }

  if (window.AdminKaos && typeof AdminKaos.init === 'function') {
    AdminKaos.init();
  }

  if (window.AdminPendaftaran && typeof AdminPendaftaran.init === 'function') {
    AdminPendaftaran.init();
  }

  if (window.AdminEvent && typeof AdminEvent.init === 'function') {
    AdminEvent.init();
  }

  if (window.AdminWaitingList && typeof AdminWaitingList.init === 'function') {
    AdminWaitingList.init();
  }

  if (window.AdminRamadhan && typeof AdminRamadhan.init === 'function') {
    AdminRamadhan.init();
  }
});