'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useState } from 'react';
import Navbar from '../components/Navbar';
import SplashIntro from '../components/SplashIntro';

// Memuat PetaBankSampah secara dinamis agar aman dari error SSR Leaflet
const PetaBankSampah = dynamic(() => import('../components/PetaBankSampah'), {
  ssr: false,
  loading: () => (
    <div className="h-80 w-full rounded-xl bg-slate-100 animate-pulse flex items-center justify-center text-slate-500 text-sm">
      Memuat peta lokasi Bank Sampah...
    </div>
  ),
});

const FAQ_LIST = [
  {
    q: 'Bagaimana cara mendaftar menjadi nasabah TrashPay?',
    a: 'Klik tombol "Daftar Nasabah" di pojok kanan atas, isi nama lengkap, email, dan kata sandi, lalu pilih peran Masyarakat. Setelah masuk, Anda bisa langsung memindai sampah menggunakan kamera.',
  },
  {
    q: 'Jenis sampah apa saja yang dapat dipindai dan disetorkan?',
    a: 'Sistem AI TrashPay mengenali 3 kategori utama: Anorganik (plastik botol/gelas, kardus, kertas, kaleng logam, kaca), Organik (sisa dapur terpilah untuk kompos), dan B3 (baterai, limbah elektronik kecil).',
  },
  {
    q: 'Apa itu fitur Bulking dan kapan sampah bisa dijemput?',
    a: 'Bulking adalah pencatatan akumulasi sampah ke dalam wadah digital setiap kali Anda memindai sampah. Jika berat akumulasi sudah mencapai target minimum, tombol "Minta Dijemput" atau "Antar Sendiri" akan otomatis aktif.',
  },
  {
    q: 'Kapan poin reward masuk ke saldo akun saya?',
    a: 'Sesuai aturan validasi fisik, poin reward akan masuk ke saldo Anda setelah petugas Bank Sampah menimbang berat fisik aktual dan Admin menyetujui konversi pendapatan tersebut.',
  },
  {
    q: 'Bagaimana ketentuan pencairan poin ke E-Wallet atau Voucher?',
    a: 'Poin yang terkumpul dapat ditukar langsung dengan voucher digital di katalog aplikasi, atau dicairkan menjadi saldo E-Wallet (GoPay, DANA, OVO, ShopeePay) setelah memenuhi batas minimum poin dan verifikasi oleh admin.',
  },
];

export default function HomePage() {
  const [showNavbar, setShowNavbar] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [tiketTerkirim, setTiketTerkirim] = useState(false);
  const [namaPengirim, setNamaPengirim] = useState('');
  const [kategoriKendala, setKategoriKendala] = useState('Validasi Penimbangan & Poin');
  const [pesanKendala, setPesanKendala] = useState('');

  const handleKirimHelpdesk = (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaPengirim.trim() || !pesanKendala.trim()) return;
    setTiketTerkirim(true);
    setNamaPengirim('');
    setPesanKendala('');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col">
      {/* Layar Pembuka dengan Animasi Tap Logo */}
      <SplashIntro logoSrc="/logo.png" onStartExit={() => setShowNavbar(true)} />

      {showNavbar && <Navbar />}

      {/* 1. HERO SECTION */}
      <section
        id="beranda"
        className="relative bg-linear-to-br from-emerald-800 via-emerald-700 to-teal-700 text-white overflow-hidden"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 md:py-24 grid md:grid-cols-12 gap-10 items-center">
          <div className="md:col-span-7 space-y-6">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-emerald-100 text-xs font-semibold tracking-wide">
              <span className="w-2 h-2 rounded-full bg-amber-400"></span>
              PLATFORM PENGELOLAAN BANK SAMPAH BERBASIS AI
            </span>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold leading-tight">
              Pilah Sampah dari Rumah, Wujudkan Lingkungan Bersih &amp; Bernilai Ekonomis
            </h1>
            <p className="text-emerald-100 text-base sm:text-lg max-w-2xl leading-relaxed">
              TrashPay menghubungkan masyarakat dengan unit Bank Sampah terdekat melalui pemindaian foto sampah otomatis (AI 3R), pencatatan wadah <em>bulking</em>, layanan jemput, hingga penukaran poin ke E-Wallet.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/register"
                className="px-6 py-3 bg-amber-400 hover:bg-amber-300 text-slate-900 font-bold rounded-xl shadow-md transition"
              >
                Mulai Jadi Nasabah
              </Link>
              <a
                href="#lokasi"
                className="px-6 py-3 bg-white/10 hover:bg-white/20 text-white font-semibold rounded-xl border border-white/30 transition"
              >
                Cek Lokasi Bank Sampah
              </a>
            </div>
          </div>

          {/* Kartu Ringkasan Layanan di Sisi Kanan */}
          <div className="md:col-span-5">
            <div className="bg-white text-slate-800 rounded-2xl p-6 shadow-xl border border-emerald-100 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs font-semibold text-emerald-600 uppercase">Layanan Digital Terintegrasi</p>
                  <h2 className="text-lg font-bold text-slate-900">Ekosistem Bank Sampah</h2>
                </div>
                <span className="px-2.5 py-1 text-xs font-bold bg-emerald-100 text-emerald-700 rounded-md">
                  Aktif 24/7
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-100">
                  <p className="text-2xl font-extrabold text-emerald-700">3R AI</p>
                  <p className="text-xs text-slate-600 mt-0.5">Klasifikasi Organik, Anorganik &amp; B3</p>
                </div>
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-100">
                  <p className="text-2xl font-extrabold text-amber-600">Bulking</p>
                  <p className="text-xs text-slate-600 mt-0.5">Akumulasi Setoran Otomatis</p>
                </div>
                <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-100">
                  <p className="text-2xl font-extrabold text-sky-700">Jemput</p>
                  <p className="text-xs text-slate-600 mt-0.5">Armada atau Antar Mandiri</p>
                </div>
                <div className="p-3.5 rounded-xl bg-purple-50 border border-purple-100">
                  <p className="text-2xl font-extrabold text-purple-700">Reward</p>
                  <p className="text-xs text-slate-600 mt-0.5">Cair E-Wallet &amp; Voucher</p>
                </div>
              </div>

              <div className="pt-1 flex items-center justify-between text-xs text-slate-500">
                <span>Butuh bantuan pendaftaran atau transaksi?</span>
                <a href="#helpdesk" className="font-bold text-emerald-600 hover:underline">
                  Ke Helpdesk &rarr;
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. TENTANG & KATEGORI SAMPAH */}
      <section id="tentang" className="py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">Tentang TrashPay</span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
            Kategori Pengelolaan Sampah 3R
          </h2>
          <p className="text-sm sm:text-base text-slate-600 mt-2">
            Pilah sampah Anda berdasarkan tiga kategori utama berikut sebelum memindai dan menyetorkannya ke unit Bank Sampah mitra.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs hover:border-emerald-400 transition">
            <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-lg mb-4">
              01
            </div>
            <h3 className="text-lg font-bold text-slate-900">Sampah Anorganik (Kering)</h3>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Botol plastik PET, gelas kemasan, kardus, kertas HVS, kaleng aluminium, dan botol kaca bersih. Memiliki nilai tukar poin tertinggi untuk didaur ulang.
            </p>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs hover:border-emerald-400 transition">
            <div className="w-11 h-11 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center font-bold text-lg mb-4">
              02
            </div>
            <h3 className="text-lg font-bold text-slate-900">Sampah Organik (Basah)</h3>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Sisa sayuran, kulit buah, daun kering, dan sisa bahan pangan terpilah yang dapat diolah menjadi kompos maupun pakan budidaya maggot.
            </p>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs hover:border-emerald-400 transition">
            <div className="w-11 h-11 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center font-bold text-lg mb-4">
              03
            </div>
            <h3 className="text-lg font-bold text-slate-900">Sampah B3 &amp; Elektronik</h3>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Baterai bekas, lampu neon, kabel rusak, dan limbah elektronik rumah tangga yang memerlukan penanganan khusus agar tidak mencemari tanah.
            </p>
          </div>
        </div>
      </section>

      {/* 3. MEKANISME / ALUR KERJA */}
      <section id="alur" className="py-16 bg-white border-y border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">Mekanisme Layanan</span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
              4 Langkah Mudah Menabung Sampah
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                step: 'Langkah 1',
                title: 'Pindai Foto Sampah',
                desc: 'Unggah foto sampah Anda; AI otomatis mendeteksi jenis sampah dan estimasi beratnya.',
              },
              {
                step: 'Langkah 2',
                title: 'Kumpulkan di Bulking',
                desc: 'Masukkan sampah ke wadah bulking hingga memenuhi batas berat minimum penyerahan.',
              },
              {
                step: 'Langkah 3',
                title: 'Jemput / Antar Sendiri',
                desc: 'Ajukan penjemputan armada atau antarkan langsung ke Bank Sampah terdekat pada peta.',
              },
              {
                step: 'Langkah 4',
                title: 'Timbang & Cairkan Poin',
                desc: 'Setelah berat fisik dikonfirmasi, poin masuk ke akun dan siap dicairkan ke E-Wallet.',
              },
            ].map((item, idx) => (
              <div key={idx} className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80">
                <span className="inline-block px-2.5 py-1 text-xs font-bold bg-emerald-600 text-white rounded-md mb-3">
                  {item.step}
                </span>
                <h3 className="font-bold text-slate-900 text-base">{item.title}</h3>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. LOKASI BANK SAMPAH */}
      <section id="lokasi" className="py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-8 gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">Jaringan Mitra</span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
              Lokasi Unit Bank Sampah Terdekat
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Temukan titik pengumpulan Bank Sampah untuk penyetoran mandiri maupun area jangkauan penjemputan.
            </p>
          </div>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl transition self-start"
          >
            Masuk untuk Ajukan Penjemputan
          </Link>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <PetaBankSampah />
        </div>
      </section>

      {/* 5. HELPDESK & FAQ (#helpdesk) */}
      <section id="helpdesk" className="py-16 bg-emerald-50/70 border-t border-emerald-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">Pusat Bantuan</span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
              Helpdesk &amp; Pertanyaan Umum (FAQ)
            </h2>
            <p className="text-sm text-slate-600 mt-2">
              Temukan jawaban seputar pendaftaran nasabah, validasi timbangan, hingga pencairan poin, atau kirim pertanyaan langsung ke tim pengelola.
            </p>
          </div>

          <div className="grid lg:grid-cols-12 gap-8 items-start">
            {/* Kolom Kiri: Accordion FAQ */}
            <div className="lg:col-span-7 space-y-3">
              {FAQ_LIST.map((faq, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div
                    key={idx}
                    className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full px-5 py-4 text-left flex justify-between items-center gap-4 hover:bg-slate-50 transition"
                    >
                      <span className="font-semibold text-sm sm:text-base text-slate-900">
                        {faq.q}
                      </span>
                      <span className="text-emerald-600 font-bold text-lg shrink-0">
                        {isOpen ? '−' : '+'}
                      </span>
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-4 text-sm text-slate-600 border-t border-slate-100 pt-3 leading-relaxed">
                        {faq.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Kolom Kanan: Kartu Kontak & Form Pengaduan Helpdesk */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Layanan Helpdesk TrashPay</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Jam Operasional: Senin – Sabtu, 08.00 – 18.00 WIB
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="font-bold text-slate-800">WhatsApp Helpdesk</p>
                  <p className="text-emerald-700 font-semibold mt-0.5">+62 812-3456-7890</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="font-bold text-slate-800">Email Resmi</p>
                  <p className="text-emerald-700 font-semibold mt-0.5">helpdesk@trashpay.id</p>
                </div>
              </div>

              {tiketTerkirim ? (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm space-y-2">
                  <p className="font-bold">Pertanyaan Anda Berhasil Dikirim!</p>
                  <p className="text-xs">
                    Tim Helpdesk TrashPay akan meninjau kendala Anda maksimal dalam 1x24 jam kerja.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTiketTerkirim(false)}
                    className="text-xs font-bold underline text-emerald-700"
                  >
                    Kirim pertanyaan lain
                  </button>
                </div>
              ) : (
                <form onSubmit={handleKirimHelpdesk} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nama Lengkap / Email Akun
                    </label>
                    <input
                      type="text"
                      required
                      value={namaPengirim}
                      onChange={(e) => setNamaPengirim(e.target.value)}
                      placeholder="Contoh: Rizky Wicaksono"
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Topik Kendala
                    </label>
                    <select
                      value={kategoriKendala}
                      onChange={(e) => setKategoriKendala(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-600 bg-white"
                    >
                      <option>Validasi Penimbangan &amp; Poin</option>
                      <option>Jadwal Penjemputan Armada</option>
                      <option>Pencairan Reward E-Wallet</option>
                      <option>Pemindaian AI &amp; Akun Nasabah</option>
                      <option>Lainnya</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Detail Pertanyaan / Keluhan
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={pesanKendala}
                      onChange={(e) => setPesanKendala(e.target.value)}
                      placeholder="Tuliskan kendala transaksi atau pertanyaan Anda..."
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-xl transition cursor-pointer"
                  >
                    Kirim ke Helpdesk
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 6. FOOTER */}
      <footer className="bg-slate-900 text-slate-300 py-10 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid sm:grid-cols-3 gap-8 text-sm">
          <div>
            <p className="text-lg font-extrabold text-white">
              Trash<span className="text-emerald-400">Pay</span>
            </p>
            <p className="text-xs text-slate-400 mt-2 leading-relaxed">
              Sistem Informasi Bank Sampah Digital berbasis pemindaian AI 3R, bulking otomatis, dan konversi poin reward.
            </p>
          </div>
          <div>
            <p className="font-bold text-white mb-2">Tautan Cepat</p>
            <ul className="space-y-1.5 text-xs text-slate-400">
              <li><a href="#tentang" className="hover:text-emerald-400">Tentang &amp; Kategori 3R</a></li>
              <li><a href="#alur" className="hover:text-emerald-400">Mekanisme Bulking</a></li>
              <li><a href="#lokasi" className="hover:text-emerald-400">Peta Lokasi Bank Sampah</a></li>
              <li><a href="#helpdesk" className="hover:text-emerald-400">Helpdesk &amp; FAQ</a></li>
            </ul>
          </div>
          <div>
            <p className="font-bold text-white mb-2">Akses Portal</p>
            <ul className="space-y-1.5 text-xs text-slate-400">
              <li><Link href="/register" className="hover:text-emerald-400">Pendaftaran Nasabah Baru</Link></li>
              <li><Link href="/login" className="hover:text-emerald-400">Login Masyarakat / Bank Sampah / Admin</Link></li>
            </ul>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 pt-6 border-t border-slate-800 text-center text-xs text-slate-500">
          &copy; 2026 TrashPay - Bank Sampah Digital.
        </div>
      </footer>
    </div>
  );
}