'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabase';

interface BulkingQueue {
  id: string;
  user_id: string;
  total_estimasi_berat: number;
  metode_penyerahan: string | null;
  status: string;
  profiles?: { nama: string };
}

export default function BankSampahDashboard() {
  const router = useRouter();
  const [antrean, setAntrean] = useState<BulkingQueue[]>([]);
  const [selectedItem, setSelectedItem] = useState<BulkingQueue | null>(null);
  const [beratAktual, setBeratAktual] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [notif, setNotif] = useState('');

  const loadAntrean = async () => {
    const { data: authData } = await supabase.auth.getUser();
    if (!authData.user) {
      router.push('/login');
      return;
    }

    const { data } = await supabase
      .from('wadah_bulking')
      .select('*, profiles(nama)')
      .in('status', ['siap_diserahkan', 'dalam_penyerahan', 'terkonfirmasi'])
      .order('id', { ascending: false });

    if (data) setAntrean(data as BulkingQueue[]);
    setLoading(false);
  };

  useEffect(() => {
    loadAntrean();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleKonfirmasiTimbangan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem || beratAktual <= 0) return;

    // Konversi contoh: 1 gram = Rp 5 (atau Rp 5.000 / kg)
    const nominalPendapatan = beratAktual * 5;

    await supabase.from('transaksi_pendapatan').insert({
      bulking_id: selectedItem.id,
      berat_aktual: beratAktual,
      nominal_pendapatan: nominalPendapatan,
      status_konversi: 'menunggu',
    });

    await supabase
      .from('wadah_bulking')
      .update({ status: 'terkonfirmasi' })
      .eq('id', selectedItem.id);

    setNotif(
      `Timbangan fisik (${beratAktual.toLocaleString('id-ID')} gram) berhasil dikonfirmasi dan diteruskan ke Admin untuk konversi poin (BR-01).`
    );
    setSelectedItem(null);
    setBeratAktual(0);
    await loadAntrean();
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/login');
  };

  const menungguProses = antrean.filter((a) => a.status !== 'terkonfirmasi').length;
  const sudahTerkonfirmasi = antrean.filter((a) => a.status === 'terkonfirmasi').length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/" className="text-lg font-extrabold text-slate-900">
              Trash<span className="text-emerald-600">Pay</span>
            </Link>
            <span className="px-2.5 py-0.5 text-xs font-bold bg-sky-100 text-sky-700 rounded-md">
              Unit Bank Sampah
            </span>
          </div>
          <button
            onClick={handleLogout}
            className="px-3.5 py-1.5 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg border border-rose-200 transition cursor-pointer"
          >
            Keluar
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Statistik Operasional */}
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <p className="text-xs font-semibold text-slate-500">Total Setoran Masuk</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">{antrean.length}</p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <p className="text-xs font-semibold text-slate-500">Perlu Penjemputan / Timbang</p>
            <p className="text-2xl font-extrabold text-amber-600 mt-1">{menungguProses}</p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <p className="text-xs font-semibold text-slate-500">Terkonfirmasi ke Admin</p>
            <p className="text-2xl font-extrabold text-emerald-600 mt-1">{sudahTerkonfirmasi}</p>
          </div>
        </div>

        {notif && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium flex justify-between">
            <span>{notif}</span>
            <button onClick={() => setNotif('')} className="text-xs font-bold underline">
              Tutup
            </button>
          </div>
        )}

        {/* Panel Input Timbangan Fisik */}
        {selectedItem && (
          <div className="bg-white rounded-2xl border-2 border-emerald-600 p-6 shadow-md space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-base font-extrabold text-slate-900">
                Validasi Timbangan Fisik — {selectedItem.profiles?.nama || 'Nasabah'}
              </h2>
              <button
                onClick={() => setSelectedItem(null)}
                className="text-xs font-bold text-slate-500 hover:text-slate-800"
              >
                Batal
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Estimasi berat dari pemindaian AI: <strong>{selectedItem.total_estimasi_berat.toLocaleString('id-ID')} gram</strong>. Masukkan berat fisik hasil timbangan aktual di lokasi.
            </p>
            <form onSubmit={handleKonfirmasiTimbangan} className="flex flex-col sm:flex-row gap-3 items-end">
              <div className="flex-1 w-full">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Berat Fisik Aktual (Gram)
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={beratAktual}
                  onChange={(e) => setBeratAktual(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs">
                <span className="text-slate-500">Nilai Pendapatan: </span>
                <strong className="text-emerald-700 text-sm">
                  Rp {(beratAktual * 5).toLocaleString('id-ID')}
                </strong>
              </div>
              <button
                type="submit"
                className="w-full sm:w-auto px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition cursor-pointer"
              >
                Simpan &amp; Konfirmasi Penerimaan
              </button>
            </form>
          </div>
        )}

        {/* Tabel Antrean Setoran */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="p-5 border-b border-slate-100">
            <h2 className="text-base font-extrabold text-slate-900">
              Antrean Penjemputan &amp; Penimbangan Sampah (FR-04 &amp; FR-09)
            </h2>
          </div>

          {loading ? (
            <div className="p-6 text-xs text-slate-500">Memuat antrean...</div>
          ) : antrean.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Belum ada pengajuan penjemputan atau penyerahan sampah.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-3.5 px-5 font-bold">Nama Nasabah</th>
                    <th className="py-3.5 px-5 font-bold">Metode</th>
                    <th className="py-3.5 px-5 font-bold">Estimasi AI</th>
                    <th className="py-3.5 px-5 font-bold">Status</th>
                    <th className="py-3.5 px-5 font-bold text-right">Aksi Petugas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {antrean.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-5 font-bold text-slate-900">
                        {item.profiles?.nama || item.user_id.slice(0, 8)}
                      </td>
                      <td className="py-3.5 px-5 uppercase font-semibold text-slate-600">
                        {item.metode_penyerahan?.replace('_', ' ') || 'Menunggu'}
                      </td>
                      <td className="py-3.5 px-5">
                        {item.total_estimasi_berat.toLocaleString('id-ID')} gram
                      </td>
                      <td className="py-3.5 px-5">
                        <span
                          className={`px-2.5 py-1 rounded-md font-bold uppercase text-[10px] ${
                            item.status === 'terkonfirmasi'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {item.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        {item.status === 'terkonfirmasi' ? (
                          <span className="text-emerald-600 font-semibold">Sudah Dikonfirmasi</span>
                        ) : (
                          <button
                            onClick={() => {
                              setSelectedItem(item);
                              setBeratAktual(item.total_estimasi_berat);
                            }}
                            className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg transition cursor-pointer"
                          >
                            Input Berat Fisik
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}