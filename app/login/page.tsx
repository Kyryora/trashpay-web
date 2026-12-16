'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { supabase } from '../../lib/supabase';

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const arahkanSesuaiRole = (role: string) => {
    if (role === 'admin') {
      router.push('/dashboard/admin');
    } else if (role === 'bank_sampah') {
      router.push('/dashboard/bank-sampah');
    } else {
      router.push('/dashboard/masyarakat');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    try {
      const cleanIdentifier = identifier.trim();
      if (!cleanIdentifier) {
        throw new Error('Silakan masukkan username atau alamat email Anda.');
      }

      const isEmailInput = cleanIdentifier.includes('@');

      // 1. Cari akun berdasarkan Username atau Email lewat RPC Supabase
      const { data: akunList, error: rpcError } = await supabase.rpc('cari_akun_login', {
        p_identifier: cleanIdentifier,
      });

      if (rpcError) {
        // Fallback jika RPC belum dijalankan di SQL Editor Supabase
        if (!isEmailInput) {
          throw new Error(
            'Fungsi login dengan username belum diaktifkan di database. Jalankan SQL RPC cari_akun_login di Supabase atau masuk menggunakan email.'
          );
        }

        const { data: signInData, error: signInErr } = await supabase.auth.signInWithPassword({
          email: cleanIdentifier.toLowerCase(),
          password,
        });

        if (signInErr) {
          throw new Error('Alamat email atau password salah.');
        }

        if (signInData.user) {
          const { data: prof } = await supabase
            .from('profiles')
            .select('role')
            .eq('id', signInData.user.id)
            .maybeSingle();
          const role = prof?.role || signInData.user.user_metadata?.role || 'masyarakat';
          arahkanSesuaiRole(role);
        }
        return;
      }

      const akun = Array.isArray(akunList) ? akunList[0] : akunList;

      // 2. Jika akun tidak ditemukan -> bedakan pesan "Alamat email salah" vs "Username salah"
      if (!akun || !akun.email) {
        if (isEmailInput) {
          throw new Error('Alamat email salah atau belum terdaftar.');
        } else {
          throw new Error('Username salah atau tidak ditemukan.');
        }
      }

      // 3. Autentikasi kata sandi menggunakan email akun yang ditemukan
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: akun.email,
        password,
      });

      if (authError) {
        if (authError.message.toLowerCase().includes('email not confirmed')) {
          throw new Error('Email akun belum diverifikasi. Silakan cek kotak masuk email Anda.');
        }
        throw new Error('Kata Sandi salah. Silakan periksa kembali kata sandi Anda.');
      }

      // 4. Arahkan ke dashboard sesuai peran (Masyarakat / Bank Sampah / Admin)
      if (authData.user) {
        const { data: prof } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', authData.user.id)
          .maybeSingle();

        const roleFinal =
          prof?.role || akun.role || authData.user.user_metadata?.role || 'masyarakat';
        arahkanSesuaiRole(roleFinal);
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Gagal masuk ke akun. Silakan coba kembali.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Panel Kiri */}
      <div className="lg:w-5/12 bg-linear-to-br from-emerald-800 via-emerald-700 to-teal-700 text-white p-8 lg:p-12 flex flex-col justify-between">
        <div>
          <Link href="/" className="inline-block">
            <span className="text-2xl font-extrabold tracking-tight">
              Trash<span className="text-amber-300">Pay</span>
            </span>
          </Link>

          <div className="mt-12 space-y-4">
            <span className="inline-block px-3 py-1 rounded-full bg-white/15 text-emerald-100 text-xs font-semibold">
              PORTAL TERPADU TRASHPAY
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold leading-snug">
              Kelola Tabungan Sampah &amp; Poin Reward dalam Satu Akun
            </h1>
            <p className="text-sm text-emerald-100/90 leading-relaxed">
              Masuk menggunakan <strong>Username</strong> atau <strong>Alamat Email</strong> Anda. Sistem akan otomatis mengarahkan ke Portal Masyarakat, Unit Bank Sampah, atau Admin.
            </p>
          </div>
        </div>

        <p className="hidden lg:block text-xs text-emerald-100/75">
          &copy; 2026 TrashPay — Bank Sampah Digital.
        </p>
      </div>

      {/* Panel Kanan: Form Login */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-7 sm:p-8 space-y-5">
          <div>
            <Link href="/" className="text-xs font-semibold text-emerald-600 hover:underline">
              &larr; Kembali ke Beranda
            </Link>
            <h2 className="text-2xl font-extrabold text-slate-900 mt-3">Masuk ke TrashPay</h2>
            <p className="text-sm text-slate-500 mt-1">
              Gunakan username atau email yang terdaftar pada akun Anda.
            </p>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Username atau Alamat Email
              </label>
              <input
                type="text"
                required
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Masukkan Username/Email"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Kata Sandi
                </label>
                <Link
                  href="/lupa-sandi"
                  className="text-xs font-bold text-emerald-600 hover:underline"
                >
                  Lupa kata sandi?
                </Link>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  className="w-full px-3.5 py-2.5 pr-16 text-sm rounded-xl border border-slate-300 focus:outline-none focus:border-emerald-600"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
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
              {loading ? 'Memeriksa Akun...' : 'Masuk Sekarang'}
            </button>
          </form>

          <p className="text-center text-xs text-slate-600 pt-2 border-t border-slate-100">
            Belum memiliki akun?{' '}
            <Link href="/register" className="font-bold text-emerald-600 hover:underline">
              Daftar akun baru
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}