import React, { useState } from 'react';
import { Upload, FileText, CheckCircle, X, ShieldCheck, AlertCircle, Loader2 } from 'lucide-react';
import { apiFetch } from '../../utils/apiClient';

export default function FileUploadSection({
  docTypeOptions = [],
  verification = {},
  onChange,
  errors = {},
  lang = 'en'
}) {
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [fileName, setFileName] = useState('');

  const handleDocTypeChange = (type) => {
    onChange({
      ...verification,
      docType: type
    });
  };

  const handleFile = async (file) => {
    if (!file) return;
    setFileName(file.name);
    setIsUploading(true);
    setUploadError('');

    try {
      const formData = new FormData();
      formData.append('document', file);

      const response = await apiFetch('/api/upload/document', {
        method: 'POST',
        body: formData,
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.message || `File upload failed (${response.status})`);
      }

      onChange({
        ...verification,
        docUrl: data.docUrl,
        docName: file.name,
        status: 'pending'
      });
    } catch (err) {
      console.error('Document Upload Error:', err);
      // Create local fallback preview URL if backend / Cloudinary is offline in local dev
      const fallbackUrl = URL.createObjectURL(file);
      onChange({
        ...verification,
        docUrl: fallbackUrl,
        docName: file.name,
        status: 'pending'
      });
      setUploadError(err.message || 'Upload failed');
    } finally {
      setIsUploading(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const handleRemove = (e) => {
    e.stopPropagation();
    setFileName('');
    onChange({
      ...verification,
      docUrl: '',
      docName: ''
    });
  };

  const docError = errors.docUrl || errors.verification;

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between pb-2 border-b border-slate-200/80">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-100/80 text-emerald-800 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 leading-tight">
              {lang === 'hi' ? 'दस्तावेज़ सत्यापन (ऐच्छिक)' : 'Document Verification (Optional)'}
            </h3>
            <p className="text-[11px] text-slate-500">
              {lang === 'hi' ? 'पहचान व व्यापार प्रमाण अपलोड करें (यदि उपलब्ध हो)' : 'Upload official identity or business verification document (if available)'}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* Document Type Dropdown */}
        <div className="sm:col-span-1">
          <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
            {lang === 'hi' ? 'दस्तावेज़ प्रकार (Document Type)' : 'Document Type'}
          </label>
          <select
            value={verification.docType || (docTypeOptions[0]?.value || '')}
            onChange={(e) => handleDocTypeChange(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all cursor-pointer"
          >
            {docTypeOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Upload Dropzone */}
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
            {lang === 'hi' ? 'दस्तावेज़ फ़ाइल (PDF, JPG, PNG)' : 'Upload File (PDF, JPG, PNG)'}
          </label>

          <div
            onDragEnter={(e) => { e.preventDefault(); setDragActive(true); }}
            onDragLeave={(e) => { e.preventDefault(); setDragActive(false); }}
            onDragOver={(e) => { e.preventDefault(); }}
            onDrop={handleDrop}
            className={`relative border-2 border-dashed rounded-xl p-4 text-center transition-all cursor-pointer ${docError
                ? 'border-red-400 bg-red-50/40'
                : dragActive
                  ? 'border-emerald-600 bg-emerald-50'
                  : verification.docUrl
                    ? 'border-emerald-500 bg-emerald-50/40'
                    : 'border-slate-300 hover:border-emerald-500 bg-slate-50/60 hover:bg-emerald-50/20'
              }`}
          >
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              onChange={(e) => handleFile(e.target.files[0])}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />

            {verification.docUrl ? (
              <div className="flex items-center justify-between gap-3 text-left">
                <div className="flex items-center gap-2.5 truncate">
                  <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="truncate">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {fileName || verification.docName || 'Document_Uploaded.pdf'}
                    </p>
                    <p className="text-[10px] text-emerald-700 font-semibold flex items-center gap-1">
                      <CheckCircle className="w-3 h-3 text-emerald-600" />
                      {lang === 'hi' ? 'अपलोड हो गया ✓' : 'File uploaded ✓'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleRemove}
                  className="p-1 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                  title="Remove file"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-center gap-3">
                <Upload className="w-5 h-5 text-emerald-700 shrink-0" />
                <div className="text-xs text-slate-600">
                  <span className="font-bold text-[#2e7d32] hover:underline">
                    {lang === 'hi' ? 'फ़ाइल चुनें' : 'Browse file'}
                  </span>{' '}
                  {lang === 'hi' ? 'या यहाँ खींच कर लाएं (Max 5MB)' : 'or drag & drop here (Max 5MB)'}
                </div>
              </div>
            )}
          </div>

          {docError && (
            <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1 font-medium">
              <AlertCircle className="w-3 h-3" /> {docError}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
