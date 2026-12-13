'use client';

import { useEffect } from 'react';

interface LogoutConfirmModalProps {
  isOpen: boolean;
  target: 'login' | 'beranda' | null;
  loading?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export default function LogoutConfirmModal({
  isOpen,
  target,
  loading = false,
  onClose,
  onConfirm,
}: LogoutConfirmModalProps) {
  useEffect(() => {
    if (!isOpen || loading) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, loading, onClose]);

  if (!isOpen || !target) return null;

  const keBeranda = target === 'beranda';

  return (
    <div
      onClick={() => !loading && onClose()}
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-xl space-y-4"
      >
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0 mt-0.5">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9"
              />
            </svg>
          </div>

          <div className="space-y-1">
            <span className="inline-block px-2.5 py-0.5 text-[11px] font-bold bg-rose-100 text-rose-700 rounded">
              {keBeranda ? 'KELUAR KE BERANDA' : 'KONFIRMASI LOG OUT'}
            </span>
            <h3 className="text-lg font-extrabold text-slate-900 pt-1">
              Apakah Anda yakin ingin log out?
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              {keBeranda
                ? 'Kembali ke beranda utama akan mengeluarkan Anda dari sesi akun saat ini (Log Out).'
                : 'Sesi Anda akan diakhiri dan Anda perlu login kembali untuk mengakses portal ini.'}
            </p>
          </div>
        </div>

        <div className="flex gap-3 pt-2">
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-700 text-xs font-bold rounded-xl transition cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:bg-rose-400 text-white text-xs font-bold rounded-xl transition cursor-pointer"
          >
            {loading
              ? 'Memproses...'
              : keBeranda
              ? 'Ya, Log Out & Ke Beranda'
              : 'Ya, Log Out'}
          </button>
        </div>
      </div>
    </div>
  );
}