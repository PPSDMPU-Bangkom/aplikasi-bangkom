import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Pencil,
  Plus,
  Search,
  Trash2,
  UserCheck,
  UserX,
  Users,
  X
} from 'lucide-react';
import { apiRequest, dataTerakhir } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Modal,
  SkeletonTable,
  StatusNotice
} from '../../components/Feedback.jsx';
import { formatTanggalJam, isValidEmail } from '../../lib/format.js';

function AnggotaFormModal({ open, initialData, loading, serverError, onSubmit, onClose }) {
  const isEdit = Boolean(initialData);
  const [nama, setNama] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('anggota');
  const [formError, setFormError] = useState('');
  const namaInputRef = useRef(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    setNama(initialData?.nama || '');
    setEmail(initialData?.email || '');
    setRole(initialData?.role || 'anggota');
    setFormError('');
    window.setTimeout(() => namaInputRef.current?.focus(), 0);
  }, [open, initialData]); // isian hanya di-reset saat form dibuka

  if (!open) {
    return null;
  }

  function handleSubmit(e) {
    e.preventDefault();
    const cleanNama = nama.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanNama.length < 2) {
      setFormError('Nama anggota minimal 2 karakter.');
      return;
    }
    if (!isEdit && !isValidEmail(cleanEmail)) {
      setFormError('Format alamat email tidak valid.');
      return;
    }

    setFormError('');
    onSubmit({
      id: initialData?.id,
      nama: cleanNama,
      email: cleanEmail,
      role
    });
  }

  return (
    <Modal labelledBy="anggota-modal-title" busy={loading} onClose={onClose}>
        <div className="modal-header">
          <h2 id="anggota-modal-title" className="modal-title">
            {isEdit ? 'Ubah Data Anggota' : 'Tambah Anggota Baru'}
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
            disabled={loading}
            aria-label="Tutup form"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <ErrorBanner message={formError || serverError} />

            <div className="form-field">
              <label htmlFor="anggota-nama" className="form-label">
                Nama Lengkap
              </label>
              <input
                ref={namaInputRef}
                id="anggota-nama"
                type="text"
                className="form-input"
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                placeholder="Contoh: Budi Santoso"
                required
                disabled={loading}
              />
            </div>

            <div className="form-field">
              <label htmlFor="anggota-email" className="form-label">
                Email Google
              </label>
              <input
                id="anggota-email"
                type="email"
                className="form-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@gmail.com"
                required
                disabled={isEdit || loading}
              />
              <span className="form-hint">
                {isEdit
                  ? 'Email login tidak dapat diubah. Hapus dan tambah baru jika perlu mengganti email.'
                  : 'Akun Google pribadi yang dipakai untuk masuk aplikasi dan melihat file Drive.'}
              </span>
            </div>

            <div className="form-field">
              <label htmlFor="anggota-role" className="form-label">
                Peran
              </label>
              <select
                id="anggota-role"
                className="form-select"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                disabled={loading}
              >
                <option value="anggota">Anggota</option>
                <option value="admin">Admin</option>
              </select>
            </div>
          </div>

          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={loading}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Menyimpan...' : isEdit ? 'Simpan Perubahan' : 'Tambah Anggota'}
            </button>
          </div>
        </form>
    </Modal>
  );
}

export default function AnggotaPage() {
  const { user } = useAuth();
  const [items, setItems] = useState(() => dataTerakhir('anggota.list')?.items || []);
  const [loading, setLoading] = useState(() => !dataTerakhir('anggota.list'));
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);
  const [search, setSearch] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const [confirmState, setConfirmState] = useState({
    open: false,
    type: null,
    target: null
  });
  const [confirmLoading, setConfirmLoading] = useState(false);

  const loadAnggota = useCallback(async () => {
    setLoading(!dataTerakhir('anggota.list'));
    setError('');
    try {
      const data = await apiRequest('anggota.list');
      setItems(data.items || []);
    } catch (err) {
      setError(err.message || 'Gagal memuat daftar anggota.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnggota();
  }, [loadAnggota]);

  const filteredItems = items.filter((item) => {
    if (!search.trim()) {
      return true;
    }
    const q = search.trim().toLowerCase();
    return (
      item.nama.toLowerCase().includes(q) ||
      item.email.toLowerCase().includes(q) ||
      item.role.toLowerCase().includes(q)
    );
  });

  function openCreateModal() {
    setSaveError('');
    setEditingItem(null);
    setFormOpen(true);
  }

  function openEditModal(item) {
    setSaveError('');
    setEditingItem(item);
    setFormOpen(true);
  }

  async function handleFormSubmit(formData) {
    setSaving(true);
    setSaveError('');
    try {
      if (formData.id) {
        const res = await apiRequest('anggota.update', {
          id: formData.id,
          nama: formData.nama,
          role: formData.role
        });
        if (res.warning) {
          setNotice({ type: 'warning', message: res.warning });
        } else {
          setNotice({ type: 'success', message: `Data ${formData.nama} berhasil diperbarui.` });
        }
      } else {
        const res = await apiRequest('anggota.create', {
          nama: formData.nama,
          email: formData.email,
          role: formData.role
        });
        if (res.warning) {
          setNotice({ type: 'warning', message: res.warning });
        } else {
          setNotice({
            type: 'success',
            message: `${formData.nama} berhasil ditambahkan dan diberi akses Viewer folder file Drive.`
          });
        }
      }
      setFormOpen(false);
      loadAnggota();
    } catch (err) {
      setSaveError(err.message || 'Gagal menyimpan data anggota.');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmAction() {
    if (!confirmState.target) {
      return;
    }
    const { type, target } = confirmState;
    setConfirmLoading(true);
    setError('');

    try {
      if (type === 'toggle') {
        const res = await apiRequest('anggota.toggleActive', { id: target.id });
        if (res.warning) {
          setNotice({ type: 'warning', message: res.warning });
        } else {
          const statusText = res.item.aktif ? 'diaktifkan kembali' : 'dinonaktifkan';
          setNotice({ type: 'success', message: `Akun ${target.nama} berhasil ${statusText}.` });
        }
      } else if (type === 'delete') {
        const res = await apiRequest('anggota.delete', { id: target.id });
        if (res.warning) {
          setNotice({ type: 'warning', message: res.warning });
        } else {
          setNotice({ type: 'success', message: `Akun ${target.nama} berhasil dihapus.` });
        }
      }
      await loadAnggota();
      setConfirmState({ open: false, type: null, target: null });
    } catch (err) {
      setError(err.message || 'Gagal memproses tindakan.');
      setConfirmState({ open: false, type: null, target: null });
    } finally {
      setConfirmLoading(false);
    }
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Kelola Anggota</h1>
          <p className="page-subtitle">
            Daftarkan email Google anggota Unit Bangkom. Akses Viewer folder file Drive diatur otomatis.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreateModal}>
          <Plus size={16} aria-hidden="true" />
          Tambah Anggota
        </button>
      </div>

      <ErrorBanner message={error} onRetry={loadAnggota} />

      {notice && (
        <StatusNotice
          type={notice.type}
          message={notice.message}
          onClose={() => setNotice(null)}
        />
      )}

      <section className="panel">
        <div className="table-toolbar">
          <div className="search-box">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              className="search-input"
              placeholder="Cari nama atau email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Cari anggota"
            />
          </div>
          <span className="form-hint">
            Menampilkan {filteredItems.length} dari {items.length} anggota
          </span>
        </div>

        {loading ? (
          <SkeletonTable rows={5} cols={5} />
        ) : filteredItems.length === 0 ? (
          <EmptyState
            icon={Users}
            title={search ? 'Anggota tidak ditemukan' : 'Belum ada anggota'}
            description={
              search
                ? 'Coba kata kunci pencarian lain.'
                : 'Tambahkan anggota pertama untuk mulai menggunakan Aplikasi Bangkom.'
            }
            action={
              !search && (
                <button type="button" className="btn btn-primary" onClick={openCreateModal}>
                  <Plus size={16} aria-hidden="true" />
                  Tambah Anggota
                </button>
              )
            }
          />
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Nama</th>
                <th>Email</th>
                <th>Peran</th>
                <th>Status</th>
                <th>Terakhir login</th>
                <th style={{ textAlign: 'right' }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item) => {
                const isSelf = item.id === user?.id;
                return (
                  <tr key={item.id}>
                    <td>
                      <span className="cell-name">{item.nama}</span>
                      {isSelf && <span className="form-hint"> (Anda)</span>}
                    </td>
                    <td className="cell-email">{item.email}</td>
                    <td>{item.role === 'admin' ? 'Admin' : 'Anggota'}</td>
                    <td>
                      <span className={item.aktif ? 'badge badge-aktif' : 'badge badge-nonaktif'}>
                        {item.aktif ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="cell-nowrap">
                      {item.terakhir_login ? (
                        formatTanggalJam(item.terakhir_login)
                      ) : (
                        <span className="form-hint">Belum pernah</span>
                      )}
                    </td>
                    <td>
                      <div className="table-actions">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => openEditModal(item)}
                          title="Ubah nama atau peran"
                        >
                          <Pencil size={14} aria-hidden="true" />
                          Ubah
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={isSelf}
                          onClick={() =>
                            setConfirmState({ open: true, type: 'toggle', target: item })
                          }
                          title={
                            isSelf
                              ? 'Tidak dapat menonaktifkan akun sendiri'
                              : item.aktif
                                ? 'Nonaktifkan akun'
                                : 'Aktifkan akun'
                          }
                        >
                          {item.aktif ? (
                            <>
                              <UserX size={14} aria-hidden="true" />
                              Nonaktifkan
                            </>
                          ) : (
                            <>
                              <UserCheck size={14} aria-hidden="true" />
                              Aktifkan
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm btn-hapus"
                          disabled={isSelf}
                          onClick={() =>
                            setConfirmState({ open: true, type: 'delete', target: item })
                          }
                          title={
                            isSelf ? 'Tidak dapat menghapus akun sendiri' : 'Hapus anggota'
                          }
                        >
                          <Trash2 size={14} aria-hidden="true" />
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <AnggotaFormModal
        open={formOpen}
        initialData={editingItem}
        loading={saving}
        serverError={saveError}
        onSubmit={handleFormSubmit}
        onClose={() => setFormOpen(false)}
      />

      <ConfirmDialog
        open={confirmState.open}
        title={
          confirmState.type === 'delete'
            ? 'Hapus Anggota?'
            : confirmState.target?.aktif
              ? 'Nonaktifkan Anggota?'
              : 'Aktifkan Kembali Anggota?'
        }
        message={
          confirmState.type === 'delete'
            ? `Akun ${confirmState.target?.nama} (${confirmState.target?.email}) akan dihapus dari daftar aktif dan akses file Drive akan dicabut.`
            : confirmState.target?.aktif
              ? `${confirmState.target?.nama} tidak akan bisa masuk aplikasi dan akses file Drive akan dicabut.`
              : `${confirmState.target?.nama} akan bisa masuk kembali dan menerima akses Viewer file Drive.`
        }
        confirmLabel={
          confirmState.type === 'delete'
            ? 'Ya, Hapus'
            : confirmState.target?.aktif
              ? 'Ya, Nonaktifkan'
              : 'Ya, Aktifkan'
        }
        confirmVariant={
          confirmState.type === 'delete' || confirmState.target?.aktif ? 'danger' : 'primary'
        }
        loading={confirmLoading}
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmState({ open: false, type: null, target: null })}
      />
    </>
  );
}
