'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { supabase } from '../../lib/supabase';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) throw error;

      if (data.user) {
        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', data.user.id)
          .single();

        if (profileError) {
          router.push('/dashboard/masyarakat');
          return;
        }

        if (profile?.role === 'admin') {
          router.push('/dashboard/admin');
        } else if (profile?.role === 'bank_sampah') {
          router.push('/dashboard/bank-sampah');
        } else {
          router.push('/dashboard/masyarakat');
        }
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Email atau kata sandi salah.';
      setErrorMsg(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Panel Kiri: Branding & Informasi Portal */}
      <div className="lg:w-5/12 bg-linear-to-br from-emerald-800 via-emerald-700 to-teal-700 text-white p-8 lg:p-12 flex flex-col justify-between">
        <div>
          <Link href="/" className="inline-flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-white/15 flex items-center justify-center font-bold">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
            </div>
            <span className="text-xl font-extrabold tracking-tight">
              Trash<span className="text-amber-300">Pay</span>
            </span>
          </Link>

          <div className="mt-12 space-y-4">
            <span className="inline-block px-3 py-1 rounded-full bg-white/15 text-emerald-100 text-xs font-semibold">
              PORTAL LAYANAN TERPADU
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold leading-snug">
              Kelola Setoran Sampah &amp; Pantau Poin Reward dalam Satu Akun
            </h1>
            <p className="text-sm text-emerald-100 leading-relaxed">
              Masuk sesuai peran Anda sebagai Nasabah Masyarakat, Petugas Unit Bank Sampah, maupun Administrator untuk mengakses fitur pemindaian AI 3R dan validasi transaksi.
            </p>
          </div>
        </div>

        <div className="hidden lg:block pt-8 border-t border-white/15 text-xs text-emerald-100/80 space-y-1">
          <p className="font-semibold text-white">Butuh bantuan akses akun?</p>
          <p>
            Kunjungi halaman{' '}
            <Link href="/#helpdesk" className="underline text-amber-300 hover:text-amber-200">
              Helpdesk TrashPay
            </Link>{' '}
            untuk panduan pemulihan akun.
          </p>
        </div>
      </div>

      {/* Panel Kanan: Formulir Login */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-7 sm:p-8 space-y-6">
          <div>
            <Link href="/" className="text-xs font-semibold text-emerald-600 hover:underline">
              &larr; Kembali ke Beranda
            </Link>
            <h2 className="text-2xl font-extrabold text-slate-900 mt-3">Masuk ke TrashPay</h2>
            <p className="text-sm text-slate-500 mt-1">
              Masukkan email dan kata sandi yang telah terdaftar.
            </p>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Alamat Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Kata Sandi
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 pr-16"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500 hover:text-emerald-600"
                >
                  {showPassword ? 'Sembunyi' : 'Lihat'}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-sm font-bold rounded-xl shadow-xs transition cursor-pointer"
            >
              {loading ? 'Memverifikasi Akun...' : 'Masuk Sekarang'}
            </button>
          </form>

          <p className="text-center text-xs text-slate-600 pt-2 border-t border-slate-100">
            Belum memiliki akun nasabah?{' '}
            <Link href="/register" className="font-bold text-emerald-600 hover:underline">
              Daftar di sini
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}