'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export default function AturLokasiBankSampah() {
  const [userId, setUserId] = useState<string | null>(null);
  const [alamat, setAlamat] = useState('');
  const [koordinat, setKoordinat] = useState<{ lat: number; lng: number } | null>(null);
  const [loadingGps, setLoadingGps] = useState(false);
  const [loadingCari, setLoadingCari] = useState(false);
  const [pesan, setPesan] = useState<{ tipe: 'ok' | 'err'; teks: string } | null>(null);

  useEffect(() => {
    const muatLokasiUnit = async () => {
      const { data: authData } = await supabase.auth.getUser();
      if (!authData.user) return;
      setUserId(authData.user.id);

      const { data: prof } = await supabase
        .from('profiles')
        .select('alamat, latitude, longitude')
        .eq('id', authData.user.id)
        .maybeSingle();

      if (prof) {
        setAlamat(prof.alamat || '');
        if (typeof prof.latitude === 'number' && typeof prof.longitude === 'number') {
          setKoordinat({ lat: prof.latitude, lng: prof.longitude });
        }
      }
    };
    muatLokasiUnit();
  }, []);

  const simpanKeDatabase = async (alamatBaru: string, lat: number, lng: number) => {
    if (!userId) return;
    const { error } = await supabase
      .from('profiles')
      .update({
        alamat: alamatBaru,
        latitude: lat,
        longitude: lng,
      })
      .eq('id', userId);

    if (error) {
      setPesan({ tipe: 'err', teks: `Gagal menyimpan lokasi: ${error.message}` });
    } else {
      setKoordinat({ lat, lng });
      setAlamat(alamatBaru);
      setPesan({
        tipe: 'ok',
        teks: 'Lokasi unit Bank Sampah tersimpan! Nasabah kini dapat melihat jarak (km) dan rute ke unit Anda.',
      });
    }
  };

  // Cara 1: 1-Klik GPS Otomatis
  const handleDeteksiGpsUnit = () => {
    if (!navigator.geolocation) {
      setPesan({ tipe: 'err', teks: 'Browser tidak mendukung deteksi GPS.' });
      return;
    }

    setLoadingGps(true);
    setPesan(null);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));

        try {
          const res = await fetch(
            `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=id`
          );
          const geo = await res.json();
          const bagian = [geo?.locality, geo?.city, geo?.principalSubdivision].filter(Boolean);
          const alamatOtomatis =
            bagian.length > 0 ? `${bagian.join(', ')}` : `Lokasi Unit (${lat}, ${lng})`;

          await simpanKeDatabase(alamatOtomatis, lat, lng);
        } catch {
          await simpanKeDatabase(alamat.trim() || `Lokasi Unit (${lat}, ${lng})`, lat, lng);
        } finally {
          setLoadingGps(false);
        }
      },
      () => {
        setLoadingGps(false);
        setPesan({
          tipe: 'err',
          teks: 'Izin lokasi ditolak atau GPS tidak aktif. Anda juga bisa mengetik nama alamat di kolom bawah.',
        });
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Cara 2: Ketik Nama Jalan/Kelurahan -> Otomatis Cari Koordinat
  const handleCariAlamatOtomatis = async () => {
    if (!alamat.trim()) {
      setPesan({ tipe: 'err', teks: 'Ketik nama jalan, kelurahan, atau kecamatan unit Bank Sampah terlebih dahulu.' });
      return;
    }

    setLoadingCari(true);
    setPesan(null);

    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
          alamat.trim()
        )}`
      );
      const hasil = await res.json();

      if (!Array.isArray(hasil) || hasil.length === 0) {
        setPesan({
          tipe: 'err',
          teks: 'Alamat tidak ditemukan. Coba tambahkan nama kecamatan/kota (contoh: Cibiru, Bandung).',
        });
        return;
      }

      const lat = Number(Number(hasil[0].lat).toFixed(6));
      const lng = Number(Number(hasil[0].lon).toFixed(6));
      const namaLengkap = hasil[0].display_name || alamat.trim();

      await simpanKeDatabase(namaLengkap, lat, lng);
    } catch {
      setPesan({ tipe: 'err', teks: 'Gagal mencari alamat. Periksa koneksi internet Anda.' });
    } finally {
      setLoadingCari(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-extrabold text-slate-900">
              Titik Lokasi Unit Bank Sampah
            </h3>
            {koordinat ? (
              <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-emerald-100 text-emerald-800">
                Lokasi Aktif
              </span>
            ) : (
              <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-amber-100 text-amber-800">
                Belum Disetel
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Klik GPS otomatis atau ketik nama alamat agar nasabah dapat melihat jarak (km) &amp; rute pengantaran.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDeteksiGpsUnit}
          disabled={loadingGps}
          className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-xs font-bold rounded-xl transition cursor-pointer shrink-0"
        >
          {loadingGps ? 'Mendeteksi GPS...' : 'Gunakan Lokasi GPS Saat Ini'}
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={alamat}
          onChange={(e) => setAlamat(e.target.value)}
          placeholder="Atau ketik alamat unit (contoh: Jl. Cibiru Hilir, Bandung)..."
          className="flex-1 px-3.5 py-2 text-xs rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-none focus:border-emerald-600"
        />
        <button
          type="button"
          onClick={handleCariAlamatOtomatis}
          disabled={loadingCari}
          className="px-4 py-2 bg-slate-800 hover:bg-slate-700 disabled:bg-slate-400 text-white text-xs font-bold rounded-xl transition cursor-pointer shrink-0"
        >
          {loadingCari ? 'Mencari Titik...' : 'Cari & Kunci Alamat'}
        </button>
      </div>

      {pesan && (
        <div
          className={`p-3 rounded-xl text-xs font-medium border ${
            pesan.tipe === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {pesan.teks}
        </div>
      )}

      {koordinat && (
        <iframe
          title="Lokasi Unit Bank Sampah"
          className="w-full h-36 rounded-xl border border-slate-200"
          loading="lazy"
          src={`https://maps.google.com/maps?q=${koordinat.lat},${koordinat.lng}&hl=id&z=16&output=embed`}
        />
      )}
    </div>
  );
}