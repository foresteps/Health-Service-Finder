'use client';

import { useState, useCallback } from 'react';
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
  const [radius, setRadius] = useState(3);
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

  const handleCenters = useCallback((fetchedCenters: MedicalCenter[]) => {
    setCenters(fetchedCenters);
  }, []);

  const effectiveLat = userLat || manualLat;
  const effectiveLng = userLng || manualLng;

  return (
    <main className="min-h-screen bg-gray-50">
      {/* Hero Section */}
      <div className="bg-[#00ACB1] text-white py-16">
        <div className="max-w-4xl mx-auto px-8 text-center">
          <h1 className="text-4xl font-bold mb-4">🏥 Medical Centers Finder</h1>
          <p className="text-xl opacity-90">
            Find hospitals and medical centers within your chosen radius
          </p>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-8 py-8">
        {/* Search Section */}
        <div className="bg-white rounded-lg shadow-md p-6 mb-8">
          <h2 className="text-2xl font-semibold mb-6 text-center text-gray-800">Choose Your Location</h2>

          <div className="space-y-4">
            <GeolocationButton onLocation={handleLocation} />

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-gray-300"></div>
              </div>
              <div className="relative flex justify-center text-sm">
                <span className="px-2 bg-white text-gray-500">OR</span>
              </div>
            </div>

            <div>
              <label htmlFor="address" className="block text-sm font-medium text-gray-700 mb-2">
                Enter your address manually:
              </label>
              <div className="flex gap-2">
                <input
                  id="address"
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g., 123 Main St, City, Country"
                  className="flex-1 px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#00ACB1] focus:border-transparent"
                  onKeyPress={(e) => e.key === 'Enter' && handleGeocode()}
                />
                <button
                  onClick={handleGeocode}
                  disabled={geocoding || !address.trim()}
                  className="px-6 py-3 bg-[#00ACB1] text-white rounded-lg hover:bg-[#008A8E] disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors font-medium"
                >
                  {geocoding ? '🔍 Searching...' : '🔍 Search'}
                </button>
              </div>
              {geocodeError && (
                <p className="text-red-500 text-sm mt-2 flex items-center">
                  <span className="mr-1">⚠️</span> {geocodeError}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="radius" className="block text-sm font-medium text-gray-700 mb-2">
                Search radius (km):
              </label>
              <input
                id="radius"
                type="number"
                min="1"
                max="50"
                value={radius}
                onChange={(e) => setRadius(Number(e.target.value))}
                className="px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#00ACB1] focus:border-transparent w-32"
              />
              <p className="text-sm text-gray-500 mt-1">Choose between 1-50 km. Larger radii may take longer to search.</p>
            </div>
          </div>
        </div>

        <MedicalCentersFetcher lat={effectiveLat} lng={effectiveLng} radius={radius} onCenters={handleCenters} />

        {/* Results Section */}
        {centers.length > 0 && (
          <div className="mb-8">
            <h2 className="text-2xl font-semibold mb-6 text-gray-800 flex items-center">
              <span className="mr-2">📋</span> Found {centers.length} Medical Center{centers.length !== 1 ? 's' : ''} within {radius}km
              {centers.length >= Math.min(100, Math.max(20, radius * 2)) && (
                <span className="ml-2 text-sm text-orange-600">(showing first {centers.length})</span>
              )}
            </h2>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 mb-8">
              {centers.map((center) => (
                <div key={center.id} className="bg-white rounded-lg shadow-md p-4 hover:shadow-lg transition-shadow">
                  <div className="flex items-start">
                    <div className="text-2xl mr-3">
                      {center.tags.amenity === 'hospital' ? '🏥' : '🏥'}
                    </div>
                    <div className="flex-1">
                      <h3 className="font-bold text-gray-900 mb-1">
                        {center.tags.name || 'Unnamed Medical Center'}
                      </h3>
                      <p className="text-sm text-[#00ACB1] font-medium mb-2 capitalize">
                        {center.tags.amenity}
                      </p>
                      {center.tags['addr:street'] && (
                        <p className="text-sm text-gray-600 mb-1">
                          📍 {center.tags['addr:street']} {center.tags['addr:housenumber']}
                        </p>
                      )}
                      {center.tags.phone && (
                        <p className="text-sm text-gray-600">
                          📞 {center.tags.phone}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Map Section */}
        {(effectiveLat && effectiveLng) && (
          <div className="bg-white rounded-lg shadow-md p-6">
            <h2 className="text-2xl font-semibold mb-4 text-gray-800 flex items-center">
              <span className="mr-2">🗺️</span> Location Map
            </h2>
            <Map userLat={effectiveLat} userLng={effectiveLng} centers={centers} />
          </div>
        )}
      </div>
    </main>
  );
}
