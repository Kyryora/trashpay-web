'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabase';

interface TransaksiPendapatan {
  id: string;
  bulking_id: string;
  berat_aktual: number;
  nominal_pendapatan: number;
  status_konversi: string;
  wadah_bulking?: {
    user_id: string;
    profiles?: { nama: string; saldo_poin: number };
  };
}

interface PengajuanCair {
  id: string;
  user_id: string;
  provider_ewallet?: string;
  nominal_poin: number;
  nomor_ewallet: string;
  status: string;
  profiles?: { nama: string; saldo_poin: number };
}

interface LogPoin {
  id: string;
  jenis_aktivitas: string;
  jumlah_poin: number;
}

interface VoucherItem {
  id: string;
  nama_voucher: string;
  harga_poin: number;
  stok: number;
}

export default function AdminDashboard() {
  const router = useRouter();
  const [tab, setTab] = useState<'konversi' | 'pencairan' | 'voucher'>('konversi');
  const [transaksiList, setTransaksiList] = useState<TransaksiPendapatan[]>([]);
  const [pengajuanCair, setPengajuanCair] = useState<PengajuanCair[]>([]);
  const [voucherList, setVoucherList] = useState<VoucherItem[]>([]);
  const [logUserTerpilih, setLogUserTerpilih] = useState<LogPoin[]>([]);
  const [auditUserName, setAuditUserName] = useState('');
  const [notif, setNotif] = useState('');

  // State Tambah & Edit Voucher
  const [editingVoucherId, setEditingVoucherId] = useState<string | null>(null);
  const [namaVoucher, setNamaVoucher] = useState('');
  const [hargaPoin, setHargaPoin] = useState(5000);
  const [stokVoucher, setStokVoucher] = useState(10);

  const loadAdminData = async () => {
    const { data: authData } = await supabase.auth.getUser();
    if (!authData.user) {
      router.push('/login');
      return;
    }

    const { data: trx } = await supabase
      .from('transaksi_pendapatan')
      .select('*, wadah_bulking(user_id, profiles(nama, saldo_poin))')
      .order('id', { ascending: false });
    if (trx) setTransaksiList(trx as TransaksiPendapatan[]);

    const { data: cair } = await supabase
      .from('pengajuan_pencairan')
      .select('*, profiles(nama, saldo_poin)')
      .order('id', { ascending: false });
    if (cair) setPengajuanCair(cair as PengajuanCair[]);

    const { data: vData } = await supabase
      .from('katalog_voucher')
      .select('*')
      .order('harga_poin', { ascending: true });
    if (vData) setVoucherList(vData as VoucherItem[]);
  };

  useEffect(() => {
    loadAdminData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // FR-05 & FR-10 (BR-01): Setujui Konversi Pendapatan ke Poin
  const handleSetujuiKonversi = async (item: TransaksiPendapatan) => {
    const userId = item.wadah_bulking?.user_id;
    const saldoLama = item.wadah_bulking?.profiles?.saldo_poin ?? 0;
    const poinBaru = item.nominal_pendapatan;

    if (userId) {
      await supabase
        .from('profiles')
        .update({ saldo_poin: saldoLama + poinBaru })
        .eq('id', userId);

      await supabase.from('log_poin').insert({
        user_id: userId,
        jenis_aktivitas: `Konversi Setoran Sampah (${item.berat_aktual}g)`,
        jumlah_poin: poinBaru,
      });
    }

    await supabase
      .from('transaksi_pendapatan')
      .update({ status_konversi: 'disetujui' })
      .eq('id', item.id);

    await supabase
      .from('wadah_bulking')
      .update({ status: 'selesai' })
      .eq('id', item.bulking_id);

    setNotif(`Konversi +${poinBaru.toLocaleString('id-ID')} poin berhasil dikirim ke akun nasabah!`);
    await loadAdminData();
  };

  // Audit Log Poin Nasabah (BR-02)
  const handleLihatLog = async (item: PengajuanCair) => {
    const { data } = await supabase
      .from('log_poin')
      .select('id, jenis_aktivitas, jumlah_poin')
      .eq('user_id', item.user_id)
      .order('created_at', { ascending: false });

    setAuditUserName(item.profiles?.nama || 'Nasabah');
    setLogUserTerpilih(data || []);
  };

  // FR-06 (BR-02): Setujui Pencairan E-Wallet
  const handleSetujuiCair = async (item: PengajuanCair) => {
    const saldoSaatIni = item.profiles?.saldo_poin ?? 0;
    if (saldoSaatIni < item.nominal_poin) {
      setNotif('Gagal: Saldo poin nasabah saat ini tidak mencukupi.');
      return;
    }

    const tujuanLabel = item.provider_ewallet
      ? `${item.provider_ewallet} - ${item.nomor_ewallet}`
      : item.nomor_ewallet;

    await supabase
      .from('profiles')
      .update({ saldo_poin: saldoSaatIni - item.nominal_poin })
      .eq('id', item.user_id);

    await supabase.from('log_poin').insert({
      user_id: item.user_id,
      jenis_aktivitas: `Pencairan E-Wallet (${tujuanLabel})`,
      jumlah_poin: -item.nominal_poin,
    });

    await supabase
      .from('pengajuan_pencairan')
      .update({ status: 'dicairkan' })
      .eq('id', item.id);

    setNotif(`Pencairan ke ${tujuanLabel} disetujui dan saldo poin nasabah telah dipotong.`);
    await loadAdminData();
  };

  // Tolak Pencairan E-Wallet
  const handleTolakCair = async (item: PengajuanCair) => {
    const alasan = window.prompt('Masukkan alasan penolakan pencairan:', 'Log aktivitas tidak valid');
    if (!alasan) return;

    await supabase
      .from('pengajuan_pencairan')
      .update({ status: 'ditolak', alasan_penolakan: alasan })
      .eq('id', item.id);

    setNotif('Pengajuan pencairan ditolak dan saldo poin nasabah tetap dipertahankan.');
    await loadAdminData();
  };

  // Simpan Voucher Baru atau Simpan Perubahan Edit Voucher
  const handleSimpanVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaVoucher.trim()) return;

    if (editingVoucherId) {
      const { error } = await supabase
        .from('katalog_voucher')
        .update({
          nama_voucher: namaVoucher.trim(),
          harga_poin: hargaPoin,
          stok: stokVoucher,
        })
        .eq('id', editingVoucherId);

      if (error) {
        setNotif(`Gagal memperbarui voucher: ${error.message}`);
        return;
      }

      setNotif(`Voucher "${namaVoucher.trim()}" berhasil diperbarui!`);
      setEditingVoucherId(null);
    } else {
      const { error } = await supabase.from('katalog_voucher').insert({
        nama_voucher: namaVoucher.trim(),
        harga_poin: hargaPoin,
        stok: stokVoucher,
      });

      if (error) {
        setNotif(`Gagal menambahkan voucher: ${error.message}`);
        return;
      }

      setNotif('Voucher baru berhasil ditambahkan ke katalog!');
    }

    setNamaVoucher('');
    setHargaPoin(5000);
    setStokVoucher(10);
    await loadAdminData();
  };

  const handleMulaiEditVoucher = (v: VoucherItem) => {
    setEditingVoucherId(v.id);
    setNamaVoucher(v.nama_voucher);
    setHargaPoin(v.harga_poin);
    setStokVoucher(v.stok);
  };

  const handleBatalEditVoucher = () => {
    setEditingVoucherId(null);
    setNamaVoucher('');
    setHargaPoin(5000);
    setStokVoucher(10);
  };

  const handleHapusVoucher = async (v: VoucherItem) => {
    const yakin = window.confirm(`Hapus voucher "${v.nama_voucher}" dari katalog?`);
    if (!yakin) return;

    await supabase.from('katalog_voucher').delete().eq('id', v.id);
    if (editingVoucherId === v.id) {
      handleBatalEditVoucher();
    }
    setNotif(`Voucher "${v.nama_voucher}" telah dihapus.`);
    await loadAdminData();
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/login');
  };

  const pendingKonversi = transaksiList.filter((t) => t.status_konversi !== 'disetujui').length;
  const pendingCair = pengajuanCair.filter((c) => c.status === 'pending').length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/" className="text-lg font-extrabold text-slate-900">
              Trash<span className="text-emerald-600">Pay</span>
            </Link>
            <span className="px-2.5 py-0.5 text-xs font-bold bg-purple-100 text-purple-700 rounded-md">
              Administrator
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
        {/* Statistik Ringkas Admin */}
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <p className="text-xs font-semibold text-slate-500">Antrean Konversi Poin (BR-01)</p>
            <p className="text-2xl font-extrabold text-emerald-600 mt-1">{pendingKonversi}</p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <p className="text-xs font-semibold text-slate-500">Pengajuan Cair Pending (BR-02)</p>
            <p className="text-2xl font-extrabold text-amber-600 mt-1">{pendingCair}</p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <p className="text-xs font-semibold text-slate-500">Total Transaksi Selesai</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">
              {transaksiList.filter((t) => t.status_konversi === 'disetujui').length}
            </p>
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

        {/* Tab Navigasi Admin */}
        <div className="flex gap-2 border-b border-slate-200 overflow-x-auto">
          {[
            { id: 'konversi', label: '1. Konversi Pendapatan ke Poin (BR-01)' },
            { id: 'pencairan', label: '2. Validasi Pencairan E-Wallet (BR-02)' },
            { id: 'voucher', label: '3. Kelola Katalog Voucher' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-4 py-2.5 text-xs sm:text-sm font-bold rounded-t-xl whitespace-nowrap transition cursor-pointer ${
                tab === t.id
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-b-0 border-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* TAB 1: KONVERSI POIN */}
        {tab === 'konversi' && (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="p-5 border-b border-slate-100">
              <h2 className="text-base font-extrabold text-slate-900">
                Laporan Penimbangan Terkonfirmasi Bank Sampah (FR-05 &amp; FR-10)
              </h2>
            </div>
            {transaksiList.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Belum ada laporan penimbangan dari Bank Sampah.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-3.5 px-5 font-bold">Nasabah</th>
                      <th className="py-3.5 px-5 font-bold">Berat Fisik Aktual</th>
                      <th className="py-3.5 px-5 font-bold">Nominal / Poin</th>
                      <th className="py-3.5 px-5 font-bold">Status</th>
                      <th className="py-3.5 px-5 font-bold text-right">Aksi Admin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {transaksiList.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-5 font-bold text-slate-900">
                          {item.wadah_bulking?.profiles?.nama || 'Nasabah'}
                        </td>
                        <td className="py-3.5 px-5">{item.berat_aktual.toLocaleString('id-ID')} gram</td>
                        <td className="py-3.5 px-5 font-bold text-emerald-700">
                          +{item.nominal_pendapatan.toLocaleString('id-ID')} Poin
                        </td>
                        <td className="py-3.5 px-5">
                          <span
                            className={`px-2.5 py-1 rounded-md font-bold uppercase text-[10px] ${
                              item.status_konversi === 'disetujui'
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {item.status_konversi}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          {item.status_konversi === 'disetujui' ? (
                            <span className="text-emerald-600 font-semibold">Poin Terkirim</span>
                          ) : (
                            <button
                              onClick={() => handleSetujuiKonversi(item)}
                              className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg transition cursor-pointer"
                            >
                              Setujui Konversi Poin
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
        )}

        {/* TAB 2: PENCAIRAN E-WALLET */}
        {tab === 'pencairan' && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="p-5 border-b border-slate-100">
                <h2 className="text-base font-extrabold text-slate-900">
                  Verifikasi Pencairan Reward E-Wallet (FR-06 &amp; BR-02)
                </h2>
              </div>

              {pengajuanCair.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Belum ada pengajuan pencairan E-Wallet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {pengajuanCair.map((item) => (
                    <div
                      key={item.id}
                      className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <p className="font-bold text-sm text-slate-900">
                            {item.profiles?.nama || 'Nasabah'}
                          </p>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              item.status === 'dicairkan'
                                ? 'bg-emerald-100 text-emerald-700'
                                : item.status === 'ditolak'
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {item.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">
                          Tujuan:{' '}
                          <strong>
                            {item.provider_ewallet
                              ? `${item.provider_ewallet} - ${item.nomor_ewallet}`
                              : item.nomor_ewallet}
                          </strong>{' '}
                          &bull; Nominal:{' '}
                          <strong className="text-emerald-700">
                            {item.nominal_poin.toLocaleString('id-ID')} Poin
                          </strong>
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() => handleLihatLog(item)}
                          className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg transition cursor-pointer"
                        >
                          Audit Log Poin
                        </button>
                        {item.status === 'pending' && (
                          <>
                            <button
                              onClick={() => handleSetujuiCair(item)}
                              className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition cursor-pointer"
                            >
                              Setujui
                            </button>
                            <button
                              onClick={() => handleTolakCair(item)}
                              className="px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg transition cursor-pointer"
                            >
                              Tolak
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {logUserTerpilih.length > 0 && (
              <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex justify-between items-center mb-3">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Log Aktivitas Poin — {auditUserName} (Audit BR-02)
                  </h3>
                  <button
                    onClick={() => setLogUserTerpilih([])}
                    className="text-xs font-bold text-slate-500 hover:text-slate-800"
                  >
                    Tutup Log
                  </button>
                </div>
                <ul className="text-xs space-y-1.5">
                  {logUserTerpilih.map((log) => (
                    <li key={log.id} className="flex justify-between border-b border-slate-100 py-1.5">
                      <span className="text-slate-700">{log.jenis_aktivitas}</span>
                      <span
                        className={
                          log.jumlah_poin > 0
                            ? 'text-emerald-600 font-bold'
                            : 'text-rose-600 font-bold'
                        }
                      >
                        {log.jumlah_poin > 0 ? `+${log.jumlah_poin}` : log.jumlah_poin} Poin
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: KELOLA KATALOG VOUCHER (TAMBAH, EDIT, HAPUS) */}
        {tab === 'voucher' && (
          <div className="grid lg:grid-cols-12 gap-6">
            {/* Form Tambah / Edit Voucher */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-4 h-fit">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-slate-900">
                  {editingVoucherId ? 'Edit Item Voucher' : 'Tambah Item Katalog Voucher'}
                </h2>
                {editingVoucherId && (
                  <span className="px-2 py-0.5 text-[11px] font-bold bg-amber-100 text-amber-800 rounded">
                    Mode Edit
                  </span>
                )}
              </div>

              <form onSubmit={handleSimpanVoucher} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Nama Voucher</label>
                  <input
                    type="text"
                    required
                    value={namaVoucher}
                    onChange={(e) => setNamaVoucher(e.target.value)}
                    placeholder="Contoh: Voucher Belanja Minimarket Rp 10.000"
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Harga (Poin)</label>
                    <input
                      type="number"
                      min={100}
                      required
                      value={hargaPoin}
                      onChange={(e) => setHargaPoin(Number(e.target.value))}
                      className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Stok</label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={stokVoucher}
                      onChange={(e) => setStokVoucher(Number(e.target.value))}
                      className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300"
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition cursor-pointer"
                  >
                    {editingVoucherId ? 'Simpan Perubahan' : 'Simpan ke Katalog'}
                  </button>
                  {editingVoucherId && (
                    <button
                      type="button"
                      onClick={handleBatalEditVoucher}
                      className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition cursor-pointer"
                    >
                      Batal
                    </button>
                  )}
                </div>
              </form>
            </div>

            {/* Daftar Voucher yang Tersedia */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="p-5 border-b border-slate-100">
                <h2 className="text-base font-extrabold text-slate-900">
                  Daftar Katalog Voucher Aktif ({voucherList.length})
                </h2>
              </div>

              {voucherList.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Belum ada voucher di katalog. Tambahkan voucher baru melalui formulir di samping.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="py-3.5 px-5 font-bold">Nama Voucher</th>
                        <th className="py-3.5 px-5 font-bold">Harga</th>
                        <th className="py-3.5 px-5 font-bold">Stok</th>
                        <th className="py-3.5 px-5 font-bold text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {voucherList.map((v) => (
                        <tr
                          key={v.id}
                          className={editingVoucherId === v.id ? 'bg-amber-50/60' : 'hover:bg-slate-50/70'}
                        >
                          <td className="py-3.5 px-5 font-bold text-slate-900">{v.nama_voucher}</td>
                          <td className="py-3.5 px-5 font-semibold text-emerald-700">
                            {v.harga_poin.toLocaleString('id-ID')} Poin
                          </td>
                          <td className="py-3.5 px-5">
                            <span
                              className={`px-2 py-0.5 rounded font-bold ${
                                v.stok > 0
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              {v.stok}
                            </span>
                          </td>
                          <td className="py-3.5 px-5 text-right space-x-2 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleMulaiEditVoucher(v)}
                              className="px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-900 font-bold rounded-lg transition cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleHapusVoucher(v)}
                              className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 font-bold rounded-lg transition cursor-pointer"
                            >
                              Hapus
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}