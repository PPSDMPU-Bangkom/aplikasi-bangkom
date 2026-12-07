import React from 'react';
import { FILE_INPUT_ACCEPT } from '../lib/format.js';

// Tombol pilih file. Input aslinya hanya disembunyikan secara visual supaya tetap bisa di-Tab.
export default function FileButton({ onChange, disabled, multiple = true, children }) {
  return (
    <label className="btn btn-secondary btn-sm file-btn">
      {children}
      <input
        type="file"
        className="file-input"
        accept={FILE_INPUT_ACCEPT}
        multiple={multiple}
        onChange={onChange}
        disabled={disabled}
      />
    </label>
  );
}
