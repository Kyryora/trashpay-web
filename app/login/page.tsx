'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    const { data, error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      setErrorMsg('Email atau password salah: ' + error.message);
      setLoading(false);
      return;
    }

    if (data.user) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', data.user.id)
        .single();

      if (profile?.role === 'bank_sampah') {
        router.push('/dashboard/bank-sampah');
      } else if (profile?.role === 'admin') {
        router.push('/dashboard/admin');
      } else {
        router.push('/dashboard/masyarakat');
      }
    }
  };

  return (
    <main className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <form onSubmit={handleLogin} className="w-full max-w-md bg-white p-8 rounded-xl shadow border">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Masuk ke TrashPay</h1>

        {errorMsg && <p className="mb-4 p-3 bg-red-50 text-red-600 text-sm rounded">{errorMsg}</p>}

        <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full border rounded-lg p-2.5 mb-4 text-gray-900"
        />

        <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
        <input
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full border rounded-lg p-2.5 mb-6 text-gray-900"
        />

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-emerald-600 text-white py-2.5 rounded-lg font-medium hover:bg-emerald-700 disabled:opacity-50"
        >
          {loading ? 'Memeriksa Akun...' : 'Masuk'}
        </button>

        <p className="text-sm text-gray-600 mt-4 text-center">
          Belum punya akun?{' '}
          <Link href="/register" className="text-emerald-600 font-medium hover:underline">
            Daftar di sini
          </Link>
        </p>
      </form>
    </main>
  );
}