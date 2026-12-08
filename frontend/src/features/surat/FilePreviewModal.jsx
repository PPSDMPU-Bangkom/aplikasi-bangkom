import React from 'react';
import { Download, ExternalLink, FileText, X } from 'lucide-react';
import { Modal } from '../../components/Feedback.jsx';
import {
  formatUkuranFile,
  getDriveDownloadUrl,
  getDrivePreviewUrl,
  getDriveViewUrl,
  isPreviewableMime
} from '../../lib/format.js';

export default function FilePreviewModal({ file, onClose }) {
  if (!file) {
    return null;
  }

  const canPreview = isPreviewableMime(file.mime);

  return (
    <Modal labelledBy="file-preview-title" onClose={onClose}>
      <div className="modal-preview">
        <div className="modal-header">
          <div style={{ minWidth: 0 }}>
            <h2 id="file-preview-title" className="modal-title">
              {file.nama}
            </h2>
            <span className="form-hint">
              {formatUkuranFile(file.ukuran)}
            </span>
          </div>
          <div className="file-actions">
            <a
              href={getDriveViewUrl(file.drive_file_id)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary btn-sm"
            >
              <ExternalLink size={14} aria-hidden="true" />
              Buka di Drive
            </a>
            <a
              href={getDriveDownloadUrl(file.drive_file_id)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary btn-sm"
            >
              <Download size={14} aria-hidden="true" />
              Unduh
            </a>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onClose}
              aria-label="Tutup pratinjau"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="preview-notice">
          <span>
            Jika pratinjau tidak muncul karena browser memakai akun Google lain, gunakan tombol Buka di Drive.
          </span>
          <a
            href={getDriveViewUrl(file.drive_file_id)}
            target="_blank"
            rel="noopener noreferrer"
            className="table-link"
          >
            Buka di Drive
          </a>
        </div>

        {canPreview ? (
          <iframe
            title={`Pratinjau ${file.nama}`}
            src={getDrivePreviewUrl(file.drive_file_id)}
            className="preview-frame"
          />
        ) : (
          <div className="empty-state">
            <FileText size={28} aria-hidden="true" />
            <h3 className="empty-state-title">Pratinjau langsung tidak tersedia</h3>
            <p className="empty-state-desc">
              Jenis file ini tidak bisa ditampilkan di sini. Buka di Google Drive atau unduh.
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '8px' }}>
              <a
                href={getDriveViewUrl(file.drive_file_id)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary"
              >
                <ExternalLink size={15} aria-hidden="true" />
                Buka di Drive
              </a>
              <a
                href={getDriveDownloadUrl(file.drive_file_id)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary"
              >
                <Download size={15} aria-hidden="true" />
                Unduh File
              </a>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
