'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export type AppRole = 'masyarakat' | 'bank_sampah' | 'admin';

const ROLE_DASHBOARD_PATH: Record<AppRole, string> = {
  admin: '/dashboard/admin',
  bank_sampah: '/dashboard/bank-sampah',
  masyarakat: '/dashboard/masyarakat',
};

function normalizeRole(raw?: unknown): AppRole | null {
  if (typeof raw !== 'string') return null;
  const val = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (val === 'admin') return 'admin';
  if (val === 'bank_sampah') return 'bank_sampah';
  if (val === 'masyarakat') return 'masyarakat';
  return null;
}

interface RoleGuardProps {
  allowedRole: AppRole;
  children: React.ReactNode;
}

export default function RoleGuard({ allowedRole, children }: RoleGuardProps) {
  const router = useRouter();
  const [status, setStatus] = useState<'checking' | 'authorized' | 'redirecting'>('checking');

  useEffect(() => {
    let isMounted = true;

    const verifikasiAkses = async () => {
      try {
        const { data: authData, error: authErr } = await supabase.auth.getUser();

        // Belum login / sesi habis -> arahkan ke /login
        if (authErr || !authData.user) {
          if (isMounted) setStatus('redirecting');
          router.replace('/login');
          return;
        }

        // Ambil peran asli dari tabel profiles (sumber kebenaran utama)
        const { data: profile, error: profileErr } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', authData.user.id)
          .single();

        const roleUser = !profileErr ? normalizeRole(profile?.role) : null;

        if (!roleUser) {
          if (isMounted) setStatus('redirecting');
          router.replace('/login');
          return;
        }

        // Peran tidak sesuai halaman -> alihkan ke dashboard milik peran aslinya
        if (roleUser !== allowedRole) {
          if (isMounted) setStatus('redirecting');
          router.replace(ROLE_DASHBOARD_PATH[roleUser]);
          return;
        }

        if (isMounted) {
          setStatus('authorized');
        }
      } catch {
        if (isMounted) setStatus('redirecting');
        router.replace('/login');
      }
    };

    void verifikasiAkses();

    return () => {
      isMounted = false;
    };
  }, [allowedRole, router]);

  // Jangan render isi dashboard sebelum peran dipastikan sesuai
  if (status !== 'authorized') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center px-6 text-center">
        <div className="w-10 h-10 rounded-full border-4 border-emerald-200 border-t-emerald-600 animate-spin" />
        <p className="mt-4 text-sm font-bold text-slate-700">
          {status === 'redirecting'
            ? 'Akses ditolak. Mengalihkan ke dashboard sesuai peran Anda...'
            : 'Memverifikasi hak akses akun...'}
        </p>
      </div>
    );
  }

  return <>{children}</>;
}