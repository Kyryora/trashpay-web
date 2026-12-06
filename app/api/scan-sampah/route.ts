import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  try {
    const rawKey = process.env.GEMINI_API_KEY || '';
    const apiKey = rawKey.trim().replace(/^["']|["']$/g, '');

    if (!apiKey) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY masih kosong di .env.local. Isi kunci lalu restart npm run dev.' },
        { status: 500 }
      );
    }

    const formData = await req.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ error: 'File gambar tidak ditemukan.' }, { status: 400 });
    }

    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json(
        { error: `Format file (${file.type}) tidak didukung. Gunakan JPG, PNG, atau WEBP.` },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const base64Data = Buffer.from(arrayBuffer).toString('base64');

    const prompt = `Kamu adalah sistem AI klasifikasi sampah 3R untuk aplikasi Bank Sampah TrashPay.
Analisis gambar ini dan balas HANYA dengan JSON valid sesuai struktur berikut:
{
  "jenis_sampah": "nama spesifik benda sampah dalam bahasa Indonesia (contoh: Botol Plastik PET)",
  "kategori_3r": "pilih salah satu: Organik, Anorganik, atau B3",
  "estimasi_berat_gram": angka estimasi berat wajar dalam satuan gram (contoh: 150)
}
Jika gambar terlalu buram atau sama sekali bukan objek sampah/barang bekas, isi "jenis_sampah": "Tidak dikenali" dan "estimasi_berat_gram": 0.`;

    const endpoint =
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=' +
      encodeURIComponent(apiKey);

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType: file.type,
                  data: base64Data,
                },
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
        },
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      const apiMsg = result?.error?.message || 'Gagal menghubungi server Gemini AI.';
      if (response.status === 429) {
        return NextResponse.json(
          { error: 'Terlalu banyak pemindaian dalam 1 menit (batas akun gratis). Tunggu 30 detik lalu coba lagi.' },
          { status: 429 }
        );
      }
      return NextResponse.json({ error: `Gemini API Error: ${apiMsg}` }, { status: 500 });
    }

    const rawText = result?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleanJson = rawText.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(cleanJson);

    if (!parsed.estimasi_berat_gram || parsed.estimasi_berat_gram <= 0) {
      return NextResponse.json(
        { error: 'Objek sampah tidak dikenali. Silakan unggah foto sampah yang lebih jelas.' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      jenis_sampah: parsed.jenis_sampah,
      kategori_3r: parsed.kategori_3r,
      estimasi_berat_gram: Number(parsed.estimasi_berat_gram),
    });
  } catch (err: unknown) {
    if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      return NextResponse.json(
        { error: 'Koneksi ke server AI melebihi 15 detik (timeout). Periksa jaringan internet lalu coba lagi.' },
        { status: 504 }
      );
    }
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan pada server pemindaian.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}