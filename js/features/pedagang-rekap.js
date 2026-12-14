window.PedagangRekap = (function () {
  const PERIODE = [
    { label: '1 Minggu Terakhir', hari: 7 },
    { label: '1 Bulan Terakhir', hari: 30 },
    { label: '3 Bulan Terakhir', hari: 90 },
    { label: '6 Bulan Terakhir', hari: 180 },
    { label: '1 Tahun Terakhir', hari: 365 }
  ];

  function notify(type, message) {
    if (window.PasarToast && typeof PasarToast[type] === 'function') {
      PasarToast[type](message);
    } else {
      alert(message);
    }
  }

  function hitungRekap(riwayat, jumlahHari) {
    const batas = new Date();
    batas.setDate(batas.getDate() - jumlahHari);
    const batasStr = batas.toISOString().split('T')[0];

    const data = riwayat.filter(r => r.tanggal >= batasStr);
    const berangkat = data.filter(r => r.status === 'Berangkat').length;
    const izin = data.filter(r => r.status === 'Izin').length;
    const kosong = data.filter(r => r.status === 'Kosong').length;
    const total = data.length;
    const persen = total ? Math.round((berangkat / total) * 100) : 0;

    return { berangkat, izin, kosong, total, persen };
  }

  function renderRingkasanTagihan(riwayat, cicilanList) {
    let container = document.getElementById('ringkasanTagihanPedagang');
    const rekapGrid = document.getElementById('rekapGrid');

    if (!container && rekapGrid && rekapGrid.parentNode) {
      container = document.createElement('div');
      container.id = 'ringkasanTagihanPedagang';
      container.style.marginBottom = '18px';
      rekapGrid.parentNode.insertBefore(container, rekapGrid);
    }
    if (!container) return;

    const totalBelumLunas = riwayat
      .filter(r => Number(r.is_lunas) !== 1 && r.status === 'Kosong')
      .reduce((sum, r) => sum + Number(r.tagihan || 0), 0);

    const totalCicilan = cicilanList.reduce((sum, c) => sum + Number(c.nominal || 0), 0);
    const sisaTagihan = Math.max(0, totalBelumLunas - totalCicilan);

    const riwayatCicilanHtml = cicilanList.length
      ? `
        <div style="margin-top:12px;border-top:1px dashed #e2e8f0;padding-top:10px;">
          <small style="display:block;font-weight:700;color:#334155;margin-bottom:6px;">Riwayat Pembayaran Cicilan</small>
          <div style="display:flex;flex-direction:column;gap:4px;font-size:0.86rem;">
            ${cicilanList.map(c => `
              <div style="display:flex;justify-content:space-between;gap:8px;color:#475569;">
                <span>${c.tanggal}${c.keterangan ? ' &bull; ' + c.keterangan : ''}</span>
                <strong style="color:#16a34a;">+${PasarAPI.formatRupiah(c.nominal)}</strong>
              </div>
            `).join('')}
          </div>
        </div>
      `
      : '';

    container.innerHTML = `
      <div style="background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:16px;">
        <h4 style="margin-bottom:12px;">Ringkasan Tagihan & Cicilan</h4>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;">
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px;">
            <small style="color:#64748b;display:block;">Akumulasi Belum Lunas</small>
            <strong style="font-size:1.05rem;color:#0f172a;">${PasarAPI.formatRupiah(totalBelumLunas)}</strong>
          </div>
          <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;padding:12px;">
            <small style="color:#15803d;display:block;">Total Cicilan Dibayar</small>
            <strong style="font-size:1.05rem;color:#16a34a;">${PasarAPI.formatRupiah(totalCicilan)}</strong>
          </div>
          <div style="background:${sisaTagihan > 0 ? '#fff1f2' : '#f0fdf4'};border:1px solid ${sisaTagihan > 0 ? '#fecdd3' : '#bbf7d0'};border-radius:10px;padding:12px;">
            <small style="color:${sisaTagihan > 0 ? '#be123c' : '#15803d'};display:block;">Sisa Tagihan</small>
            <strong style="font-size:1.1rem;color:${sisaTagihan > 0 ? '#be123c' : '#16a34a'};">${PasarAPI.formatRupiah(sisaTagihan)}</strong>
          </div>
        </div>
        ${riwayatCicilanHtml}
      </div>
    `;
  }

  function renderRiwayatRow(r) {
    const tagihan = Number(r.tagihan || 0);
    const isAutoLunas = r.status === 'Berangkat' || r.status === 'Izin';
    const isLunas = isAutoLunas || Number(r.is_lunas) === 1;

    const statusBayarHtml = tagihan === 0
      ? '<span style="color:#16a34a;font-size:0.82rem;font-weight:600;">Bebas Biaya</span>'
      : (isLunas
        ? '<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:0.75rem;font-weight:700;background:#dcfce7;color:#15803d;">Lunas</span>'
        : '<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:0.75rem;font-weight:700;background:#ffe4e6;color:#be123c;">Belum Lunas</span>');

    return `
      <tr>
        <td>${r.tanggal}</td>
        <td><span class="badge badge-${String(r.status || '').toLowerCase()}">${r.status}</span></td>
        <td>${tagihan > 0
        ? `<strong style="color:${isLunas ? '#0f172a' : '#be123c'};">${PasarAPI.formatRupiah(tagihan)}</strong>`
        : '<span style="color:#16a34a;">Rp 0</span>'}</td>
        <td>${statusBayarHtml}</td>
      </tr>
    `;
  }

  function renderRiwayatTerpisah(riwayat = []) {
    const tbodyJualan = document.getElementById('tbodyRiwayatJualan');
    const tbodyJumpa = document.getElementById('tbodyRiwayatJumpa');
    const badgeJualan = document.getElementById('badgeCountJualan');
    const badgeJumpa = document.getElementById('badgeCountJumpa');

    const jualanList = riwayat.filter(r => (r.jenis || 'Jualan') === 'Jualan');
    const jumpaList = riwayat.filter(r => r.jenis === 'Jumpa Pelapak');

    if (badgeJualan) badgeJualan.textContent = `${jualanList.length} catatan`;
    if (badgeJumpa) badgeJumpa.textContent = `${jumpaList.length} catatan`;

    if (tbodyJualan) {
      tbodyJualan.innerHTML = jualanList.length
        ? jualanList.map(renderRiwayatRow).join('')
        : '<tr><td colspan="4" style="text-align:center;color:#64748b;">Belum ada riwayat absensi jualan.</td></tr>';
    }

    if (tbodyJumpa) {
      tbodyJumpa.innerHTML = jumpaList.length
        ? jumpaList.map(renderRiwayatRow).join('')
        : '<tr><td colspan="4" style="text-align:center;color:#64748b;">Belum ada riwayat jumpa pelapak.</td></tr>';
    }
  }

  async function init(lapakId) {
    const rekapGrid = document.getElementById('rekapGrid');
    const tbodyJualan = document.getElementById('tbodyRiwayatJualan');
    const tbodyJumpa = document.getElementById('tbodyRiwayatJumpa');

    if (rekapGrid) {
      rekapGrid.innerHTML = '<p style="color:#64748b">Memuat rekap kehadiran...</p>';
    }
    if (tbodyJualan) {
      tbodyJualan.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#64748b">Memuat riwayat jualan...</td></tr>';
    }
    if (tbodyJumpa) {
      tbodyJumpa.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#64748b">Memuat riwayat jumpa pelapak...</td></tr>';
    }

    try {
      const [riwayat, cicilanList] = await Promise.all([
        PasarAPI.getAbsensi({ lapak_id: lapakId }),
        PasarAPI.getCicilan(lapakId).catch(() => [])
      ]);

      renderRingkasanTagihan(riwayat, cicilanList);

      if (rekapGrid) {
        rekapGrid.innerHTML = PERIODE.map(p => {
          const r = hitungRekap(riwayat, p.hari);
          return `
            <div class="rekap-card">
              <h4>${p.label}</h4>
              <div class="rekap-row"><span>Berangkat</span><strong>${r.berangkat}x</strong></div>
              <div class="rekap-row"><span>Izin</span><strong>${r.izin}x</strong></div>
              <div class="rekap-row"><span>Kosong</span><strong>${r.kosong}x</strong></div>
              <div class="rekap-percent">Kehadiran: ${r.persen}% (${r.total} hari)</div>
            </div>
          `;
        }).join('');
      }

      renderRiwayatTerpisah(riwayat);
    } catch (err) {
      if (rekapGrid) {
        rekapGrid.innerHTML = '<p style="color:#e11d48">Gagal memuat rekap kehadiran.</p>';
      }
      if (tbodyJualan) {
        tbodyJualan.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#e11d48">Gagal memuat riwayat jualan.</td></tr>';
      }
      if (tbodyJumpa) {
        tbodyJumpa.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#e11d48">Gagal memuat riwayat jumpa pelapak.</td></tr>';
      }
      notify('error', 'Gagal memuat rekap kehadiran: ' + err.message);
    }
  }

  return { init };
})();