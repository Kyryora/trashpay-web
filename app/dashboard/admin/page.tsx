'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import LogoutConfirmModal from '../../../components/LogoutConfirm';
import RiwayatPenukaranVoucherAdmin from '../../../components/RiwayatPenukaranVoucher';
import RoleGuard from '../../../components/RoleGuard';
import ToastNotif, { ToastData } from '../../../components/ToastNotif';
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
  alasan_penolakan?: string | null;
  created_at?: string | null;
  profiles?: { nama: string; saldo_poin: number };
}

interface LogPoin {
  id: string;
  jenis_aktivitas: string;
  jumlah_poin: number;
  created_at?: string | null;
}

interface VoucherItem {
  id: string;
  nama_voucher: string;
  harga_poin: number;
  stok: number;
}

// Konfigurasi SLA sesuai NFR-05 (24 Jam)
const SLA_BATAS_JAM = 24;
const SLA_BATAS_MS = SLA_BATAS_JAM * 60 * 60 * 1000;
const SLA_WARNING_MS = 18 * 60 * 60 * 1000; // Peringatan mulai sisa <= 6 jam

type StatusSla = 'overdue' | 'warning' | 'aman' | 'unknown' | 'selesai';

interface InfoSla {
  status: StatusSla;
  isOverdue: boolean;
  isWarning: boolean;
  elapsedMs: number;
  overdueMs: number;
  sisaMs: number;
}

function formatDurasiMs(ms: number): string {
  const totalMenit = Math.max(0, Math.floor(ms / 60000));
  const hari = Math.floor(totalMenit / 1440);
  const jam = Math.floor((totalMenit % 1440) / 60);
  const menit = totalMenit % 60;

  if (hari > 0) return `${hari} hari ${jam} jam`;
  if (jam > 0) return `${jam} jam ${menit} menit`;
  return `${menit} menit`;
}

function formatWaktuPengajuan(isoDate?: string | null): string {
  if (!isoDate) return 'Waktu tidak tercatat';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return 'Waktu tidak tercatat';

  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getInfoSla(item: PengajuanCair, nowMs: number): InfoSla {
  if (item.status !== 'pending') {
    return {
      status: 'selesai',
      isOverdue: false,
      isWarning: false,
      elapsedMs: 0,
      overdueMs: 0,
      sisaMs: 0,
    };
  }

  if (!item.created_at) {
    return {
      status: 'unknown',
      isOverdue: false,
      isWarning: false,
      elapsedMs: 0,
      overdueMs: 0,
      sisaMs: 0,
    };
  }

  const createdMs = new Date(item.created_at).getTime();
  if (Number.isNaN(createdMs)) {
    return {
      status: 'unknown',
      isOverdue: false,
      isWarning: false,
      elapsedMs: 0,
      overdueMs: 0,
      sisaMs: 0,
    };
  }

  const elapsedMs = Math.max(0, nowMs - createdMs);

  if (elapsedMs > SLA_BATAS_MS) {
    return {
      status: 'overdue',
      isOverdue: true,
      isWarning: false,
      elapsedMs,
      overdueMs: elapsedMs - SLA_BATAS_MS,
      sisaMs: 0,
    };
  }

  if (elapsedMs >= SLA_WARNING_MS) {
    return {
      status: 'warning',
      isOverdue: false,
      isWarning: true,
      elapsedMs,
      overdueMs: 0,
      sisaMs: SLA_BATAS_MS - elapsedMs,
    };
  }

  return {
    status: 'aman',
    isOverdue: false,
    isWarning: false,
    elapsedMs,
    overdueMs: 0,
    sisaMs: SLA_BATAS_MS - elapsedMs,
  };
}

function AdminDashboardContent() {
  const router = useRouter();
  const [tab, setTab] = useState<'konversi' | 'pencairan' | 'voucher' | 'riwayat_voucher'>(
    'konversi'
  );
  const [transaksiList, setTransaksiList] = useState<TransaksiPendapatan[]>([]);
  const [pengajuanCair, setPengajuanCair] = useState<PengajuanCair[]>([]);
  const [voucherList, setVoucherList] = useState<VoucherItem[]>([]);
  const [notif, setNotif] = useState<ToastData | null>(null);

  // State Inline Audit Log (satu terbuka dalam satu waktu)
  const [activeAuditId, setActiveAuditId] = useState<string | null>(null);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [auditError, setAuditError] = useState('');
  const [auditSaldoPoin, setAuditSaldoPoin] = useState<number | null>(null);
  const [logUserTerpilih, setLogUserTerpilih] = useState<LogPoin[]>([]);
  const auditReqIdRef = useRef(0);

  // Timer real-time SLA NFR-05 (diperbarui setiap 1 menit)
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const prevOverdueRef = useRef(0);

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
      .order('created_at', { ascending: false });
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

  // Perbarui jam acuan SLA setiap 60 detik tanpa menghentikan aktivitas admin
  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);
    return () => clearInterval(interval);
  }, []);

  // Prioritaskan pengajuan pending yang melewati SLA (> 24 jam) di paling atas
  const pengajuanCairTerurut = useMemo(() => {
    const getRank = (info: InfoSla) => {
      if (info.status === 'overdue') return 0;
      if (info.status === 'warning') return 1;
      if (info.status === 'aman' || info.status === 'unknown') return 2;
      return 3;
    };

    return [...pengajuanCair].sort((a, b) => {
      const infoA = getInfoSla(a, nowMs);
      const infoB = getInfoSla(b, nowMs);
      const rankDiff = getRank(infoA) - getRank(infoB);
      if (rankDiff !== 0) return rankDiff;

      const timeA = a.created_at ? new Date(a.created_at).getTime() : NaN;
      const timeB = b.created_at ? new Date(b.created_at).getTime() : NaN;

      // Pending diurutkan dari yang paling lama menunggu (teratas)
      if (getRank(infoA) < 3) {
        const safeA = Number.isNaN(timeA) ? Number.MAX_SAFE_INTEGER : timeA;
        const safeB = Number.isNaN(timeB) ? Number.MAX_SAFE_INTEGER : timeB;
        return safeA - safeB;
      }

      // Yang sudah selesai/ditolak diurutkan dari yang terbaru
      const safeA = Number.isNaN(timeA) ? 0 : timeA;
      const safeB = Number.isNaN(timeB) ? 0 : timeB;
      return safeB - safeA;
    });
  }, [pengajuanCair, nowMs]);

  const jumlahOverdueSla = useMemo(
    () => pengajuanCair.filter((item) => getInfoSla(item, nowMs).isOverdue).length,
    [pengajuanCair, nowMs]
  );

  // Trigger notifikasi pengingat otomatis non-interrupting saat ada pengajuan > 24 jam
  useEffect(() => {
    if (jumlahOverdueSla > prevOverdueRef.current) {
      setNotif({
        type: 'err',
        title: `Pengingat Tinjauan (${jumlahOverdueSla} Pengajuan)`,
        text: `Terdapat ${jumlahOverdueSla} pengajuan pencairan E-Wallet berstatus pending yang melebihi batas 24 jam. Antrean telah diprioritaskan di urutan teratas.`,
      });
    }
    prevOverdueRef.current = jumlahOverdueSla;
  }, [jumlahOverdueSla]);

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

  // Tutup Audit Log yang sedang terbuka
  const handleTutupAudit = () => {
    auditReqIdRef.current += 1;
    setActiveAuditId(null);
    setLoadingAudit(false);
    setAuditError('');
    setAuditSaldoPoin(null);
    setLogUserTerpilih([]);
  };

  // Audit Log Poin Nasabah (Inline Accordion — membuka user baru otomatis menutup sebelumnya)
  const handleLihatLog = async (item: PengajuanCair) => {
    if (activeAuditId === item.id) {
      handleTutupAudit();
      return;
    }

    const reqId = ++auditReqIdRef.current;
    setActiveAuditId(item.id);
    setLoadingAudit(true);
    setAuditError('');
    setAuditSaldoPoin(null);
    setLogUserTerpilih([]);

    try {
      const [logRes, profRes] = await Promise.all([
        supabase
          .from('log_poin')
          .select('id, jenis_aktivitas, jumlah_poin, created_at')
          .eq('user_id', item.user_id)
          .order('created_at', { ascending: false }),
        supabase
          .from('profiles')
          .select('saldo_poin')
          .eq('id', item.user_id)
          .maybeSingle(),
      ]);

      // Abaikan hasil jika admin sudah berpindah membuka audit log user lain
      if (auditReqIdRef.current !== reqId) return;

      if (logRes.error) {
        setAuditError(logRes.error.message);
      } else {
        setLogUserTerpilih((logRes.data ?? []) as LogPoin[]);
      }

      const saldoTerbaru =
        !profRes.error && profRes.data
          ? Number(profRes.data.saldo_poin ?? 0)
          : Number(item.profiles?.saldo_poin ?? 0);
      setAuditSaldoPoin(saldoTerbaru);
    } catch (err: unknown) {
      if (auditReqIdRef.current !== reqId) return;
      setAuditError(
        err instanceof Error ? err.message : 'Gagal memuat audit log poin nasabah.'
      );
      setAuditSaldoPoin(Number(item.profiles?.saldo_poin ?? 0));
    } finally {
      if (auditReqIdRef.current === reqId) {
        setLoadingAudit(false);
      }
    }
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

    if (activeAuditId === item.id) {
      handleTutupAudit();
    }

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

    if (activeAuditId === tolakModalItem.id) {
      handleTutupAudit();
    }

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
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <p className="text-xs font-semibold text-slate-500">Antrean Konversi Poin</p>
            <p className="text-2xl font-extrabold text-emerald-600 mt-1">{pendingKonversi}</p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <p className="text-xs font-semibold text-slate-500">Pengajuan Cair Pending</p>
            <p className="text-2xl font-extrabold text-amber-600 mt-1">{pendingCair}</p>
          </div>
          <button
            type="button"
            onClick={() => setTab('pencairan')}
            className={`text-left p-5 rounded-2xl border transition cursor-pointer ${
              jumlahOverdueSla > 0
                ? 'bg-rose-50 border-rose-300 hover:bg-rose-100/70'
                : 'bg-white border-slate-200 hover:bg-slate-50'
            }`}
          >
            <p
              className={`text-xs font-semibold ${
                jumlahOverdueSla > 0 ? 'text-rose-700' : 'text-slate-500'
              }`}
            >
              Melewati Batas Waktu (&gt; 24 Jam)
            </p>
            <p
              className={`text-2xl font-extrabold mt-1 ${
                jumlahOverdueSla > 0 ? 'text-rose-600' : 'text-slate-900'
              }`}
            >
              {jumlahOverdueSla}
            </p>
          </button>
          <div className="bg-white p-5 rounded-2xl border border-slate-200">
            <p className="text-xs font-semibold text-slate-500">Total Transaksi Selesai</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">
              {transaksiList.filter((t) => t.status_konversi === 'disetujui').length}
            </p>
          </div>
        </div>

        {/* Banner Pengingat SLA Non-Interrupting (NFR-05) */}
        {jumlahOverdueSla > 0 && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-extrabold uppercase tracking-wide">
                  Pengingat Tinjauan
                </span>
                <p className="text-xs sm:text-sm font-extrabold text-rose-900">
                  {jumlahOverdueSla} pengajuan pencairan E-Wallet telah menunggu lebih dari{' '}
                  {SLA_BATAS_JAM} jam
                </p>
              </div>
              <p className="text-xs text-rose-700">
                Antrean lain tetap berjalan normal. Pengajuan yang melewati Batas Waktu telah ditempatkan di urutan paling atas.
              </p>
            </div>
            {tab !== 'pencairan' && (
              <button
                type="button"
                onClick={() => setTab('pencairan')}
                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shrink-0 self-start sm:self-auto transition cursor-pointer"
              >
                Tinjau Sekarang &rarr;
              </button>
            )}
          </div>
        )}

        {/* Tab Navigasi Admin */}
        <div className="flex gap-2 border-b border-slate-200 overflow-x-auto">
          {[
            { id: 'konversi', label: '1. Konversi Pendapatan ke Poin' },
            { id: 'pencairan', label: '2. Validasi Pencairan E-Wallet', badgeOverdue: jumlahOverdueSla },
            { id: 'voucher', label: '3. Kelola Katalog Voucher' },
            { id: 'riwayat_voucher', label: '4. Riwayat Penukaran Voucher & E-Wallet' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-4 py-2.5 text-xs sm:text-sm font-bold rounded-t-xl whitespace-nowrap transition cursor-pointer flex items-center gap-2 ${
                tab === t.id
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-b-0 border-slate-200'
              }`}
            >
              <span>{t.label}</span>
              {Boolean(t.badgeOverdue && t.badgeOverdue > 0) && (
                <span
                  className={`min-w-5 h-5 px-1.5 inline-flex items-center justify-center rounded-full text-[10px] font-extrabold ${
                    tab === t.id ? 'bg-rose-500 text-white' : 'bg-rose-100 text-rose-700'
                  }`}
                >
                  {t.badgeOverdue}
                </span>
              )}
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
                        <td className="py-3.5 px-5">
                          {item.berat_aktual.toLocaleString('id-ID')} gram
                        </td>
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

        {/* TAB 2: PENCAIRAN E-WALLET (Dengan SLA NFR-05 & Inline Accordion Audit Log) */}
        {tab === 'pencairan' && (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Verifikasi Pencairan Reward E-Wallet
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Batas waktu tinjauan: maksimal {SLA_BATAS_JAM} jam sejak pengajuan. Antrean prioritas tampil di urutan teratas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('riwayat_voucher')}
                className="text-xs font-bold text-emerald-600 hover:text-emerald-800 hover:underline self-start sm:self-auto cursor-pointer shrink-0"
              >
                Lihat Semua Riwayat Penukaran &rarr;
              </button>
            </div>

            {pengajuanCairTerurut.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Belum ada pengajuan pencairan E-Wallet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {pengajuanCairTerurut.map((item) => {
                  const sla = getInfoSla(item, nowMs);
                  const isAuditOpen = activeAuditId === item.id;
                  const saldoTampil =
                    isAuditOpen && auditSaldoPoin !== null
                      ? auditSaldoPoin
                      : Number(item.profiles?.saldo_poin ?? 0);
                  const estimasiSisa = saldoTampil - item.nominal_poin;

                  return (
                    <div
                      key={item.id}
                      className={`p-5 transition ${
                        sla.isOverdue
                          ? 'bg-rose-50/50 border-l-4 border-l-rose-500'
                          : sla.isWarning
                          ? 'bg-amber-50/40 border-l-4 border-l-amber-400'
                          : 'hover:bg-slate-50/70'
                      }`}
                    >
                      {/* Baris Utama User */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2 flex-wrap">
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

                            {/* Indikator SLA NFR-05 */}
                            {sla.isOverdue && (
                              <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-extrabold uppercase">
                                Lewat +{formatDurasiMs(sla.overdueMs)}
                              </span>
                            )}
                            {sla.isWarning && (
                              <span className="px-2 py-0.5 rounded bg-amber-500 text-white text-[10px] font-extrabold uppercase">
                                Segera Tinjau &bull; Sisa Waktu {formatDurasiMs(sla.sisaMs)}
                              </span>
                            )}
                            {sla.status === 'aman' && (
                              <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-700 text-[10px] font-bold">
                                Sisa Waktu {formatDurasiMs(sla.sisaMs)}
                              </span>
                            )}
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

                          <p className="text-[11px] text-slate-500">
                            Waktu Pengajuan:{' '}
                            <strong className="text-slate-700">
                              {formatWaktuPengajuan(item.created_at)}
                            </strong>
                            {item.status === 'pending' && sla.status !== 'unknown' && (
                              <> &bull; Menunggu selama {formatDurasiMs(sla.elapsedMs)}</>
                            )}
                          </p>

                          {item.status === 'ditolak' && item.alasan_penolakan && (
                            <p className="text-[11px] text-rose-600 font-semibold">
                              Alasan Penolakan: {item.alasan_penolakan}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleLihatLog(item)}
                            className={`px-3 py-2 text-xs font-bold rounded-lg transition cursor-pointer ${
                              isAuditOpen
                                ? 'bg-slate-800 hover:bg-slate-700 text-white'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                            }`}
                          >
                            {isAuditOpen ? 'Tutup Audit Log' : 'Audit Log Poin'}
                          </button>
                          {item.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleSetujuiCair(item)}
                                className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition cursor-pointer"
                              >
                                Setujui
                              </button>
                              <button
                                type="button"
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

                      {/* Panel Audit Log Poin Inline (tepat di bawah nama user ini) */}
                      {isAuditOpen && (
                        <div className="mt-4 p-4 bg-white rounded-xl border border-slate-200 shadow-xs space-y-3">
                          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                            <h3 className="text-xs sm:text-sm font-extrabold text-slate-900">
                              Log Aktivitas Poin — {item.profiles?.nama || 'Nasabah'}
                            </h3>
                            <button
                              type="button"
                              onClick={handleTutupAudit}
                              className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                            >
                              Tutup Log &times;
                            </button>
                          </div>

                          {/* Ringkasan Sisa Poin Nasabah */}
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-100">
                              <p className="text-[10px] font-bold uppercase text-emerald-700">
                                Sisa Poin Saat Ini
                              </p>
                              <p className="text-sm font-extrabold text-emerald-800 mt-0.5">
                                {loadingAudit
                                  ? 'Memuat...'
                                  : `${saldoTampil.toLocaleString('id-ID')} Poin`}
                              </p>
                            </div>
                            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                              <p className="text-[10px] font-bold uppercase text-slate-500">
                                Nominal Pengajuan
                              </p>
                              <p className="text-sm font-extrabold text-slate-900 mt-0.5">
                                {item.nominal_poin.toLocaleString('id-ID')} Poin
                              </p>
                            </div>
                            {item.status === 'pending' && (
                              <div
                                className={`p-3 rounded-lg border ${
                                  !loadingAudit && estimasiSisa < 0
                                    ? 'bg-rose-50 border-rose-200'
                                    : 'bg-sky-50 border-sky-100'
                                }`}
                              >
                                <p
                                  className={`text-[10px] font-bold uppercase ${
                                    !loadingAudit && estimasiSisa < 0
                                      ? 'text-rose-700'
                                      : 'text-sky-700'
                                  }`}
                                >
                                  Estimasi Sisa Setelah Cair
                                </p>
                                <p
                                  className={`text-sm font-extrabold mt-0.5 ${
                                    !loadingAudit && estimasiSisa < 0
                                      ? 'text-rose-700'
                                      : 'text-sky-800'
                                  }`}
                                >
                                  {loadingAudit
                                    ? 'Memuat...'
                                    : estimasiSisa >= 0
                                    ? `${estimasiSisa.toLocaleString('id-ID')} Poin`
                                    : `Kurang ${Math.abs(estimasiSisa).toLocaleString('id-ID')} Poin`}
                                </p>
                              </div>
                            )}
                          </div>

                          {/* Daftar Riwayat Log */}
                          {loadingAudit ? (
                            <p className="py-3 text-center text-xs font-semibold text-slate-500">
                              Memuat riwayat audit log poin...
                            </p>
                          ) : auditError ? (
                            <p className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                              Gagal memuat log poin: {auditError}
                            </p>
                          ) : logUserTerpilih.length === 0 ? (
                            <p className="py-3 text-center text-xs text-slate-500">
                              Belum ada riwayat aktivitas poin untuk nasabah ini.
                            </p>
                          ) : (
                            <ul className="text-xs divide-y divide-slate-100 max-h-60 overflow-y-auto pr-1">
                              {logUserTerpilih.map((log) => (
                                <li
                                  key={log.id}
                                  className="flex justify-between items-start gap-3 py-2"
                                >
                                  <div className="min-w-0">
                                    <p className="text-slate-700 font-medium">
                                      {log.jenis_aktivitas}
                                    </p>
                                    {log.created_at && (
                                      <p className="text-[10px] text-slate-400 mt-0.5">
                                        {formatWaktuPengajuan(log.created_at)}
                                      </p>
                                    )}
                                  </div>
                                  <span
                                    className={`font-bold whitespace-nowrap ${
                                      log.jumlah_poin > 0 ? 'text-emerald-600' : 'text-rose-600'
                                    }`}
                                  >
                                    {log.jumlah_poin > 0
                                      ? `+${log.jumlah_poin.toLocaleString('id-ID')}`
                                      : log.jumlah_poin.toLocaleString('id-ID')}{' '}
                                    Poin
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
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

        {/* TAB 4: RIWAYAT PENUKARAN VOUCHER & E-WALLET */}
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