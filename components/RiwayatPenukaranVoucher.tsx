'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';

interface RiwayatVoucherRow {
  id: string;
  user_id: string | null;
  voucher_id?: string | null;
  nama_voucher: string;
  kode_voucher: string;
  harga_poin: number;
  created_at: string;
}

interface PengajuanEwalletRow {
  id: string;
  user_id: string | null;
  provider_ewallet?: string | null;
  nomor_ewallet: string;
  nominal_poin: number;
  status?: string | null;
  alasan_penolakan?: string | null;
  created_at?: string | null;
}

interface ProfileRingkas {
  id: string;
  username?: string | null;
  nama?: string | null;
  email?: string | null;
}

type JenisPenukaran = 'voucher' | 'ewallet';
type StatusPenukaran = 'berhasil' | 'dicairkan' | 'pending' | 'ditolak';

interface RiwayatGabungan {
  key: string;
  id: string;
  user_id: string | null;
  jenis: JenisPenukaran;
  displayName: string;
  email: string;
  judul: string;
  kodeAtauNomor: string;
  poin: number;
  status: StatusPenukaran;
  alasanPenolakan: string | null;
  created_at: string | null;
}

function normalisasiStatusEwallet(rawStatus?: string | null): StatusPenukaran {
  const s = (rawStatus || 'pending').toLowerCase();
  if (s === 'dicairkan') return 'dicairkan';
  if (s === 'ditolak') return 'ditolak';
  return 'pending';
}

export default function RiwayatPenukaranVoucherAdmin() {
  const [items, setItems] = useState<RiwayatGabungan[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterJenis, setFilterJenis] = useState<'semua' | JenisPenukaran>('semua');
  const [filterStatus, setFilterStatus] = useState<'semua' | 'selesai' | 'pending' | 'ditolak'>(
    'semua'
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const fetchRiwayat = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');

    try {
      const [voucherRes, ewalletRes] = await Promise.all([
        supabase.from('riwayat_voucher').select('*').order('created_at', { ascending: false }),
        supabase
          .from('pengajuan_pencairan')
          .select('*')
          .order('created_at', { ascending: false }),
      ]);

      const errorList: string[] = [];
      if (voucherRes.error) errorList.push(`Voucher: ${voucherRes.error.message}`);
      if (ewalletRes.error) errorList.push(`E-Wallet: ${ewalletRes.error.message}`);
      if (errorList.length > 0) {
        setErrorMsg(errorList.join(' | '));
      }

      const voucherRows = (voucherRes.data ?? []) as RiwayatVoucherRow[];
      const ewalletRows = (ewalletRes.data ?? []) as PengajuanEwalletRow[];

      const userIds = Array.from(
        new Set(
          [
            ...voucherRows.map((row) => row.user_id),
            ...ewalletRows.map((row) => row.user_id),
          ].filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        )
      );

      const profileMap = new Map<string, ProfileRingkas>();

      if (userIds.length > 0) {
        const { data: profilesData, error: profilesErr } = await supabase
          .from('profiles')
          .select('id, username, nama, email')
          .in('id', userIds);

        if (!profilesErr && Array.isArray(profilesData)) {
          for (const prof of profilesData as ProfileRingkas[]) {
            profileMap.set(prof.id, prof);
          }
        }
      }

      const ambilIdentitas = (userId: string | null) => {
        const prof = userId ? profileMap.get(userId) : undefined;
        return {
          displayName:
            prof?.username?.trim() ||
            prof?.nama?.trim() ||
            (userId ? `Nasabah (${userId.slice(0, 8)}...)` : 'Akun Dihapus'),
          email: prof?.email?.trim() || '-',
        };
      };

      const mappedVoucher: RiwayatGabungan[] = voucherRows.map((row) => {
        const { displayName, email } = ambilIdentitas(row.user_id);
        return {
          key: `voucher-${row.id}`,
          id: row.id,
          user_id: row.user_id,
          jenis: 'voucher',
          displayName,
          email,
          judul: row.nama_voucher,
          kodeAtauNomor: row.kode_voucher,
          poin: Number(row.harga_poin || 0),
          status: 'berhasil',
          alasanPenolakan: null,
          created_at: row.created_at ?? null,
        };
      });

      const mappedEwallet: RiwayatGabungan[] = ewalletRows.map((row) => {
        const { displayName, email } = ambilIdentitas(row.user_id);
        const provider = row.provider_ewallet?.trim() || 'E-Wallet';
        return {
          key: `ewallet-${row.id}`,
          id: row.id,
          user_id: row.user_id,
          jenis: 'ewallet',
          displayName,
          email,
          judul: `Pencairan ${provider}`,
          kodeAtauNomor: row.nomor_ewallet || '-',
          poin: Number(row.nominal_poin || 0),
          status: normalisasiStatusEwallet(row.status),
          alasanPenolakan: row.alasan_penolakan?.trim() || null,
          created_at: row.created_at ?? null,
        };
      });

      const gabungan = [...mappedVoucher, ...mappedEwallet].sort((a, b) => {
        const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
        const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
        const safeA = Number.isNaN(timeA) ? 0 : timeA;
        const safeB = Number.isNaN(timeB) ? 0 : timeB;
        return safeB - safeA;
      });

      setItems(gabungan);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal memuat riwayat penukaran voucher dan E-Wallet.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchRiwayat();
  }, [fetchRiwayat]);

  const filteredItems = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();

    return items.filter((item) => {
      const cocokJenis = filterJenis === 'semua' || item.jenis === filterJenis;
      if (!cocokJenis) return false;

      const cocokStatus =
        filterStatus === 'semua' ||
        (filterStatus === 'selesai' &&
          (item.status === 'berhasil' || item.status === 'dicairkan')) ||
        item.status === filterStatus;
      if (!cocokStatus) return false;

      if (!keyword) return true;

      return (
        item.displayName.toLowerCase().includes(keyword) ||
        item.email.toLowerCase().includes(keyword) ||
        item.judul.toLowerCase().includes(keyword) ||
        item.kodeAtauNomor.toLowerCase().includes(keyword)
      );
    });
  }, [items, searchQuery, filterJenis, filterStatus]);

  const jumlahVoucher = useMemo(
    () => items.filter((item) => item.jenis === 'voucher').length,
    [items]
  );

  const jumlahEwallet = useMemo(
    () => items.filter((item) => item.jenis === 'ewallet').length,
    [items]
  );

  const jumlahEwalletPending = useMemo(
    () => items.filter((item) => item.jenis === 'ewallet' && item.status === 'pending').length,
    [items]
  );

  const totalPoinSelesai = useMemo(
    () =>
      items
        .filter((item) => item.status === 'berhasil' || item.status === 'dicairkan')
        .reduce((sum, item) => sum + item.poin, 0),
    [items]
  );

  const totalNasabahUnik = useMemo(
    () => new Set(items.map((item) => item.user_id).filter(Boolean)).size,
    [items]
  );

  const handleSalin = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // Abaikan jika browser memblokir akses clipboard otomatis
    }
  };

  const formatTanggal = (isoDate: string | null) => {
    if (!isoDate) return '-';
    const date = new Date(isoDate);
    if (Number.isNaN(date.getTime())) return '-';
    return date.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const renderBadgeStatus = (status: StatusPenukaran) => {
    if (status === 'berhasil') {
      return (
        <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-100 text-emerald-700">
          Berhasil
        </span>
      );
    }
    if (status === 'dicairkan') {
      return (
        <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-100 text-emerald-700">
          Dicairkan
        </span>
      );
    }
    if (status === 'ditolak') {
      return (
        <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-100 text-rose-700">
          Ditolak
        </span>
      );
    }
    return (
      <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-100 text-amber-800">
        Pending
      </span>
    );
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-extrabold text-slate-900">
            Riwayat Penukaran Voucher &amp; E-Wallet
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Pantau seluruh nasabah yang menukarkan poin ke kode voucher maupun saldo E-Wallet.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchRiwayat()}
          disabled={loading}
          className="px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 text-emerald-700 text-xs font-bold transition self-start sm:self-auto cursor-pointer"
        >
          {loading ? 'Memuat...' : 'Segarkan Data'}
        </button>
      </div>

      {/* Ringkasan Statistik */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
          <p className="text-[11px] font-semibold text-slate-500 uppercase">Total Transaksi</p>
          <p className="text-xl font-extrabold text-slate-900 mt-0.5">
            {items.length.toLocaleString('id-ID')}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {jumlahVoucher} Voucher &bull; {jumlahEwallet} E-Wallet
          </p>
        </div>
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-100">
          <p className="text-[11px] font-semibold text-emerald-700 uppercase">
            Total Poin Terpakai
          </p>
          <p className="text-xl font-extrabold text-emerald-800 mt-0.5">
            {totalPoinSelesai.toLocaleString('id-ID')}
          </p>
          <p className="text-[11px] text-emerald-700/80 mt-0.5">Voucher &amp; cair berhasil</p>
        </div>
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-100">
          <p className="text-[11px] font-semibold text-amber-700 uppercase">E-Wallet Pending</p>
          <p className="text-xl font-extrabold text-amber-800 mt-0.5">
            {jumlahEwalletPending.toLocaleString('id-ID')}
          </p>
          <p className="text-[11px] text-amber-700/80 mt-0.5">Menunggu validasi</p>
        </div>
        <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-100">
          <p className="text-[11px] font-semibold text-sky-700 uppercase">Nasabah Penukar</p>
          <p className="text-xl font-extrabold text-sky-800 mt-0.5">
            {totalNasabahUnik.toLocaleString('id-ID')} Orang
          </p>
          <p className="text-[11px] text-sky-700/80 mt-0.5">Akun unik tercatat</p>
        </div>
      </div>

      {/* Filter Jenis (Semua / Voucher / E-Wallet) */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'semua', label: `Semua (${items.length})` },
          { id: 'voucher', label: `Voucher (${jumlahVoucher})` },
          { id: 'ewallet', label: `E-Wallet (${jumlahEwallet})` },
        ].map((opsi) => (
          <button
            key={opsi.id}
            type="button"
            onClick={() => setFilterJenis(opsi.id as typeof filterJenis)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
              filterJenis === opsi.id
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {opsi.label}
          </button>
        ))}
      </div>

      {/* Pencarian & Filter Status */}
      <div className="flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari nama/username, email, voucher, provider, kode, atau nomor E-Wallet..."
          className="flex-1 px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 focus:outline-none focus:border-emerald-600"
        />
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as typeof filterStatus)}
          className="px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:border-emerald-600 sm:w-52"
        >
          <option value="semua">Semua Status</option>
          <option value="selesai">Berhasil / Dicairkan</option>
          <option value="pending">Pending</option>
          <option value="ditolak">Ditolak</option>
        </select>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
          Sebagian atau seluruh data gagal dimuat: {errorMsg}
        </div>
      )}

      {/* Tabel Data Gabungan */}
      {loading ? (
        <div className="py-10 text-center text-xs font-semibold text-slate-500">
          Memuat riwayat penukaran voucher &amp; E-Wallet...
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="py-10 text-center rounded-xl bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-500">
          {items.length === 0
            ? 'Belum ada riwayat penukaran voucher maupun pencairan E-Wallet.'
            : 'Tidak ada data yang cocok dengan filter atau pencarian Anda.'}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-bold whitespace-nowrap">Waktu</th>
                  <th className="px-4 py-3 font-bold whitespace-nowrap">Nasabah</th>
                  <th className="px-4 py-3 font-bold whitespace-nowrap">Jenis</th>
                  <th className="px-4 py-3 font-bold whitespace-nowrap">Item / Tujuan</th>
                  <th className="px-4 py-3 font-bold whitespace-nowrap">Kode / Nomor</th>
                  <th className="px-4 py-3 font-bold whitespace-nowrap">Status</th>
                  <th className="px-4 py-3 font-bold text-right whitespace-nowrap">Poin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                {filteredItems.map((item) => (
                  <tr key={item.key} className="hover:bg-slate-50/80 transition">
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                      {formatTanggal(item.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{item.displayName}</p>
                      <p className="text-[11px] text-slate-500">{item.email}</p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          item.jenis === 'voucher'
                            ? 'bg-purple-100 text-purple-700'
                            : 'bg-sky-100 text-sky-700'
                        }`}
                      >
                        {item.jenis === 'voucher' ? 'Voucher' : 'E-Wallet'}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-800 whitespace-nowrap">
                      {item.judul}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <code className="px-2 py-1 rounded-lg bg-slate-100 border border-slate-200 text-xs font-mono font-bold text-slate-800">
                          {item.kodeAtauNomor}
                        </code>
                        {item.kodeAtauNomor && item.kodeAtauNomor !== '-' && (
                          <button
                            type="button"
                            onClick={() => void handleSalin(item.key, item.kodeAtauNomor)}
                            className="text-[11px] font-bold text-emerald-600 hover:text-emerald-800 cursor-pointer"
                          >
                            {copiedKey === item.key ? 'Tersalin!' : 'Salin'}
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {renderBadgeStatus(item.status)}
                      {item.status === 'ditolak' && item.alasanPenolakan && (
                        <p className="text-[10px] text-rose-600 mt-1 max-w-44 leading-snug">
                          {item.alasanPenolakan}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {item.status === 'ditolak' ? (
                        <div>
                          <span className="font-bold text-slate-400 line-through">
                            {item.poin.toLocaleString('id-ID')} Poin
                          </span>
                          <p className="text-[10px] text-slate-400">Tidak dipotong</p>
                        </div>
                      ) : item.status === 'pending' ? (
                        <div>
                          <span className="font-extrabold text-amber-700">
                            {item.poin.toLocaleString('id-ID')} Poin
                          </span>
                          <p className="text-[10px] text-amber-600">Menunggu</p>
                        </div>
                      ) : (
                        <span className="font-extrabold text-emerald-700">
                          -{item.poin.toLocaleString('id-ID')} Poin
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-[11px] text-slate-500 text-right">
            Menampilkan {filteredItems.length} dari {items.length} riwayat penukaran.
          </p>
        </div>
      )}
    </div>
  );
}