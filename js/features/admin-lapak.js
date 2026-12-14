window.AdminLapak = (function () {
  let onDataChanged = () => { };
  let cachedLapak = [];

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

  function updateStatistik() {
    const hangus = cachedLapak.filter(l => l.hangus);
    document.getElementById('countTotalLapak').textContent = cachedLapak.length;
    document.getElementById('countLapakAktif').textContent = cachedLapak.length - hangus.length;
    document.getElementById('countLapakHangus').textContent = hangus.length;
  }

  async function renderTable() {
    const tbody = document.getElementById('tbodyCrudLapak');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#64748b">Memuat data lapak...</td></tr>';

    try {
      cachedLapak = await PasarAPI.getLapak();

      tbody.innerHTML = cachedLapak.length ? cachedLapak.map(l => `
        <tr>
          <td><strong>${l.nomor_lapak}</strong></td>
          <td>${l.nama_pedagang}</td>
          <td>${l.jenis_jualan}</td>
          <td>${l.no_hp}</td>
          <td><span class="badge ${l.hangus ? 'badge-hangus' : 'badge-aktif'}">${l.hangus ? 'Hangus (3x)' : 'Aktif'}</span></td>
          <td>
            <div class="inline-controls">
              <button type="button" class="btn btn-outline btn-sm" onclick="AdminLapak.openEdit(${l.id})">Edit</button>
              <button type="button" class="btn btn-danger btn-sm" onclick="AdminLapak.hapus(${l.id})">Hapus</button>
            </div>
          </td>
        </tr>
      `).join('') : '<tr><td colspan="6" style="text-align:center;color:#64748b">Belum ada data lapak terdaftar.</td></tr>';

      updateStatistik();
    } catch (err) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#e11d48">Gagal memuat data lapak.</td></tr>';
      notify('error', 'Gagal memuat data lapak: ' + err.message);
    }
  }

  function openModal(lapak = null) {
    document.getElementById('modalTitle').textContent = lapak ? 'Edit Data Lapak' : 'Tambah Lapak Baru';
    document.getElementById('lapakId').value = lapak ? lapak.id : '';
    document.getElementById('nomorLapak').value = lapak ? lapak.nomor_lapak : '';
    document.getElementById('namaPedagang').value = lapak ? lapak.nama_pedagang : '';
    document.getElementById('jenisJualan').value = lapak ? lapak.jenis_jualan : '';
    document.getElementById('noHp').value = lapak ? lapak.no_hp : '';
    document.getElementById('modalLapak').classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closeModal() {
    document.getElementById('modalLapak').classList.add('hidden');
    document.body.style.overflow = '';
  }

  function openEdit(id) {
    const lapak = cachedLapak.find(l => Number(l.id) === Number(id));
    if (lapak) openModal(lapak);
  }

  async function hapus(id) {
    const lapak = cachedLapak.find(l => Number(l.id) === Number(id));
    const labelLapak = lapak ? `Lapak ${lapak.nomor_lapak} (${lapak.nama_pedagang})` : 'data lapak ini';

    const yakin = await askConfirm({
      title: 'Hapus Data Lapak?',
      message: `Yakin ingin menghapus ${labelLapak}? Riwayat absensi dan produk terkait juga akan ikut terhapus.`,
      confirmText: 'Ya, Hapus',
      cancelText: 'Batal',
      danger: true
    });
    if (!yakin) return;

    try {
      await PasarAPI.deleteLapak(id);
      notify('success', 'Data lapak berhasil dihapus.');
      await renderTable();
      onDataChanged();
    } catch (err) {
      notify('error', 'Gagal menghapus lapak: ' + err.message);
    }
  }

  function init(callback) {
    if (callback) onDataChanged = callback;

    const modal = document.getElementById('modalLapak');
    document.getElementById('btnTambahLapak').addEventListener('click', () => openModal());
    document.getElementById('btnCloseModal').addEventListener('click', closeModal);
    document.getElementById('btnBatalModal').addEventListener('click', closeModal);

    // Tutup modal jika klik area luar atau tekan Escape
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
          closeModal();
        }
      });
    }

    const form = document.getElementById('formLapak');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = document.getElementById('lapakId').value;
      const payload = {
        nomor_lapak: document.getElementById('nomorLapak').value.trim(),
        nama_pedagang: document.getElementById('namaPedagang').value.trim(),
        jenis_jualan: document.getElementById('jenisJualan').value.trim(),
        no_hp: document.getElementById('noHp').value.trim()
      };

      const submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Menyimpan...';
      }

      try {
        if (id) {
          await PasarAPI.updateLapak({ id: Number(id), ...payload });
          notify('success', 'Data lapak berhasil diperbarui!');
        } else {
          await PasarAPI.createLapak(payload);
          notify('success', 'Lapak baru berhasil ditambahkan!');
        }
        closeModal();
        await renderTable();
        onDataChanged();
      } catch (err) {
        notify('error', 'Gagal menyimpan data lapak: ' + err.message);
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Simpan';
        }
      }
    });

    renderTable();
  }

  return { init, renderTable, openEdit, hapus };
})();