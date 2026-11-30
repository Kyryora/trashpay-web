'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

export default function AdminDashboard() {
  const router = useRouter();
  const [laporanPendapatan, setLaporanPendapatan] = useState<any[]>([]);
  const [pengajuanCair, setPengajuanCair] = useState<any[]>([]);
  const [logUserTerpilih, setLogUserTerpilih] = useState<any[]>([]);

  const loadAdminData = async () => {
    const { data: authData } = await supabase.auth.getUser();
    if (!authData.user) return router.push('/login');

    const { data: lap } = await supabase
      .from('transaksi_pendapatan')
      .select('*, wadah_bulking(id, user_id, jenis_sampah, profiles(nama, saldo_poin))')
      .eq('status_konversi', 'menunggu_konversi');
    setLaporanPendapatan(lap || []);

    const { data: cair } = await supabase
      .from('pengajuan_pencairan')
      .select('*, profiles(nama, email, saldo_poin)')
      .eq('status', 'pending');
    setPengajuanCair(cair || []);
  };

  useEffect(() => {
    loadAdminData();
  }, []);

  // FR-05 & FR-10 (BR-01): Konversi Pendapatan Terkonfirmasi menjadi Poin
  const handleSetujuiKonversi = async (trx: any) => {
    const userId = trx.wadah_bulking.user_id;
    const saldoLama = trx.wadah_bulking.profiles.saldo_poin || 0;
    // Rasio: Rp 10 = 1 Poin
    const poinBaru = Math.floor(trx.nominal_pendapatan / 10);

    await supabase
      .from('profiles')
      .update({ saldo_poin: saldoLama + poinBaru })
      .eq('id', userId);

    await supabase.from('log_poin').insert([
      { user_id: userId, jenis_aktivitas: `Konversi Setoran (${trx.berat_aktual}g)`, jumlah_poin: poinBaru },
    ]);

    await supabase.from('transaksi_pendapatan').update({ status_konversi: 'dikonversi' }).eq('id', trx.id);
    await supabase.from('wadah_bulking').update({ status: 'selesai' }).eq('id', trx.bulking_id);

    alert(`Berhasil menambahkan ${poinBaru} poin ke akun ${trx.wadah_bulking.profiles.nama}!`);
    loadAdminData();
  };

  // FR-06 (BR-02): Verifikasi Log Aktivitas Poin Pengguna
  const handleCekLog = async (userId: string) => {
    const { data } = await supabase
      .from('log_poin')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    setLogUserTerpilih(data || []);
  };

  // FR-06: Setujui Pencairan E-Wallet
  const handleSetujuiCair = async (item: any) => {
    const saldoSaatIni = item.profiles.saldo_poin || 0;
    if (saldoSaatIni < item.nominal_poin) {
      alert('Saldo poin pengguna tidak mencukupi!');
      return;
    }

    await supabase
      .from('profiles')
      .update({ saldo_poin: saldoSaatIni - item.nominal_poin })
      .eq('id', item.user_id);

    await supabase.from('log_poin').insert([
      {
        user_id: item.user_id,
        jenis_aktivitas: `Pencairan ${item.provider_ewallet} (${item.nomor_ewallet})`,
        jumlah_poin: -item.nominal_poin,
      },
    ]);

    await supabase.from('pengajuan_pencairan').update({ status: 'dicairkan' }).eq('id', item.id);

    alert('Pencairan reward disetujui & saldo poin terpotong!');
    setLogUserTerpilih([]);
    loadAdminData();
  };

  // FR-06: Tolak Pencairan E-Wallet
  const handleTolakCair = async (item: any) => {
    const alasan = prompt('Masukkan alasan penolakan (contoh: Log aktivitas tidak valid):');
    if (!alasan) return;

    await supabase
      .from('pengajuan_pencairan')
      .update({ status: 'ditolak', alasan_penolakan: alasan })
      .eq('id', item.id);

    alert('Pengajuan pencairan ditolak. Saldo poin pengguna tetap aman.');
    loadAdminData();
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/login');
  };

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <header className="bg-slate-800 text-white px-6 py-4 flex justify-between items-center">
        <h1 className="text-xl font-bold">TrashPay — Panel Kontrol Admin</h1>
        <button onClick={handleLogout} className="text-sm bg-red-600 px-3 py-1.5 rounded hover:bg-red-700">
          Keluar
        </button>
      </header>

      <main className="max-w-5xl mx-auto p-6 space-y-8">
        {/* Bagian 1: Konversi Pendapatan ke Poin (BR-01) */}
        <section className="bg-white p-6 rounded-xl shadow border">
          <h2 className="text-lg font-bold mb-4">1. Validasi Konversi Pendapatan ke Poin (BR-01)</h2>
          {laporanPendapatan.length === 0 ? (
            <p className="text-sm text-gray-500">Tidak ada laporan pendapatan yang menunggu konversi.</p>
          ) : (
            <div className="space-y-3">
              {laporanPendapatan.map((trx) => (
                <div key={trx.id} className="border p-4 rounded-lg flex justify-between items-center">
                  <div>
                    <p className="font-bold">{trx.wadah_bulking?.profiles?.nama}</p>
                    <p className="text-sm text-gray-600">
                      Berat Aktual: {trx.berat_aktual}g | Pendapatan: Rp {trx.nominal_pendapatan.toLocaleString()} (
                      <strong>+{Math.floor(trx.nominal_pendapatan / 10)} Poin</strong>)
                    </p>
                  </div>
                  <button
                    onClick={() => handleSetujuiKonversi(trx)}
                    className="px-4 py-2 bg-emerald-600 text-white text-sm rounded-lg hover:bg-emerald-700"
                  >
                    Setujui Konversi Poin
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Bagian 2: Validasi Pencairan Reward E-Wallet (BR-02) */}
        <section className="bg-white p-6 rounded-xl shadow border">
          <h2 className="text-lg font-bold mb-4">2. Validasi Pencairan Reward E-Wallet (BR-02)</h2>
          {pengajuanCair.length === 0 ? (
            <p className="text-sm text-gray-500">Tidak ada pengajuan pencairan berstatus Pending.</p>
          ) : (
            <div className="space-y-3">
              {pengajuanCair.map((item) => (
                <div key={item.id} className="border p-4 rounded-lg flex flex-col sm:flex-row justify-between gap-4">
                  <div>
                    <p className="font-bold">
                      {item.profiles?.nama} — {item.provider_ewallet} ({item.nomor_ewallet})
                    </p>
                    <p className="text-sm text-gray-600">
                      Nominal Pencairan: <strong>{item.nominal_poin} Poin</strong> (Saldo akun: {item.profiles?.saldo_poin} Poin)
                    </p>
                  </div>
                  <div className="flex gap-2 items-center">
                    <button
                      onClick={() => handleCekLog(item.user_id)}
                      className="px-3 py-2 bg-gray-100 text-gray-800 text-xs rounded-lg border hover:bg-gray-200"
                    >
                      Cek Log Poin
                    </button>
                    <button
                      onClick={() => handleSetujuiCair(item)}
                      className="px-3 py-2 bg-indigo-600 text-white text-xs rounded-lg hover:bg-indigo-700"
                    >
                      Setujui
                    </button>
                    <button
                      onClick={() => handleTolakCair(item)}
                      className="px-3 py-2 bg-red-600 text-white text-xs rounded-lg hover:bg-red-700"
                    >
                      Tolak
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {logUserTerpilih.length > 0 && (
            <div className="mt-4 p-4 bg-slate-50 rounded-lg border">
              <h3 className="text-sm font-bold mb-2">Log Aktivitas Poin Pengguna (Audit BR-02):</h3>
              <ul className="text-xs space-y-1">
                {logUserTerpilih.map((log) => (
                  <li key={log.id} className="flex justify-between border-b py-1">
                    <span>{log.jenis_aktivitas}</span>
                    <span className={log.jumlah_poin > 0 ? 'text-emerald-600 font-bold' : 'text-red-600 font-bold'}>
                      {log.jumlah_poin > 0 ? `+${log.jumlah_poin}` : log.jumlah_poin} Poin
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}