'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import LogoutConfirmModal from '../../../components/LogoutConfirm';
import ToastNotif, { ToastData } from '../../../components/ToastNotif';
import { supabase } from '../../../lib/supabase';
import RoleGuard from '../../../components/RoleGuard';

interface BulkingQueue {
  id: string;
  user_id: string;
  bank_sampah_id: string | null;
  nama_nasabah: string;
  alamat_nasabah: string;
  latitude: number | null;
  longitude: number | null;
  total_estimasi_berat: number;
  metode_penyerahan: string | null;
  status: string;
}

function BankSampahDashboardContent() {
  const router = useRouter();
  const [bankId, setBankId] = useState<string>('');
  const [namaBank, setNamaBank] = useState<string>('');
  const [antrean, setAntrean] = useState<BulkingQueue[]>([]);
  const [selectedItem, setSelectedItem] = useState<BulkingQueue | null>(null);
  const [beratAktual, setBeratAktual] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [notif, setNotif] = useState<ToastData | null>(null);

  const [logoutTarget, setLogoutTarget] = useState<'login' | 'beranda' | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  const loadAntrean = async () => {
    const { data: authData } = await supabase.auth.getUser();
    if (!authData.user) {
      router.push('/login');
      return;
    }

    const currentBankId = authData.user.id;
    setBankId(currentBankId);

    const { data: allProfiles } = await supabase
      .from('profiles')
      .select('id, nama, alamat, latitude, longitude');
    const profileMap = new Map((allProfiles || []).map((p) => [p.id, p]));
    setNamaBank(profileMap.get(currentBankId)?.nama || 'Unit Bank Sampah');

    const { data: bulkData } = await supabase
      .from('wadah_bulking')
      .select('*')
      .in('status', [
        'menunggu_penjemputan',
        'sedang_dijemput',
        'dalam_penyerahan',
        'terkonfirmasi',
      ])
      .or(`bank_sampah_id.is.null,bank_sampah_id.eq.${currentBankId}`)
      .order('id', { ascending: false });

    if (bulkData) {
      const mapped = bulkData.map((row) => {
        const prof = profileMap.get(row.user_id);
        return {
          ...row,
          nama_nasabah: prof?.nama || 'Nasabah',
          alamat_nasabah: prof?.alamat || 'Alamat belum diisi',
          latitude: prof?.latitude ?? null,
          longitude: prof?.longitude ?? null,
        };
      });
      setAntrean(mapped);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadAntrean();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAmbilOrder = async (item: BulkingQueue) => {
    if (!bankId) return;

    const { data, error } = await supabase
      .from('wadah_bulking')
      .update({
        bank_sampah_id: bankId,
        status: 'sedang_dijemput',
      })
      .eq('id', item.id)
      .is('bank_sampah_id', null)
      .select();

    if (error || !data || data.length === 0) {
      setNotif({
        type: 'err',
        title: 'Order Sudah Diambil',
        text: 'Order ini baru saja dikunci oleh unit Bank Sampah lain.',
      });
    } else {
      setNotif({
        type: 'ok',
        title: 'Order Terkunci',
        text: `Order penjemputan atas nama ${item.nama_nasabah} berhasil dikunci untuk unit Anda!`,
      });
    }
    await loadAntrean();
  };

  const handleKonfirmasiTimbangan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem || beratAktual <= 0) return;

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

    setNotif({
      type: 'ok',
      title: 'Timbangan Dikonfirmasi',
      text: `Berat fisik ${beratAktual.toLocaleString('id-ID')} gram diteruskan ke Admin untuk konversi poin.`,
    });
    setSelectedItem(null);
    setBeratAktual(0);
    await loadAntrean();
  };

  const handleConfirmLogout = async () => {
    if (!logoutTarget) return;
    setLoggingOut(true);
    try {
      await supabase.auth.signOut();
      router.push(logoutTarget === 'beranda' ? '/' : '/login');
    } finally {
      setLoggingOut(false);
      setLogoutTarget(null);
    }
  };

  const menungguProses = antrean.filter((a) => a.status !== 'terkonfirmasi').length;
  const sudahTerkonfirmasi = antrean.filter((a) => a.status === 'terkonfirmasi').length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      {/* Floating Toast Popup Notifikasi */}
      <ToastNotif notif={notif} onClose={() => setNotif(null)} />
      <LogoutConfirmModal
        isOpen={logoutTarget !== null}
        target={logoutTarget}
        loading={loggingOut}
        onClose={() => setLogoutTarget(null)}
        onConfirm={handleConfirmLogout}
      />

      <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setLogoutTarget('beranda')}
              className="text-lg font-extrabold text-slate-900 cursor-pointer"
            >
              Trash<span className="text-emerald-600">Pay</span>
            </button>
            <span className="px-2.5 py-0.5 text-xs font-bold bg-sky-100 text-sky-700 rounded-md">
              {namaBank}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setLogoutTarget('login')}
            className="px-3.5 py-1.5 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg border border-rose-200 transition cursor-pointer"
          >
            Keluar
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <p className="text-xs font-semibold text-slate-500">Order Masuk &amp; Tersedia</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">{antrean.length}</p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <p className="text-xs font-semibold text-slate-500">Perlu Dijemput / Ditimbang</p>
            <p className="text-2xl font-extrabold text-amber-600 mt-1">{menungguProses}</p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <p className="text-xs font-semibold text-slate-500">Terkonfirmasi ke Admin</p>
            <p className="text-2xl font-extrabold text-emerald-600 mt-1">{sudahTerkonfirmasi}</p>
          </div>
        </div>

        {selectedItem && (
          <div className="bg-white rounded-2xl border-2 border-emerald-600 p-6 shadow-md space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-base font-extrabold text-slate-900">
                Validasi Timbangan Fisik — {selectedItem.nama_nasabah}
              </h2>
              <button
                onClick={() => setSelectedItem(null)}
                className="text-xs font-bold text-slate-500 hover:text-slate-800"
              >
                Batal
              </button>
            </div>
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
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300"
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
                Simpan &amp; Konfirmasi
              </button>
            </form>
          </div>
        )}

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="p-5 border-b border-slate-100">
            <h2 className="text-base font-extrabold text-slate-900">
              Antrean Penjemputan &amp; Setor Mandiri Unit Anda
            </h2>
          </div>

          {loading ? (
            <div className="p-6 text-xs text-slate-500">Memuat antrean...</div>
          ) : antrean.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Belum ada permintaan penjemputan atau setoran untuk unit Anda.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-3.5 px-5 font-bold">Nasabah &amp; Lokasi Jemput</th>
                    <th className="py-3.5 px-5 font-bold">Metode</th>
                    <th className="py-3.5 px-5 font-bold">Estimasi AI</th>
                    <th className="py-3.5 px-5 font-bold">Status</th>
                    <th className="py-3.5 px-5 font-bold text-right">Aksi Petugas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {antrean.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-5 max-w-xs">
                        <p className="font-bold text-slate-900">{item.nama_nasabah}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                          {item.alamat_nasabah}
                        </p>
                        {item.latitude && item.longitude && (
                          <a
                            href={`https://www.google.com/maps?q=${item.latitude},${item.longitude}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-block mt-1 text-[11px] font-bold text-sky-600 hover:underline"
                          >
                            Lihat Titik Peta ({item.latitude}, {item.longitude}) &nearr;
                          </a>
                        )}
                      </td>
                      <td className="py-3.5 px-5 uppercase font-semibold text-slate-600">
                        {item.metode_penyerahan?.replace('_', ' ')}
                      </td>
                      <td className="py-3.5 px-5">
                        {item.total_estimasi_berat.toLocaleString('id-ID')} gram
                      </td>
                      <td className="py-3.5 px-5">
                        <span
                          className={`px-2.5 py-1 rounded-md font-bold uppercase text-[10px] ${
                            item.status === 'terkonfirmasi'
                              ? 'bg-emerald-100 text-emerald-700'
                              : item.bank_sampah_id === null
                              ? 'bg-sky-100 text-sky-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {item.bank_sampah_id === null
                            ? 'Terbuka (Belum Diambil)'
                            : item.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        {item.status === 'terkonfirmasi' ? (
                          <span className="text-emerald-600 font-semibold">Sudah Dikonfirmasi</span>
                        ) : item.bank_sampah_id === null ? (
                          <button
                            onClick={() => handleAmbilOrder(item)}
                            className="px-3.5 py-1.5 bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-lg transition cursor-pointer"
                          >
                            Ambil Order Jemput
                          </button>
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

export default function BankSampahDashboard() {
  return (
    <RoleGuard allowedRole="bank_sampah">
      <BankSampahDashboardContent />
    </RoleGuard>
  );
}