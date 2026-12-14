window.PedagangProduk = (function () {
    const DEFAULT_IMG = 'https://placehold.co/300x200/2563eb/ffffff?text=Produk';
    const MAX_PRODUK = 1;
    const MAX_FILE_SIZE = 2 * 1024 * 1024; // 2 MB (batas akhir setelah kompresi)
    const MAX_IMAGE_DIM = 1200; // Lebar/tinggi maksimal (px)
    const JPEG_QUALITY = 0.8; // Kualitas kompresi (80%)

    let currentLapakId = null;
    let cachedProduk = [];
    let jumlahProdukSaatIni = 0;
    let currentPreviewUrl = null;
    let compressedFile = null;
    let editingProdukId = null;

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

    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function formatSize(bytes) {
        const kb = Math.round(bytes / 1024);
        return kb >= 1024 ? `${(kb / 1024).toFixed(2)} MB` : `${kb} KB`;
    }

    function hasValue(val) {
        return val !== null && val !== undefined && String(val).trim() !== '' && !Number.isNaN(Number(val));
    }

    function formatHargaProduk(p) {
        const minNum = hasValue(p.harga_min) ? Number(p.harga_min) : null;
        const maxNum = hasValue(p.harga_max) ? Number(p.harga_max) : null;

        if (minNum !== null && maxNum !== null) {
            const low = Math.min(minNum, maxNum);
            const high = Math.max(minNum, maxNum);
            if (low === high) return PasarAPI.formatRupiah(low);
            return `${PasarAPI.formatRupiah(low)} – ${PasarAPI.formatRupiah(high)}`;
        }
        if (minNum !== null) return `Mulai ${PasarAPI.formatRupiah(minNum)}`;
        if (maxNum !== null) return `s.d. ${PasarAPI.formatRupiah(maxNum)}`;
        return PasarAPI.formatRupiah(p.harga || 0);
    }

    function syncHargaUtamaFromRange() {
        const minEl = document.getElementById('hargaMinProduk');
        const maxEl = document.getElementById('hargaMaxProduk');
        const hargaEl = document.getElementById('hargaProduk');
        if (!hargaEl) return;

        const minVal = minEl ? minEl.value.trim() : '';
        const maxVal = maxEl ? maxEl.value.trim() : '';

        if (minVal !== '' && !Number.isNaN(Number(minVal))) {
            hargaEl.value = Math.max(0, Number(minVal));
        } else if (maxVal !== '' && !Number.isNaN(Number(maxVal))) {
            hargaEl.value = Math.max(0, Number(maxVal));
        }
    }

    function compressImage(file, maxDim = MAX_IMAGE_DIM, quality = JPEG_QUALITY) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            const objectUrl = URL.createObjectURL(file);

            img.onload = () => {
                URL.revokeObjectURL(objectUrl);

                let { width, height } = img;
                if (width > maxDim || height > maxDim) {
                    if (width > height) {
                        height = Math.round((height * maxDim) / width);
                        width = maxDim;
                    } else {
                        width = Math.round((width * maxDim) / height);
                        height = maxDim;
                    }
                }

                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;

                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, width, height);
                ctx.drawImage(img, 0, 0, width, height);

                canvas.toBlob(
                    (blob) => {
                        if (!blob) {
                            return reject(new Error('Gagal memproses gambar.'));
                        }
                        const baseName = file.name.replace(/\.[^/.]+$/, '') || 'produk';
                        const resultFile = new File([blob], `${baseName}.jpg`, {
                            type: 'image/jpeg',
                            lastModified: Date.now()
                        });
                        resolve(resultFile);
                    },
                    'image/jpeg',
                    quality
                );
            };

            img.onerror = () => {
                URL.revokeObjectURL(objectUrl);
                reject(new Error('File gambar tidak valid atau rusak.'));
            };

            img.src = objectUrl;
        });
    }

    function resetFotoPreview() {
        const inputFoto = document.getElementById('fotoProduk');
        const wrap = document.getElementById('previewFotoWrap');
        const img = document.getElementById('previewFotoImg');
        const info = document.getElementById('previewFotoInfo');

        if (currentPreviewUrl) {
            URL.revokeObjectURL(currentPreviewUrl);
            currentPreviewUrl = null;
        }
        compressedFile = null;
        if (inputFoto) inputFoto.value = '';
        if (img) {
            img.onerror = null;
            img.src = '';
        }
        if (info) info.textContent = '';
        if (wrap) wrap.classList.add('hidden');
    }

    function updateSubmitButtonState() {
        const submitBtn = document.getElementById('btnSubmitProduk')
            || document.querySelector('#formProduk button[type="submit"]');
        const btnBatal = document.getElementById('btnBatalEditProduk');
        const titleEl = document.getElementById('formProdukTitle');

        if (!submitBtn) return;

        if (editingProdukId) {
            if (titleEl) titleEl.textContent = 'Edit Barang Dagangan';
            if (btnBatal) btnBatal.classList.remove('hidden');
            submitBtn.disabled = false;
            submitBtn.style.opacity = '1';
            submitBtn.style.cursor = 'pointer';
            submitBtn.textContent = 'Simpan Perubahan';
        } else {
            if (titleEl) titleEl.textContent = 'Upload Barang Dagangan';
            if (btnBatal) btnBatal.classList.add('hidden');
            const isFull = jumlahProdukSaatIni >= MAX_PRODUK;
            submitBtn.disabled = isFull;
            submitBtn.style.opacity = isFull ? '0.6' : '1';
            submitBtn.style.cursor = isFull ? 'not-allowed' : 'pointer';
            submitBtn.textContent = isFull
                ? `Batas Maksimal Tercapai (${MAX_PRODUK}/${MAX_PRODUK})`
                : `Upload Dagangan (${jumlahProdukSaatIni}/${MAX_PRODUK})`;
        }
    }

    function cancelEdit() {
        const form = document.getElementById('formProduk');
        const idInput = document.getElementById('produkId');

        editingProdukId = null;
        if (idInput) idInput.value = '';
        if (form) form.reset();
        resetFotoPreview();
        updateSubmitButtonState();
    }

    function openEdit(id) {
        const produk = cachedProduk.find(p => Number(p.id) === Number(id));
        if (!produk) return;

        editingProdukId = Number(produk.id);
        const idInput = document.getElementById('produkId');
        if (idInput) idInput.value = produk.id;

        document.getElementById('namaProduk').value = produk.nama || '';
        document.getElementById('kategoriProduk').value = produk.kategori || 'Makanan';

        const varianEl = document.getElementById('varianLainProduk');
        if (varianEl) varianEl.value = produk.varian_lain || '';

        const minEl = document.getElementById('hargaMinProduk');
        const maxEl = document.getElementById('hargaMaxProduk');
        if (minEl) minEl.value = hasValue(produk.harga_min) ? produk.harga_min : '';
        if (maxEl) maxEl.value = hasValue(produk.harga_max) ? produk.harga_max : '';

        document.getElementById('hargaProduk').value = produk.harga ?? '';
        document.getElementById('deskripsiProduk').value = produk.deskripsi || '';

        resetFotoPreview();
        if (produk.foto) {
            const wrap = document.getElementById('previewFotoWrap');
            const img = document.getElementById('previewFotoImg');
            const info = document.getElementById('previewFotoInfo');
            if (img) {
                img.onerror = () => {
                    img.onerror = null;
                    img.src = DEFAULT_IMG;
                };
                img.src = produk.foto;
            }
            if (info) info.textContent = 'Foto saat ini (pilih file baru jika ingin mengganti)';
            if (wrap) wrap.classList.remove('hidden');
        }

        updateSubmitButtonState();

        const form = document.getElementById('formProduk');
        if (form) {
            form.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }

    function initFotoPreview() {
        const inputFoto = document.getElementById('fotoProduk');
        const wrap = document.getElementById('previewFotoWrap');
        const img = document.getElementById('previewFotoImg');
        const info = document.getElementById('previewFotoInfo');
        const btnHapus = document.getElementById('btnHapusPreview');

        if (!inputFoto || !wrap || !img) return;

        inputFoto.addEventListener('change', async () => {
            const file = inputFoto.files && inputFoto.files[0];
            if (!file) {
                resetFotoPreview();
                return;
            }

            if (!file.type.startsWith('image/')) {
                notify('warning', 'File harus berupa gambar (JPG, PNG, atau WEBP).');
                resetFotoPreview();
                return;
            }

            try {
                if (info) info.textContent = 'Mengompresi foto...';
                wrap.classList.remove('hidden');

                let hasil = await compressImage(file, MAX_IMAGE_DIM, JPEG_QUALITY);

                if (hasil.size > MAX_FILE_SIZE) {
                    hasil = await compressImage(file, 960, 0.65);
                }

                if (hasil.size > MAX_FILE_SIZE) {
                    notify('warning', 'Ukuran gambar masih melebihi 2 MB setelah kompresi. Silakan pilih foto lain.');
                    resetFotoPreview();
                    return;
                }

                const finalFile = file.size <= hasil.size && file.size <= MAX_FILE_SIZE ? file : hasil;
                compressedFile = finalFile;

                if (currentPreviewUrl) {
                    URL.revokeObjectURL(currentPreviewUrl);
                }

                currentPreviewUrl = URL.createObjectURL(finalFile);
                img.onerror = null;
                img.src = currentPreviewUrl;

                if (info) {
                    info.textContent = finalFile === hasil && file.size > hasil.size
                        ? `${finalFile.name} (${formatSize(finalFile.size)} • dari ${formatSize(file.size)})`
                        : `${finalFile.name} (${formatSize(finalFile.size)})`;
                }
            } catch (err) {
                notify('error', err.message || 'Gagal memproses foto produk.');
                resetFotoPreview();
            }
        });

        if (btnHapus) {
            btnHapus.addEventListener('click', resetFotoPreview);
        }
    }

    async function renderList() {
        const container = document.getElementById('listProdukSaya');
        if (!container) return;

        container.innerHTML = '<p style="color:#64748b">Memuat daftar dagangan...</p>';

        try {
            cachedProduk = await PasarAPI.getProduk(currentLapakId);
            jumlahProdukSaatIni = cachedProduk.length;
            updateSubmitButtonState();

            container.innerHTML = cachedProduk.length ? cachedProduk.map(p => `
                <div class="my-product-item">
                    <img src="${escapeHtml(p.foto || DEFAULT_IMG)}" alt="${escapeHtml(p.nama)}" loading="lazy"
                        onerror="this.onerror=null;this.src='${DEFAULT_IMG}';">
                    <div class="my-product-info">
                        <span class="badge badge-aktif" style="align-self:flex-start;font-size:0.72rem;margin-bottom:4px;">${escapeHtml(p.kategori || 'Makanan')}</span>
                        <strong>${escapeHtml(p.nama)}</strong>
                        <span>${escapeHtml(formatHargaProduk(p))}</span>
                        ${p.varian_lain ? `<small style="color:#1e3a8a;font-weight:600;">Varian: ${escapeHtml(p.varian_lain)}</small>` : ''}
                        <small style="color:#64748b">${escapeHtml(p.deskripsi || '-')}</small>
                        <div style="display:flex;gap:8px;margin-top:auto;padding-top:8px;">
                            <button type="button" class="btn btn-outline btn-sm" style="flex:1;" onclick="PedagangProduk.openEdit(${p.id})">Edit</button>
                            <button type="button" class="btn btn-danger btn-sm" style="flex:1;" onclick="PedagangProduk.hapus(${p.id})">Hapus</button>
                        </div>
                    </div>
                </div>
            `).join('') : '<p style="color:#64748b">Belum ada barang dagangan yang diupload.</p>';
        } catch (err) {
            container.innerHTML = '<p style="color:#e11d48">Gagal memuat daftar dagangan.</p>';
            notify('error', 'Gagal memuat produk: ' + err.message);
        }
    }

    async function hapus(id) {
        const yakin = await askConfirm({
            title: 'Hapus Barang Dagangan?',
            message: 'Produk yang dihapus tidak dapat dikembalikan lagi.',
            confirmText: 'Ya, Hapus',
            cancelText: 'Batal',
            danger: true
        });
        if (!yakin) return;

        try {
            await PasarAPI.deleteProduk(id);
            if (Number(editingProdukId) === Number(id)) {
                cancelEdit();
            }
            notify('success', 'Barang dagangan berhasil dihapus.');
            renderList();
        } catch (err) {
            notify('error', 'Gagal menghapus produk: ' + err.message);
        }
    }

    function init(lapakId) {
        currentLapakId = lapakId;
        const form = document.getElementById('formProduk');
        if (!form) return;

        initFotoPreview();

        document.getElementById('hargaMinProduk')?.addEventListener('input', syncHargaUtamaFromRange);
        document.getElementById('hargaMaxProduk')?.addEventListener('input', syncHargaUtamaFromRange);

        form.addEventListener('reset', () => {
            editingProdukId = null;
            const idInput = document.getElementById('produkId');
            if (idInput) idInput.value = '';
            resetFotoPreview();
            setTimeout(updateSubmitButtonState, 0);
        });

        const btnBatal = document.getElementById('btnBatalEditProduk');
        if (btnBatal) btnBatal.addEventListener('click', cancelEdit);

        form.addEventListener('submit', async (e) => {
            e.preventDefault();

            const isEdit = Boolean(editingProdukId);

            if (!isEdit && jumlahProdukSaatIni >= MAX_PRODUK) {
                return notify('warning', `Maksimal hanya boleh mengupload ${MAX_PRODUK} barang dagangan per lapak. Hapus atau edit dagangan yang sudah ada.`);
            }

            const kategoriVal = document.getElementById('kategoriProduk').value;
            if (!kategoriVal) {
                return notify('warning', 'Silakan pilih kategori barang terlebih dahulu.');
            }

            const varianVal = document.getElementById('varianLainProduk')?.value.trim() || '';
            const minVal = document.getElementById('hargaMinProduk')?.value.trim() || '';
            const maxVal = document.getElementById('hargaMaxProduk')?.value.trim() || '';
            let hargaVal = document.getElementById('hargaProduk').value.trim();

            if (minVal !== '' && maxVal !== '' && Number(maxVal) < Number(minVal)) {
                return notify('warning', 'Harga maksimal tidak boleh lebih kecil dari harga minimal.');
            }

            if (hargaVal === '') {
                if (minVal !== '') hargaVal = minVal;
                else if (maxVal !== '') hargaVal = maxVal;
            }

            const fileInput = document.getElementById('fotoProduk');
            const fileToUpload = compressedFile || (fileInput.files && fileInput.files[0]);

            if (fileToUpload && fileToUpload.size > MAX_FILE_SIZE) {
                return notify('warning', 'Ukuran gambar melebihi batas maksimal 2 MB. Silakan pilih gambar yang lebih kecil.');
            }

            const formData = new FormData();
            formData.append('lapak_id', currentLapakId);
            formData.append('nama', document.getElementById('namaProduk').value.trim());
            formData.append('kategori', kategoriVal);
            formData.append('varian_lain', varianVal);
            formData.append('harga_min', minVal);
            formData.append('harga_max', maxVal);
            formData.append('harga', hargaVal);
            formData.append('deskripsi', document.getElementById('deskripsiProduk').value.trim());

            if (isEdit) {
                formData.append('id', editingProdukId);
            }
            if (fileToUpload) {
                formData.append('foto', fileToUpload);
            }

            const submitBtn = document.getElementById('btnSubmitProduk')
                || form.querySelector('button[type="submit"]');
            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.textContent = isEdit ? 'Menyimpan...' : 'Mengupload...';
            }

            try {
                if (isEdit) {
                    if (typeof PasarAPI.updateProduk !== 'function') {
                        throw new Error('PasarAPI.updateProduk belum dimuat. Muat ulang halaman atau perbarui js/core/api.js.');
                    }
                    await PasarAPI.updateProduk(formData);
                    notify('success', 'Barang dagangan berhasil diperbarui!');
                } else {
                    await PasarAPI.uploadProduk(formData);
                    notify('success', 'Barang dagangan berhasil diupload!');
                }
                cancelEdit();
                renderList();
            } catch (err) {
                notify('error', (isEdit ? 'Gagal memperbarui produk: ' : 'Gagal upload produk: ') + err.message);
                updateSubmitButtonState();
            }
        });

        renderList();
    }

    return { init, openEdit, cancelEdit, hapus };
})();