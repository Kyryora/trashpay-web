'use client';

import { useEffect, useRef } from 'react';
import 'leaflet/dist/leaflet.css';

const MITRA_BANK_SAMPAH = [
  { nama: 'Bank Sampah Induk Cibiru', lat: -6.9355, lng: 107.7215, alamat: 'Jl. Raya Cibiru, Bandung' },
  { nama: 'Bank Sampah Hijau Jatinangor', lat: -6.9312, lng: 107.7718, alamat: 'Jl. Raya Jatinangor, Sumedang' },
  { nama: 'Bank Sampah Bersih Ujungberung', lat: -6.9145, lng: 107.7021, alamat: 'Jl. AH Nasution, Bandung' },
];

export default function PetaBankSampah() {
  const mapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let mapInstance: any;

    const initMap = async () => {
      if (!mapRef.current) return;
      const L = (await import('leaflet')).default;

      if ((mapRef.current as any)._leaflet_id) return;

      mapInstance = L.map(mapRef.current).setView([-6.933, 107.745], 13);

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
      }).addTo(mapInstance);

      const pinIcon = L.divIcon({
        className: 'custom-pin',
        html: '<div style="background:#059669;width:18px;height:18px;border-radius:50%;border:3px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.4)"></div>',
        iconSize: [18, 18],
      });

      MITRA_BANK_SAMPAH.forEach((mitra) => {
        L.marker([mitra.lat, mitra.lng], { icon: pinIcon })
          .addTo(mapInstance)
          .bindPopup(`<strong>${mitra.nama}</strong><br/>${mitra.alamat}`);
      });
    };

    initMap();

    return () => {
      if (mapInstance) mapInstance.remove();
    };
  }, []);

  return (
    <div className="relative z-0 isolate w-full h-64 rounded-lg overflow-hidden border border-gray-300">
      <div ref={mapRef} className="w-full h-full" />
    </div>
  );
}