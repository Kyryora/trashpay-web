import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json({ error: 'File gambar tidak ditemukan' }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const base64Data = Buffer.from(bytes).toString('base64');
    const apiKey = process.env.GEMINI_API_KEY;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: 'Kamu adalah AI sistem bank sampah TrashPay. Analisis gambar ini dan balas HANYA dalam format JSON valid tanpa markdown dengan struktur: {"jenis_sampah": "nama sampah spesifik", "kategori_3r": "Organik atau Anorganik atau B3", "estimasi_berat_gram": angka_integer_estimasi_berat_dalam_gram}. Jika gambar terlalu buram atau bukan sampah, balas: {"error": "Foto buram atau objek bukan sampah, silakan ambil ulang foto."}',
                },
                {
                  inline_data: {
                    mime_type: file.type || 'image/jpeg',
                    data: base64Data,
                  },
                },
              ],
            },
          ],
        }),
      }
    );

    const data = await response.json();
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleanJson = rawText.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(cleanJson);

    if (parsed.error) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    return NextResponse.json(parsed);
  } catch {
    return NextResponse.json(
      { error: 'Gagal menganalisis citra sampah. Silakan coba lagi.' },
      { status: 500 }
    );
  }
}