'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';

export default function ResetPasswordPage() {
  const router = useRouter();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [checkingSession, setCheckingSession] = useState(true);
  const [sessionValid, setSessionValid] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    let isMounted = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!isMounted) return;
      if (event === 'PASSWORD_RECOVERY' || Boolean(session)) {
        setSessionValid(true);
        setCheckingSession(false);
      }
    });

    const verifikasiLinkPemulihan = async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const code = params.get('code');

        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (!error && isMounted) {
            setSessionValid(true);
            setCheckingSession(false);
            return;
          }
        }

        const { data } = await supabase.auth.getSession();
        if (data.session && isMounted) {
          setSessionValid(true);
          setCheckingSession(false);
          return;
        }

        // Beri jeda singkat untuk memproses token hash di URL
        setTimeout(async () => {
          if (!isMounted) return;
          const { data: retryData } = await supabase.auth.getSession();
          if (retryData.session) {
            setSessionValid(true);
          }
          setCheckingSession(false);
        }, 1200);
      } catch {
        if (isMounted) setCheckingSession(false);
      }
    };

    verifikasiLinkPemulihan();

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleSimpanSandiBaru = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      if (newPassword.length < 6) {
        throw new Error('Kata sandi baru minimal harus terdiri dari 6 karakter.');
      }

      if (newPassword !== confirmPassword) {
        throw new Error('Konfirmasi kata sandi tidak cocok. Periksa kembali ketikan Anda.');
      }

      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        throw new Error(error.message);
      }

      // Keluarkan sesi sementara agar pengguna masuk ulang dengan sandi barunya
      await supabase.auth.signOut();

      setSuccessMsg(
        'Kata sandi berhasil diperbarui! Mengalihkan Anda ke halaman Login...'
      );

      setTimeout(() => {
        router.push('/login');
      }, 1800);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal memperbarui kata sandi. Silakan minta tautan reset ulang.';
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
              KEAMANAN AKUN
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold leading-snug">
              Buat Kata Sandi Baru untuk Akun Anda
            </h1>
            <p className="text-sm text-emerald-100/90 leading-relaxed">
              Gunakan kombinasi kata sandi yang kuat dan mudah Anda ingat untuk melindungi saldo poin dan riwayat transaksi TrashPay Anda.
            </p>
          </div>
        </div>

        <p className="hidden lg:block text-xs text-emerald-100/75">
          &copy; 2026 TrashPay — e-Bank Sampah Digital.
        </p>
      </div>

      {/* Panel Kanan: Form Kata Sandi Baru */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-7 sm:p-8 space-y-5">
          <div>
            <h2 className="text-2xl font-extrabold text-slate-900">Atur Kata Sandi Baru</h2>
            <p className="text-sm text-slate-500 mt-1">
              Masukkan kata sandi baru minimal 6 karakter.
            </p>
          </div>

          {checkingSession ? (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-600 text-center">
              Memverifikasi tautan pemulihan akun...
            </div>
          ) : !sessionValid ? (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold space-y-3">
              <p>
                Tautan atur ulang kata sandi tidak valid atau sudah kedaluwarsa. Silakan ajukan permintaan reset sandi yang baru.
              </p>
              <Link
                href="/lupa-sandi"
                className="inline-block px-4 py-2 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700 transition"
              >
                Minta Link Reset Baru &rarr;
              </Link>
            </div>
          ) : (
            <>
              {errorMsg && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  {errorMsg}
                </div>
              )}

              {successMsg && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                  {successMsg}
                </div>
              )}

              <form onSubmit={handleSimpanSandiBaru} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Kata Sandi Baru
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimal 6 karakter"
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

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Ulangi Kata Sandi Baru
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ketik ulang kata sandi baru"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-sm font-bold rounded-xl shadow-xs transition cursor-pointer"
                >
                  {loading ? 'Menyimpan Kata Sandi...' : 'Simpan Kata Sandi Baru'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}