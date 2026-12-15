'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { supabase } from '../../lib/supabase';

const USERNAME_REGEX = /^[a-zA-Z0-9_ ]+$/;
const GMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@gmail\.com$/i;

export default function RegisterPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'ok' | 'taken' | 'invalid'>('idle');
  const [usernameHint, setUsernameHint] = useState('');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'masyarakat' | 'bank_sampah'>('masyarakat');

  // Lokasi otomatis khusus pendaftaran unit Bank Sampah
  const [alamatUnit, setAlamatUnit] = useState('');
  const [koordinatUnit, setKoordinatUnit] = useState<{ lat: number; lng: number } | null>(null);
  const [detectingLoc, setDetectingLoc] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Reset seluruh isian formulir saat berpindah peran (Masyarakat <-> Bank Sampah)
  const handleSwitchRole = (newRole: 'masyarakat' | 'bank_sampah') => {
    if (newRole === role) return;
    setRole(newRole);
    setUsername('');
    setUsernameStatus('idle');
    setUsernameHint('');
    setEmail('');
    setPassword('');
    setAlamatUnit('');
    setKoordinatUnit(null);
    setErrorMsg('');
    setSuccessMsg('');
  };

  const handleUsernameChange = (val: string) => {
    setUsername(val);
    const trimmed = val.trim();

    if (!val) {
      setUsernameStatus('idle');
      setUsernameHint('');
      return;
    }

    if (!trimmed) {
      setUsernameStatus('invalid');
      setUsernameHint('Username tidak boleh hanya berisi spasi.');
      return;
    }

    if (!USERNAME_REGEX.test(trimmed)) {
      setUsernameStatus('invalid');
      setUsernameHint('Username hanya boleh berisi huruf, angka, spasi, dan underscore (_).');
      return;
    }

    if (trimmed.length < 3) {
      setUsernameStatus('invalid');
      setUsernameHint('Username minimal terdiri dari 3 karakter.');
      return;
    }

    setUsernameStatus('idle');
    setUsernameHint('');
  };

  const cekKetersediaanUsername = async (rawUsername: string): Promise<boolean> => {
    const clean = rawUsername.trim().replace(/\s+/g, ' ');
    if (!clean || !USERNAME_REGEX.test(clean) || clean.length < 3) {
      return false;
    }

    setUsernameStatus('checking');
    const { data, error } = await supabase.rpc('cek_username_tersedia', {
      p_username: clean,
    });

    if (error) {
      const { data: existing } = await supabase
        .from('profiles')
        .select('id')
        .ilike('nama', clean)
        .limit(1);
      const tersedia = !existing || existing.length === 0;
      setUsernameStatus(tersedia ? 'ok' : 'taken');
      setUsernameHint(
        tersedia
          ? 'Username tersedia!'
          : 'Username sudah dipakai pengguna lain. Silakan cari username lain.'
      );
      return tersedia;
    }

    const tersedia = Boolean(data);
    setUsernameStatus(tersedia ? 'ok' : 'taken');
    setUsernameHint(
      tersedia
        ? 'Username tersedia!'
        : 'Username sudah dipakai pengguna lain. Silakan cari username lain.'
    );
    return tersedia;
  };

  const handleDeteksiLokasiDaftar = () => {
    if (!navigator.geolocation) {
      setErrorMsg('Browser tidak mendukung deteksi GPS otomatis.');
      return;
    }

    setDetectingLoc(true);
    setErrorMsg('');

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setKoordinatUnit({ lat, lng });

        try {
          const res = await fetch(
            `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=id`
          );
          const geo = await res.json();
          const bagian = [geo?.locality, geo?.city, geo?.principalSubdivision].filter(Boolean);
          if (bagian.length > 0) {
            setAlamatUnit(bagian.join(', '));
          } else if (!alamatUnit) {
            setAlamatUnit(`Lokasi Unit (${lat}, ${lng})`);
          }
        } catch {
          if (!alamatUnit) setAlamatUnit(`Lokasi Unit (${lat}, ${lng})`);
        } finally {
          setDetectingLoc(false);
        }
      },
      () => {
        setDetectingLoc(false);
        setErrorMsg('Gagal mengakses GPS. Ketik nama alamat unit Anda, sistem akan mencarinya otomatis saat daftar.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const cleanUsername = username.trim().replace(/\s+/g, ' ');
      const cleanEmail = email.trim().toLowerCase();

      // 1. Validasi format username (huruf, angka, spasi, underscore)
      if (!cleanUsername || !USERNAME_REGEX.test(cleanUsername)) {
        setUsernameStatus('invalid');
        setUsernameHint('Username hanya boleh berisi huruf, angka, spasi, dan underscore (_).');
        throw new Error('Username tidak valid. Gunakan hanya huruf, angka, spasi, dan underscore (_).');
      }

      if (cleanUsername.length < 3 || cleanUsername.length > 30) {
        setUsernameStatus('invalid');
        throw new Error('Username harus terdiri dari 3 hingga 30 karakter.');
      }

      // 2. Validasi email @gmail.com khusus Masyarakat
      if (role === 'masyarakat' && !GMAIL_REGEX.test(cleanEmail)) {
        throw new Error('Email masyarakat harus menggunakan @gmail.com.');
      }

      // 3. Cek ketersediaan username di database
      const tersedia = await cekKetersediaanUsername(cleanUsername);
      if (!tersedia) {
        throw new Error('Username sudah digunakan oleh akun lain. Silakan cari username lain.');
      }

      let finalAlamat = alamatUnit.trim();
      let finalLat = koordinatUnit?.lat ?? null;
      let finalLng = koordinatUnit?.lng ?? null;

      if (role === 'bank_sampah' && finalAlamat && (finalLat === null || finalLng === null)) {
        try {
          const geoRes = await fetch(
            `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
              finalAlamat
            )}`
          );
          const geoData = await geoRes.json();
          if (Array.isArray(geoData) && geoData.length > 0) {
            finalLat = Number(Number(geoData[0].lat).toFixed(6));
            finalLng = Number(Number(geoData[0].lon).toFixed(6));
            finalAlamat = geoData[0].display_name || finalAlamat;
          }
        } catch {
          // Abaikan jika geocoding gagal
        }
      }

      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            username: cleanUsername,
            nama: cleanUsername,
            role,
            alamat: role === 'bank_sampah' ? finalAlamat : '',
            latitude: role === 'bank_sampah' && finalLat !== null ? String(finalLat) : '',
            longitude: role === 'bank_sampah' && finalLng !== null ? String(finalLng) : '',
          },
        },
      });

      if (error) throw error;

      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        throw new Error('Alamat email ini sudah terdaftar. Silakan langsung masuk di halaman Login.');
      }

      if (data.user) {
        if (data.session) {
          const { error: profileError } = await supabase.from('profiles').upsert({
            id: data.user.id,
            username: cleanUsername,
            nama: cleanUsername,
            email: cleanEmail,
            role,
            alamat: role === 'bank_sampah' ? finalAlamat || null : null,
            latitude: role === 'bank_sampah' ? finalLat : null,
            longitude: role === 'bank_sampah' ? finalLng : null,
            saldo_poin: 0,
            status_verifikasi: true,
          });

          if (profileError) {
            if (profileError.message.toLowerCase().includes('unique')) {
              throw new Error('Username sudah digunakan oleh akun lain. Silakan cari username lain.');
            }
            throw new Error(profileError.message);
          }

          setSuccessMsg(
            `Akun dengan username "${cleanUsername}" berhasil didaftarkan! Mengalihkan ke dashboard...`
          );

          setTimeout(() => {
            router.push(role === 'bank_sampah' ? '/dashboard/bank-sampah' : '/dashboard/masyarakat');
          }, 1200);
        } else {
          setSuccessMsg(
            `Pendaftaran username "${cleanUsername}" berhasil! Silakan cek email untuk verifikasi (jika diperlukan), lalu masuk melalui halaman Login.`
          );
          setUsername('');
          setUsernameStatus('idle');
          setUsernameHint('');
          setEmail('');
          setPassword('');
          setAlamatUnit('');
          setKoordinatUnit(null);
        }
      }
    } catch (err: unknown) {
      const rawMessage =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Gagal mendaftarkan akun.';

      if (rawMessage.toLowerCase().includes('user already registered')) {
        setErrorMsg('Alamat email ini sudah terdaftar. Silakan langsung masuk melalui halaman Login.');
      } else {
        setErrorMsg(rawMessage);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Panel Kiri */}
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
              PENDAFTARAN AKUN BARU
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold leading-snug">
              Bergabung dalam Gerakan Pilah Sampah Digital
            </h1>
            <ul className="space-y-2.5 text-sm text-emerald-100 pt-2">
              <li className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-amber-400 text-slate-900 font-bold text-xs flex items-center justify-center">✓</span>
                Pemindaian klasifikasi sampah 3R berbasis AI
              </li>
              <li className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-amber-400 text-slate-900 font-bold text-xs flex items-center justify-center">✓</span>
                Pencatatan wadah bulking &amp; penjemputan terjadwal
              </li>
              <li className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-amber-400 text-slate-900 font-bold text-xs flex items-center justify-center">✓</span>
                Konversi poin reward ke saldo E-Wallet &amp; Voucher
              </li>
            </ul>
          </div>
        </div>

        <p className="hidden lg:block text-xs text-emerald-100/75">
          &copy; 2026 TrashPay — e-Bank Sampah Digital.
        </p>
      </div>

      {/* Panel Kanan: Form Registrasi */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-7 sm:p-8 space-y-5">
          <div>
            <Link href="/" className="text-xs font-semibold text-emerald-600 hover:underline">
              &larr; Kembali ke Beranda
            </Link>
            <h2 className="text-2xl font-extrabold text-slate-900 mt-3">Buat Akun TrashPay</h2>
            <p className="text-sm text-slate-500 mt-1">
              Pilih peran Anda dan lengkapi data pendaftaran di bawah ini.
            </p>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold space-y-2">
              <p>{successMsg}</p>
              <Link
                href="/login"
                className="inline-block px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700 transition"
              >
                Lanjut ke Halaman Login &rarr;
              </Link>
            </div>
          )}

          <form onSubmit={handleRegister} className="space-y-4">
            {/* Pilihan Peran */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Daftar Sebagai
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => handleSwitchRole('masyarakat')}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                    role === 'masyarakat'
                      ? 'border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-600/15'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <p className="text-xs font-extrabold text-slate-900">Masyarakat</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Nasabah penyetor sampah</p>
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchRole('bank_sampah')}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                    role === 'bank_sampah'
                      ? 'border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-600/15'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <p className="text-xs font-extrabold text-slate-900">Bank Sampah</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Unit pengelola &amp; penimbang</p>
                </button>
              </div>
            </div>

            {/* Input Username */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  {role === 'bank_sampah' ? 'Username Unit Bank Sampah' : 'Username'}
                </label>
                <span className="text-[10px] text-slate-400 font-medium">
                  Huruf, angka, spasi, underscore (_)
                </span>
              </div>
              <input
                type="text"
                required
                minLength={3}
                maxLength={30}
                value={username}
                onChange={(e) => handleUsernameChange(e.target.value)}
                onBlur={() => {
                  const trimmed = username.trim();
                  if (trimmed.length >= 3 && USERNAME_REGEX.test(trimmed)) {
                    cekKetersediaanUsername(trimmed);
                  }
                }}
                placeholder={
                  role === 'bank_sampah' ? 'Contoh: Bank Sampah Melati' : 'Contoh: Rizky W'
                }
                className={`w-full px-3.5 py-2.5 text-sm rounded-xl border focus:outline-none ${
                  usernameStatus === 'invalid' || usernameStatus === 'taken'
                    ? 'border-rose-400 focus:border-rose-600 bg-rose-50/30'
                    : usernameStatus === 'ok'
                    ? 'border-emerald-500 focus:border-emerald-600'
                    : 'border-slate-300 focus:border-emerald-600'
                }`}
              />
              {usernameStatus === 'checking' && (
                <p className="text-[11px] text-slate-500 mt-1">Memeriksa ketersediaan username...</p>
              )}
              {usernameHint && usernameStatus !== 'checking' && (
                <p
                  className={`text-[11px] font-semibold mt-1 ${
                    usernameStatus === 'ok' ? 'text-emerald-700' : 'text-rose-600'
                  }`}
                >
                  {usernameHint}
                </p>
              )}
            </div>

            {/* Lokasi Otomatis Khusus Bank Sampah */}
            {role === 'bank_sampah' && (
              <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800">
                    Lokasi Unit Bank Sampah
                  </label>
                  <button
                    type="button"
                    onClick={handleDeteksiLokasiDaftar}
                    disabled={detectingLoc}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-[11px] font-bold transition cursor-pointer"
                  >
                    {detectingLoc ? 'Mendeteksi...' : 'Deteksi GPS Otomatis'}
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={alamatUnit}
                  onChange={(e) => {
                    setAlamatUnit(e.target.value);
                    setKoordinatUnit(null);
                  }}
                  placeholder="Klik GPS di atas atau ketik nama jalan/kelurahan..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:outline-none focus:border-emerald-600"
                />
                {koordinatUnit && (
                  <p className="text-[11px] text-emerald-700 font-semibold">
                    ✓ Titik lokasi unit terkunci otomatis
                  </p>
                )}
              </div>
            )}

            {/* Input Email */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Alamat Email
                </label>
                {role === 'masyarakat' && (
                  <span className="text-[10px] text-emerald-700 font-bold">
                    Wajib @gmail.com
                  </span>
                )}
              </div>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={
                  role === 'masyarakat' ? 'nama@gmail.com' : 'unit@banksampah.id / @gmail.com'
                }
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Kata Sandi (Minimal 6 Karakter)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Buat kata sandi"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:border-emerald-600"
              />
            </div>

            <button
              type="submit"
              disabled={loading || usernameStatus === 'invalid' || usernameStatus === 'taken'}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-sm font-bold rounded-xl shadow-xs transition cursor-pointer"
            >
              {loading ? 'Mendaftarkan Akun...' : 'Daftar Sekarang'}
            </button>
          </form>

          <p className="text-center text-xs text-slate-600 pt-2 border-t border-slate-100">
            Sudah punya akun?{' '}
            <Link href="/login" className="font-bold text-emerald-600 hover:underline">
              Masuk di sini
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}