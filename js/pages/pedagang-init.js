document.addEventListener('DOMContentLoaded', async () => {
  const session = AuthFeature.requireRole('pedagang');
  if (!session) return;

  document.getElementById('btnLogout')?.addEventListener('click', AuthFeature.logout);

  // Toggle Mobile Drawer
  const btnMobileMenu = document.getElementById('btnMobileMenu');
  const mobileDrawer = document.getElementById('mobileDrawer');
  const drawerOverlay = document.getElementById('drawerOverlay');
  const btnCloseDrawer = document.getElementById('btnCloseDrawer');
  const btnLogoutMobile = document.getElementById('btnLogoutMobile');

  function openDrawer() {
    mobileDrawer?.classList.add('active');
    drawerOverlay?.classList.add('active');
    mobileDrawer?.setAttribute('aria-hidden', 'false');
    btnMobileMenu?.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
  }

  function closeDrawer() {
    mobileDrawer?.classList.remove('active');
    drawerOverlay?.classList.remove('active');
    mobileDrawer?.setAttribute('aria-hidden', 'true');
    btnMobileMenu?.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
  }

  btnMobileMenu?.addEventListener('click', openDrawer);
  btnCloseDrawer?.addEventListener('click', closeDrawer);
  drawerOverlay?.addEventListener('click', closeDrawer);
  btnLogoutMobile?.addEventListener('click', AuthFeature.logout);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeDrawer();
  });

  function renderBanner(lapak) {
    document.getElementById('infoNamaPedagang').textContent = lapak.nama_pedagang;
    document.getElementById('infoDetailLapak').textContent = `Lapak ${lapak.nomor_lapak} • ${lapak.jenis_jualan} • WA: ${lapak.no_hp}`;
    document.getElementById('infoStatusLapak').innerHTML = `
      <span class="badge ${lapak.hangus ? 'badge-hangus' : 'badge-aktif'}">
        ${lapak.hangus ? 'Status: HANGUS (3x Tidak Berangkat)' : 'Status Lapak: AKTIF'}
      </span>
      <div id="bannerStatusMember" style="margin-top:6px;"></div>
    `;
  }

  try {
    const lapakList = await PasarAPI.getLapak();
    const lapak = lapakList.find(l => Number(l.id) === Number(session.lapakId));
    if (!lapak) return AuthFeature.logout();

    renderBanner(lapak);

    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const target = document.getElementById(btn.dataset.target);
        if (!target) return;

        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        target.classList.add('active');
      });
    });

    PedagangProduk.init(lapak.id);
    if (window.PedagangKaos && typeof PedagangKaos.init === 'function') {
      PedagangKaos.init(lapak.id);
    }
    if (window.PedagangPendaftaran && typeof PedagangPendaftaran.init === 'function') {
      PedagangPendaftaran.init(lapak.id);
    }
    PedagangRekap.init(lapak.id);
    PedagangTestimoni.init(lapak.id);
    PedagangProfil.init(lapak, renderBanner);
  } catch (err) {
    if (window.PasarToast && typeof PasarToast.error === 'function') {
      PasarToast.error('Gagal memuat profil pedagang: ' + err.message);
    } else {
      alert('Gagal memuat profil pedagang: ' + err.message);
    }
  }
});