'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

export default function RegisterPage() {
  const router = useRouter();
  const [nama, setNama] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('masyarakat');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    const { data, error } = await supabase.auth.signUp({ email, password });

    if (error) {
      setErrorMsg(error.message);
      setLoading(false);
      return;
    }

    if (data.user) {
      const { error: profileError } = await supabase.from('profiles').insert([
        {
          id: data.user.id,
          nama,
          email,
          role,
          saldo_poin: 0,
        },
      ]);

      if (profileError) {
        setErrorMsg(profileError.message);
        setLoading(false);
        return;
      }

      alert('Registrasi berhasil! Silakan login.');
      router.push('/login');
    }
  };

  return (
    <main className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <form onSubmit={handleRegister} className="w-full max-w-md bg-white p-8 rounded-xl shadow border">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Daftar Akun TrashPay</h1>

        {errorMsg && <p className="mb-4 p-3 bg-red-50 text-red-600 text-sm rounded">{errorMsg}</p>}

        <label className="block text-sm font-medium text-gray-700 mb-1">Nama Lengkap</label>
        <input
          type="text"
          required
          value={nama}
          onChange={(e) => setNama(e.target.value)}
          className="w-full border rounded-lg p-2.5 mb-4 text-gray-900"
          placeholder="Contoh: Rizky Wicaksono"
        />

        <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full border rounded-lg p-2.5 mb-4 text-gray-900"
          placeholder="nama@email.com"
        />

        <label className="block text-sm font-medium text-gray-700 mb-1">Password (min. 6 karakter)</label>
        <input
          type="password"
          required
          minLength={6}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full border rounded-lg p-2.5 mb-4 text-gray-900"
        />

        <label className="block text-sm font-medium text-gray-700 mb-1">Peran Pengguna (Untuk Pengujian)</label>
        <select
          value={role}
          onChange={(e) => setRole(e.target.value)}
          className="w-full border rounded-lg p-2.5 mb-6 text-gray-900 bg-white"
        >
          <option value="masyarakat">Masyarakat (Penyetor Sampah)</option>
          <option value="bank_sampah">Petugas Bank Sampah</option>
          <option value="admin">Admin TrashPay</option>
        </select>

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-emerald-600 text-white py-2.5 rounded-lg font-medium hover:bg-emerald-700 disabled:opacity-50"
        >
          {loading ? 'Memproses...' : 'Daftar Sekarang'}
        </button>

        <p className="text-sm text-gray-600 mt-4 text-center">
          Sudah punya akun?{' '}
          <Link href="/login" className="text-emerald-600 font-medium hover:underline">
            Login di sini
          </Link>
        </p>
      </form>
    </main>
  );
}