'use client';

import { useState, useEffect, useCallback } from 'react';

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

interface MedicalCentersFetcherProps {
  lat: number | null;
  lng: number | null;
  radius: number;
  onCenters: (centers: MedicalCenter[]) => void;
}

export default function MedicalCentersFetcher({ lat, lng, radius, onCenters }: MedicalCentersFetcherProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchCenters = useCallback(async (latitude: number, longitude: number) => {
    setLoading(true);
    setError(null);

    try {
      // Convert radius from km to meters
      const radiusMeters = radius * 1000;
      // Limit results to prevent timeouts, especially for large radii
      const maxResults = Math.min(100, Math.max(20, radius * 2)); // Scale limit with radius, max 100
      // Overpass API query for hospitals and clinics within specified radius
      const query = `
        [out:json][timeout:60];
        (
          node(around:${radiusMeters},${latitude},${longitude})[amenity=hospital];
          node(around:${radiusMeters},${latitude},${longitude})[amenity=clinic];
        );
        out ${maxResults};
      `;

      const response = await fetch('https://overpass-api.de/api/interpreter', {
        method: 'POST',
        body: query,
      });

      if (!response.ok) {
        if (response.status === 504) {
          throw new Error('Search timed out. Try a smaller radius or different location.');
        } else if (response.status === 429) {
          throw new Error('Too many requests. Please wait a moment and try again.');
        } else {
          throw new Error(`API error: ${response.status} ${response.statusText}`);
        }
      }

      const data = await response.json();
      const centers: MedicalCenter[] = data.elements.map((element: { id: number; lat: number; lon: number; tags: Record<string, string> }) => ({
        id: element.id,
        lat: element.lat,
        lon: element.lon,
        tags: element.tags,
      }));

      onCenters(centers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  }, [onCenters, radius]);

  useEffect(() => {
    if (lat !== null && lng !== null) {
      fetchCenters(lat, lng);
    }
  }, [lat, lng, radius, fetchCenters]);

  if (!lat || !lng) return null;

  return (
    <div className="mb-4 text-center">
      {loading && (
        <div className="inline-flex items-center px-4 py-2 bg-[#00ACB1] text-white rounded-lg">
          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
          Loading medical centers...
        </div>
      )}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
          <div className="flex items-center">
            <span className="text-red-500 mr-2">⚠️</span>
            <span>{error}</span>
          </div>
        </div>
      )}
    </div>
  );
}