window.AdminAbsensi = (function () {
  let onAbsensiSaved = () => { };
  let lastRiwayatData = [];
  let allAbsensiData = [];
  let allCicilanData = [];
  let lapakCache = [];
  let nextSundayDefault = '';

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getTodayLocalStr() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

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

  function getIzinLiburUrl() {
    return new URL('izin-libur.html', window.location.href).href;
  }

  function renderPanelLibur(tanggal, liburHariIni = []) {
    const infoEl = document.getElementById('infoLiburTanggalAdmin');
    const tbody = document.getElementById('tbodyLapakLiburAdmin');
    const btnJump = document.getElementById('btnJumpMingguLibur');

    if (infoEl) {
      infoEl.textContent = `Pelapak Izin Libur (${tanggal || '-'}): ${liburHariIni.length} lapak`;
    }

    if (btnJump) {
      if (nextSundayDefault && tanggal !== nextSundayDefault) {
        btnJump.classList.remove('hidden');
        btnJump.textContent = `Lihat Minggu Terdekat (${nextSundayDefault})`;
      } else {
        btnJump.classList.add('hidden');
      }
    }

    if (!tbody) return;

    tbody.innerHTML = liburHariIni.length ? liburHariIni.map(lb => `
      <tr>
        <td><strong>${escapeHtml(lb.nomor_lapak)}</strong></td>
        <td>${escapeHtml(lb.nama_pedagang)}</td>
        <td>${escapeHtml(lb.alasan || '-')}</td>
        <td><span class="badge badge-izin">&#128274; Terkunci Izin</span></td>
        <td>
          <button type="button" class="btn btn-danger btn-sm" onclick="AdminAbsensi.batalLibur(${lb.id})">
            Batal / Buka Kunci
          </button>
        </td>
      </tr>
    `).join('') : '<tr><td colspan="5" style="text-align:center;color:#64748b;">Tidak ada pelapak yang mengajukan izin libur pada tanggal ini.</td></tr>';
  }

  async function batalLibur(id) {
    const yakin = await askConfirm({
      title: 'Batalkan Izin Libur?',
      message: 'Status Libur di web pengunjung akan dihapus dan kunci Izin pada absensi harian akan dibuka kembali.',
      confirmText: 'Ya, Buka Kunci',
      cancelText: 'Batal',
      danger: true
    });
    if (!yakin) return;

    try {
      await PasarAPI.deleteLapakLibur(id);
      notify('success', 'Izin libur dibatalkan dan kunci absensi dibuka.');
      await renderAll();
      onAbsensiSaved();
    } catch (err) {
      notify('error', 'Gagal membatalkan izin libur: ' + err.message);
    }
  }

  async function loadConfig() {
    try {
      const cfg = await PasarAPI.getAbsensiConfig();
      const inputRetribusi = document.getElementById('inputRetribusiJualan');
      const inputDenda = document.getElementById('inputDendaJumpa');
      if (inputRetribusi) inputRetribusi.value = cfg.retribusi_jualan ?? 10000;
      if (inputDenda) inputDenda.value = cfg.denda_jumpa ?? 10000;
    } catch (err) {
      notify('error', 'Gagal memuat pengaturan tarif absensi: ' + err.message);
    }
  }

  async function simpanConfig(e) {
    e.preventDefault();
    const retribusi = Number(document.getElementById('inputRetribusiJualan')?.value ?? 10000);
    const denda = Number(document.getElementById('inputDendaJumpa')?.value ?? 10000);

    const btn = e.target.querySelector('button[type="submit"]');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Menyimpan...';
    }

    try {
      await PasarAPI.saveAbsensiConfig({
        retribusi_jualan: Math.max(0, retribusi),
        denda_jumpa: Math.max(0, denda)
      });
      notify('success', 'Tarif retribusi & denda berhasil disimpan!');
      await renderRiwayat();
    } catch (err) {
      notify('error', 'Gagal menyimpan tarif: ' + err.message);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Simpan Tarif';
      }
    }
  }

  async function renderFormHarian() {
    const tanggal = document.getElementById('tanggalAbsensi')?.value || '';
    const jenis = document.getElementById('jenisAbsensi')?.value || 'Jualan';
    const tbody = document.getElementById('tbodyAbsensiHarian');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#64748b">Memuat daftar lapak...</td></tr>';

    try {
      const [lapakList, absensiHariIni, liburHariIni] = await Promise.all([
        PasarAPI.getLapak(),
        PasarAPI.getAbsensi({ tanggal, jenis }),
        tanggal && PasarAPI.getLapakLibur
          ? PasarAPI.getLapakLibur({ tanggal }).catch(() => [])
          : Promise.resolve([])
      ]);

      lapakCache = Array.isArray(lapakList) ? lapakList : [];
      const absensiList = Array.isArray(absensiHariIni) ? absensiHariIni : [];
      const liburList = Array.isArray(liburHariIni) ? liburHariIni : [];
      const liburMap = new Map(liburList.map(lb => [Number(lb.lapak_id), lb]));

      renderPanelLibur(tanggal, liburList);

      tbody.innerHTML = lapakCache.length ? lapakCache.map(l => {
        const existing = absensiList.find(a => Number(a.lapak_id) === Number(l.id));
        const liburItem = jenis === 'Jualan' ? liburMap.get(Number(l.id)) : null;
        const isLockedIzin = Boolean(liburItem);
        const savedStatus = isLockedIzin ? 'Izin' : (existing ? existing.status : '');
        const val = savedStatus || 'Berangkat';

        return `
          <tr style="${isLockedIzin ? 'background:#fff7ed;' : ''}">
            <td><strong>${escapeHtml(l.nomor_lapak)}</strong></td>
            <td>
              ${escapeHtml(l.nama_pedagang)}
              ${isLockedIzin
            ? `<div style="font-size:0.76rem;color:#c2410c;font-weight:700;margin-top:2px;">&#128274; Izin Libur Mandiri${liburItem.alasan ? ' (' + escapeHtml(liburItem.alasan) + ')' : ''}</div>`
            : ''}
            </td>
            <td>${escapeHtml(l.jenis_jualan)}</td>
            <td>
              <select class="status-select"
                data-lapak-id="${l.id}"
                data-saved-status="${savedStatus}"
                data-locked-izin="${isLockedIzin ? '1' : '0'}"
                ${isLockedIzin ? 'disabled title="Terkunci Izin Libur dari pelapak"' : ''}>
                <option value="Berangkat" ${val === 'Berangkat' ? 'selected' : ''}>Berangkat</option>
                <option value="Izin" ${val === 'Izin' ? 'selected' : ''}>Izin${isLockedIzin ? ' (Terkunci)' : ''}</option>
                <option value="Kosong" ${val === 'Kosong' ? 'selected' : ''}>Kosong</option>
              </select>
            </td>
          </tr>
        `;
      }).join('') : '<tr><td colspan="4" style="text-align:center;color:#64748b">Belum ada data lapak terdaftar.</td></tr>';
    } catch (err) {
      tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#e11d48">Gagal memuat form absensi.</td></tr>';
      notify('error', 'Gagal memuat form absensi: ' + err.message);
    }
  }

  async function absenBerangkatSemua() {
    const selects = document.querySelectorAll('#tbodyAbsensiHarian .status-select');
    if (!selects.length) {
      return notify('warning', 'Tidak ada data lapak untuk diabsen.');
    }

    let jumlahIzin = 0;
    selects.forEach(sel => {
      if (sel.dataset.lockedIzin === '1' || sel.dataset.savedStatus === 'Izin' || sel.value === 'Izin') {
        sel.value = 'Izin';
        jumlahIzin++;
      } else {
        sel.value = 'Berangkat';
      }
    });

    await simpanAbsensiHarian(
      jumlahIzin > 0
        ? `Semua lapak diabsen Berangkat (${jumlahIzin} lapak tetap terkunci Izin).`
        : 'Semua lapak berhasil diabsen Berangkat!'
    );
  }

  async function simpanAbsensiHarian(customSuccessMsg = '') {
    const tanggal = document.getElementById('tanggalAbsensi')?.value || '';
    const jenis = document.getElementById('jenisAbsensi')?.value || 'Jualan';
    if (!tanggal) return notify('warning', 'Pilih tanggal terlebih dahulu.');

    const selects = document.querySelectorAll('#tbodyAbsensiHarian .status-select');
    const items = Array.from(selects).map(sel => ({
      lapak_id: Number(sel.dataset.lapakId),
      status: sel.dataset.lockedIzin === '1' ? 'Izin' : sel.value
    }));

    if (!items.length) {
      return notify('warning', 'Tidak ada data lapak untuk disimpan.');
    }

    const btnSimpan = document.getElementById('btnSimpanAbsensi');
    const btnBerangkatSemua = document.getElementById('btnBerangkatSemua');
    if (btnSimpan) {
      btnSimpan.disabled = true;
      btnSimpan.textContent = 'Menyimpan...';
    }
    if (btnBerangkatSemua) {
      btnBerangkatSemua.disabled = true;
    }

    try {
      await PasarAPI.saveAbsensiHarian(tanggal, jenis, items);
      notify('success', customSuccessMsg || `Absensi ${jenis} tanggal ${tanggal} berhasil disimpan!`);
      await renderAll();
      onAbsensiSaved();
    } catch (err) {
      notify('error', 'Gagal menyimpan absensi: ' + err.message);
    } finally {
      if (btnSimpan) {
        btnSimpan.disabled = false;
        btnSimpan.textContent = 'Simpan Absensi';
      }
      if (btnBerangkatSemua) {
        btnBerangkatSemua.disabled = false;
      }
    }
  }

  async function hapusRiwayatLama() {
    const yakin = await askConfirm({
      title: 'Hapus Riwayat Kehadiran Pelapak?',
      message: 'Semua data absensi pelapak yang lebih lama dari 1 tahun yang lalu akan dihapus permanen. Lanjutkan?',
      confirmText: 'Ya, Hapus Permanen',
      cancelText: 'Batal',
      danger: true
    });
    if (!yakin) return;

    const btn = document.getElementById('btnPruneAbsensiPelapak');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Menghapus...';
    }

    try {
      const res = await PasarAPI.pruneAbsensiPelapak();
      notify(res.deleted > 0 ? 'success' : 'info', res.message || 'Proses selesai.');
      await renderAll();
      onAbsensiSaved();
    } catch (err) {
      notify('error', 'Gagal menghapus riwayat lama: ' + err.message);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Hapus Data > 1 Tahun';
      }
    }
  }

  function updatePedagangCicilanOptions() {
    const select = document.getElementById('cicilanLapakId');
    if (!select) return;

    const prevValue = select.value;

    const mapPedagang = new Map();
    lapakCache.forEach(l => {
      mapPedagang.set(Number(l.id), {
        id: Number(l.id),
        nomor_lapak: l.nomor_lapak,
        nama_pedagang: l.nama_pedagang,
        brutoBelumLunas: 0,
        totalCicilan: 0
      });
    });

    allAbsensiData.forEach(a => {
      const lid = Number(a.lapak_id);
      if (!mapPedagang.has(lid)) {
        mapPedagang.set(lid, {
          id: lid,
          nomor_lapak: a.nomor_lapak || '-',
          nama_pedagang: a.nama_pedagang || 'Pedagang',
          brutoBelumLunas: 0,
          totalCicilan: 0
        });
      }
      const isAutoLunas = a.status === 'Berangkat' || a.status === 'Izin';
      const lunas = isAutoLunas || Number(a.is_lunas) === 1;
      if (!lunas) {
        mapPedagang.get(lid).brutoBelumLunas += Number(a.tagihan || 0);
      }
    });

    allCicilanData.forEach(c => {
      const lid = Number(c.lapak_id);
      if (mapPedagang.has(lid)) {
        mapPedagang.get(lid).totalCicilan += Number(c.nominal || 0);
      }
    });

    const list = Array.from(mapPedagang.values()).sort((a, b) =>
      String(a.nomor_lapak).localeCompare(String(b.nomor_lapak), 'id')
    );

    if (!list.length) {
      select.innerHTML = '<option value="">Belum ada data pedagang</option>';
      return;
    }

    select.innerHTML = list.map(p => {
      const sisa = Math.max(0, p.brutoBelumLunas - p.totalCicilan);
      const labelSisa = sisa > 0 ? `Sisa: ${PasarAPI.formatRupiah(sisa)}` : 'Tidak ada sisa tagihan';
      return `<option value="${p.id}">${escapeHtml(p.nomor_lapak)} - ${escapeHtml(p.nama_pedagang)} (${labelSisa})</option>`;
    }).join('');

    if (prevValue && list.some(p => String(p.id) === String(prevValue))) {
      select.value = prevValue;
    }
  }

  function renderRiwayatCicilan() {
    const tbody = document.getElementById('tbodyRiwayatCicilan');
    if (!tbody) return;

    tbody.innerHTML = allCicilanData.length
      ? allCicilanData.map(c => `
        <tr>
          <td>${escapeHtml(c.tanggal)}</td>
          <td><strong>${escapeHtml(c.nomor_lapak || '-')}</strong></td>
          <td>${escapeHtml(c.nama_pedagang || '-')}</td>
          <td><strong style="color:#16a34a;">${PasarAPI.formatRupiah(c.nominal || 0)}</strong></td>
          <td>${escapeHtml(c.keterangan || '-')}</td>
          <td>
            <button type="button" class="btn btn-danger btn-sm" onclick="AdminAbsensi.hapusCicilan(${c.id})">Hapus</button>
          </td>
        </tr>
      `).join('')
      : '<tr><td colspan="6" style="text-align:center;color:#64748b">Belum ada riwayat pembayaran cicilan.</td></tr>';
  }

  async function renderRiwayat() {
    const jenis = document.getElementById('filterJenisAbsensi')?.value || 'ALL';
    const status = document.getElementById('filterStatus')?.value || 'ALL';
    const tanggal = document.getElementById('filterTanggal')?.value || '';
    const tbody = document.getElementById('tbodyRiwayatAbsensi');
    if (!tbody) return;

    const params = {};
    if (jenis && jenis !== 'ALL') params.jenis = jenis;
    if (status && status !== 'ALL') params.status = status;
    if (tanggal) params.tanggal = tanggal;

    try {
      const [data, semuaAbsensi, cicilanList] = await Promise.all([
        PasarAPI.getAbsensi(params),
        Object.keys(params).length ? PasarAPI.getAbsensi() : Promise.resolve(null),
        PasarAPI.getCicilan().catch(() => [])
      ]);

      lastRiwayatData = Array.isArray(data) ? data : [];
      allAbsensiData = Array.isArray(semuaAbsensi) ? semuaAbsensi : lastRiwayatData;
      allCicilanData = Array.isArray(cicilanList) ? cicilanList : [];

      updatePedagangCicilanOptions();
      renderRiwayatCicilan();

      tbody.innerHTML = lastRiwayatData.length ? lastRiwayatData.map(a => {
        const tagihan = Number(a.tagihan || 0);
        const jenisLabel = a.jenis || 'Jualan';
        const isAutoLunas = a.status === 'Berangkat' || a.status === 'Izin';
        const checked = isAutoLunas || Number(a.is_lunas) === 1;

        return `
          <tr>
            <td>${escapeHtml(a.tanggal)}</td>
            <td><strong>${escapeHtml(jenisLabel)}</strong></td>
            <td><strong>${escapeHtml(a.nomor_lapak)}</strong></td>
            <td>${escapeHtml(a.nama_pedagang)}</td>
            <td>${escapeHtml(a.jenis_jualan)}</td>
            <td><span class="badge badge-${a.status.toLowerCase()}">${escapeHtml(a.status)}</span></td>
            <td>${tagihan > 0
            ? `<strong style="color:#be123c;">${PasarAPI.formatRupiah(tagihan)}</strong>`
            : '<span style="color:#16a34a;">Rp 0</span>'}</td>
            <td style="text-align:center;">
              <label style="display:inline-flex;align-items:center;gap:6px;cursor:${isAutoLunas ? 'default' : 'pointer'};">
                <input type="checkbox"
                  ${checked ? 'checked' : ''}
                  ${isAutoLunas ? 'disabled title="Status Berangkat/Izin otomatis lunas"' : `onchange="AdminAbsensi.toggleLunas(${a.id}, this.checked)"`}>
                <small style="color:${checked ? '#16a34a' : '#be123c'};font-weight:600;">
                  ${checked ? 'Lunas' : 'Belum'}
                </small>
              </label>
            </td>
            <td>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="btn btn-outline btn-sm" onclick="AdminAbsensi.openEdit(${a.id})">Edit</button>
                <button type="button" class="btn btn-danger btn-sm" onclick="AdminAbsensi.hapus(${a.id})">Hapus</button>
              </div>
            </td>
          </tr>
        `;
      }).join('') : '<tr><td colspan="9" style="text-align:center;color:#64748b">Tidak ada data absensi.</td></tr>';
    } catch (err) {
      notify('error', 'Gagal memuat riwayat absensi: ' + err.message);
    }
  }

  async function toggleLunas(id, isLunas) {
    try {
      await PasarAPI.toggleAbsensiLunas(id, isLunas ? 1 : 0);
      notify('success', isLunas ? 'Tagihan ditandai Lunas.' : 'Status tagihan diubah ke Belum Lunas.');
      await renderRiwayat();
      onAbsensiSaved();
    } catch (err) {
      notify('error', 'Gagal memperbarui status lunas: ' + err.message);
      await renderRiwayat();
    }
  }

  async function simpanCicilan(e) {
    e.preventDefault();
    const lapakId = Number(document.getElementById('cicilanLapakId')?.value || 0);
    const tanggal = document.getElementById('cicilanTanggal')?.value || '';
    const nominal = Number(document.getElementById('cicilanNominal')?.value || 0);
    const keterangan = document.getElementById('cicilanKeterangan')?.value?.trim() || '';

    if (!lapakId || !tanggal || nominal <= 0) {
      return notify('warning', 'Lengkapi pedagang, tanggal, dan nominal cicilan terlebih dahulu.');
    }

    const btn = e.target.querySelector('button[type="submit"]');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Menyimpan...';
    }

    try {
      await PasarAPI.createCicilan({ lapak_id: lapakId, tanggal, nominal, keterangan });
      notify('success', 'Pembayaran cicilan berhasil dicatat!');
      const nomInput = document.getElementById('cicilanNominal');
      const ketInput = document.getElementById('cicilanKeterangan');
      if (nomInput) nomInput.value = '';
      if (ketInput) ketInput.value = '';
      await renderRiwayat();
      onAbsensiSaved();
    } catch (err) {
      notify('error', 'Gagal mencatat cicilan: ' + err.message);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Catat Cicilan';
      }
    }
  }

  async function hapusCicilan(id) {
    const yakin = await askConfirm({
      title: 'Hapus Riwayat Cicilan?',
      message: 'Yakin ingin menghapus data pembayaran cicilan ini?',
      confirmText: 'Ya, Hapus',
      cancelText: 'Batal',
      danger: true
    });
    if (!yakin) return;

    try {
      await PasarAPI.deleteCicilan(id);
      notify('success', 'Riwayat cicilan berhasil dihapus.');
      await renderRiwayat();
      onAbsensiSaved();
    } catch (err) {
      notify('error', 'Gagal menghapus cicilan: ' + err.message);
    }
  }

  function openEdit(id) {
    const item = lastRiwayatData.find(a => Number(a.id) === Number(id));
    if (!item) return;

    document.getElementById('editAbsensiId').value = item.id;
    document.getElementById('editAbsensiPedagang').value = `${item.nomor_lapak} - ${item.nama_pedagang}`;
    document.getElementById('editAbsensiTanggal').value = item.tanggal;
    document.getElementById('editAbsensiJenis').value = item.jenis || 'Jualan';
    document.getElementById('editAbsensiStatus').value = item.status;

    document.getElementById('modalEditAbsensi')?.classList.remove('hidden');
  }

  function closeEdit() {
    document.getElementById('modalEditAbsensi')?.classList.add('hidden');
  }

  async function simpanEdit(e) {
    e.preventDefault();
    const id = Number(document.getElementById('editAbsensiId').value);
    const tanggal = document.getElementById('editAbsensiTanggal').value;
    const jenis = document.getElementById('editAbsensiJenis').value;
    const status = document.getElementById('editAbsensiStatus').value;

    const btn = e.target.querySelector('button[type="submit"]');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Menyimpan...';
    }

    try {
      await PasarAPI.updateAbsensi({ id, tanggal, jenis, status });
      notify('success', 'Riwayat absensi berhasil diperbarui!');
      closeEdit();
      await renderAll();
      onAbsensiSaved();
    } catch (err) {
      notify('error', 'Gagal mengubah absensi: ' + err.message);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Simpan Perubahan';
      }
    }
  }

  async function hapus(id) {
    const item = lastRiwayatData.find(a => Number(a.id) === Number(id));
    const info = item ? `${item.nama_pedagang} (${item.tanggal} - ${item.jenis || 'Jualan'})` : 'data ini';

    const yakin = await askConfirm({
      title: 'Hapus Riwayat Absensi?',
      message: `Yakin ingin menghapus absensi ${info}?`,
      confirmText: 'Ya, Hapus',
      cancelText: 'Batal',
      danger: true
    });
    if (!yakin) return;

    try {
      await PasarAPI.deleteAbsensi(id);
      notify('success', 'Riwayat absensi berhasil dihapus.');
      await renderAll();
      onAbsensiSaved();
    } catch (err) {
      notify('error', 'Gagal menghapus absensi: ' + err.message);
    }
  }

  function cetakPDF() {
    if (!lastRiwayatData.length) {
      return notify('warning', 'Tidak ada data absensi untuk dicetak.');
    }

    const jenis = document.getElementById('filterJenisAbsensi')?.value || 'ALL';
    const status = document.getElementById('filterStatus')?.value || 'ALL';
    const tanggal = document.getElementById('filterTanggal')?.value || '';

    const totalTagihan = lastRiwayatData.reduce((sum, a) => sum + Number(a.tagihan || 0), 0);
    const tglCetak = new Date().toLocaleDateString('id-ID', {
      day: '2-digit', month: 'long', year: 'numeric'
    });

    const rowsHtml = lastRiwayatData.map((a, idx) => {
      const isAutoLunas = a.status === 'Berangkat' || a.status === 'Izin';
      const lunasText = (isAutoLunas || Number(a.is_lunas) === 1) ? 'Lunas' : 'Belum Lunas';
      return `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td>${escapeHtml(a.tanggal)}</td>
          <td>${escapeHtml(a.jenis || 'Jualan')}</td>
          <td><strong>${escapeHtml(a.nomor_lapak)}</strong></td>
          <td>${escapeHtml(a.nama_pedagang)}</td>
          <td>${escapeHtml(a.jenis_jualan)}</td>
          <td style="text-align:center;">${escapeHtml(a.status)}</td>
          <td style="text-align:center;">${lunasText}</td>
          <td style="text-align:right;">${PasarAPI.formatRupiah(a.tagihan || 0)}</td>
        </tr>
      `;
    }).join('');

    const win = window.open('', '_blank', 'width=960,height=700');
    if (!win) {
      return notify('warning', 'Izinkan pop-up browser untuk mencetak PDF.');
    }

    win.document.write(`
      <!DOCTYPE html>
      <html lang="id">
      <head>
        <meta charset="UTF-8">
        <title>Laporan Riwayat Absensi - Pasar Tiban Bangetayu Kulon</title>
        <style>
          body { font-family: Arial, sans-serif; color: #1e293b; padding: 24px; font-size: 12px; }
          h2 { margin: 0 0 4px; font-size: 18px; }
          .meta { color: #475569; margin-bottom: 16px; font-size: 12px; }
          table { width: 100%; border-collapse: collapse; margin-top: 10px; }
          th, td { border: 1px solid #cbd5e1; padding: 7px 8px; }
          th { background: #f1f5f9; text-align: left; }
          tfoot td { font-weight: bold; background: #f8fafc; }
          @media print {
            body { padding: 0; }
            @page { size: A4 landscape; margin: 12mm; }
          }
        </style>
      </head>
      <body>
        <h2>Laporan Riwayat Absensi Pedagang</h2>
        <div class="meta">
          <strong>Pasar Tiban Bangetayu Kulon</strong> &bull; Dicetak: ${tglCetak}<br>
          Filter: Jenis = ${jenis === 'ALL' ? 'Semua' : jenis} | Status = ${status === 'ALL' ? 'Semua' : status} | Tanggal = ${tanggal || 'Semua'}
        </div>
        <table>
          <thead>
            <tr>
              <th style="width:36px;text-align:center;">No</th>
              <th>Tanggal</th>
              <th>Jenis</th>
              <th>No. Lapak</th>
              <th>Nama Pedagang</th>
              <th>Jenis Jualan</th>
              <th style="text-align:center;">Status</th>
              <th style="text-align:center;">Lunas</th>
              <th style="text-align:right;">Tagihan</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
          <tfoot>
            <tr>
              <td colspan="8" style="text-align:right;">Total Tagihan (${lastRiwayatData.length} catatan)</td>
              <td style="text-align:right;">${PasarAPI.formatRupiah(totalTagihan)}</td>
            </tr>
          </tfoot>
        </table>
        <script>
          window.onload = function () { window.print(); };
        <\/script>
      </body>
      </html>
    `);
    win.document.close();
  }

  async function renderLapakHangus() {
    const tbody = document.getElementById('tbodyLapakHangus');
    if (!tbody) return;

    try {
      const lapakList = await PasarAPI.getLapak();
      const hangusList = lapakList.filter(l => l.hangus);

      tbody.innerHTML = hangusList.length ? hangusList.map(l => `
        <tr>
          <td><strong>${escapeHtml(l.nomor_lapak)}</strong></td>
          <td>${escapeHtml(l.nama_pedagang)}</td>
          <td>${escapeHtml(l.jenis_jualan)}</td>
          <td>${escapeHtml(l.no_hp)}</td>
          <td>${escapeHtml((l.tanggal_kosong || []).join(', '))}</td>
          <td><span class="badge badge-hangus">HANGUS (3x Kosong)</span></td>
        </tr>
      `).join('') : '<tr><td colspan="6" style="text-align:center;color:#16a34a">Tidak ada lapak hangus saat ini.</td></tr>';
    } catch (err) {
      notify('error', 'Gagal memuat data lapak hangus: ' + err.message);
    }
  }

  function renderAll() {
    return Promise.all([
      renderFormHarian(),
      renderRiwayat(),
      renderLapakHangus()
    ]);
  }

  function init(callback) {
    if (callback) onAbsensiSaved = callback;

    const today = getTodayLocalStr();

    document.getElementById('formAbsensiConfig')?.addEventListener('submit', simpanConfig);
    document.getElementById('formEditAbsensi')?.addEventListener('submit', simpanEdit);
    document.getElementById('btnCloseEditAbsensi')?.addEventListener('click', closeEdit);
    document.getElementById('btnBatalEditAbsensi')?.addEventListener('click', closeEdit);
    document.getElementById('btnCetakPdfAbsensi')?.addEventListener('click', cetakPDF);
    document.getElementById('btnPruneAbsensiPelapak')?.addEventListener('click', hapusRiwayatLama);
    document.getElementById('formCicilanAbsensi')?.addEventListener('submit', simpanCicilan);

    // Tombol Kelola & Share Link Form Izin Libur Pelapak
    document.getElementById('btnCopyLinkIzinLibur')?.addEventListener('click', async () => {
      const url = getIzinLiburUrl();
      try {
        await navigator.clipboard.writeText(url);
        notify('success', 'Link Form Izin Libur berhasil disalin!');
      } catch {
        prompt('Salin link Form Izin Libur berikut:', url);
      }
    });

    document.getElementById('btnShareWaLinkIzin')?.addEventListener('click', () => {
      const url = getIzinLiburUrl();
      const pesan = [
        '*FORM IZIN LIBUR PELAPAK*',
        'Pasar Tiban Bangetayu Kulon',
        '',
        'Bagi pelapak yang berhalangan berjualan pada hari Minggu, silakan mengajukan izin libur melalui link berikut:',
        url,
        '',
        '_Cukup masukkan Nomor Lapak atau Nama Anda. Batas pengajuan izin bebas retribusi: Jumat pukul 19.00 WIB._'
      ].join('\n');
      window.open(`https://wa.me/?text=${encodeURIComponent(pesan)}`, '_blank', 'noopener');
    });

    document.getElementById('btnJumpMingguLibur')?.addEventListener('click', () => {
      const tglEl = document.getElementById('tanggalAbsensi');
      if (tglEl && nextSundayDefault) {
        tglEl.value = nextSundayDefault;
        renderFormHarian();
      }
    });

    // Fitur hapus berdasarkan Tanggal
    document.getElementById('btnBulkDeleteTanggal')?.addEventListener('click', async () => {
      const tgl = document.getElementById('bulkDeleteTanggal')?.value;
      if (!tgl) {
        return notify('error', 'Silakan pilih tanggal yang ingin dihapus terlebih dahulu.');
      }

      const yakin = await askConfirm({
        title: 'Hapus Berdasarkan Tanggal?',
        message: `PERINGATAN!\n\nAnda yakin ingin menghapus SEMUA riwayat absensi pada tanggal ${tgl}? Tindakan ini permanen.`,
        confirmText: 'Ya, Hapus Data',
        cancelText: 'Batal',
        danger: true
      });
      if (!yakin) return;

      try {
        const res = await PasarAPI.bulkDeleteAbsensiPelapak({ type: 'by_date', tanggal: tgl });
        notify('success', res.message || `Riwayat absensi tanggal ${tgl} berhasil dihapus.`);
        await renderAll();
        onAbsensiSaved();
      } catch (err) {
        notify('error', 'Gagal menghapus data: ' + err.message);
      }
    });

    // Fitur hapus Semua Data
    document.getElementById('btnBulkDeleteSemua')?.addEventListener('click', async () => {
      const yakin = await askConfirm({
        title: 'Hapus SEMUA Data?',
        message: 'BAHAYA!\n\nAnda yakin ingin menghapus SELURUH riwayat absensi dari awal sampai akhir?\nSemua data kehadiran akan hilang permanen!',
        confirmText: 'Ya, Hapus SEMUA',
        cancelText: 'Batal',
        danger: true
      });
      if (!yakin) return;

      const promptCheck = prompt('Ketik "HAPUS SEMUA" (tanpa tanda kutip) untuk melanjutkan konfirmasi penghapusan seluruh data:');
      if (promptCheck !== 'HAPUS SEMUA') {
        return notify('error', 'Konfirmasi gagal. Penghapusan dibatalkan.');
      }

      try {
        const res = await PasarAPI.bulkDeleteAbsensiPelapak({ type: 'all' });
        notify('success', res.message || 'Seluruh riwayat absensi berhasil dikosongkan.');
        await renderAll();
        onAbsensiSaved();
      } catch (err) {
        notify('error', 'Gagal menghapus seluruh data: ' + err.message);
      }
    });

    const cicilanTgl = document.getElementById('cicilanTanggal');
    if (cicilanTgl && !cicilanTgl.value) {
      cicilanTgl.value = today;
    }

    const tglInput = document.getElementById('tanggalAbsensi');
    if (tglInput) {
      tglInput.value = today;
      tglInput.addEventListener('change', renderFormHarian);
    }

    document.getElementById('jenisAbsensi')?.addEventListener('change', renderFormHarian);
    document.getElementById('btnBerangkatSemua')?.addEventListener('click', absenBerangkatSemua);
    document.getElementById('btnSimpanAbsensi')?.addEventListener('click', () => simpanAbsensiHarian());
    document.getElementById('filterJenisAbsensi')?.addEventListener('change', renderRiwayat);
    document.getElementById('filterStatus')?.addEventListener('change', renderRiwayat);
    document.getElementById('filterTanggal')?.addEventListener('change', renderRiwayat);

    document.getElementById('btnResetFilter')?.addEventListener('click', () => {
      const fJenis = document.getElementById('filterJenisAbsensi');
      const fStatus = document.getElementById('filterStatus');
      const fTanggal = document.getElementById('filterTanggal');
      if (fJenis) fJenis.value = 'ALL';
      if (fStatus) fStatus.value = 'ALL';
      if (fTanggal) fTanggal.value = '';
      renderRiwayat();
    });

    if (PasarAPI.getLapakLiburInfo) {
      PasarAPI.getLapakLiburInfo()
        .then(info => {
          nextSundayDefault = info?.next_sunday || '';
          renderFormHarian();
        })
        .catch(() => { });
    }

    loadConfig();
    renderAll();
  }

  return { init, renderAll, openEdit, hapus, toggleLunas, hapusCicilan, batalLibur };
})();