'use client';

import Link from 'next/link';
import { useState } from 'react';

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur border-b border-slate-200 shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          {/* Logo & Nama Aplikasi */}
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-emerald-600 flex items-center justify-center text-white font-bold shadow-xs">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
            </div>
            <div>
              <span className="text-lg font-extrabold text-slate-900 tracking-tight">
                Trash<span className="text-emerald-600">Pay</span>
              </span>
              <p className="text-[10px] text-slate-500 -mt-1 font-medium">
                e-Bank Sampah Digital
              </p>
            </div>
          </Link>

          {/* Menu Navigasi Desktop */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#beranda" className="hover:text-emerald-600 transition">Beranda</a>
            <a href="#tentang" className="hover:text-emerald-600 transition">Tentang</a>
            <a href="#alur" className="hover:text-emerald-600 transition">Mekanisme 3R</a>
            <a href="#lokasi" className="hover:text-emerald-600 transition">Lokasi</a>
            <a href="#helpdesk" className="hover:text-emerald-600 transition">Helpdesk</a>
          </nav>

          {/* Tombol Daftar & Login */}
          <div className="hidden md:flex items-center gap-3">
            <Link
              href="/register"
              className="px-4 py-2 text-sm font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg border border-emerald-200 transition"
            >
              Daftar Nasabah
            </Link>
            <Link
              href="/login"
              className="px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-xs transition"
            >
              Login
            </Link>
          </div>

          {/* Tombol Menu Mobile */}
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            className="md:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            aria-label="Toggle Menu"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d={menuOpen ? 'M6 18L18 6M6 6l12 12' : 'M4 6h16M4 12h16M4 18h16'} />
            </svg>
          </button>
        </div>

        {/* Dropdown Menu Mobile */}
        {menuOpen && (
          <div className="md:hidden py-3 border-t border-slate-100 space-y-2 text-sm">
            <a href="#beranda" onClick={() => setMenuOpen(false)} className="block py-1.5 text-slate-700 hover:text-emerald-600">Beranda</a>
            <a href="#tentang" onClick={() => setMenuOpen(false)} className="block py-1.5 text-slate-700 hover:text-emerald-600">Tentang</a>
            <a href="#alur" onClick={() => setMenuOpen(false)} className="block py-1.5 text-slate-700 hover:text-emerald-600">Mekanisme 3R</a>
            <a href="#lokasi" onClick={() => setMenuOpen(false)} className="block py-1.5 text-slate-700 hover:text-emerald-600">Lokasi</a>
            <a href="#helpdesk" onClick={() => setMenuOpen(false)} className="block py-1.5 text-slate-700 hover:text-emerald-600">Helpdesk</a>
            <div className="pt-2 flex gap-2">
              <Link href="/register" className="flex-1 text-center py-2 font-semibold text-emerald-700 bg-emerald-50 rounded-lg">
                Daftar
              </Link>
              <Link href="/login" className="flex-1 text-center py-2 font-semibold text-white bg-emerald-600 rounded-lg">
                Login
              </Link>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}