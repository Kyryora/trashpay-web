'use client';

import PetaBankSampah from '@/components/PetaBankSampah';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

export default function MasyarakatDashboard() {
  const router = useRouter();
  const [profile, setProfile] = useState<any>(null);
  const [bulking, setBulking] = useState<any>(null);
  const [vouchers, setVouchers] = useState<any[]>([]);
  const [riwayatPencairan, setRiwayatPencairan] = useState<any[]>([]);
  const [scanning, setScanning] = useState(false);

  // State form pencairan e-wallet
  const [nominalPoin, setNominalPoin] = useState(1000);
  const [provider, setProvider] = useState('DANA');
  const [nomorEwallet, setNomorEwallet] = useState('');
  const [alamatJemput, setAlamatJemput] = useState('');
  const [koordinatGps, setKoordinatGps] = useState('');

  const loadData = async () => {
    const { data: authData } = await supabase.auth.getUser();
    if (!authData.user) {
      router.push('/login');
      return;
    }

    const uid = authData.user.id;
    const { data: prof } = await supabase.from('profiles').select('*').eq('id', uid).single();
    setProfile(prof);

    const { data: activeBulk } = await supabase
      .from('wadah_bulking')
      .select('*')
      .eq('user_id', uid)
      .in('status', ['mengumpulkan', 'dalam_penyerahan', 'terkonfirmasi'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    setBulking(activeBulk);

    const { data: vList } = await supabase.from('katalog_voucher').select('*').order('harga_poin');
    setVouchers(vList || []);

    const { data: pList } = await supabase
      .from('pengajuan_pencairan')
      .select('*')
      .eq('user_id', uid)
      .order('created_at', { ascending: false });
    setRiwayatPencairan(pList || []);
  };

  useEffect(() => {
    loadData();
  }, []);

  // FR-01, FR-02, FR-11, FR-12: Unggah Foto & Akumulasi Bulking
  const handleScanSampah = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !profile) return;
    setScanning(true);

    try {
      // 1. Panggil API Gemini AI terlebih dahulu untuk analisis citra
      let hasilAI = { jenis_sampah: 'Botol Plastik PET', kategori_3r: 'Anorganik', estimasi_berat_gram: 350 };
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/scan-sampah', { method: 'POST', body: formData });

      if (res.ok) {
        hasilAI = await res.json();
      } else if (res.status === 400) {
        const errData = await res.json();
        alert(errData.error || 'Foto buram atau bukan sampah, silakan ambil ulang foto.');
        return;
      }

      // 2. Upload foto ke Supabase Storage
      const fileName = `${profile.id}-${Date.now()}-${file.name.replace(/\s+/g, '_')}`;
      await supabase.storage.from('foto-sampah').upload(fileName, file);
      const { data: urlData } = supabase.storage.from('foto-sampah').getPublicUrl(fileName);

      // 3. Simpan atau perbarui wadah bulking
      if (bulking && bulking.status === 'mengumpulkan') {
        const beratBaru = bulking.total_estimasi_berat + hasilAI.estimasi_berat_gram;
        const kategoriGabungan = bulking.kategori_3r?.includes(hasilAI.kategori_3r)
          ? bulking.kategori_3r
          : `${bulking.kategori_3r}, ${hasilAI.kategori_3r}`;

        await supabase
          .from('wadah_bulking')
          .update({
            jenis_sampah: `${bulking.jenis_sampah}, ${hasilAI.jenis_sampah}`,
            kategori_3r: kategoriGabungan,
            total_estimasi_berat: beratBaru,
            foto_url: urlData.publicUrl,
          })
          .eq('id', bulking.id);
      } else {
        await supabase.from('wadah_bulking').insert([
          {
            user_id: profile.id,
            jenis_sampah: hasilAI.jenis_sampah,
            kategori_3r: hasilAI.kategori_3r,
            total_estimasi_berat: hasilAI.estimasi_berat_gram,
            target_berat: 1000,
            status: 'mengumpulkan',
            foto_url: urlData.publicUrl,
          },
        ]);
      }

      await loadData();
    } finally {
      setScanning(false);
      e.target.value = '';
    }
  };

  // FR-03 & FR-08: Pilih Metode Penyerahan saat Target Bulking Tercapai
  const handleAmbilGps = () => {
  if (!navigator.geolocation) {
    alert('Browser tidak mendukung fitur GPS.');
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const titik = `${pos.coords.latitude},${pos.coords.longitude}`;
      setKoordinatGps(titik);
      alert('Titik lokasi GPS berhasil dikunci!');
    },
    () => alert('Gagal mengambil GPS. Pastikan izin lokasi di browser diizinkan.')
  );
};

const handleSerahkanSampah = async (metode: 'dijemput' | 'antar_sendiri') => {
  if (!bulking) return;
  if (metode === 'dijemput' && !alamatJemput.trim()) {
    alert('Harap isi alamat lengkap penjemputan terlebih dahulu!');
    return;
  }

  await supabase
    .from('wadah_bulking')
    .update({
      metode_penyerahan: metode,
      status: 'dalam_penyerahan',
      alamat_jemput: metode === 'dijemput' ? alamatJemput : 'Diantar langsung oleh pengguna',
      koordinat_gps: metode === 'dijemput' ? koordinatGps : null,
    })
    .eq('id', bulking.id);

  alert(
    metode === 'dijemput'
      ? 'Permintaan penjemputan beserta alamat terkirim ke Bank Sampah!'
      : 'Silakan antar sampah ke lokasi Bank Sampah mitra terdekat.'
  );
  loadData();
};

  // FR-07: Ajukan Pencairan Reward E-Wallet
  const handleAjukanCair = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (nominalPoin < 1000) {
      alert('Minimal pencairan adalah 1.000 poin.');
      return;
    }
    if (profile.saldo_poin < nominalPoin) {
      alert('Saldo poin kamu tidak mencukupi!');
      return;
    }

    await supabase.from('pengajuan_pencairan').insert([
      {
        user_id: profile.id,
        nominal_poin: nominalPoin,
        provider_ewallet: provider,
        nomor_ewallet: nomorEwallet,
        status: 'pending',
      },
    ]);
    alert('Pengajuan pencairan dikirim! Menunggu validasi Admin.');
    setNomorEwallet('');
    loadData();
  };

  // FR-14: Tukar Voucher Digital
  const handleTukarVoucher = async (v: any) => {
    if (!profile) return;
    if (v.stok <= 0) return alert('Stok voucher habis!');
    if (profile.saldo_poin < v.harga_poin) return alert('Saldo poin kurang!');

    await supabase
      .from('profiles')
      .update({ saldo_poin: profile.saldo_poin - v.harga_poin })
      .eq('id', profile.id);
    await supabase
      .from('katalog_voucher')
      .update({ stok: v.stok - 1 })
      .eq('id', v.id);
    await supabase.from('log_poin').insert([
      { user_id: profile.id, jenis_aktivitas: `Tukar ${v.nama_voucher}`, jumlah_poin: -v.harga_poin },
    ]);

    const kodeUnik = `TP-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    alert(`Penukaran berhasil! Kode Voucher Digital kamu: ${kodeUnik}`);
    loadData();
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/login');
  };

  if (!profile) return <p className="p-8">Memuat dashboard...</p>;

  const beratSaatIni = bulking?.total_estimasi_berat || 0;
  const targetBerat = bulking?.target_berat || 1000;
  const persenBulking = Math.min(100, Math.round((beratSaatIni / targetBerat) * 100));

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <header className="bg-emerald-700 text-white px-6 py-4 flex justify-between items-center">
        <div>
          <h1 className="text-xl font-bold">TrashPay — Dashboard Masyarakat</h1>
          <p className="text-sm text-emerald-100">Halo, {profile.nama}</p>
        </div>
        <div className="flex items-center gap-4">
          <div className="bg-emerald-800 px-4 py-1.5 rounded-lg font-semibold">
            Saldo: {profile.saldo_poin} Poin
          </div>
          <button onClick={handleLogout} className="text-sm bg-red-600 px-3 py-1.5 rounded hover:bg-red-700">
            Keluar
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-6 grid md:grid-cols-2 gap-6">
        {/* Kartu 1: Scan & Bulking Sampah */}
        <section className="bg-white p-6 rounded-xl shadow border">
          <h2 className="text-lg font-bold mb-2">1. Pemindaian & Wadah Bulking</h2>
          <p className="text-sm text-gray-600 mb-4">
            Pindai foto sampah untuk klasifikasi 3R otomatis dan kumpulkan hingga target 1.000 gram.
          </p>

          <div className="mb-4">
            <div className="flex justify-between text-sm font-medium mb-1">
              <span>Progress Bulking ({bulking?.status || 'kosong'})</span>
              <span>
                {beratSaatIni}g / {targetBerat}g ({persenBulking}%)
              </span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-3">
              <div className="bg-emerald-600 h-3 rounded-full" style={{ width: `${persenBulking}%` }} />
            </div>
          </div>

          {/* Preview Foto Unggahan & Hasil Klasifikasi AI */}
          {bulking && (
            <div className="mb-4 p-3 bg-gray-50 border border-gray-200 rounded-xl flex gap-4 items-center">
              {bulking.foto_url ? (
                <img
                  src={bulking.foto_url}
                  alt="Foto Sampah Terakhir"
                  className="w-24 h-24 object-cover rounded-lg border bg-white shrink-0"
                />
              ) : (
                <div className="w-24 h-24 rounded-lg border bg-gray-200 flex items-center justify-center text-xs text-gray-500 shrink-0">
                  Tanpa Foto
                </div>
              )}

              <div className="space-y-1 text-sm">
                <span className="inline-block px-2.5 py-0.5 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800">
                  Kategori 3R: {bulking.kategori_3r || '-'}
                </span>
                <p className="font-semibold text-gray-900">
                  Jenis: <span className="font-normal text-gray-700">{bulking.jenis_sampah}</span>
                </p>
                <p className="text-xs text-gray-500">
                  Akumulasi Estimasi AI: <strong>{bulking.total_estimasi_berat} gram</strong>
                </p>
              </div>
            </div>
          )}

          {(!bulking || bulking.status === 'mengumpulkan') && (
            <label className="block w-full text-center py-3 px-4 bg-emerald-600 text-white rounded-lg cursor-pointer hover:bg-emerald-700 font-medium">
              {scanning ? 'Menganalisis Citra AI...' : '+ Pindai / Unggah Foto Sampah'}
              <input type="file" accept="image/*" onChange={handleScanSampah} disabled={scanning} className="hidden" />
            </label>
          )}

          {bulking && bulking.status === 'mengumpulkan' && beratSaatIni >= targetBerat && (
            <div className="mt-4 p-4 bg-emerald-50 border border-emerald-200 rounded-lg space-y-3">
                <p className="text-sm font-semibold text-emerald-800">
                    Target bulking tercapai! Isi alamat jika ingin dijemput armada:
                </p>

                <textarea
                    rows={2}
                    placeholder="Contoh: Jl. Raya Cibiru No. 45, RT 02/RW 05 (Patokan dekat minimarket)"
                    value={alamatJemput}
                    onChange={(e) => setAlamatJemput(e.target.value)}
                    className="w-full border rounded-lg p-2 text-sm bg-white"
                />

                <div className="flex items-center justify-between gap-2">
                    <button
                        type="button"
                        onClick={handleAmbilGps}
                        className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-medium hover:bg-blue-700"
                    >
                        📍 Kunci Titik GPS Saat Ini
                    </button>
                    {koordinatGps && (
                        <span className="text-xs text-emerald-700 font-medium">GPS: {koordinatGps}</span>
                    )}
                </div>

                <div className="flex gap-3 pt-1">
                    <button
                    onClick={() => handleSerahkanSampah('dijemput')}
                    className="flex-1 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700"
                >
                    Minta Dijemput
                </button>
                <button
                    onClick={() => handleSerahkanSampah('antar_sendiri')}
                    className="flex-1 py-2 bg-white text-emerald-700 border border-emerald-600 rounded-lg text-sm font-medium hover:bg-emerald-50"
                >
                    Antar Sendiri
                </button>
            </div>
        </div>
    )}

          {bulking && bulking.status !== 'mengumpulkan' && (
            <p className="mt-4 p-3 bg-blue-50 text-blue-800 text-sm rounded-lg">
              Status setoran saat ini: <strong>{bulking.status.replace('_', ' ').toUpperCase()}</strong> (Metode:{' '}
              {bulking.metode_penyerahan})
            </p>
          )}
        </section>

        {/* Kartu 2: Pengajuan Pencairan E-Wallet */}
        <section className="bg-white p-6 rounded-xl shadow border">
          <h2 className="text-lg font-bold mb-2">2. Pencairan Reward E-Wallet</h2>
          <p className="text-sm text-gray-600 mb-4">Minimal penukaran 1.000 poin (1.000 poin = Rp 10.000).</p>

          <form onSubmit={handleAjukanCair} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-gray-700">Nominal Poin</label>
              <input
                type="number"
                min={1000}
                step={500}
                value={nominalPoin}
                onChange={(e) => setNominalPoin(Number(e.target.value))}
                className="w-full border rounded-lg p-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-700">E-Wallet</label>
                <select
                  value={provider}
                  onChange={(e) => setProvider(e.target.value)}
                  className="w-full border rounded-lg p-2 text-sm bg-white"
                >
                  <option value="DANA">DANA</option>
                  <option value="GoPay">GoPay</option>
                  <option value="ShopeePay">ShopeePay</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700">Nomor HP Tujuan</label>
                <input
                  type="text"
                  required
                  placeholder="08xxxxxxxxxx"
                  value={nomorEwallet}
                  onChange={(e) => setNomorEwallet(e.target.value)}
                  className="w-full border rounded-lg p-2 text-sm"
                />
              </div>
            </div>
            <button type="submit" className="w-full py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700">
              Ajukan Pencairan
            </button>
          </form>

          {riwayatPencairan.length > 0 && (
            <div className="mt-4 border-t pt-3">
              <p className="text-xs font-semibold text-gray-500 mb-2">Riwayat Pengajuan Terakhir:</p>
              {riwayatPencairan.slice(0, 2).map((item) => (
                <div key={item.id} className="text-xs flex justify-between py-1 border-b">
                  <span>
                    {item.provider_ewallet} ({item.nominal_poin} poin)
                  </span>
                  <span className="font-semibold uppercase">{item.status}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Kartu 3: Katalog Voucher Digital */}
        <section className="md:col-span-2 bg-white p-6 rounded-xl shadow border">
          <h2 className="text-lg font-bold mb-4">3. Katalog Voucher Digital (FR-14)</h2>
          <div className="grid sm:grid-cols-3 gap-4">
            {vouchers.map((v) => (
              <div key={v.id} className="border rounded-lg p-4 flex flex-col justify-between">
                <div>
                  <h3 className="font-semibold text-gray-900">{v.nama_voucher}</h3>
                  <p className="text-sm text-emerald-700 font-bold mt-1">{v.harga_poin} Poin</p>
                  <p className="text-xs text-gray-500 mt-1">Sisa stok: {v.stok}</p>
                </div>
                <button
                  onClick={() => handleTukarVoucher(v)}
                  className="mt-4 w-full py-2 bg-emerald-600 text-white text-sm rounded-lg hover:bg-emerald-700"
                >
                  Tukar Sekarang
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="md:col-span-2 bg-white p-6 rounded-xl shadow border">
          <h2 className="text-lg font-bold mb-2">4. Peta Lokasi Mitra Bank Sampah Terdekat (FR-13)</h2>
            <p className="text-sm text-gray-600 mb-4">
                Klik penanda hijau pada peta untuk melihat alamat titik pengantaran mandiri.
            </p>
            <PetaBankSampah />
        </section>
      </main>
    </div>
  );
}