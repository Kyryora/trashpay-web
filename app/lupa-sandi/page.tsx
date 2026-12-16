'use client';

import Link from 'next/link';
import { useState } from 'react';
import { supabase } from '../../lib/supabase';

function samarkanEmail(email: string): string {
  const [nama, domain] = email.split('@');
  if (!nama || !domain) return email;
  if (nama.length <= 2) return `${nama[0]}***@${domain}`;
  return `${nama.slice(0, 2)}***@${domain}`;
}

export default function LupaSandiPage() {
  const [identifier, setIdentifier] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleKirimReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const cleanIdentifier = identifier.trim();
      if (!cleanIdentifier) {
        throw new Error('Silakan masukkan username atau alamat email Anda.');
      }

      const isEmailInput = cleanIdentifier.includes('@');
      let targetEmail = cleanIdentifier.toLowerCase();

      // Cari akun lewat RPC agar pengguna bisa memakai Username maupun Email
      const { data: akunList, error: rpcError } = await supabase.rpc('cari_akun_login', {
        p_identifier: cleanIdentifier,
      });

      if (!rpcError) {
        const akun = Array.isArray(akunList) ? akunList[0] : akunList;
        if (!akun || !akun.email) {
          if (isEmailInput) {
            throw new Error('Alamat email salah atau belum terdaftar.');
          } else {
            throw new Error('Username salah atau tidak ditemukan.');
          }
        }
        targetEmail = akun.email;
      } else if (!isEmailInput) {
        throw new Error('Masukkan alamat email yang terdaftar untuk mengatur ulang kata sandi.');
      }

      const redirectUrl = `${window.location.origin}/reset-password`;

      const { error: resetError } = await supabase.auth.resetPasswordForEmail(targetEmail, {
        redirectTo: redirectUrl,
      });

      if (resetError) {
        if (resetError.message.toLowerCase().includes('rate limit')) {
          throw new Error(
            'Terlalu banyak permintaan reset sandi. Silakan tunggu beberapa menit lalu coba lagi.'
          );
        }
        throw new Error(resetError.message);
      }

      setSuccessMsg(
        `Tautan atur ulang kata sandi telah dikirim ke email ${samarkanEmail(
          targetEmail
        )}. Silakan periksa kotak masuk atau folder Spam Anda.`
      );
      setIdentifier('');
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal mengirim tautan atur ulang kata sandi. Silakan coba kembali.';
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
              PEMULIHAN AKUN
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold leading-snug">
              Atur Ulang Kata Sandi Akun TrashPay Anda
            </h1>
            <p className="text-sm text-emerald-100/90 leading-relaxed">
              Masukkan <strong>Username</strong> atau <strong>Alamat Email</strong> yang terdaftar. Kami akan mengirimkan tautan resmi ke email Anda untuk membuat kata sandi baru.
            </p>
          </div>
        </div>

        <p className="hidden lg:block text-xs text-emerald-100/75">
          &copy; 2026 TrashPay — e-Bank Sampah Digital.
        </p>
      </div>

      {/* Panel Kanan: Form Lupa Sandi */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-7 sm:p-8 space-y-5">
          <div>
            <Link href="/login" className="text-xs font-semibold text-emerald-600 hover:underline">
              &larr; Kembali ke Halaman Login
            </Link>
            <h2 className="text-2xl font-extrabold text-slate-900 mt-3">Lupa Kata Sandi</h2>
            <p className="text-sm text-slate-500 mt-1">
              Masukkan username atau email akun Anda untuk menerima link reset kata sandi.
            </p>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold leading-relaxed">
              {successMsg}
            </div>
          )}

          <form onSubmit={handleKirimReset} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Username atau Alamat Email
              </label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Contoh: Rizky Wicaksono atau nama@gmail.com"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:border-emerald-600"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-sm font-bold rounded-xl shadow-xs transition cursor-pointer"
            >
              {loading ? 'Mengirim Tautan...' : 'Kirim Link Reset Kata Sandi'}
            </button>
          </form>

          <p className="text-center text-xs text-slate-600 pt-2 border-t border-slate-100">
            Sudah ingat kata sandi Anda?{' '}
            <Link href="/login" className="font-bold text-emerald-600 hover:underline">
              Masuk di sini
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}