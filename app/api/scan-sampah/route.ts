import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY belum dikonfigurasi di .env.local' },
        { status: 500 }
      );
    }

    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const mode = (formData.get('mode') as string) || 'bulking';
    const prevFile = formData.get('foto_sebelumnya') as File | null;
    const jenisSebelumnya = (formData.get('jenis_sebelumnya') as string) || '';
    const beratSebelumnya = Number(formData.get('berat_sebelumnya') || 0);

    if (!file) {
      return NextResponse.json({ error: 'File foto sampah tidak ditemukan.' }, { status: 400 });
    }

    const newBuffer = Buffer.from(await file.arrayBuffer());
    const newBase64 = newBuffer.toString('base64');
    const newMimeType = file.type || 'image/jpeg';

    const parts: Array<Record<string, unknown>> = [];
    let promptText = '';

    if (mode === 'scan_only') {
      promptText = `Anda adalah sistem AI identifikasi sampah 3R e-Bank Sampah TrashPay (Mode Pemindaian Saja).
Tugas Anda menganalisis satu foto objek sampah yang diunggah pengguna (tidak harus berada di dalam wadah bulking):
1. Pastikan foto memperlihatkan objek sampah yang jelas (Organik, Anorganik, atau B3).
2. TOLAK (set "valid": false) jika foto buram parah, gelap total, atau objek bukan sampah (misal selfie, layar monitor, pemandangan kosong, hewan).
3. Identifikasi nama jenis sampah secara spesifik, tentukan kategori 3R ("Organik", "Anorganik", atau "B3"), dan perkirakan berat wajar objek dalam satuan gram.

Balas HANYA dengan JSON valid tanpa markdown:
{
  "valid": boolean,
  "alasan_penolakan": "string kosong jika valid, atau alasan penolakan dalam Bahasa Indonesia",
  "jenis_sampah": "nama spesifik jenis sampah (contoh: Botol Plastik PET 600ml, Kardus Lipat, Kulit Pisang, Baterai Bekas)",
  "kategori_3r": "Organik | Anorganik | B3",
  "estimasi_berat_gram": number (estimasi berat objek dalam gram antara 10 sampai 10000; isi 0 jika valid=false),
  "catatan_validasi": "tips singkat pemilahan atau nilai daur ulang sampah tersebut dalam Bahasa Indonesia"
}`;

      parts.push(
        { text: promptText },
        { inline_data: { mime_type: newMimeType, data: newBase64 } }
      );
    } else if (prevFile) {
      const prevBuffer = Buffer.from(await prevFile.arrayBuffer());
      const prevBase64 = prevBuffer.toString('base64');
      const prevMimeType = prevFile.type || 'image/jpeg';

      promptText = `Anda adalah sistem AI validasi e-Bank Sampah TrashPay (Mode Wadah Bulking - Komparasi 2 Foto).
Tugas Anda membandingkan DUA FOTO wadah bulking sampah:
- GAMBAR 1 adalah kondisi wadah bulking SEBELUMNYA (catatan terakhir: "${jenisSebelumnya}", akumulasi ${beratSebelumnya} gram).
- GAMBAR 2 adalah kondisi wadah bulking TERBARU yang baru diunggah pengguna.

Lakukan evaluasi ketat:
1. Pastikan GAMBAR 2 memperlihatkan objek sampah terpilah (Organik, Anorganik, atau B3) yang ditempatkan di dalam wadah/kantong/kardus penampungan.
2. Bandingkan GAMBAR 2 dengan GAMBAR 1: apakah terdapat PENAMBAHAN tumpukan/volume sampah baru yang nyata?
3. TOLAK (set "valid": false) jika:
   - GAMBAR 2 adalah foto yang sama/duplikat dengan GAMBAR 1 (hanya beda sudut/pencahayaan tanpa tambahan sampah baru).
   - Volume tumpukan sampah tidak bertambah atau justru berkurang/kosong.
   - GAMBAR 2 bukan sampah (misal selfie, lantai kosong, layar monitor, hewan, dll).

Balas HANYA dengan JSON valid tanpa markdown:
{
  "valid": boolean,
  "alasan_penolakan": "string kosong jika valid, atau jelaskan secara spesifik mengapa foto ditolak dalam Bahasa Indonesia",
  "jenis_sampah": "nama jenis sampah baru yang ditambahkan (contoh: Botol Plastik PET & Kaleng)",
  "kategori_3r": "Organik | Anorganik | B3",
  "estimasi_berat_gram": number (estimasi HANYA berat sampah BARU yang ditambahkan dalam gram, antara 50 sampai 5000; isi 0 jika valid=false),
  "persentase_kepenuhan": number (estimasi tingkat kepenuhan wadah saat ini 1-100),
  "catatan_validasi": "ringkasan singkat hasil perbandingan 2 foto dalam Bahasa Indonesia"
}`;

      parts.push(
        { text: promptText },
        { inline_data: { mime_type: prevMimeType, data: prevBase64 } },
        { inline_data: { mime_type: newMimeType, data: newBase64 } }
      );
    } else {
      promptText = `Anda adalah sistem AI klasifikasi dan validasi awal e-Bank Sampah TrashPay (Mode Wadah Bulking).
Evaluasi foto wadah bulking pertama yang diunggah pengguna:
1. Pastikan foto memperlihatkan sampah terpilah yang layak didaur ulang/diolah di dalam wadah/kantong/kardus penampungan.
2. TOLAK (set "valid": false) jika foto buram parah, wadah kosong melompong, atau objek bukan sampah.

Balas HANYA dengan JSON valid tanpa markdown:
{
  "valid": boolean,
  "alasan_penolakan": "string kosong jika valid, atau alasan penolakan dalam Bahasa Indonesia",
  "jenis_sampah": "nama spesifik jenis sampah (contoh: Kardus Bekas, Botol Plastik PET)",
  "kategori_3r": "Organik | Anorganik | B3",
  "estimasi_berat_gram": number (estimasi berat sampah dalam gram, antara 50 sampai 5000; isi 0 jika valid=false),
  "persentase_kepenuhan": number (estimasi tingkat kepenuhan wadah 1-100),
  "catatan_validasi": "keterangan singkat kondisi awal wadah dalam Bahasa Indonesia"
}`;

      parts.push(
        { text: promptText },
        { inline_data: { mime_type: newMimeType, data: newBase64 } }
      );
    }

    const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
          },
        }),
        signal: AbortSignal.timeout(18000),
      }
    );

    const geminiData = await geminiRes.json();
    if (!geminiRes.ok) {
      const errDetail = geminiData?.error?.message || 'Gagal menghubungi layanan Gemini AI.';
      return NextResponse.json({ error: errDetail }, { status: 502 });
    }

    const rawText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const cleanedJson = rawText.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(cleanedJson);

    if (parsed.valid === false) {
      return NextResponse.json(
        {
          valid: false,
          error:
            parsed.alasan_penolakan ||
            (mode === 'scan_only'
              ? 'Objek pada foto tidak dikenali sebagai sampah yang jelas.'
              : 'Validasi komparasi gagal: tidak terdeteksi penambahan sampah baru di dalam wadah.'),
        },
        { status: 422 }
      );
    }

    const minBerat = mode === 'scan_only' ? 10 : 50;
    return NextResponse.json({
      valid: true,
      mode,
      mode_komparasi: mode === 'bulking' && Boolean(prevFile),
      jenis_sampah: parsed.jenis_sampah || 'Sampah Terpilah',
      kategori_3r: parsed.kategori_3r || 'Anorganik',
      estimasi_berat_gram: Math.max(minBerat, Number(parsed.estimasi_berat_gram || 150)),
      persentase_kepenuhan: Math.min(100, Math.max(1, Number(parsed.persentase_kepenuhan || 20))),
      catatan_validasi: parsed.catatan_validasi || 'Pemindaian sampah berhasil.',
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Terjadi kesalahan saat memindai foto sampah.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}