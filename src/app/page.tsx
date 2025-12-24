'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import GeolocationButton from '../components/GeolocationButton';
import MedicalCentersFetcher from '../components/MedicalCentersFetcher';

const Map = dynamic(() => import('../components/Map'), { ssr: false });

interface MedicalCenter {
  id: number;
  lat: number;
  lon: number;
  tags: {
    name?: string;
    amenity: string;
    [key: string]: string | undefined;
  };
}

export default function Home() {
  const [userLat, setUserLat] = useState<number | null>(null);
  const [userLng, setUserLng] = useState<number | null>(null);
  const [centers, setCenters] = useState<MedicalCenter[]>([]);

  const handleLocation = (lat: number, lng: number) => {
    setUserLat(lat);
    setUserLng(lng);
  };

  const handleCenters = (fetchedCenters: MedicalCenter[]) => {
    setCenters(fetchedCenters);
  };

  return (
    <main className="min-h-screen p-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold mb-8 text-center">Medical Centers Finder</h1>
        <p className="text-center mb-8">
          Find hospitals and medical centers within 3km of your location.
        </p>

        <GeolocationButton onLocation={handleLocation} />

        <MedicalCentersFetcher lat={userLat} lng={userLng} onCenters={handleCenters} />

        {centers.length > 0 && (
          <div className="mb-8">
            <h2 className="text-2xl font-semibold mb-4">Found {centers.length} medical centers</h2>
            <ul className="mb-4 space-y-2">
              {centers.map((center) => (
                <li key={center.id} className="border p-4 rounded">
                  <h3 className="font-bold">{center.tags.name || 'Unnamed'}</h3>
                  <p>Type: {center.tags.amenity}</p>
                  {center.tags['addr:street'] && (
                    <p>Address: {center.tags['addr:street']} {center.tags['addr:housenumber']}</p>
                  )}
                  {center.tags.phone && <p>Phone: {center.tags.phone}</p>}
                </li>
              ))}
            </ul>
          </div>
        )}

        {(userLat && userLng) && <Map userLat={userLat} userLng={userLng} centers={centers} />}
      </div>
    </main>
  );
}
