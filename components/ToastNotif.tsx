'use client';

import { useEffect, useRef } from 'react';

export interface ToastData {
  type: 'ok' | 'err';
  text: string;
  title?: string;
}

interface ToastNotifProps {
  notif: ToastData | null;
  onClose: () => void;
  duration?: number;
}

export default function ToastNotif({
  notif,
  onClose,
  duration = 5000,
}: ToastNotifProps) {
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!notif) return;
    const timer = setTimeout(() => {
      onCloseRef.current();
    }, duration);
    return () => clearTimeout(timer);
  }, [notif, duration]);

  if (!notif) return null;

  const isSuccess = notif.type === 'ok';

  return (
    <>
      <style>{`
        @keyframes toastSlideIn {
          0% {
            opacity: 0;
            transform: translateY(-16px) scale(0.96);
          }
          100% {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
        @keyframes toastProgress {
          0% {
            width: 100%;
          }
          100% {
            width: 0%;
          }
        }
      `}</style>

      <div
        key={`${notif.type}-${notif.text}`}
        role="alert"
        aria-live="assertive"
        style={{ animation: 'toastSlideIn 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards' }}
        className="fixed top-5 right-5 z-50 w-[calc(100vw-2.5rem)] max-w-sm bg-white/95 backdrop-blur-md border border-slate-200/90 rounded-2xl shadow-[0_20px_45px_-12px_rgba(15,23,42,0.22)] overflow-hidden"
      >
        <div className="p-4 flex items-start gap-3.5">
          {/* Ikon Status */}
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
              isSuccess
                ? 'bg-emerald-100 text-emerald-600'
                : 'bg-rose-100 text-rose-600'
            }`}
          >
            {isSuccess ? (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            ) : (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m0 3.75h.008v.008H12v-.008zm9-.75a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            )}
          </div>

          {/* Isi Pesan */}
          <div className="flex-1 min-w-0">
            <p className="text-xs font-extrabold text-slate-900">
              {notif.title || (isSuccess ? 'Berhasil!' : 'Perhatian')}
            </p>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed break-words">
              {notif.text}
            </p>
          </div>

          {/* Tombol Tutup */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup notifikasi"
            className="text-slate-400 hover:text-slate-700 hover:bg-slate-100 p-1 rounded-lg transition cursor-pointer shrink-0"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Garis Progress Waktu Otomatis */}
        <div className="h-1 w-full bg-slate-100">
          <div
            style={{ animation: `toastProgress ${duration}ms linear forwards` }}
            className={`h-full ${isSuccess ? 'bg-emerald-500' : 'bg-rose-500'}`}
          />
        </div>
      </div>
    </>
  );
}