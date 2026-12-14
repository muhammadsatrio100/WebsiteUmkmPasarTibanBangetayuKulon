document.addEventListener('DOMContentLoaded', () => {
    const session = AuthFeature.requireRole('panitia');
    if (!session) return;

    document.getElementById('btnLogout').addEventListener('click', AuthFeature.logout);
    document.getElementById('infoNamaPanitia').textContent = session.nama;

    PanitiaAbsensi.init(session.panitiaId);
});