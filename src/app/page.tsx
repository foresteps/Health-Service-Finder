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
  const [manualLat, setManualLat] = useState<number | null>(null);
  const [manualLng, setManualLng] = useState<number | null>(null);
  const [address, setAddress] = useState('');
  const [geocoding, setGeocoding] = useState(false);
  const [geocodeError, setGeocodeError] = useState<string | null>(null);
  const [centers, setCenters] = useState<MedicalCenter[]>([]);

  const handleLocation = (lat: number, lng: number) => {
    setUserLat(lat);
    setUserLng(lng);
    // Clear manual location when using geolocation
    setManualLat(null);
    setManualLng(null);
  };

  const handleGeocode = async () => {
    if (!address.trim()) return;
    setGeocoding(true);
    setGeocodeError(null);
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(address)}&format=json&limit=1`
      );
      const data = await response.json();
      if (data.length > 0) {
        const { lat, lon } = data[0];
        setManualLat(parseFloat(lat));
        setManualLng(parseFloat(lon));
        // Clear user location when using manual
        setUserLat(null);
        setUserLng(null);
      } else {
        setGeocodeError('Address not found. Please try a different address.');
      }
    } catch {
      setGeocodeError('Failed to geocode address. Please try again.');
    } finally {
      setGeocoding(false);
    }
  };

  const handleCenters = (fetchedCenters: MedicalCenter[]) => {
    setCenters(fetchedCenters);
  };

  const effectiveLat = userLat || manualLat;
  const effectiveLng = userLng || manualLng;

  return (
    <main className="min-h-screen p-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold mb-8 text-center">Medical Centers Finder</h1>
        <p className="text-center mb-8">
          Find hospitals and medical centers within 3km of your location.
        </p>

        <div className="mb-8">
          <GeolocationButton onLocation={handleLocation} />

          <div className="text-center mb-4">
            <p className="mb-2">Or enter your address manually:</p>
            <div className="flex justify-center gap-2">
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Enter your address"
                className="px-4 py-2 border rounded flex-1 max-w-md"
                onKeyPress={(e) => e.key === 'Enter' && handleGeocode()}
              />
              <button
                onClick={handleGeocode}
                disabled={geocoding || !address.trim()}
                className="px-4 py-2 bg-green-500 text-white rounded hover:bg-green-600 disabled:bg-gray-400"
              >
                {geocoding ? 'Searching...' : 'Search'}
              </button>
            </div>
            {geocodeError && <p className="text-red-500 mt-2">{geocodeError}</p>}
          </div>
        </div>

        <MedicalCentersFetcher lat={effectiveLat} lng={effectiveLng} onCenters={handleCenters} />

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

        {(effectiveLat && effectiveLng) && <Map userLat={effectiveLat} userLng={effectiveLng} centers={centers} />}
      </div>
    </main>
  );
}
