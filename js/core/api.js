window.PasarAPI = (function () {
    const BASE = 'api';
    const SESSION_KEY = 'ptbk_session';
    const PANITIA_BATAS_TEPAT_WAKTU = '06:15:00'; // <= 06:15:00 Tepat Waktu, > 06:15:00 Terlambat

    async function request(endpoint, options = {}) {
        const res = await fetch(`${BASE}/${endpoint}`, {
            cache: 'no-store',
            ...options
        });
        const text = await res.text();

        let data = {};
        if (text) {
            try {
                data = JSON.parse(text);
            } catch {
                throw new Error(res.ok ? 'Respons server tidak valid' : `Terjadi kesalahan server (${res.status})`);
            }
        }

        if (!res.ok) {
            throw new Error(data.error || `Terjadi kesalahan server (${res.status})`);
        }
        return data;
    }

    function getSession() {
        try {
            return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
        } catch {
            return null;
        }
    }

    function parseDetikWaktu(waktuStr) {
        const parts = String(waktuStr || '').trim().split(':').map(Number);
        if (parts.length < 2 || parts.some(Number.isNaN)) return null;
        return (parts[0] * 3600) + (parts[1] * 60) + (parts[2] || 0);
    }

    function hitungTerlambatPanitia(waktu, jenis = 'Pasar Minggu') {
        if (jenis !== 'Pasar Minggu') return 0;
        const detikAbsen = parseDetikWaktu(waktu);
        const detikBatas = parseDetikWaktu(PANITIA_BATAS_TEPAT_WAKTU);
        if (detikAbsen === null || detikBatas === null || detikAbsen <= detikBatas) {
            return 0;
        }
        const menit = Math.floor((detikAbsen - detikBatas) / 60);
        return menit === 0 ? 1 : menit;
    }

    function formatHargaProduk(itemOrMin, maxVal = null, fallbackHarga = 0) {
        let minRaw = itemOrMin;
        let maxRaw = maxVal;
        let baseHarga = fallbackHarga;

        if (itemOrMin && typeof itemOrMin === 'object') {
            minRaw = itemOrMin.harga_min;
            maxRaw = itemOrMin.harga_max;
            baseHarga = itemOrMin.harga ?? 0;
        }

        const hasMin = minRaw !== null && minRaw !== undefined && String(minRaw).trim() !== '' && !Number.isNaN(Number(minRaw));
        const hasMax = maxRaw !== null && maxRaw !== undefined && String(maxRaw).trim() !== '' && !Number.isNaN(Number(maxRaw));

        const minNum = hasMin ? Number(minRaw) : null;
        const maxNum = hasMax ? Number(maxRaw) : null;

        if (minNum !== null && maxNum !== null) {
            const low = Math.min(minNum, maxNum);
            const high = Math.max(minNum, maxNum);
            if (low === high) return 'Rp ' + low.toLocaleString('id-ID');
            return `Rp ${low.toLocaleString('id-ID')} – Rp ${high.toLocaleString('id-ID')}`;
        }
        if (minNum !== null) {
            return `Mulai Rp ${minNum.toLocaleString('id-ID')}`;
        }
        if (maxNum !== null) {
            return `s.d. Rp ${maxNum.toLocaleString('id-ID')}`;
        }
        return 'Rp ' + Number(baseHarga || 0).toLocaleString('id-ID');
    }

    return {
        PANITIA_BATAS_TEPAT_WAKTU,
        hitungTerlambatPanitia,

        getSession,
        saveSession: (s) => localStorage.setItem(SESSION_KEY, JSON.stringify(s)),
        clearSession: () => localStorage.removeItem(SESSION_KEY),

        login: (role, identifier, password) =>
            request('auth.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ role, identifier, password })
            }),

        getLapak: () => request('lapak.php'),
        createLapak: (payload) =>
            request('lapak.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }),
        updateLapak: (payload) =>
            request('lapak.php', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }),
        deleteLapak: (id) => request(`lapak.php?id=${encodeURIComponent(id)}`, { method: 'DELETE' }),

        // Izin Libur Pelapak
        getLapakLiburInfo: () => request('lapak_libur.php?type=info'),
        getLapakLibur: (params = {}) => {
            const clean = Object.fromEntries(
                Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
            );
            const qs = new URLSearchParams(clean).toString();
            return request(`lapak_libur.php${qs ? '?' + qs : ''}`);
        },
        createLapakLibur: (payload) =>
            request('lapak_libur.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }),
        deleteLapakLibur: (id) =>
            request(`lapak_libur.php?id=${encodeURIComponent(id)}`, { method: 'DELETE' }),

        // Alokasi Pengganti Lapak Libur (Panitia & Admin)
        getLapakAlokasi: (params = {}) => {
            const clean = Object.fromEntries(
                Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
            );
            const qs = new URLSearchParams(clean).toString();
            return request(`lapak_alokasi.php${qs ? '?' + qs : ''}`);
        },
        saveLapakAlokasi: (payload) =>
            request('lapak_alokasi.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }),
        updateStatusLapakAlokasi: (payload) =>
            request('lapak_alokasi.php', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }),
        deleteLapakAlokasi: (id) =>
            request(`lapak_alokasi.php?id=${encodeURIComponent(id)}`, { method: 'DELETE' }),

        // Absensi Pedagang (Jualan & Jumpa Pelapak) + Tarif + Lunas & Cicilan
        getAbsensiConfig: () => request('absensi.php?type=config'),
        saveAbsensiConfig: (payload) =>
            request('absensi.php?action=config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }),
        getAbsensi: (params = {}) => {
            const qs = new URLSearchParams(params).toString();
            return request(`absensi.php${qs ? '?' + qs : ''}`);
        },
        saveAbsensiHarian: (tanggal, jenis, items) =>
            request('absensi.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ tanggal, jenis, items })
            }),
        updateAbsensi: (payload) =>
            request('absensi.php', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }),
        deleteAbsensi: (id) => request(`absensi.php?id=${encodeURIComponent(id)}`, { method: 'DELETE' }),
        pruneAbsensiPelapak: () =>
            request('absensi.php?action=prune', { method: 'DELETE' }),
        bulkDeleteAbsensiPelapak: (payload) =>
            request('absensi.php?action=bulk_delete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }),
        toggleAbsensiLunas: (id, is_lunas) =>
            request('absensi.php?action=toggle_lunas', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id, is_lunas })
            }),
        getCicilan: (lapakId = '') =>
            request(`absensi.php?type=cicilan${lapakId !== '' && lapakId !== null ? '&lapak_id=' + encodeURIComponent(lapakId) : ''}`),
        createCicilan: (payload) =>
            request('absensi.php?action=cicilan', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }),
        deleteCicilan: (id) =>
            request(`absensi.php?type=cicilan&id=${encodeURIComponent(id)}`, { method: 'DELETE' }),

        // Produk Dagangan (mendukung harga_min, harga_max, varian_lain via FormData)
        getProduk: (lapakId = '') =>
            request(`produk.php${lapakId !== '' && lapakId !== null ? '?lapak_id=' + encodeURIComponent(lapakId) : ''}`),
        uploadProduk: (formData) => request('produk.php', { method: 'POST', body: formData }),
        updateProduk: (formData) => request('produk.php?action=update', { method: 'POST', body: formData }),
        deleteProduk: (id) => request(`produk.php?id=${encodeURIComponent(id)}`, { method: 'DELETE' }),

        // Panitia Pengelola & Absensi Panitia
        getPanitia: () => request('panitia.php'),
        createPanitia: (formData) => request('panitia.php', { method: 'POST', body: formData }),
        updatePanitia: (formData) => request('panitia.php?action=update', { method: 'POST', body: formData }),
        deletePanitia: (id) => request(`panitia.php?id=${encodeURIComponent(id)}`, { method: 'DELETE' }),
        resetPasswordPanitia: (id, password) =>
            request('panitia.php?action=reset_password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id, password })
            }),
        getAbsensiPanitia: (panitiaId) => request(`panitia_absensi.php?panitia_id=${encodeURIComponent(panitiaId)}`),
        getAllAbsensiPanitia: (params = {}) => {
            const cleanParams = Object.fromEntries(
                Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined && v !== 'ALL')
            );
            const qs = new URLSearchParams(cleanParams).toString();
            return request(`panitia_absensi.php${qs ? '?' + qs : ''}`);
        },
        submitAbsensiPanitia: (payload) =>
            request('panitia_absensi.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }),
        updateAbsensiPanitia: (payload) =>
            request('panitia_absensi.php', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }),
        deleteAbsensiPanitia: (id) =>
            request(`panitia_absensi.php?id=${encodeURIComponent(id)}`, { method: 'DELETE' }),
        pruneAbsensiPanitia: () =>
            request('panitia_absensi.php?action=prune', { method: 'DELETE' }),

        // Testimoni Pedagang
        getTestimoni: (lapakId = '') =>
            request(`testimoni.php${lapakId !== '' && lapakId !== null ? '?lapak_id=' + encodeURIComponent(lapakId) : ''}`),
        createTestimoni: (payload) =>
            request('testimoni.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }),
        deleteTestimoni: (id) => request(`testimoni.php?id=${encodeURIComponent(id)}`, { method: 'DELETE' }),

        // Pemesanan Kaos Pelapak + Cicilan + Verifikasi Lunas
        getKaosConfig: () => request('kaos.php?type=config'),
        saveKaosConfig: (formData) => request('kaos.php?action=config', { method: 'POST', body: formData }),
        getKaosPesanan: (lapakId = '') =>
            request(`kaos.php${lapakId !== '' && lapakId !== null ? '?lapak_id=' + encodeURIComponent(lapakId) : ''}`),
        createKaosPesanan: (formData) => request('kaos.php', { method: 'POST', body: formData }),
        uploadBuktiKaos: (formData) => request('kaos.php?action=upload_bukti', { method: 'POST', body: formData }),
        updateKaosStatus: (id, status) =>
            request('kaos.php', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id, status })
            }),
        deleteKaosPesanan: (id) => request(`kaos.php?id=${encodeURIComponent(id)}`, { method: 'DELETE' }),
        getKaosCicilan: (params = {}) => {
            const qs = new URLSearchParams({ type: 'cicilan', ...params }).toString();
            return request(`kaos.php?${qs}`);
        },
        createKaosCicilan: (payload) =>
            request('kaos.php?action=cicilan', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }),
        deleteKaosCicilan: (id) =>
            request(`kaos.php?type=cicilan&id=${encodeURIComponent(id)}`, { method: 'DELETE' }),
        verifikasiLunasKaos: (pesanan_id) =>
            request('kaos.php?action=verifikasi_lunas', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ pesanan_id })
            }),

        // Pendaftaran & Status Member Pelapak
        getPendaftaranConfig: () => request('pendaftaran.php?type=config'),
        savePendaftaranConfig: (payload) =>
            request('pendaftaran.php?action=config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }),
        getPendaftaranStatus: (lapakId = '') =>
            request(`pendaftaran.php${lapakId !== '' && lapakId !== null ? '?lapak_id=' + encodeURIComponent(lapakId) : ''}`),
        getPendaftaranRiwayat: (lapakId = '') =>
            request(`pendaftaran.php?type=riwayat${lapakId !== '' && lapakId !== null ? '&lapak_id=' + encodeURIComponent(lapakId) : ''}`),
        uploadBuktiPendaftaran: (formData) =>
            request('pendaftaran.php?action=upload_bukti', { method: 'POST', body: formData }),
        bayarPendaftaranTunai: (payload) =>
            request('pendaftaran.php?action=bayar_tunai', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }),
        verifikasiPendaftaran: (id, status, keterangan = null) =>
            request('pendaftaran.php', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(keterangan !== null ? { id, status, keterangan } : { id, status })
            }),
        deletePendaftaran: (id) =>
            request(`pendaftaran.php?id=${encodeURIComponent(id)}`, { method: 'DELETE' }),

        // Event Pasar Tiban & Rating Pengunjung
        getEvents: () => request('event.php'),
        createEvent: (formData) => request('event.php', { method: 'POST', body: formData }),
        updateEvent: (formData) => request('event.php?action=update', { method: 'POST', body: formData }),
        deleteEvent: (id) => request(`event.php?id=${encodeURIComponent(id)}`, { method: 'DELETE' }),
        pruneEvents: () => request('event.php?action=prune', { method: 'DELETE' }),
        getEventRatings: (eventId) =>
            request(`event.php?type=ratings&event_id=${encodeURIComponent(eventId)}`),
        submitEventRating: (payload) =>
            request('event.php?action=rating', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }),

        // Waiting List Calon Pelapak
        getWaitingList: () => request('waiting_list.php'),
        joinWaitingList: (payload) =>
            request('waiting_list.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }),
        deleteWaitingList: (id) => request(`waiting_list.php?id=${encodeURIComponent(id)}`, { method: 'DELETE' }),

        // Pendaftaran & Absensi Lapak Ramadhan
        getRamadhanConfig: () => request('ramadhan.php?type=config'),
        saveRamadhanConfig: (payload) =>
            request('ramadhan.php?action=config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }),
        getRamadhanPendaftar: () => request('ramadhan.php'),
        daftarRamadhan: (payload) =>
            request('ramadhan.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }),
        validasiRamadhan: (payload) =>
            request('ramadhan.php?action=validasi', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            }),
        deleteRamadhanPendaftar: (id) =>
            request(`ramadhan.php?id=${encodeURIComponent(id)}`, { method: 'DELETE' }),
        getRamadhanAbsensi: (params = {}) => {
            const qs = new URLSearchParams({ type: 'absensi', ...params }).toString();
            return request(`ramadhan.php?${qs}`);
        },
        saveRamadhanAbsensi: (tanggal, items) =>
            request('ramadhan.php?action=absensi', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ tanggal, items })
            }),

        formatHargaProduk,
        formatRupiah: (num) => 'Rp ' + Number(num || 0).toLocaleString('id-ID')
    };
})();