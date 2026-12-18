'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import LogoutConfirmModal from '../../../components/LogoutConfirm';
import RiwayatPenukaranVoucherAdmin from '../../../components/RiwayatPenukaranVoucher';
import ToastNotif, { ToastData } from '../../../components/ToastNotif';
import { supabase } from '../../../lib/supabase';
import RoleGuard from '../../../components/RoleGuard';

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

function AdminDashboardContent() {
  const router = useRouter();
  const [tab, setTab] = useState<'konversi' | 'pencairan' | 'voucher' | 'riwayat_voucher'>(
    'konversi'
  );
  const [transaksiList, setTransaksiList] = useState<TransaksiPendapatan[]>([]);
  const [pengajuanCair, setPengajuanCair] = useState<PengajuanCair[]>([]);
  const [voucherList, setVoucherList] = useState<VoucherItem[]>([]);
  const [logUserTerpilih, setLogUserTerpilih] = useState<LogPoin[]>([]);
  const [auditUserName, setAuditUserName] = useState('');
  const [notif, setNotif] = useState<ToastData | null>(null);

  // State Modal Konfirmasi Logout
  const [logoutTarget, setLogoutTarget] = useState<'login' | 'beranda' | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  // State Modal Tolak Pencairan & Hapus Voucher
  const [tolakModalItem, setTolakModalItem] = useState<PengajuanCair | null>(null);
  const [alasanTolak, setAlasanTolak] = useState('Log aktivitas poin tidak valid');
  const [hapusVoucherItem, setHapusVoucherItem] = useState<VoucherItem | null>(null);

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

  // Setujui Konversi Pendapatan ke Poin
  const handleSetujuiKonversi = async (item: TransaksiPendapatan) => {
    const userId = item.wadah_bulking?.user_id;
    const poinBaru = item.nominal_pendapatan;

    if (userId) {
      const { data: profTerbaru, error: fetchErr } = await supabase
        .from('profiles')
        .select('saldo_poin')
        .eq('id', userId)
        .single();

      if (fetchErr) {
        setNotif({
          type: 'err',
          title: 'Gagal Membaca Saldo',
          text: `Tidak dapat membaca saldo nasabah: ${fetchErr.message}`,
        });
        return;
      }

      const saldoLama = Number(
        profTerbaru?.saldo_poin ?? item.wadah_bulking?.profiles?.saldo_poin ?? 0
      );

      const { data: updatedProf, error: updateErr } = await supabase
        .from('profiles')
        .update({ saldo_poin: saldoLama + poinBaru })
        .eq('id', userId)
        .select('id');

      if (updateErr || !updatedProf || updatedProf.length === 0) {
        setNotif({
          type: 'err',
          title: 'Gagal Menambah Poin',
          text: updateErr
            ? updateErr.message
            : 'Pembaruan saldo ditolak oleh kebijakan RLS Supabase. Pastikan policy UPDATE Admin pada tabel profiles sudah aktif.',
        });
        return;
      }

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

    setNotif({
      type: 'ok',
      title: 'Konversi Disetujui',
      text: `+${poinBaru.toLocaleString('id-ID')} poin berhasil dikirim ke akun nasabah!`,
    });
    await loadAdminData();
  };

  // Audit Log Poin Nasabah
  const handleLihatLog = async (item: PengajuanCair) => {
    const { data } = await supabase
      .from('log_poin')
      .select('id, jenis_aktivitas, jumlah_poin')
      .eq('user_id', item.user_id)
      .order('created_at', { ascending: false });

    setAuditUserName(item.profiles?.nama || 'Nasabah');
    setLogUserTerpilih(data || []);
  };

  // Setujui Pencairan E-Wallet
  const handleSetujuiCair = async (item: PengajuanCair) => {
    const { data: profTerbaru, error: fetchErr } = await supabase
      .from('profiles')
      .select('saldo_poin')
      .eq('id', item.user_id)
      .single();

    if (fetchErr) {
      setNotif({
        type: 'err',
        title: 'Gagal Membaca Saldo',
        text: `Tidak dapat membaca saldo nasabah: ${fetchErr.message}`,
      });
      return;
    }

    const saldoSaatIni = Number(profTerbaru?.saldo_poin ?? item.profiles?.saldo_poin ?? 0);
    if (saldoSaatIni < item.nominal_poin) {
      setNotif({
        type: 'err',
        title: 'Saldo Tidak Mencukupi',
        text: 'Saldo poin nasabah saat ini kurang dari nominal pencairan yang diajukan.',
      });
      return;
    }

    const tujuanLabel = item.provider_ewallet
      ? `${item.provider_ewallet} - ${item.nomor_ewallet}`
      : item.nomor_ewallet;

    const { data: updatedProf, error: updateErr } = await supabase
      .from('profiles')
      .update({ saldo_poin: saldoSaatIni - item.nominal_poin })
      .eq('id', item.user_id)
      .select('id');

    if (updateErr || !updatedProf || updatedProf.length === 0) {
      setNotif({
        type: 'err',
        title: 'Gagal Memotong Saldo',
        text: updateErr
          ? updateErr.message
          : 'Pembaruan saldo ditolak oleh kebijakan RLS Supabase. Pastikan policy UPDATE Admin pada tabel profiles sudah aktif.',
      });
      return;
    }

    await supabase.from('log_poin').insert({
      user_id: item.user_id,
      jenis_aktivitas: `Pencairan E-Wallet (${tujuanLabel})`,
      jumlah_poin: -item.nominal_poin,
    });

    await supabase
      .from('pengajuan_pencairan')
      .update({ status: 'dicairkan' })
      .eq('id', item.id);

    setNotif({
      type: 'ok',
      title: 'Pencairan Disetujui',
      text: `Dana ke ${tujuanLabel} disetujui dan saldo poin nasabah telah dipotong.`,
    });
    await loadAdminData();
  };

  // Eksekusi Tolak Pencairan E-Wallet dari Modal
  const handleKonfirmasiTolakCair = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tolakModalItem || !alasanTolak.trim()) return;

    await supabase
      .from('pengajuan_pencairan')
      .update({ status: 'ditolak', alasan_penolakan: alasanTolak.trim() })
      .eq('id', tolakModalItem.id);

    setTolakModalItem(null);
    setNotif({
      type: 'ok',
      title: 'Pengajuan Ditolak',
      text: 'Pengajuan pencairan ditolak dan saldo poin nasabah tetap dipertahankan.',
    });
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
        setNotif({ type: 'err', title: 'Gagal Memperbarui', text: error.message });
        return;
      }

      setNotif({
        type: 'ok',
        title: 'Voucher Diperbarui',
        text: `Item "${namaVoucher.trim()}" berhasil disimpan.`,
      });
      setEditingVoucherId(null);
    } else {
      const { error } = await supabase.from('katalog_voucher').insert({
        nama_voucher: namaVoucher.trim(),
        harga_poin: hargaPoin,
        stok: stokVoucher,
      });

      if (error) {
        setNotif({ type: 'err', title: 'Gagal Menambahkan', text: error.message });
        return;
      }

      setNotif({
        type: 'ok',
        title: 'Voucher Ditambahkan',
        text: `Voucher "${namaVoucher.trim()}" berhasil masuk ke katalog.`,
      });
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

  const handleKonfirmasiHapusVoucher = async () => {
    if (!hapusVoucherItem) return;
    const nama = hapusVoucherItem.nama_voucher;

    await supabase.from('katalog_voucher').delete().eq('id', hapusVoucherItem.id);
    if (editingVoucherId === hapusVoucherItem.id) {
      handleBatalEditVoucher();
    }
    setHapusVoucherItem(null);
    setNotif({
      type: 'ok',
      title: 'Voucher Dihapus',
      text: `Voucher "${nama}" telah dihapus dari katalog.`,
    });
    await loadAdminData();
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

  const pendingKonversi = transaksiList.filter((t) => t.status_konversi !== 'disetujui').length;
  const pendingCair = pengajuanCair.filter((c) => c.status === 'pending').length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      {/* Floating Toast Popup Notifikasi */}
      <ToastNotif notif={notif} onClose={() => setNotif(null)} />

      {/* Modal Konfirmasi Logout */}
      <LogoutConfirmModal
        isOpen={logoutTarget !== null}
        target={logoutTarget}
        loading={loggingOut}
        onClose={() => setLogoutTarget(null)}
        onConfirm={handleConfirmLogout}
      />

      {/* Modal Alasan Penolakan Pencairan */}
      {tolakModalItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleKonfirmasiTolakCair}
            className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-xl space-y-4"
          >
            <div>
              <span className="inline-block px-2.5 py-0.5 text-[11px] font-bold bg-rose-100 text-rose-700 rounded">
                TOLAK PENCAIRAN
              </span>
              <h3 className="text-lg font-extrabold text-slate-900 pt-1">
                Tolak Pengajuan {tolakModalItem.profiles?.nama || 'Nasabah'}?
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Tuliskan alasan penolakan agar dapat dilihat pada dashboard nasabah.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Alasan Penolakan
              </label>
              <input
                type="text"
                required
                value={alasanTolak}
                onChange={(e) => setAlasanTolak(e.target.value)}
                className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-rose-500"
              />
            </div>

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => setTolakModalItem(null)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl transition cursor-pointer"
              >
                Konfirmasi Tolak
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Voucher */}
      {hapusVoucherItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-xl space-y-4">
            <div>
              <span className="inline-block px-2.5 py-0.5 text-[11px] font-bold bg-rose-100 text-rose-700 rounded">
                HAPUS ITEM KATALOG
              </span>
              <h3 className="text-lg font-extrabold text-slate-900 pt-1">
                Hapus voucher &ldquo;{hapusVoucherItem.nama_voucher}&rdquo;?
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Item yang dihapus tidak akan muncul lagi di katalog penukaran masyarakat.
              </p>
            </div>

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => setHapusVoucherItem(null)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleKonfirmasiHapusVoucher}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl transition cursor-pointer"
              >
                Ya, Hapus Voucher
              </button>
            </div>
          </div>
        </div>
      )}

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
            <span className="px-2.5 py-0.5 text-xs font-bold bg-purple-100 text-purple-700 rounded-md">
              Administrator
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
        {/* Statistik Ringkas Admin */}
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <p className="text-xs font-semibold text-slate-500">Antrean Konversi Poin</p>
            <p className="text-2xl font-extrabold text-emerald-600 mt-1">{pendingKonversi}</p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <p className="text-xs font-semibold text-slate-500">Pengajuan Cair Pending</p>
            <p className="text-2xl font-extrabold text-amber-600 mt-1">{pendingCair}</p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <p className="text-xs font-semibold text-slate-500">Total Transaksi Selesai</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">
              {transaksiList.filter((t) => t.status_konversi === 'disetujui').length}
            </p>
          </div>
        </div>

        {/* Tab Navigasi Admin */}
        <div className="flex gap-2 border-b border-slate-200 overflow-x-auto">
          {[
            { id: 'konversi', label: '1. Konversi Pendapatan ke Poin' },
            { id: 'pencairan', label: '2. Validasi Pencairan E-Wallet' },
            { id: 'voucher', label: '3. Kelola Katalog Voucher' },
            { id: 'riwayat_voucher', label: '4. Riwayat Penukaran Voucher & E-Wallet' },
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
                Laporan Penimbangan Terkonfirmasi Bank Sampah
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
                  Verifikasi Pencairan Reward E-Wallet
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
                              onClick={() => {
                                setTolakModalItem(item);
                                setAlasanTolak('Log aktivitas poin tidak valid');
                              }}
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
                    Log Aktivitas Poin — {auditUserName}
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
                    <li
                      key={log.id}
                      className="flex justify-between border-b border-slate-100 py-1.5"
                    >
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

        {/* TAB 3: KELOLA KATALOG VOUCHER */}
        {tab === 'voucher' && (
          <div className="grid lg:grid-cols-12 gap-6">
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
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nama Voucher
                  </label>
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
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Harga (Poin)
                    </label>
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

            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-slate-900">
                  Daftar Katalog Voucher Aktif ({voucherList.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('riwayat_voucher')}
                  className="text-xs font-bold text-emerald-600 hover:text-emerald-800 hover:underline self-start sm:self-auto cursor-pointer"
                >
                  Lihat Riwayat Penukar &rarr;
                </button>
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
                          className={
                            editingVoucherId === v.id
                              ? 'bg-amber-50/60'
                              : 'hover:bg-slate-50/70'
                          }
                        >
                          <td className="py-3.5 px-5 font-bold text-slate-900">
                            {v.nama_voucher}
                          </td>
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
                              onClick={() => setHapusVoucherItem(v)}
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

        {/* TAB 4: RIWAYAT PENUKARAN VOUCHER */}
        {tab === 'riwayat_voucher' && <RiwayatPenukaranVoucherAdmin />}
      </main>
    </div>
  );
}

export default function AdminDashboard() {
  return (
    <RoleGuard allowedRole="admin">
      <AdminDashboardContent />
    </RoleGuard>
  );
}
