import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="min-h-screen bg-emerald-50 flex flex-col items-center justify-center p-6 text-center">
      <div className="max-w-xl bg-white p-8 rounded-2xl shadow-md border border-emerald-100">
        <span className="px-3 py-1 text-xs font-semibold bg-emerald-100 text-emerald-800 rounded-full">
          Digital Waste Bank Ecosystem
        </span>
        <h1 className="text-4xl font-bold text-gray-900 mt-4">TrashPay</h1>
        <p className="text-gray-600 mt-3">
          Pilah sampah berbasis AI, kumpulkan target <i>bulking</i>, dan tukarkan menjadi saldo e-wallet maupun voucher digital.
        </p>
        <div className="flex gap-4 justify-center mt-6">
          <Link
            href="/login"
            className="px-6 py-2.5 bg-emerald-600 text-white font-medium rounded-lg hover:bg-emerald-700"
          >
            Masuk (Login)
          </Link>
          <Link
            href="/register"
            className="px-6 py-2.5 bg-white text-emerald-700 font-medium rounded-lg border border-emerald-600 hover:bg-emerald-50"
          >
            Daftar Akun
          </Link>
        </div>
      </div>
    </main>
  );
}