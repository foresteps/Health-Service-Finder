'use client';

import { useState } from 'react';

interface GeolocationButtonProps {
  onLocation: (lat: number, lng: number) => void;
}

export default function GeolocationButton({ onLocation }: GeolocationButtonProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const getLocation = () => {
    setLoading(true);
    setError(null);

    if (!navigator.geolocation) {
      setError('Geolocation is not supported by this browser.');
      setLoading(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        onLocation(latitude, longitude);
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 300000, // 5 minutes
      }
    );
  };

  return (
    <div className="mb-4 text-center">
      <button
        onClick={getLocation}
        disabled={loading}
        className="w-full px-6 py-3 bg-[#00ACB1] text-white rounded-lg hover:bg-[#008A8E] disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors font-medium text-lg"
      >
        {loading ? '📍 Getting Your Location...' : '📍 Use My Location'}
      </button>
      {error && <p className="text-red-500 mt-2">{error}</p>}
    </div>
  );
}