'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabase';

const PetaBankSampah = dynamic(() => import('../../../components/PetaBankSampah'), {
  ssr: false,
});

interface Profile {
  id: string;
  nama: string;
  saldo_poin: number;
  status_verifikasi: boolean;
}

interface Bulking {
  id: string;
  total_estimasi_berat: number;
  target_berat: number;
  metode_penyerahan: string | null;
  status: string;
}

interface Voucher {
  id: string;
  nama_voucher: string;
  harga_poin: number;
  stok: number;
}

interface Pencairan {
  id: string;
  nominal_poin: number;
  nomor_ewallet: string;
  status: string;
  alasan_penolakan: string | null;
}

interface LogPoin {
  id: string;
  jenis_aktivitas: string;
  jumlah_poin: number;
  created_at: string;
}

export default function MasyarakatDashboard() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'bulking' | 'lokasi' | 'reward' | 'riwayat'>('bulking');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [bulking, setBulking] = useState<Bulking | null>(null);
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [riwayatCair, setRiwayatCair] = useState<Pencairan[]>([]);
  const [logs, setLogs] = useState<LogPoin[]>([]);
  const [loading, setLoading] = useState(true);

  // State Pemindaian AI
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<{
    jenis_sampah: string;
    kategori_3r: string;
    estimasi_berat_gram: number;
  } | null>(null);
  const [notif, setNotif] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // State Pencairan E-Wallet
  const [providerEwallet, setProviderEwallet] = useState('DANA');
  const [nomorTujuan, setNomorTujuan] = useState('');
  const [nominalCair, setNominalCair] = useState(10000);

  const loadData = async () => {
    const { data: authData } = await supabase.auth.getUser();
    if (!authData.user) {
      router.push('/login');
      return;
    }

    const uid = authData.user.id;
    const { data: prof } = await supabase.from('profiles').select('*').eq('id', uid).single();
    if (prof) setProfile(prof);

    // Ambil wadah bulking aktif
    let { data: activeBulk } = await supabase
      .from('wadah_bulking')
      .select('*')
      .eq('user_id', uid)
      .in('status', ['mengumpulkan', 'siap_diserahkan', 'dalam_penyerahan', 'terkonfirmasi'])
      .order('id', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!activeBulk) {
      const { data: newBulk } = await supabase
        .from('wadah_bulking')
        .insert({
          user_id: uid,
          total_estimasi_berat: 0,
          target_berat: 3000,
          status: 'mengumpulkan',
        })
        .select()
        .single();
      activeBulk = newBulk;
    }
    setBulking(activeBulk);

    const { data: vData } = await supabase.from('katalog_voucher').select('*').order('harga_poin');
    if (vData) setVouchers(vData);

    const { data: cData } = await supabase
      .from('pengajuan_pencairan')
      .select('*')
      .eq('user_id', uid)
      .order('id', { ascending: false });
    if (cData) setRiwayatCair(cData);

    const { data: lData } = await supabase
      .from('log_poin')
      .select('*')
      .eq('user_id', uid)
      .order('created_at', { ascending: false });
    if (lData) setLogs(lData);

    setLoading(false);
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // FR-01, FR-02, FR-11, FR-12: Pemindaian Foto Sampah ke AI & Akumulasi Bulking
  const handleUploadFoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !bulking) return;

    setScanning(true);
    setNotif(null);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/scan-sampah', { method: 'POST', body: formData });
      const data = await res.json();

      if (!res.ok || data.error) {
        throw new Error(data.error || 'Foto kurang jelas atau gagal dianalisis AI.');
      }

      setScanResult(data);
      const beratBaru = (bulking.total_estimasi_berat || 0) + Number(data.estimasi_berat_gram || 150);
      const statusBaru = beratBaru >= bulking.target_berat ? 'siap_diserahkan' : 'mengumpulkan';

      await supabase
        .from('wadah_bulking')
        .update({ total_estimasi_berat: beratBaru, status: statusBaru })
        .eq('id', bulking.id);

      setNotif({
        type: 'ok',
        text: `Berhasil memindai ${data.jenis_sampah} (${data.kategori_3r}) +${data.estimasi_berat_gram} gram ke wadah bulking.`,
      });
      await loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal memindai sampah. Silakan ambil ulang foto.';
      setNotif({ type: 'err', text: msg });
    } finally {
      setScanning(false);
    }
  };

  // FR-03 & FR-08: Pilih Metode Penyerahan (Dijemput / Antar Sendiri)
  const handleAjukanPenyerahan = async (metode: 'dijemput' | 'antar_sendiri') => {
    if (!bulking) return;
    await supabase
      .from('wadah_bulking')
      .update({ metode_penyerahan: metode, status: 'dalam_penyerahan' })
      .eq('id', bulking.id);

    setNotif({
      type: 'ok',
      text:
        metode === 'dijemput'
          ? 'Permintaan penjemputan armada berhasil dikirim ke Bank Sampah!'
          : 'Silakan antar wadah sampah Anda ke unit Bank Sampah terdekat pada tab Lokasi.',
    });
    await loadData();
  };

  // FR-07: Pengajuan Pencairan Reward E-Wallet (BR-02)
  const handleAjukanCair = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;

    if (nominalCair < 10000) {
      setNotif({ type: 'err', text: 'Batas minimum pencairan adalah 10.000 Poin (BR-02).' });
      return;
    }
    if (profile.saldo_poin < nominalCair) {
      setNotif({ type: 'err', text: 'Saldo poin Anda tidak mencukupi untuk nominal tersebut.' });
      return;
    }

    const { error } = await supabase.from('pengajuan_pencairan').insert({
      user_id: profile.id,
      nominal_poin: nominalCair,
      nomor_ewallet: `${providerEwallet} - ${nomorTujuan}`,
      status: 'pending',
    });

    if (error) {
      setNotif({ type: 'err', text: error.message });
    } else {
      setNomorTujuan('');
      setNotif({
        type: 'ok',
        text: 'Pengajuan pencairan E-Wallet berhasil disimpan (Status: Pending tinjauan Admin).',
      });
      await loadData();
    }
  };

  // FR-14: Tukar Poin dengan Voucher Digital
  const handleTukarVoucher = async (v: Voucher) => {
    if (!profile) return;
    if (v.stok <= 0) {
      setNotif({ type: 'err', text: 'Stok voucher sudah habis.' });
      return;
    }
    if (profile.saldo_poin < v.harga_poin) {
      setNotif({ type: 'err', text: 'Saldo poin tidak cukup untuk menukar voucher ini.' });
      return;
    }

    const sisaPoin = profile.saldo_poin - v.harga_poin;
    await supabase.from('profiles').update({ saldo_poin: sisaPoin }).eq('id', profile.id);
    await supabase.from('katalog_voucher').update({ stok: v.stok - 1 }).eq('id', v.id);
    await supabase.from('log_poin').insert({
      user_id: profile.id,
      jenis_aktivitas: `Tukar Voucher: ${v.nama_voucher}`,
      jumlah_poin: -v.harga_poin,
    });

    const kodeVoucher = `TP-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    setNotif({
      type: 'ok',
      text: `Penukaran berhasil! Kode Voucher Digital Anda: ${kodeVoucher}`,
    });
    await loadData();
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/login');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
        Memuat Dashboard Nasabah TrashPay...
      </div>
    );
  }

  const beratSekarang = bulking?.total_estimasi_berat ?? 0;
  const targetBerat = bulking?.target_berat ?? 3000;
  const persenBulking = Math.min(100, Math.round((beratSekarang / targetBerat) * 100));

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      {/* Header Topbar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/" className="text-lg font-extrabold text-slate-900">
              Trash<span className="text-emerald-600">Pay</span>
            </Link>
            <span className="hidden sm:inline-block px-2.5 py-0.5 text-xs font-bold bg-emerald-100 text-emerald-700 rounded-md">
              Portal Masyarakat
            </span>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right hidden sm:block">
              <p className="text-xs font-bold text-slate-900">{profile?.nama || 'Nasabah'}</p>
              <p className="text-[11px] text-emerald-600 font-semibold">
                Saldo: {(profile?.saldo_poin ?? 0).toLocaleString('id-ID')} Poin
              </p>
            </div>
            <button
              onClick={handleLogout}
              className="px-3.5 py-1.5 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg border border-rose-200 transition cursor-pointer"
            >
              Keluar
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Ringkasan Saldo & Status */}
        <div className="bg-linear-to-r from-emerald-700 to-teal-700 text-white rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-emerald-100 uppercase tracking-wider">
              Selamat Datang, {profile?.nama}
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">
              {(profile?.saldo_poin ?? 0).toLocaleString('id-ID')} <span className="text-base font-medium text-emerald-100">Poin Reward</span>
            </h1>
            <p className="text-xs text-emerald-100/90 mt-1">
              Setara Rp {(profile?.saldo_poin ?? 0).toLocaleString('id-ID')} saldo E-Wallet setelah verifikasi.
            </p>
          </div>
          <div className="flex gap-2.5">
            <button
              onClick={() => setActiveTab('reward')}
              className="px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-900 text-xs font-bold rounded-xl shadow-xs transition cursor-pointer"
            >
              Cairkan Poin / Voucher
            </button>
          </div>
        </div>

        {/* Banner Notifikasi */}
        {notif && (
          <div
            className={`p-4 rounded-xl border text-sm font-medium flex justify-between items-center ${
              notif.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
          >
            <span>{notif.text}</span>
            <button onClick={() => setNotif(null)} className="text-xs font-bold ml-4 underline">
              Tutup
            </button>
          </div>
        )}

        {/* Navigasi Tab */}
        <div className="flex gap-2 overflow-x-auto pb-1 border-b border-slate-200">
          {[
            { id: 'bulking', label: '1. Pindai & Wadah Bulking' },
            { id: 'lokasi', label: '2. Peta Bank Sampah' },
            { id: 'reward', label: '3. Pencairan & Katalog Voucher' },
            { id: 'riwayat', label: '4. Riwayat Log Poin' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id as typeof activeTab)}
              className={`px-4 py-2.5 text-xs sm:text-sm font-bold rounded-t-xl whitespace-nowrap transition cursor-pointer ${
                activeTab === t.id
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-b-0 border-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* TAB 1: PINDAI & BULKING */}
        {activeTab === 'bulking' && (
          <div className="grid md:grid-cols-12 gap-6">
            {/* Kartu Pemindaian AI */}
            <div className="md:col-span-6 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-slate-900">
                  Pemindaian Sampah AI (3R)
                </h2>
                <span className="px-2.5 py-1 text-[11px] font-bold bg-emerald-50 text-emerald-700 rounded-md border border-emerald-200">
                  FR-01 &amp; FR-02
                </span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                Ambil atau unggah foto sampah terpilah. Sistem AI akan mengidentifikasi kategori 3R dan menambahkannya ke wadah <em>bulking</em> Anda.
              </p>

              <label className="block border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/40 rounded-2xl p-6 text-center cursor-pointer transition">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadFoto}
                  disabled={scanning || bulking?.status === 'dalam_penyerahan'}
                  className="hidden"
                />
                <div className="w-11 h-11 rounded-full bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center font-bold mb-2">
                  +
                </div>
                <p className="text-sm font-bold text-slate-800">
                  {scanning ? 'Menganalisis Citra Sampah dengan AI...' : 'Klik untuk Unggah / Ambil Foto Sampah'}
                </p>
                <p className="text-xs text-slate-500 mt-1">Format JPG, PNG, atau WEBP</p>
              </label>

              {scanResult && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                  <p className="font-bold text-emerald-700">Hasil Klasifikasi Terakhir:</p>
                  <p>
                    <span className="text-slate-500">Jenis Objek:</span>{' '}
                    <strong className="text-slate-900">{scanResult.jenis_sampah}</strong>
                  </p>
                  <p>
                    <span className="text-slate-500">Kategori 3R:</span>{' '}
                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                      {scanResult.kategori_3r}
                    </span>
                  </p>
                  <p>
                    <span className="text-slate-500">Estimasi Berat:</span>{' '}
                    <strong>+{scanResult.estimasi_berat_gram} gram</strong>
                  </p>
                </div>
              )}
            </div>

            {/* Kartu Progress Bulking & Penyerahan */}
            <div className="md:col-span-6 bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-extrabold text-slate-900">
                    Status Wadah Bulking (FR-12)
                  </h2>
                  <span className="px-2.5 py-1 text-[11px] font-bold uppercase rounded-md bg-amber-100 text-amber-800">
                    {bulking?.status?.replace('_', ' ')}
                  </span>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-bold mb-1.5">
                    <span className="text-slate-600">Akumulasi Berat Wadah</span>
                    <span className="text-emerald-700">
                      {beratSekarang.toLocaleString('id-ID')} / {targetBerat.toLocaleString('id-ID')} gram ({persenBulking}%)
                    </span>
                  </div>
                  <div className="w-full h-3.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                    <div
                      className="h-full bg-emerald-600 transition-all duration-500"
                      style={{ width: `${persenBulking}%` }}
                    />
                  </div>
                </div>

                <p className="text-xs text-slate-500 leading-relaxed">
                  {beratSekarang >= targetBerat
                    ? 'Target minimum bulking telah tercapai! Pilih metode penyerahan sampah ke Bank Sampah di bawah ini.'
                    : `Kumpulkan ${(targetBerat - beratSekarang).toLocaleString('id-ID')} gram lagi untuk mengaktifkan layanan penjemputan atau setor mandiri.`}
                </p>
              </div>

              {bulking?.status === 'dalam_penyerahan' || bulking?.status === 'terkonfirmasi' ? (
                <div className="p-4 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900 space-y-1">
                  <p className="font-bold">Wadah Sedang Diproses Bank Sampah</p>
                  <p>
                    Metode: <strong className="uppercase">{bulking.metode_penyerahan?.replace('_', ' ')}</strong> — Menunggu konfirmasi timbangan fisik dan persetujuan poin Admin (BR-01).
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 pt-2">
                  <button
                    type="button"
                    disabled={beratSekarang < targetBerat}
                    onClick={() => handleAjukanPenyerahan('dijemput')}
                    className="py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-bold rounded-xl transition cursor-pointer"
                  >
                    Minta Dijemput Armada
                  </button>
                  <button
                    type="button"
                    disabled={beratSekarang < targetBerat}
                    onClick={() => handleAjukanPenyerahan('antar_sendiri')}
                    className="py-2.5 px-3 bg-amber-400 hover:bg-amber-300 disabled:bg-slate-200 disabled:text-slate-400 text-slate-900 text-xs font-bold rounded-xl transition cursor-pointer"
                  >
                    Antar Sendiri
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: PETA LOKASI */}
        {activeTab === 'lokasi' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h2 className="text-base font-extrabold text-slate-900">
              Peta Unit Bank Sampah Terdekat (FR-13)
            </h2>
            <PetaBankSampah />
          </div>
        )}

        {/* TAB 3: PENCAIRAN & VOUCHER */}
        {activeTab === 'reward' && (
          <div className="grid lg:grid-cols-12 gap-6">
            {/* Form Pencairan E-Wallet */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Pencairan Saldo E-Wallet (FR-07)
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Minimum penukaran 10.000 poin. Dana dicairkan setelah validasi log oleh Admin (BR-02).
                </p>
              </div>

              <form onSubmit={handleAjukanCair} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Provider E-Wallet</label>
                  <select
                    value={providerEwallet}
                    onChange={(e) => setProviderEwallet(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                  >
                    <option>DANA</option>
                    <option>GoPay</option>
                    <option>OVO</option>
                    <option>ShopeePay</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Nomor HP E-Wallet</label>
                  <input
                    type="tel"
                    required
                    value={nomorTujuan}
                    onChange={(e) => setNomorTujuan(e.target.value)}
                    placeholder="0812xxxxxxxx"
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Nominal Poin</label>
                  <input
                    type="number"
                    min={10000}
                    step={5000}
                    required
                    value={nominalCair}
                    onChange={(e) => setNominalCair(Number(e.target.value))}
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition cursor-pointer"
                >
                  Ajukan Pencairan E-Wallet
                </button>
              </form>

              {/* Status Pengajuan Pencairan */}
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <p className="text-xs font-bold text-slate-700">Status Pengajuan Terakhir:</p>
                {riwayatCair.length === 0 ? (
                  <p className="text-xs text-slate-400">Belum ada pengajuan pencairan.</p>
                ) : (
                  riwayatCair.map((c) => (
                    <div key={c.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex justify-between items-center">
                      <div>
                        <p className="font-bold text-slate-800">{c.nomor_ewallet}</p>
                        <p className="text-slate-500">{c.nominal_poin.toLocaleString('id-ID')} Poin</p>
                        {c.alasan_penolakan && (
                          <p className="text-rose-600 mt-0.5">Alasan: {c.alasan_penolakan}</p>
                        )}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
                          c.status === 'dicairkan'
                            ? 'bg-emerald-100 text-emerald-700'
                            : c.status === 'ditolak'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {c.status}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Katalog Voucher Digital */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Katalog Voucher Digital (FR-14)
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Penukaran voucher langsung memotong poin dan menerbitkan kode voucher secara instan.
                </p>
              </div>

              {vouchers.length === 0 ? (
                <div className="p-8 text-center rounded-xl bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-500">
                  Belum ada voucher tersedia di katalog. Admin dapat menambahkan voucher dari Dashboard Admin.
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 gap-4">
                  {vouchers.map((v) => (
                    <div key={v.id} className="p-4 rounded-xl border border-slate-200 flex flex-col justify-between gap-3">
                      <div>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">
                          Sisa Stok: {v.stok}
                        </span>
                        <h3 className="font-bold text-slate-900 text-sm mt-2">{v.nama_voucher}</h3>
                        <p className="text-emerald-700 font-extrabold text-base mt-1">
                          {v.harga_poin.toLocaleString('id-ID')} Poin
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={v.stok <= 0 || (profile?.saldo_poin ?? 0) < v.harga_poin}
                        onClick={() => handleTukarVoucher(v)}
                        className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-bold rounded-lg transition cursor-pointer"
                      >
                        {v.stok <= 0 ? 'Stok Habis' : 'Tukar Voucher'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: RIWAYAT LOG POIN */}
        {activeTab === 'riwayat' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h2 className="text-base font-extrabold text-slate-900">Riwayat Aktivitas Poin</h2>
            {logs.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada riwayat transaksi poin.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {logs.map((l) => (
                  <div key={l.id} className="py-3 flex justify-between items-center text-sm">
                    <div>
                      <p className="font-semibold text-slate-800">{l.jenis_aktivitas}</p>
                      <p className="text-xs text-slate-400">
                        {new Date(l.created_at).toLocaleString('id-ID')}
                      </p>
                    </div>
                    <span
                      className={`font-extrabold ${
                        l.jumlah_poin > 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {l.jumlah_poin > 0 ? `+${l.jumlah_poin.toLocaleString('id-ID')}` : l.jumlah_poin.toLocaleString('id-ID')} Poin
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}