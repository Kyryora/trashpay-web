'use client';

import { useEffect, useState } from 'react';

interface SplashIntroProps {
  logoSrc?: string;
  onStartExit?: () => void;
}

export default function SplashIntro({
  logoSrc = '/logo.png',
  onStartExit,
}: SplashIntroProps) {
  const [isExiting, setIsExiting] = useState(false);
  const [isDone, setIsDone] = useState(false);

  useEffect(() => {
    if (!isDone) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isDone]);

  if (isDone) return null;

  const handleTapLogo = () => {
    if (isExiting) return;
    setIsExiting(true);
    onStartExit?.();
    setTimeout(() => {
      setIsDone(true);
    }, 650);
  };

  return (
    <div
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-linear-to-br from-emerald-900 via-emerald-800 to-teal-800 text-white px-6 select-none transition-all duration-700 ease-out ${
        isExiting ? 'opacity-0 scale-105 pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      <style>{`
        @keyframes floatLogo {
          0%, 100% {
            transform: translateY(0px);
          }
          50% {
            transform: translateY(-10px);
          }
        }
        @keyframes silhouetteWave {
          0% {
            transform: scale(0.98);
            opacity: 0.75;
            filter: brightness(0) invert(1) drop-shadow(0 0 8px rgba(253, 224, 71, 0.9));
          }
          75% {
            transform: scale(1.24);
            opacity: 0;
            filter: brightness(0) invert(1) blur(2px);
          }
          100% {
            transform: scale(1.24);
            opacity: 0;
          }
        }
        @keyframes logoContourGlow {
          0%, 100% {
            filter: drop-shadow(0 0 6px rgba(255, 255, 255, 0.25))
                    drop-shadow(0 0 14px rgba(253, 224, 71, 0.35));
          }
          50% {
            filter: drop-shadow(0 0 12px rgba(255, 255, 255, 0.45))
                    drop-shadow(0 0 24px rgba(253, 224, 71, 0.8));
          }
        }
        @keyframes fadeSlideUp {
          0% {
            opacity: 0;
            transform: translateY(16px);
          }
          100% {
            opacity: 1;
            transform: translateY(0);
          }
        }
        .splash-float {
          animation: floatLogo 3.2s ease-in-out infinite;
        }
        .splash-silhouette-wave {
          animation: silhouetteWave 2.4s cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
        .splash-silhouette-wave-delay {
          animation: silhouetteWave 2.4s cubic-bezier(0.22, 1, 0.36, 1) 1.2s infinite;
        }
        .splash-logo-glow {
          animation: logoContourGlow 2.8s ease-in-out infinite;
        }
        .splash-text-in {
          animation: fadeSlideUp 0.8s ease-out forwards;
        }
      `}</style>

      {/* Dekorasi Cahaya Latar */}
      <div className="absolute w-80 h-80 rounded-full bg-emerald-400/15 blur-3xl pointer-events-none" />

      {/* Konten Tengah */}
      <div className="relative flex flex-col items-center text-center max-w-md">
        {/* Tombol Logo Interaktif dengan Gelombang Mengikuti Bentuk Logo */}
        <button
          type="button"
          onClick={handleTapLogo}
          aria-label="Tap logo untuk masuk ke Beranda TrashPay"
          className={`group relative flex items-center justify-center rounded-full focus:outline-none cursor-pointer transition-transform duration-500 ${
            isExiting ? 'scale-125' : 'hover:scale-105 active:scale-95'
          }`}
        >
          <div className="splash-float relative w-44 h-44 sm:w-52 sm:h-52 flex items-center justify-center">
            {/* Gelombang Siluet 1 (Persis Bentuk Logo) */}
            <img
              src={logoSrc}
              alt=""
              aria-hidden="true"
              className="splash-silhouette-wave absolute inset-0 w-full h-full object-contain pointer-events-none"
            />

            {/* Gelombang Siluet 2 (Jeda Susulan) */}
            <img
              src={logoSrc}
              alt=""
              aria-hidden="true"
              className="splash-silhouette-wave-delay absolute inset-0 w-full h-full object-contain pointer-events-none"
            />

            {/* Logo Utama dengan Cahaya Mengikuti Kontur PNG */}
            <img
              src={logoSrc}
              alt="Logo TrashPay"
              className="splash-logo-glow relative w-full h-full object-contain"
            />
          </div>
        </button>

        {/* Teks Sambutan */}
        <div className="splash-text-in mt-6 space-y-2.5">
          <span className="inline-block px-3 py-1 rounded-full bg-white/10 border border-white/15 text-emerald-100 text-[11px] font-bold tracking-wider uppercase">
            Bank Sampah Digital
          </span>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Selamat Datang di Trash<span className="text-amber-300">Pay</span>
          </h1>

          <p className="text-xs sm:text-sm text-emerald-100/85 leading-relaxed">
            Tap logo untuk masuk ke Beranda TrashPay.
          </p>
        </div>
      </div>
    </div>
  );
}