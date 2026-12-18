'use client';

import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import LogoutConfirmModal from '../../../components/LogoutConfirm';
import RoleGuard from '../../../components/RoleGuard';
import ToastNotif, { ToastData } from '../../../components/ToastNotif';
import { supabase } from '../../../lib/supabase';

const PetaBankSampah = dynamic(() => import('../../../components/PetaBankSampah'), {
  ssr: false,
});

interface Profile {
  id: string;
  nama: string;
  email?: string;
  alamat?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  saldo_poin: number;
  status_verifikasi: boolean;
}

interface Bulking {
  id: string;
  bank_sampah_id: string | null;
  total_estimasi_berat: number;
  target_berat: number;
  metode_penyerahan: string | null;
  status: string;
}

interface BankSampahOption {
  id: string;
  nama: string;
  alamat?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

interface BankSampahDenganJarak extends BankSampahOption {
  jarakKm: number | null;
  estimasiMenit: number | null;
}

interface Voucher {
  id: string;
  nama_voucher: string;
  harga_poin: number;
  stok: number;
}

interface RiwayatVoucherItem {
  id: string;
  nama_voucher: string;
  kode_voucher: string;
  harga_poin: number;
  created_at: string;
}

interface Pencairan {
  id: string;
  provider_ewallet?: string;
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

interface ScannedPhotoItem {
  id: string;
  fotoUrl: string;
  jenis_sampah: string;
  kategori_3r: string;
  estimasi_berat_gram: number;
  waktu: string;
  catatan_validasi?: string;
  mode_komparasi?: boolean;
  isScanOnly?: boolean;
}

function hitungJarakRuteKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const jarakLurus = R * c;
  return Number((jarakLurus * 1.3).toFixed(1));
}

function MasyarakatDashboardContent() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'bulking' | 'lokasi' | 'reward' | 'riwayat'>('bulking');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [alamat, setAlamat] = useState('');
  const [koordinat, setKoordinat] = useState<{ lat: number; lng: number } | null>(null);
  const [detectingLoc, setDetectingLoc] = useState(false);

  const [bulking, setBulking] = useState<Bulking | null>(null);
  const [daftarBankSampah, setDaftarBankSampah] = useState<BankSampahOption[]>([]);
  const [bankTerpilih, setBankTerpilih] = useState<string>('semua');
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [voucherSaya, setVoucherSaya] = useState<RiwayatVoucherItem[]>([]);
  const [voucherKonfirmasi, setVoucherKonfirmasi] = useState<Voucher | null>(null);
  const [menukarVoucher, setMenukarVoucher] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [riwayatCair, setRiwayatCair] = useState<Pencairan[]>([]);
  const [logs, setLogs] = useState<LogPoin[]>([]);
  const [loading, setLoading] = useState(true);

  const [logoutTarget, setLogoutTarget] = useState<'login' | 'beranda' | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  // State 2 Mode Pemindaian AI ('scan_only' = Pemindaian Saja, 'bulking' = Mode Bulking)
  const [scanMode, setScanMode] = useState<'scan_only' | 'bulking'>('scan_only');
  const [scanning, setScanning] = useState(false);
  const [deletingFotoId, setDeletingFotoId] = useState<string | null>(null);
  const [scanningPreviewUrl, setScanningPreviewUrl] = useState<string | null>(null);

  // Hasil & Riwayat khusus Mode 1: Pemindaian Saja (tidak menambah progress bulking)
  const [scanOnlyResult, setScanOnlyResult] = useState<ScannedPhotoItem | null>(null);
  const [riwayatScanOnlyFoto, setRiwayatScanOnlyFoto] = useState<ScannedPhotoItem[]>([]);

  // Hasil & Riwayat khusus Mode 2: Mode Bulking (otomatis menghitung progress bulking)
  const [scanResult, setScanResult] = useState<{
    fotoUrl?: string;
    jenis_sampah: string;
    kategori_3r: string;
    estimasi_berat_gram: number;
    catatan_validasi?: string;
    mode_komparasi?: boolean;
  } | null>(null);
  const [riwayatScanFoto, setRiwayatScanFoto] = useState<ScannedPhotoItem[]>([]);
  const [previewFotoModal, setPreviewFotoModal] = useState<ScannedPhotoItem | null>(null);
  const [notif, setNotif] = useState<ToastData | null>(null);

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
    const emailUser = authData.user.email || '';
    const fallbackNama =
      authData.user.user_metadata?.nama ||
      (emailUser ? emailUser.split('@')[0] : 'Nasabah');

    let { data: prof } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();

    if (!prof) {
      const { data: createdProf } = await supabase
        .from('profiles')
        .upsert({
          id: uid,
          nama: fallbackNama,
          role: authData.user.user_metadata?.role || 'masyarakat',
          saldo_poin: 0,
        })
        .select()
        .maybeSingle();
      prof = createdProf;
    }

    if (prof) {
      setProfile({ ...prof, email: emailUser });
      setAlamat(prof.alamat || '');
      if (typeof prof.latitude === 'number' && typeof prof.longitude === 'number') {
        setKoordinat({ lat: prof.latitude, lng: prof.longitude });
      } else if (typeof window !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const lat = Number(pos.coords.latitude.toFixed(6));
            const lng = Number(pos.coords.longitude.toFixed(6));
            setKoordinat((prev) => prev ?? { lat, lng });
          },
          () => {
            // Abaikan jika browser belum memberi izin otomatis
          },
          { enableHighAccuracy: false, timeout: 6000 }
        );
      }
    } else {
      setProfile({
        id: uid,
        nama: fallbackNama,
        email: emailUser,
        saldo_poin: 0,
        status_verifikasi: true,
      });
    }

    // Muat riwayat foto Mode 1 (Pemindaian Saja) dari penyimpanan lokal
    try {
      const savedScanOnly = localStorage.getItem(`trashpay_scan_only_${uid}`);
      if (savedScanOnly) {
        const parsedScanOnly: ScannedPhotoItem[] = JSON.parse(savedScanOnly);
        setRiwayatScanOnlyFoto(parsedScanOnly);
        setScanOnlyResult(parsedScanOnly[0] || null);
      }
    } catch {
      setRiwayatScanOnlyFoto([]);
      setScanOnlyResult(null);
    }

    const { data: listBank } = await supabase
      .from('profiles')
      .select('id, nama, alamat, latitude, longitude')
      .eq('role', 'bank_sampah');
    if (listBank) setDaftarBankSampah(listBank);

    let { data: activeBulk } = await supabase
      .from('wadah_bulking')
      .select('*')
      .eq('user_id', uid)
      .in('status', [
        'mengumpulkan',
        'siap_diserahkan',
        'menunggu_penjemputan',
        'sedang_dijemput',
        'dalam_penyerahan',
        'terkonfirmasi',
      ])
      .order('id', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!activeBulk) {
      const { data: newBulk, error: bulkErr } = await supabase
        .from('wadah_bulking')
        .insert({
          user_id: uid,
          total_estimasi_berat: 0,
          target_berat: 3000,
          status: 'mengumpulkan',
        })
        .select()
        .maybeSingle();

      if (bulkErr) {
        setNotif({
          type: 'err',
          title: 'Wadah Bulking Gagal Dibuat',
          text: `Database menolak pembuatan wadah: ${bulkErr.message}`,
        });
      }
      activeBulk = newBulk;
    }
    setBulking(activeBulk);

    // Muat preview foto sampah yang tersimpan untuk wadah bulking aktif milik user ini
    if (activeBulk?.id) {
      const storageKey = `trashpay_scan_photos_${uid}_${activeBulk.id}`;
      try {
        localStorage.removeItem(`trashpay_scan_photos_${activeBulk.id}`);

        if ((activeBulk.total_estimasi_berat || 0) === 0) {
          localStorage.removeItem(storageKey);
          setRiwayatScanFoto([]);
          setScanResult(null);
        } else {
          const savedPhotos = localStorage.getItem(storageKey);
          if (savedPhotos) {
            const parsed: ScannedPhotoItem[] = JSON.parse(savedPhotos);
            setRiwayatScanFoto(parsed);
            if (parsed.length > 0) {
              setScanResult({
                fotoUrl: parsed[0].fotoUrl,
                jenis_sampah: parsed[0].jenis_sampah,
                kategori_3r: parsed[0].kategori_3r,
                estimasi_berat_gram: parsed[0].estimasi_berat_gram,
                catatan_validasi: parsed[0].catatan_validasi,
                mode_komparasi: parsed[0].mode_komparasi,
              });
            } else {
              setScanResult(null);
            }
          } else {
            setRiwayatScanFoto([]);
            setScanResult(null);
          }
        }
      } catch {
        setRiwayatScanFoto([]);
        setScanResult(null);
      }
    }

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

    const { data: rvData, error: rvError } = await supabase
      .from('riwayat_voucher')
      .select('*')
      .eq('user_id', uid)
      .order('created_at', { ascending: false });

    if (!rvError && rvData) {
      setVoucherSaya(rvData as RiwayatVoucherItem[]);
    } else if (lData) {
      const parsedFromLogs: RiwayatVoucherItem[] = lData
        .filter((item: LogPoin) => item.jenis_aktivitas.includes('Kode: '))
        .map((item: LogPoin) => {
          const match = item.jenis_aktivitas.match(/Tukar Voucher:\s*(.+?)\s*\(Kode:\s*([A-Z0-9-]+)\)/);
          return {
            id: item.id,
            nama_voucher: match?.[1] || item.jenis_aktivitas,
            kode_voucher: match?.[2] || '-',
            harga_poin: Math.abs(item.jumlah_poin),
            created_at: item.created_at,
          };
        });
      setVoucherSaya(parsedFromLogs);
    }

    setLoading(false);
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const compressImage = (file: File): Promise<{ blob: Blob; dataUrl: string }> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.src = URL.createObjectURL(file);
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_SIZE = 800;
        let width = img.width;
        let height = img.height;

        if (width > height && width > MAX_SIZE) {
          height = Math.round((height * MAX_SIZE) / width);
          width = MAX_SIZE;
        } else if (height > MAX_SIZE) {
          width = Math.round((width * MAX_SIZE) / height);
          height = MAX_SIZE;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);
        URL.revokeObjectURL(img.src);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);

        canvas.toBlob(
          (blob) => {
            if (blob) resolve({ blob, dataUrl });
            else reject(new Error('Gagal memproses ukuran gambar.'));
          },
          'image/jpeg',
          0.75
        );
      };
      img.onerror = () => reject(new Error('File gambar tidak dapat dibaca.'));
    });
  };

  // Pemindaian Foto Sampah AI (Menyesuaikan Mode 1: Scan Only atau Mode 2: Bulking)
  const handleUploadFoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (scanMode === 'bulking' && !bulking) {
      setNotif({
        type: 'err',
        title: 'Wadah Bulking Belum Siap',
        text: 'Data wadah bulking belum tersedia di database.',
      });
      e.target.value = '';
      return;
    }

    const tempPreview = URL.createObjectURL(file);
    setScanningPreviewUrl(tempPreview);
    setScanning(true);
    setNotif(null);

    try {
      const { blob: compressedBlob, dataUrl } = await compressImage(file);
      const formData = new FormData();
      formData.append('file', compressedBlob, 'sampah.jpg');
      formData.append('mode', scanMode);

      const fotoTerakhir = scanMode === 'bulking' ? riwayatScanFoto[0] : undefined;
      if (scanMode === 'bulking' && fotoTerakhir?.fotoUrl && bulking) {
        const prevRes = await fetch(fotoTerakhir.fotoUrl);
        const prevBlob = await prevRes.blob();
        formData.append('foto_sebelumnya', prevBlob, 'sampah-sebelumnya.jpg');
        formData.append('jenis_sebelumnya', fotoTerakhir.jenis_sampah);
        formData.append('berat_sebelumnya', String(bulking.total_estimasi_berat || 0));
      }

      const res = await fetch('/api/scan-sampah', {
        method: 'POST',
        body: formData,
        signal: AbortSignal.timeout(22000),
      });
      const data = await res.json();

      if (!res.ok || data.valid === false || data.error) {
        throw new Error(
          data.error ||
            (scanMode === 'scan_only'
              ? 'Foto gagal dianalisis AI. Pastikan objek sampah terlihat jelas.'
              : 'Foto ditolak AI: tidak terdeteksi penambahan sampah di dalam wadah.')
        );
      }

      const estimasiBerat = Number(data.estimasi_berat_gram || 150);
      const waktuSekarang = new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      });

      // CABANG 1: MODE PEMINDAIAN SAJA (Tidak menambah progress wadah bulking)
      if (scanMode === 'scan_only') {
        const itemScanOnlyBaru: ScannedPhotoItem = {
          id: `scanonly-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          fotoUrl: dataUrl,
          jenis_sampah: data.jenis_sampah,
          kategori_3r: data.kategori_3r,
          estimasi_berat_gram: estimasiBerat,
          waktu: waktuSekarang,
          catatan_validasi: data.catatan_validasi,
          isScanOnly: true,
        };

        const updatedScanOnlyList = [itemScanOnlyBaru, ...riwayatScanOnlyFoto].slice(0, 12);
        setScanOnlyResult(itemScanOnlyBaru);
        setRiwayatScanOnlyFoto(updatedScanOnlyList);

        try {
          if (profile?.id) {
            localStorage.setItem(
              `trashpay_scan_only_${profile.id}`,
              JSON.stringify(updatedScanOnlyList)
            );
          }
        } catch {
          // Abaikan jika penyimpanan lokal penuh
        }

        setNotif({
          type: 'ok',
          title: 'Pemindaian Selesai',
          text: `${data.jenis_sampah} (${data.kategori_3r}) — Estimasi ${estimasiBerat} gram (tidak ditambahkan ke progress bulking).`,
        });
        return;
      }

      // CABANG 2: MODE WADAH BULKING (Otomatis menghitung & menambah progress bulking)
      if (!bulking) return;

      const itemFotoBaru: ScannedPhotoItem = {
        id: `${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        fotoUrl: dataUrl,
        jenis_sampah: data.jenis_sampah,
        kategori_3r: data.kategori_3r,
        estimasi_berat_gram: estimasiBerat,
        waktu: waktuSekarang,
        catatan_validasi: data.catatan_validasi,
        mode_komparasi: Boolean(fotoTerakhir),
        isScanOnly: false,
      };

      setScanResult({
        fotoUrl: dataUrl,
        jenis_sampah: data.jenis_sampah,
        kategori_3r: data.kategori_3r,
        estimasi_berat_gram: estimasiBerat,
        catatan_validasi: data.catatan_validasi,
        mode_komparasi: Boolean(fotoTerakhir),
      });

      const updatedRiwayatFoto = [itemFotoBaru, ...riwayatScanFoto];
      setRiwayatScanFoto(updatedRiwayatFoto);
      try {
        if (profile?.id) {
          localStorage.setItem(
            `trashpay_scan_photos_${profile.id}_${bulking.id}`,
            JSON.stringify(updatedRiwayatFoto)
          );
        }
      } catch {
        // Abaikan jika kapasitas penyimpanan browser penuh
      }

      const beratBaru = (bulking.total_estimasi_berat || 0) + estimasiBerat;
      const statusBaru = beratBaru >= bulking.target_berat ? 'siap_diserahkan' : 'mengumpulkan';

      await supabase
        .from('wadah_bulking')
        .update({ total_estimasi_berat: beratBaru, status: statusBaru })
        .eq('id', bulking.id);

      setNotif({
        type: 'ok',
        title: fotoTerakhir ? 'Komparasi 2 Foto Valid' : 'Masuk ke Wadah Bulking',
        text: `${data.jenis_sampah} (+${estimasiBerat}g) otomatis ditambahkan ke progress bulking.`,
      });
      await loadData();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memindai sampah. Silakan ambil ulang foto.';
      setNotif({
        type: 'err',
        title: scanMode === 'scan_only' ? 'Pemindaian Gagal' : 'Validasi Bulking Ditolak',
        text: msg,
      });
    } finally {
      URL.revokeObjectURL(tempPreview);
      setScanningPreviewUrl(null);
      setScanning(false);
      e.target.value = '';
    }
  };

  // Hapus Foto pada Mode 1: Pemindaian Saja (Tidak mengubah progress bulking)
  const handleHapusFotoScanOnly = (item: ScannedPhotoItem) => {
    const updatedList = riwayatScanOnlyFoto.filter((foto) => foto.id !== item.id);
    setRiwayatScanOnlyFoto(updatedList);
    setScanOnlyResult(updatedList[0] || null);

    if (profile?.id) {
      const key = `trashpay_scan_only_${profile.id}`;
      if (updatedList.length === 0) {
        localStorage.removeItem(key);
      } else {
        localStorage.setItem(key, JSON.stringify(updatedList));
      }
    }

    if (previewFotoModal?.id === item.id) {
      setPreviewFotoModal(null);
    }

    setNotif({
      type: 'ok',
      title: 'Foto Pemindaian Dihapus',
      text: `Foto ${item.jenis_sampah} telah dihapus dari hasil pemindaian.`,
    });
  };

  // Hapus Foto Sampah dari Mode 2: Wadah Bulking & Kurangi Berat Otomatis
  const handleHapusFoto = async (item: ScannedPhotoItem) => {
    if (item.isScanOnly) {
      handleHapusFotoScanOnly(item);
      return;
    }

    if (!bulking || sedangDiproses || deletingFotoId) return;

    setDeletingFotoId(item.id);
    setNotif(null);

    try {
      const updatedRiwayatFoto = riwayatScanFoto.filter((foto) => foto.id !== item.id);
      const beratSetelahKurang = Math.max(
        0,
        (bulking.total_estimasi_berat || 0) - (item.estimasi_berat_gram || 0)
      );
      const beratBaru = updatedRiwayatFoto.length === 0 ? 0 : beratSetelahKurang;
      const statusBaru = beratBaru >= bulking.target_berat ? 'siap_diserahkan' : 'mengumpulkan';

      const { error } = await supabase
        .from('wadah_bulking')
        .update({ total_estimasi_berat: beratBaru, status: statusBaru })
        .eq('id', bulking.id);

      if (error) {
        throw new Error(error.message);
      }

      if (profile?.id) {
        const storageKey = `trashpay_scan_photos_${profile.id}_${bulking.id}`;
        if (updatedRiwayatFoto.length === 0) {
          localStorage.removeItem(storageKey);
        } else {
          localStorage.setItem(storageKey, JSON.stringify(updatedRiwayatFoto));
        }
      }

      setRiwayatScanFoto(updatedRiwayatFoto);

      if (updatedRiwayatFoto.length > 0) {
        setScanResult({
          fotoUrl: updatedRiwayatFoto[0].fotoUrl,
          jenis_sampah: updatedRiwayatFoto[0].jenis_sampah,
          kategori_3r: updatedRiwayatFoto[0].kategori_3r,
          estimasi_berat_gram: updatedRiwayatFoto[0].estimasi_berat_gram,
          catatan_validasi: updatedRiwayatFoto[0].catatan_validasi,
          mode_komparasi: updatedRiwayatFoto[0].mode_komparasi,
        });
      } else {
        setScanResult(null);
      }

      if (previewFotoModal?.id === item.id) {
        setPreviewFotoModal(null);
      }

      setNotif({
        type: 'ok',
        title: 'Foto Sampah Dihapus',
        text: `${item.jenis_sampah} (-${item.estimasi_berat_gram} gram) dihapus dari wadah bulking.`,
      });

      await loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menghapus foto sampah.';
      setNotif({ type: 'err', title: 'Gagal Menghapus', text: msg });
    } finally {
      setDeletingFotoId(null);
    }
  };

  // Deteksi Titik GPS Otomatis + Isi Alamat
  const handleDeteksiLokasiOtomatis = () => {
    if (!navigator.geolocation) {
      setNotif({
        type: 'err',
        title: 'GPS Tidak Didukung',
        text: 'Browser Anda tidak mendukung deteksi lokasi GPS.',
      });
      return;
    }

    setDetectingLoc(true);
    setNotif(null);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setKoordinat({ lat, lng });

        try {
          const geoRes = await fetch(
            `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=id`
          );
          const geoData = await geoRes.json();
          const bagianAlamat = [
            geoData?.locality,
            geoData?.city,
            geoData?.principalSubdivision,
            geoData?.countryName,
          ].filter(Boolean);

          const alamatOtomatis =
            bagianAlamat.length > 0
              ? `${bagianAlamat.join(', ')} (${lat}, ${lng})`
              : `Koordinat GPS: ${lat}, ${lng}`;

          setAlamat(alamatOtomatis);

          if (profile) {
            await supabase
              .from('profiles')
              .update({ alamat: alamatOtomatis, latitude: lat, longitude: lng })
              .eq('id', profile.id);
          }

          setNotif({
            type: 'ok',
            title: 'Titik Lokasi Terkunci',
            text: `Lokasi GPS (${lat}, ${lng}) dan jarak (km) ke seluruh Bank Sampah telah diperbarui.`,
          });
        } catch {
          const fallbackAlamat = `Koordinat GPS: ${lat}, ${lng}`;
          if (!alamat) setAlamat(fallbackAlamat);
          setNotif({
            type: 'ok',
            title: 'Titik GPS Terkunci',
            text: `Titik GPS (${lat}, ${lng}) terkunci. Silakan lengkapi detail nama jalan/patokan rumah.`,
          });
        } finally {
          setDetectingLoc(false);
        }
      },
      (err) => {
        setDetectingLoc(false);
        const pesan =
          err.code === 1
            ? 'Izin akses lokasi ditolak browser. Aktifkan izin Location pada ikon gembok di bilah alamat browser.'
            : 'Gagal mendeteksi sinyal GPS. Pastikan GPS/Location perangkat aktif.';
        setNotif({ type: 'err', title: 'Gagal Mendeteksi Lokasi', text: pesan });
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSimpanLokasiManual = async () => {
    if (!profile) return;
    const { error } = await supabase
      .from('profiles')
      .update({
        alamat: alamat.trim(),
        latitude: koordinat?.lat ?? null,
        longitude: koordinat?.lng ?? null,
      })
      .eq('id', profile.id);

    if (error) {
      setNotif({ type: 'err', title: 'Gagal Menyimpan', text: error.message });
    } else {
      setNotif({
        type: 'ok',
        title: 'Alamat Tersimpan',
        text: 'Alamat dan titik lokasi penjemputan berhasil diperbarui.',
      });
    }
  };

  // Pilih Metode Penyerahan & Tujuan Bank Sampah
  const handleAjukanPenyerahan = async (metode: 'dijemput' | 'antar_sendiri') => {
    if (!bulking) return;

    if (metode === 'dijemput' && !alamat.trim()) {
      setNotif({
        type: 'err',
        title: 'Alamat Belum Diisi',
        text: 'Klik "Deteksi Titik Otomatis (GPS)" atau isi alamat lengkap terlebih dahulu sebelum meminta jemput.',
      });
      return;
    }

    if (metode === 'antar_sendiri' && bankTerpilih === 'semua') {
      setNotif({
        type: 'err',
        title: 'Pilih Bank Sampah',
        text: 'Untuk Antar Sendiri, silakan pilih unit Bank Sampah tujuan terlebih dahulu.',
      });
      return;
    }

    if (profile && alamat.trim()) {
      await supabase
        .from('profiles')
        .update({
          alamat: alamat.trim(),
          latitude: koordinat?.lat ?? null,
          longitude: koordinat?.lng ?? null,
        })
        .eq('id', profile.id);
    }

    const targetBankId = bankTerpilih === 'semua' ? null : bankTerpilih;
    const statusBaru =
      metode === 'antar_sendiri'
        ? 'dalam_penyerahan'
        : targetBankId
        ? 'sedang_dijemput'
        : 'menunggu_penjemputan';

    await supabase
      .from('wadah_bulking')
      .update({
        metode_penyerahan: metode,
        bank_sampah_id: targetBankId,
        status: statusBaru,
      })
      .eq('id', bulking.id);

    setNotif({
      type: 'ok',
      title: metode === 'antar_sendiri' ? 'Rute Antar Sendiri Siap' : 'Permintaan Jemput Terkirim',
      text:
        metode === 'antar_sendiri'
          ? 'Peta rute menuju Bank Sampah tujuan sudah ditampilkan di bawah.'
          : 'Permintaan penjemputan berhasil dikirim! Menunggu konfirmasi armada Bank Sampah.',
    });
    await loadData();
  };

  // Batalkan / Ubah Tujuan Sebelum Diterima Petugas
  const handleBatalkanPenyerahan = async () => {
    if (!bulking) return;
    const statusKembali =
      (bulking.total_estimasi_berat || 0) >= (bulking.target_berat || 3000)
        ? 'siap_diserahkan'
        : 'mengumpulkan';

    await supabase
      .from('wadah_bulking')
      .update({
        metode_penyerahan: null,
        bank_sampah_id: null,
        status: statusKembali,
      })
      .eq('id', bulking.id);

    setNotif({
      type: 'ok',
      title: 'Tujuan Direset',
      text: 'Silakan pilih kembali unit Bank Sampah tujuan atau metode penyerahan.',
    });
    await loadData();
  };

  // Pengajuan Pencairan Reward E-Wallet
  const handleAjukanCair = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;

    const cleanNomor = nomorTujuan.replace(/\D/g, '');
    if (cleanNomor.length < 12 || cleanNomor.length > 15) {
      setNotif({
        type: 'err',
        title: 'Nomor E-Wallet Tidak Valid',
        text: 'Nomor telepon / E-Wallet harus berupa angka saja dan minimal 12 digit (maksimal 15 digit).',
      });
      return;
    }

    if (nominalCair < 10000) {
      setNotif({
        type: 'err',
        title: 'Nominal Kurang',
        text: 'Batas minimum pencairan adalah 10.000 Poin.',
      });
      return;
    }
    if (profile.saldo_poin < nominalCair) {
      setNotif({
        type: 'err',
        title: 'Saldo Tidak Cukup',
        text: 'Saldo poin Anda tidak mencukupi untuk nominal tersebut.',
      });
      return;
    }

    const { error } = await supabase.from('pengajuan_pencairan').insert({
      user_id: profile.id,
      provider_ewallet: providerEwallet,
      nomor_ewallet: cleanNomor,
      nominal_poin: nominalCair,
      status: 'pending',
    });

    if (error) {
      setNotif({ type: 'err', title: 'Pengajuan Gagal', text: error.message });
    } else {
      setNomorTujuan('');
      setNotif({
        type: 'ok',
        title: 'Pengajuan Terkirim',
        text: 'Pengajuan pencairan E-Wallet berhasil disimpan (Status: Pending tinjauan Admin).',
      });
      await loadData();
    }
  };

  // Eksekusi Penukaran Voucher Setelah Dikonfirmasi
  const handleKonfirmasiTukarVoucher = async () => {
    const v = voucherKonfirmasi;
    if (!profile || !v) return;

    if (v.stok <= 0) {
      setVoucherKonfirmasi(null);
      setNotif({ type: 'err', title: 'Stok Habis', text: 'Stok voucher sudah habis.' });
      return;
    }
    if (profile.saldo_poin < v.harga_poin) {
      setVoucherKonfirmasi(null);
      setNotif({
        type: 'err',
        title: 'Saldo Tidak Cukup',
        text: 'Saldo poin tidak cukup untuk menukar voucher ini.',
      });
      return;
    }

    setMenukarVoucher(true);

    try {
      const sisaPoin = profile.saldo_poin - v.harga_poin;
      const kodeVoucher = `TP-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

      await supabase.from('profiles').update({ saldo_poin: sisaPoin }).eq('id', profile.id);
      await supabase.from('katalog_voucher').update({ stok: v.stok - 1 }).eq('id', v.id);

      await supabase.from('riwayat_voucher').insert({
        user_id: profile.id,
        voucher_id: String(v.id),
        nama_voucher: v.nama_voucher,
        kode_voucher: kodeVoucher,
        harga_poin: v.harga_poin,
      });

      await supabase.from('log_poin').insert({
        user_id: profile.id,
        jenis_aktivitas: `Tukar Voucher: ${v.nama_voucher} (Kode: ${kodeVoucher})`,
        jumlah_poin: -v.harga_poin,
      });

      setVoucherKonfirmasi(null);
      setNotif({
        type: 'ok',
        title: 'Voucher Berhasil Ditukar!',
        text: `Kode Voucher: ${kodeVoucher} (tersimpan di daftar "Voucher Saya").`,
      });
      await loadData();
    } finally {
      setMenukarVoucher(false);
    }
  };

  const handleSalinKode = (id: string, kode: string) => {
    navigator.clipboard.writeText(kode);
    setCopiedId(id);
    setNotif({
      type: 'ok',
      title: 'Kode Tersalin',
      text: `Kode voucher ${kode} berhasil disalin ke clipboard.`,
    });
    setTimeout(() => setCopiedId(null), 2000);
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
  const sedangDiproses = [
    'menunggu_penjemputan',
    'sedang_dijemput',
    'dalam_penyerahan',
    'terkonfirmasi',
  ].includes(bulking?.status || '');

  // Kalkulasi jarak & urutkan Bank Sampah dari yang terdekat
  const bankSampahTerurut: BankSampahDenganJarak[] = daftarBankSampah
    .map((bank) => {
      if (
        koordinat &&
        typeof bank.latitude === 'number' &&
        typeof bank.longitude === 'number'
      ) {
        const jarakKm = hitungJarakRuteKm(
          koordinat.lat,
          koordinat.lng,
          bank.latitude,
          bank.longitude
        );
        const estimasiMenit = Math.max(2, Math.round((jarakKm / 25) * 60));
        return { ...bank, jarakKm, estimasiMenit };
      }
      return { ...bank, jarakKm: null, estimasiMenit: null };
    })
    .sort((a, b) => {
      if (a.jarakKm === null && b.jarakKm === null) return a.nama.localeCompare(b.nama);
      if (a.jarakKm === null) return 1;
      if (b.jarakKm === null) return -1;
      return a.jarakKm - b.jarakKm;
    });

  const bankRekomendasiTerdekat =
    bankSampahTerurut.find((b) => b.jarakKm !== null) || null;
  const detailBankDipilih =
    bankTerpilih !== 'semua'
      ? bankSampahTerurut.find((b) => b.id === bankTerpilih) || null
      : null;

  const uploadDisabled = scanning || (scanMode === 'bulking' && sedangDiproses);
  const canDeleteInModal =
    previewFotoModal !== null &&
    (previewFotoModal.isScanOnly || (!sedangDiproses && previewFotoModal.id !== 'latest'));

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

      {/* Modal Preview Foto Sampah Ukuran Penuh */}
      {previewFotoModal && (
        <div
          onClick={() => setPreviewFotoModal(null)}
          className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full overflow-hidden shadow-2xl"
          >
            <div className="relative bg-slate-900 flex items-center justify-center">
              <img
                src={previewFotoModal.fotoUrl}
                alt={previewFotoModal.jenis_sampah}
                className="max-h-[65vh] w-full object-contain"
              />
              <button
                type="button"
                onClick={() => setPreviewFotoModal(null)}
                className="absolute top-3 right-3 px-3 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                Tutup &times;
              </button>
            </div>

            <div className="p-4 flex items-center justify-between gap-3 bg-white">
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-slate-900">
                  {previewFotoModal.jenis_sampah}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Dipindai pukul {previewFotoModal.waktu} &bull; Estimasi{' '}
                  <strong className="text-slate-700">
                    {previewFotoModal.isScanOnly
                      ? `${previewFotoModal.estimasi_berat_gram} gram`
                      : `+${previewFotoModal.estimasi_berat_gram} gram`}
                  </strong>
                </p>
                {previewFotoModal.catatan_validasi && (
                  <p className="text-[11px] text-slate-500 italic mt-1">
                    &ldquo;{previewFotoModal.catatan_validasi}&rdquo;
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-xs font-extrabold">
                  {previewFotoModal.kategori_3r}
                </span>
                {canDeleteInModal && (
                  <button
                    type="button"
                    disabled={deletingFotoId === previewFotoModal.id}
                    onClick={() => handleHapusFoto(previewFotoModal)}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:bg-rose-400 text-white text-xs font-bold transition cursor-pointer"
                  >
                    {deletingFotoId === previewFotoModal.id ? 'Menghapus...' : 'Hapus Foto'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Penukaran Voucher */}
      {voucherKonfirmasi && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="space-y-1">
              <span className="inline-block px-2.5 py-0.5 text-[11px] font-bold bg-amber-100 text-amber-800 rounded">
                KONFIRMASI PENUKARAN
              </span>
              <h3 className="text-lg font-extrabold text-slate-900 pt-1">
                Apakah Anda yakin ingin menukar voucher ini?
              </h3>
              <p className="text-xs text-slate-500">
                Poin Anda akan langsung dipotong sesuai harga voucher dan penukaran tidak dapat dibatalkan.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Item Voucher:</span>
                <strong className="text-slate-900 text-right">{voucherKonfirmasi.nama_voucher}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Biaya Penukaran:</span>
                <strong className="text-rose-600">
                  -{voucherKonfirmasi.harga_poin.toLocaleString('id-ID')} Poin
                </strong>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200">
                <span className="text-slate-500">Sisa Saldo Setelah Tukar:</span>
                <strong className="text-emerald-700">
                  {((profile?.saldo_poin ?? 0) - voucherKonfirmasi.harga_poin).toLocaleString('id-ID')} Poin
                </strong>
              </div>
            </div>

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                disabled={menukarVoucher}
                onClick={() => setVoucherKonfirmasi(null)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={menukarVoucher}
                onClick={handleKonfirmasiTukarVoucher}
                className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-xs font-bold rounded-xl transition cursor-pointer"
              >
                {menukarVoucher ? 'Memproses...' : 'Ya, Tukar Sekarang'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header Topbar */}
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
            <span className="hidden sm:inline-block px-2.5 py-0.5 text-xs font-bold bg-emerald-100 text-emerald-700 rounded-md">
              Portal Masyarakat
            </span>
          </div>

          <div className="flex items-center gap-3 sm:gap-4">
            <div className="text-right">
              <p className="text-xs font-bold text-slate-900 max-w-35 sm:max-w-none truncate">
                {profile?.nama || 'Nasabah'}
              </p>
              <p className="text-[11px] text-emerald-600 font-semibold">
                {profile?.email ? `${profile.email} • ` : ''}
                {(profile?.saldo_poin ?? 0).toLocaleString('id-ID')} Poin
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLogoutTarget('login')}
              className="px-3.5 py-1.5 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg border border-rose-200 transition cursor-pointer shrink-0"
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
              Selamat Datang, {profile?.nama || 'Nasabah'}
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">
              {(profile?.saldo_poin ?? 0).toLocaleString('id-ID')}{' '}
              <span className="text-base font-medium text-emerald-100">Poin Reward</span>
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

        {/* TAB 1: PINDAI (2 MODE) & BULKING */}
        {activeTab === 'bulking' && (
          <div className="grid md:grid-cols-12 gap-6">
            {/* Kartu Pemindaian AI dengan 2 Mode */}
            <div className="md:col-span-6 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-slate-900">
                  Pemindaian Sampah AI (3R)
                </h2>
                <span
                  className={`px-2 py-0.5 text-[11px] font-bold rounded border ${
                    scanMode === 'scan_only'
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  {scanMode === 'scan_only' ? 'Mode Cek Saja' : 'Mode Akumulasi Bulking'}
                </span>
              </div>

              {/* Pemilih 2 Mode Pemindaian */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 border border-slate-200">
                <button
                  type="button"
                  onClick={() => setScanMode('scan_only')}
                  className={`p-2.5 rounded-lg text-left transition cursor-pointer ${
                    scanMode === 'scan_only'
                      ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <p className="text-xs font-extrabold">1. Pemindaian Saja</p>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    Cek jenis, 3R &amp; berat (tanpa masuk bulking)
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setScanMode('bulking')}
                  className={`p-2.5 rounded-lg text-left transition cursor-pointer ${
                    scanMode === 'bulking'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <p className="text-xs font-extrabold">2. Mode Bulking</p>
                  <p
                    className={`text-[10px] mt-0.5 ${
                      scanMode === 'bulking' ? 'text-emerald-100' : 'text-slate-500'
                    }`}
                  >
                    Tambah foto &amp; hitung progress otomatis
                  </p>
                </button>
              </div>

              {/* Penjelasan Mode Aktif */}
              <p className="text-xs text-slate-500 leading-relaxed">
                {scanMode === 'scan_only' ? (
                  <>
                    Unggah foto sampah untuk mengecek <strong>jenis objek</strong>,{' '}
                    <strong>kategori 3R</strong>, dan <strong>estimasi beratnya</strong>. Hasil pada mode ini{' '}
                    <strong>tidak ditambahkan</strong> ke progress wadah <em>bulking</em>.
                  </>
                ) : (
                  <>
                    Unggah foto wadah <em>bulking</em> Anda. Estimasi berat akan{' '}
                    <strong>otomatis dihitung ke progress wadah bulking</strong> (dengan validasi komparasi 2 foto jika wadah sudah berisi).
                  </>
                )}
              </p>

              {/* Kotak Upload Foto */}
              <label
                className={`block border-2 border-dashed rounded-2xl p-5 text-center transition ${
                  uploadDisabled
                    ? 'border-slate-200 bg-slate-50 cursor-not-allowed opacity-70'
                    : scanMode === 'scan_only'
                    ? 'border-amber-300 hover:border-amber-500 bg-amber-50/40 cursor-pointer'
                    : 'border-emerald-300 hover:border-emerald-500 bg-emerald-50/40 cursor-pointer'
                }`}
              >
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadFoto}
                  disabled={uploadDisabled}
                  className="hidden"
                />

                {scanning && scanningPreviewUrl ? (
                  <div className="space-y-2.5">
                    <img
                      src={scanningPreviewUrl}
                      alt="Sedang dipindai"
                      className="w-28 h-28 object-cover rounded-xl mx-auto border-2 border-emerald-500 shadow-xs animate-pulse"
                    />
                    <p className="text-sm font-bold text-emerald-700">
                      {scanMode === 'scan_only'
                        ? 'Menganalisis Jenis, Kategori 3R & Berat...'
                        : riwayatScanFoto.length > 0
                        ? 'Membandingkan 2 Foto Wadah & Menghitung Progress...'
                        : 'Menganalisis Wadah Bulking dengan AI...'}
                    </p>
                  </div>
                ) : (
                  <>
                    <div
                      className={`w-11 h-11 rounded-full mx-auto flex items-center justify-center font-bold mb-2 ${
                        scanMode === 'scan_only'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      +
                    </div>
                    <p className="text-sm font-bold text-slate-800">
                      {scanMode === 'scan_only'
                        ? 'Klik untuk Pindai Sampah (Cek Jenis, 3R & Berat)'
                        : sedangDiproses
                        ? 'Wadah Bulking Sedang Diproses Penyerahan'
                        : riwayatScanFoto.length > 0
                        ? 'Tambah Foto Wadah Terbaru (+Progress Bulking)'
                        : 'Unggah Foto Wadah Pertama (+Progress Bulking)'}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      {scanMode === 'scan_only'
                        ? 'Format JPG, PNG, atau WEBP • Tidak menambah berat bulking'
                        : riwayatScanFoto.length > 0
                        ? `Akan dibandingkan dengan foto terakhir (${riwayatScanFoto[0].jenis_sampah})`
                        : 'Format JPG, PNG, atau WEBP • Otomatis menambah progress bulking'}
                    </p>
                  </>
                )}
              </label>

              {/* TAMPILAN HASIL & GALERI MODE 1: PEMINDAIAN SAJA */}
              {scanMode === 'scan_only' && (
                <>
                  {scanOnlyResult && (
                    <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200 flex items-center gap-3.5 text-xs">
                      <div
                        onClick={() => setPreviewFotoModal(scanOnlyResult)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') setPreviewFotoModal(scanOnlyResult);
                        }}
                        className="relative group w-20 h-20 rounded-xl overflow-hidden border border-amber-300 shrink-0 cursor-pointer"
                        title="Klik untuk memperbesar foto"
                      >
                        <img
                          src={scanOnlyResult.fotoUrl}
                          alt={scanOnlyResult.jenis_sampah}
                          className="w-full h-full object-cover group-hover:scale-105 transition"
                        />
                        <button
                          type="button"
                          title="Hapus foto hasil pemindaian"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleHapusFotoScanOnly(scanOnlyResult);
                          }}
                          className="absolute top-1 left-1 w-6 h-6 rounded-md bg-rose-600/90 hover:bg-rose-700 text-white text-xs font-extrabold flex items-center justify-center shadow-xs transition cursor-pointer"
                        >
                          &times;
                        </button>
                        <span className="absolute inset-x-0 bottom-0 bg-slate-900/70 text-white text-[10px] font-bold py-0.5 text-center">
                          Perbesar
                        </span>
                      </div>

                      <div className="space-y-1 flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="font-bold text-amber-900">Hasil Pemindaian Saja:</p>
                            <span className="px-1.5 py-0.5 rounded bg-amber-200/80 text-amber-900 text-[10px] font-bold">
                              Tidak Masuk Bulking
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleHapusFotoScanOnly(scanOnlyResult)}
                            className="px-2 py-0.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-[10px] font-bold transition cursor-pointer shrink-0"
                          >
                            Hapus Foto
                          </button>
                        </div>
                        <p className="truncate">
                          <span className="text-slate-500">Jenis Sampah:</span>{' '}
                          <strong className="text-slate-900">{scanOnlyResult.jenis_sampah}</strong>
                        </p>
                        <p>
                          <span className="text-slate-500">Kategori 3R:</span>{' '}
                          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                            {scanOnlyResult.kategori_3r}
                          </span>
                        </p>
                        <p>
                          <span className="text-slate-500">Estimasi Berat:</span>{' '}
                          <strong>{scanOnlyResult.estimasi_berat_gram} gram</strong>
                        </p>
                        {scanOnlyResult.catatan_validasi && (
                          <p className="text-[11px] text-slate-600 italic pt-0.5">
                            &ldquo;{scanOnlyResult.catatan_validasi}&rdquo;
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Daftar Foto yang Pernah Dicek pada Mode Pemindaian Saja */}
                  {riwayatScanOnlyFoto.length > 0 && (
                    <div className="pt-2 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-bold text-slate-700">
                          Foto Hasil Cek Sampah ({riwayatScanOnlyFoto.length})
                        </p>
                        <span className="text-[11px] text-slate-400">
                          Klik foto untuk perbesar &bull; &times; untuk hapus
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2.5 max-h-56 overflow-y-auto pr-1">
                        {riwayatScanOnlyFoto.map((item) => (
                          <div
                            key={item.id}
                            onClick={() => setPreviewFotoModal(item)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') setPreviewFotoModal(item);
                            }}
                            className="group relative text-left rounded-xl border border-amber-200 bg-amber-50/30 hover:border-amber-500 overflow-hidden transition cursor-pointer"
                          >
                            <div className="relative h-20 w-full bg-slate-200 overflow-hidden">
                              <img
                                src={item.fotoUrl}
                                alt={item.jenis_sampah}
                                className="w-full h-full object-cover group-hover:scale-105 transition"
                              />
                              <button
                                type="button"
                                title="Hapus foto ini"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleHapusFotoScanOnly(item);
                                }}
                                className="absolute top-1 left-1 w-6 h-6 rounded-md bg-rose-600/90 hover:bg-rose-700 text-white text-xs font-extrabold flex items-center justify-center shadow-xs transition cursor-pointer"
                              >
                                &times;
                              </button>
                              <span className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[10px] font-bold">
                                {item.estimasi_berat_gram}g
                              </span>
                            </div>
                            <div className="p-2">
                              <p className="text-[11px] font-bold text-slate-800 truncate">
                                {item.jenis_sampah}
                              </p>
                              <p className="text-[10px] font-semibold text-amber-800 truncate">
                                {item.kategori_3r}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* TAMPILAN HASIL & GALERI MODE 2: MODE BULKING */}
              {scanMode === 'bulking' && (
                <>
                  {scanResult && (
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-3.5 text-xs">
                      {scanResult.fotoUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewFotoModal({
                              id: riwayatScanFoto[0]?.id || 'latest',
                              fotoUrl: scanResult.fotoUrl!,
                              jenis_sampah: scanResult.jenis_sampah,
                              kategori_3r: scanResult.kategori_3r,
                              estimasi_berat_gram: scanResult.estimasi_berat_gram,
                              waktu: riwayatScanFoto[0]?.waktu || 'Baru saja',
                              catatan_validasi: scanResult.catatan_validasi,
                              mode_komparasi: scanResult.mode_komparasi,
                              isScanOnly: false,
                            })
                          }
                          className="relative group w-20 h-20 rounded-xl overflow-hidden border border-slate-300 shrink-0 cursor-pointer"
                          title="Klik untuk memperbesar foto"
                        >
                          <img
                            src={scanResult.fotoUrl}
                            alt={scanResult.jenis_sampah}
                            className="w-full h-full object-cover group-hover:scale-105 transition"
                          />
                          <span className="absolute inset-x-0 bottom-0 bg-slate-900/70 text-white text-[10px] font-bold py-0.5 text-center">
                            Perbesar
                          </span>
                        </button>
                      )}

                      <div className="space-y-1 flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="font-bold text-emerald-700">Setoran Bulking Terakhir:</p>
                          {scanResult.mode_komparasi && (
                            <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-bold">
                              Komparasi 2 Foto Valid
                            </span>
                          )}
                        </div>
                        <p className="truncate">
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
                          <span className="text-slate-500">Pertambahan Progress:</span>{' '}
                          <strong className="text-emerald-700">
                            +{scanResult.estimasi_berat_gram} gram
                          </strong>
                        </p>
                        {scanResult.catatan_validasi && (
                          <p className="text-[11px] text-slate-500 italic pt-0.5">
                            &ldquo;{scanResult.catatan_validasi}&rdquo;
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Daftar Preview Foto Sampah yang Sudah Masuk Wadah Bulking */}
                  {riwayatScanFoto.length > 0 && (
                    <div className="pt-2 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-bold text-slate-700">
                          Foto Sampah di Wadah Bulking ({riwayatScanFoto.length})
                        </p>
                        <span className="text-[11px] text-slate-400">
                          Klik foto untuk perbesar {!sedangDiproses && '• × untuk hapus'}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2.5 max-h-56 overflow-y-auto pr-1">
                        {riwayatScanFoto.map((item) => (
                          <div
                            key={item.id}
                            onClick={() => setPreviewFotoModal({ ...item, isScanOnly: false })}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                setPreviewFotoModal({ ...item, isScanOnly: false });
                              }
                            }}
                            className="group relative text-left rounded-xl border border-slate-200 bg-slate-50 hover:border-emerald-500 overflow-hidden transition cursor-pointer"
                          >
                            <div className="relative h-20 w-full bg-slate-200 overflow-hidden">
                              <img
                                src={item.fotoUrl}
                                alt={item.jenis_sampah}
                                className="w-full h-full object-cover group-hover:scale-105 transition"
                              />

                              {!sedangDiproses && (
                                <button
                                  type="button"
                                  title="Hapus foto ini"
                                  disabled={deletingFotoId === item.id}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleHapusFoto(item);
                                  }}
                                  className="absolute top-1 left-1 w-6 h-6 rounded-md bg-rose-600/90 hover:bg-rose-700 disabled:bg-slate-400 text-white text-xs font-extrabold flex items-center justify-center shadow-xs transition cursor-pointer"
                                >
                                  {deletingFotoId === item.id ? '…' : '×'}
                                </button>
                              )}

                              <span className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[10px] font-bold">
                                +{item.estimasi_berat_gram}g
                              </span>
                            </div>
                            <div className="p-2">
                              <p className="text-[11px] font-bold text-slate-800 truncate">
                                {item.jenis_sampah}
                              </p>
                              <p className="text-[10px] font-semibold text-emerald-700 truncate">
                                {item.kategori_3r}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Kartu Progress Bulking, Titik Lokasi GPS & Penyerahan */}
            <div className="md:col-span-6 bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-extrabold text-slate-900">
                    Status Wadah Bulking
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
                    ? 'Target minimum bulking telah tercapai! Pastikan titik alamat sudah sesuai lalu pilih metode penyerahan.'
                    : `Kumpulkan ${(targetBerat - beratSekarang).toLocaleString('id-ID')} gram lagi lewat "2. Mode Bulking" untuk mengaktifkan layanan penjemputan atau setor mandiri.`}
                </p>

                {/* Kotak Deteksi Titik Otomatis GPS & Alamat */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold text-slate-700">
                      Titik &amp; Alamat Anda
                    </label>
                    <button
                      type="button"
                      onClick={handleDeteksiLokasiOtomatis}
                      disabled={detectingLoc}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-[11px] font-bold rounded-lg transition cursor-pointer"
                    >
                      {detectingLoc ? 'Mendeteksi GPS...' : 'Deteksi Titik Otomatis (GPS)'}
                    </button>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={alamat}
                      onChange={(e) => setAlamat(e.target.value)}
                      placeholder="Klik tombol GPS di atas atau ketik alamat lengkap..."
                      className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:outline-none focus:border-emerald-600"
                    />
                    <button
                      type="button"
                      onClick={handleSimpanLokasiManual}
                      className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-xl transition cursor-pointer shrink-0"
                    >
                      Simpan
                    </button>
                  </div>

                  {koordinat && !sedangDiproses && (
                    <div className="space-y-1.5 pt-1">
                      <div className="flex items-center justify-between text-[11px] text-slate-600">
                        <span>
                          Lokasi GPS Anda: <strong>Aktif ({koordinat.lat}, {koordinat.lng})</strong>
                        </span>
                        <a
                          href={`https://www.google.com/maps?q=${koordinat.lat},${koordinat.lng}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-emerald-700 font-bold hover:underline"
                        >
                          Buka Peta
                        </a>
                      </div>
                      <iframe
                        title="Pratinjau Titik Lokasi"
                        className="w-full h-32 rounded-xl border border-slate-200"
                        loading="lazy"
                        src={`https://maps.google.com/maps?q=${koordinat.lat},${koordinat.lng}&hl=id&z=16&output=embed`}
                      />
                    </div>
                  )}
                </div>
              </div>

              {sedangDiproses ? (
                <div className="p-4 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <span className="inline-block px-2 py-0.5 rounded bg-sky-700 text-white text-[10px] font-bold">
                        {bulking?.status?.replace('_', ' ').toUpperCase()}
                      </span>
                      <p className="font-bold text-sm text-slate-900 pt-0.5">
                        Metode:{' '}
                        {bulking?.metode_penyerahan === 'antar_sendiri'
                          ? 'Antar Sendiri ke Unit'
                          : 'Dijemput Armada'}
                      </p>
                    </div>
                    {bulking?.status !== 'terkonfirmasi' && (
                      <button
                        type="button"
                        onClick={handleBatalkanPenyerahan}
                        className="px-2.5 py-1 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-[11px] font-bold transition cursor-pointer shrink-0"
                      >
                        Batalkan Penyerahan
                      </button>
                    )}
                  </div>

                  {(() => {
                    const bankTujuan = bulking?.bank_sampah_id
                      ? bankSampahTerurut.find((b) => b.id === bulking.bank_sampah_id) || null
                      : null;

                    if (!bankTujuan) {
                      return (
                        <p className="text-slate-600">
                          Menunggu armada Bank Sampah terdekat mengambil sampah ke lokasi Anda.
                        </p>
                      );
                    }

                    const hasDestCoords =
                      typeof bankTujuan.latitude === 'number' &&
                      typeof bankTujuan.longitude === 'number';
                    const destQuery = hasDestCoords
                      ? `${bankTujuan.latitude},${bankTujuan.longitude}`
                      : encodeURIComponent(bankTujuan.alamat || bankTujuan.nama);
                    const originQuery = koordinat ? `${koordinat.lat},${koordinat.lng}` : '';

                    const gmapsDirectionsUrl = originQuery
                      ? `https://www.google.com/maps/dir/?api=1&origin=${originQuery}&destination=${destQuery}&travelmode=driving`
                      : `https://www.google.com/maps/dir/?api=1&destination=${destQuery}&travelmode=driving`;

                    const embedMapUrl =
                      originQuery && hasDestCoords
                        ? `https://maps.google.com/maps?saddr=${originQuery}&daddr=${bankTujuan.latitude},${bankTujuan.longitude}&hl=id&output=embed`
                        : hasDestCoords
                        ? `https://maps.google.com/maps?q=${bankTujuan.latitude},${bankTujuan.longitude}&hl=id&z=16&output=embed`
                        : `https://maps.google.com/maps?q=${encodeURIComponent(
                            bankTujuan.alamat || bankTujuan.nama
                          )}&hl=id&z=15&output=embed`;

                    return (
                      <div className="space-y-2.5 pt-2 border-t border-sky-200">
                        <div>
                          <p className="text-[11px] text-slate-500">Unit Bank Sampah Tujuan:</p>
                          <p className="font-extrabold text-sm text-slate-900">{bankTujuan.nama}</p>
                          {bankTujuan.alamat && (
                            <p className="text-[11px] text-slate-600 mt-0.5">{bankTujuan.alamat}</p>
                          )}
                          {bankTujuan.jarakKm !== null && (
                            <p className="text-emerald-700 font-bold mt-1">
                              Jarak Tempuh: &plusmn;{bankTujuan.jarakKm} km (&sim;
                              {bankTujuan.estimasiMenit} menit perjalanan)
                            </p>
                          )}
                        </div>

                        <iframe
                          title="Peta Rute Menuju Bank Sampah"
                          className="w-full h-44 rounded-xl border border-sky-200 bg-white"
                          loading="lazy"
                          src={embedMapUrl}
                        />

                        <a
                          href={gmapsDirectionsUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="block w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold text-center shadow-xs transition"
                        >
                          Mulai Navigasi Rute di Google Maps
                        </a>
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <div className="space-y-3 pt-2">
                  {/* Kartu Rekomendasi Bank Sampah Terdekat */}
                  {bankRekomendasiTerdekat ? (
                    <div className="p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 text-xs space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="inline-block px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">
                            REKOMENDASI TERDEKAT DARI LOKASI ANDA
                          </span>
                          <p className="font-extrabold text-slate-900 mt-1">
                            {bankRekomendasiTerdekat.nama}
                          </p>
                          <p className="text-emerald-800 font-semibold">
                            Jarak &plusmn;{bankRekomendasiTerdekat.jarakKm} km (&sim;
                            {bankRekomendasiTerdekat.estimasiMenit} menit perjalanan)
                          </p>
                          {bankRekomendasiTerdekat.alamat && (
                            <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                              {bankRekomendasiTerdekat.alamat}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-col gap-1.5 shrink-0">
                          {bankTerpilih !== bankRekomendasiTerdekat.id && (
                            <button
                              type="button"
                              onClick={() => setBankTerpilih(bankRekomendasiTerdekat.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition cursor-pointer"
                            >
                              Pilih Unit Ini
                            </button>
                          )}
                          {koordinat &&
                            bankRekomendasiTerdekat.latitude &&
                            bankRekomendasiTerdekat.longitude && (
                              <a
                                href={`https://www.google.com/maps/dir/?api=1&origin=${koordinat.lat},${koordinat.lng}&destination=${bankRekomendasiTerdekat.latitude},${bankRekomendasiTerdekat.longitude}&travelmode=driving`}
                                target="_blank"
                                rel="noreferrer"
                                className="px-2.5 py-1 rounded-lg bg-white border border-emerald-300 hover:bg-emerald-100 text-emerald-800 text-[11px] font-bold text-center transition"
                              >
                                Cek Rute
                              </a>
                            )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    !koordinat && (
                      <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                        Klik <strong>Deteksi Titik Otomatis (GPS)</strong> di atas untuk melihat kalkulasi jarak (km) &amp; rekomendasi Bank Sampah terdekat.
                      </p>
                    )
                  )}

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Pilih Unit Bank Sampah Tujuan (Diurutkan dari Terdekat)
                    </label>
                    <select
                      value={bankTerpilih}
                      onChange={(e) => setBankTerpilih(e.target.value)}
                      disabled={beratSekarang < targetBerat}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white disabled:bg-slate-100"
                    >
                      <option value="semua">Semua Bank Sampah Terdekat (Khusus Jemput)</option>
                      {bankSampahTerurut.map((bank, idx) => (
                        <option key={bank.id} value={bank.id}>
                          {bank.nama}
                          {bank.jarakKm !== null
                            ? ` — ${bank.jarakKm} km (~${bank.estimasiMenit} mnt)${
                                idx === 0 ? ' ★ Terdekat' : ''
                              }`
                            : !koordinat
                            ? ' — Aktifkan GPS untuk lihat jarak (km)'
                            : ' — Lokasi unit belum disetel'}
                        </option>
                      ))}
                    </select>

                    {/* Info Jarak & Rute Unit yang Sedang Dipilih */}
                    {detailBankDipilih && (
                      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-600 bg-slate-50 px-3 py-2 rounded-lg border border-slate-200">
                        <span>
                          Tujuan: <strong>{detailBankDipilih.nama}</strong>
                          {detailBankDipilih.jarakKm !== null
                            ? ` — ${detailBankDipilih.jarakKm} km (~${detailBankDipilih.estimasiMenit} mnt)`
                            : detailBankDipilih.alamat
                            ? ` (${detailBankDipilih.alamat})`
                            : ''}
                        </span>
                        <a
                          href={`https://www.google.com/maps/dir/?api=1${
                            koordinat ? `&origin=${koordinat.lat},${koordinat.lng}` : ''
                          }&destination=${
                            detailBankDipilih.latitude && detailBankDipilih.longitude
                              ? `${detailBankDipilih.latitude},${detailBankDipilih.longitude}`
                              : encodeURIComponent(detailBankDipilih.alamat || detailBankDipilih.nama)
                          }&travelmode=driving`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-emerald-700 font-bold hover:underline shrink-0 ml-2"
                        >
                          Lihat Rute
                        </a>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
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
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: PETA LOKASI */}
        {activeTab === 'lokasi' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <h2 className="text-base font-extrabold text-slate-900">
              Peta Unit Bank Sampah Terdekat
            </h2>
            <PetaBankSampah />
          </div>
        )}

        {/* TAB 3: PENCAIRAN & VOUCHER */}
        {activeTab === 'reward' && (
          <div className="grid lg:grid-cols-12 gap-6">
            {/* Form Pencairan E-Wallet */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-5 h-fit">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Pencairan Saldo E-Wallet
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Minimum penukaran 10.000 poin. Dana dicairkan setelah divalidasi oleh Admin.
                </p>
              </div>

              <form onSubmit={handleAjukanCair} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Provider E-Wallet
                  </label>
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
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nomor Telepon / E-Wallet
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]{12,15}"
                    required
                    minLength={12}
                    maxLength={15}
                    value={nomorTujuan}
                    onChange={(e) => {
                      const hanyaAngka = e.target.value.replace(/\D/g, '').slice(0, 15);
                      setNomorTujuan(hanyaAngka);
                    }}
                    placeholder="Contoh: 081234567890"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:border-emerald-600"
                  />
                  {nomorTujuan.length > 0 && nomorTujuan.length < 12 ? (
                    <p className="text-[11px] font-semibold text-rose-600 mt-1">
                      Minimal 12 angka (saat ini {nomorTujuan.length} angka).
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-500 mt-1">
                      Hanya angka, minimal 12 digit (maksimal 15 digit).
                    </p>
                  )}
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
                    <div
                      key={c.id}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex justify-between items-center"
                    >
                      <div>
                        <p className="font-bold text-slate-800">
                          {c.provider_ewallet
                            ? `${c.provider_ewallet} - ${c.nomor_ewallet}`
                            : c.nomor_ewallet}
                        </p>
                        <p className="text-slate-500">
                          {c.nominal_poin.toLocaleString('id-ID')} Poin
                        </p>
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

            {/* Katalog Voucher Digital & Daftar Voucher Saya */}
            <div className="lg:col-span-7 space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">
                    Katalog Voucher Digital
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Pilih voucher di bawah ini. Sistem akan menampilkan konfirmasi sebelum poin Anda ditukar.
                  </p>
                </div>

                {vouchers.length === 0 ? (
                  <div className="p-8 text-center rounded-xl bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-500">
                    Belum ada voucher tersedia di katalog. Admin dapat menambahkan voucher dari Dashboard Admin.
                  </div>
                ) : (
                  <div className="grid sm:grid-cols-2 gap-4">
                    {vouchers.map((v) => (
                      <div
                        key={v.id}
                        className="p-4 rounded-xl border border-slate-200 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">
                            Sisa Stok: {v.stok}
                          </span>
                          <h3 className="font-bold text-slate-900 text-sm mt-2">
                            {v.nama_voucher}
                          </h3>
                          <p className="text-emerald-700 font-extrabold text-base mt-1">
                            {v.harga_poin.toLocaleString('id-ID')} Poin
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={v.stok <= 0 || (profile?.saldo_poin ?? 0) < v.harga_poin}
                          onClick={() => setVoucherKonfirmasi(v)}
                          className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-bold rounded-lg transition cursor-pointer"
                        >
                          {v.stok <= 0 ? 'Stok Habis' : 'Tukar Voucher'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Riwayat Kode Voucher Saya */}
              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900">
                      Voucher Saya (Kode Tersimpan)
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Daftar seluruh kode voucher yang pernah Anda tukarkan.
                    </p>
                  </div>
                  <span className="px-2.5 py-1 text-xs font-bold bg-emerald-50 text-emerald-700 rounded-lg">
                    {voucherSaya.length} Voucher
                  </span>
                </div>

                {voucherSaya.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Anda belum memiliki voucher yang ditukar.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {voucherSaya.map((item) => (
                      <div
                        key={item.id}
                        className="p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <p className="font-bold text-xs sm:text-sm text-slate-900">
                            {item.nama_voucher}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Ditukar: {new Date(item.created_at).toLocaleString('id-ID')} &bull;{' '}
                            {item.harga_poin.toLocaleString('id-ID')} Poin
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <code className="px-3 py-1.5 rounded-lg bg-white border border-emerald-300 font-mono text-xs font-extrabold text-emerald-800 tracking-wider">
                            {item.kode_voucher}
                          </code>
                          <button
                            type="button"
                            onClick={() => handleSalinKode(item.id, item.kode_voucher)}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition cursor-pointer shrink-0"
                          >
                            {copiedId === item.id ? 'Tersalin!' : 'Salin Kode'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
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
                      {l.jumlah_poin > 0
                        ? `+${l.jumlah_poin.toLocaleString('id-ID')}`
                        : l.jumlah_poin.toLocaleString('id-ID')}{' '}
                      Poin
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

export default function MasyarakatDashboard() {
  return (
    <RoleGuard allowedRole="masyarakat">
      <MasyarakatDashboardContent />
    </RoleGuard>
  );
}