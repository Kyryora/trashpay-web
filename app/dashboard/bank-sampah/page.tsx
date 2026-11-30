'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

export default function BankSampahDashboard() {
  const router = useRouter();
  const [antrean, setAntrean] = useState<any[]>([]);
  const [beratInput, setBeratInput] = useState<{ [key: string]: number }>({});

  const loadAntrean = async () => {
    const { data: authData } = await supabase.auth.getUser();
    if (!authData.user) return router.push('/login');

    const { data } = await supabase
      .from('wadah_bulking')
      .select('*, profiles(nama, email)')
      .eq('status', 'dalam_penyerahan')
      .order('created_at', { ascending: true });

    setAntrean(data || []);
  };

  useEffect(() => {
    loadAntrean();
  }, []);

  const handleKonfirmasiTimbangan = async (item: any) => {
    const beratAktual = beratInput[item.id];
    if (!beratAktual || beratAktual <= 0) {
      alert('Masukkan berat fisik aktual (gram) yang valid!');
      return;
    }

    // Asumsi harga beli sampah rata-rata Rp 5 per gram (Rp 5.000 / kg)
    const nominalPendapatan = beratAktual * 5;

    await supabase.from('transaksi_pendapatan').insert([
      {
        bulking_id: item.id,
        berat_aktual: beratAktual,
        nominal_pendapatan: nominalPendapatan,
        status_konversi: 'menunggu_konversi',
      },
    ]);

    await supabase.from('wadah_bulking').update({ status: 'terkonfirmasi' }).eq('id', item.id);

    alert(`Penimbangan ${beratAktual}g terkonfirmasi! Laporan diteruskan ke Admin (BR-01).`);
    loadAntrean();
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/login');
  };

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <header className="bg-teal-700 text-white px-6 py-4 flex justify-between items-center">
        <h1 className="text-xl font-bold">TrashPay — Operasional Bank Sampah</h1>
        <button onClick={handleLogout} className="text-sm bg-red-600 px-3 py-1.5 rounded hover:bg-red-700">
          Keluar
        </button>
      </header>

      <main className="max-w-4xl mx-auto p-6">
        <h2 className="text-lg font-bold mb-4">Antrean Penjemputan & Penerimaan Fisik (FR-04 & FR-09)</h2>

        {antrean.length === 0 ? (
          <p className="bg-white p-6 rounded-xl border text-gray-500">Belum ada setoran sampah masuk.</p>
        ) : (
          <div className="space-y-4">
            {antrean.map((item) => (
              <div key={item.id} className="bg-white p-5 rounded-xl shadow border flex flex-col sm:flex-row justify-between gap-4">
                <div className="flex gap-4 items-start">
                  {item.foto_url && (
                    <img
                      src={item.foto_url}
                      alt="Bukti Sampah"
                      className="w-24 h-24 object-cover rounded-lg border shrink-0"
                    />
                  )}
                  <div>
                    <div className="flex flex-wrap gap-2">
                      <span className="text-xs font-semibold px-2.5 py-0.5 bg-amber-100 text-amber-800 rounded-full uppercase">
                        Metode: {item.metode_penyerahan}
                      </span>
                      <span className="text-xs font-semibold px-2.5 py-0.5 bg-emerald-100 text-emerald-800 rounded-full">
                        {item.kategori_3r}
                      </span>
                    </div>
                    <h3 className="font-bold text-base mt-2">Penyetor: {item.profiles?.nama}</h3>
                    <p className="text-sm text-gray-600">Jenis Sampah: {item.jenis_sampah}</p>
                    <p className="text-sm text-gray-600">Estimasi Awal AI: {item.total_estimasi_berat} gram</p>
                    <p className="text-sm text-gray-800 mt-1">
                      <strong>Alamat:</strong> {item.alamat_jemput || 'Tidak ada keterangan alamat'}
                    </p>

                    {item.metode_penyerahan === 'dijemput' && (
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                          item.koordinat_gps || item.alamat_jemput
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-block mt-2 px-3 py-1.5 bg-blue-600 text-white text-xs font-medium rounded-lg hover:bg-blue-700"
                      >
                        🗺️ Buka Rute di Google Maps
                      </a>
                    )}
                  </div>
                </div>

                <div className="flex flex-col justify-center gap-2 min-w-[230px]">
                  <label className="text-xs font-medium text-gray-700">Input Berat Timbangan Fisik (gram):</label>
                  <input
                    type="number"
                    placeholder="Contoh: 1050"
                    value={beratInput[item.id] || ''}
                    onChange={(e) => setBeratInput({ ...beratInput, [item.id]: Number(e.target.value) })}
                    className="border rounded-lg p-2 text-sm"
                  />
                  <button
                    onClick={() => handleKonfirmasiTimbangan(item)}
                    className="py-2 bg-teal-600 text-white rounded-lg text-sm font-medium hover:bg-teal-700"
                  >
                    Konfirmasi Penerimaan
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}