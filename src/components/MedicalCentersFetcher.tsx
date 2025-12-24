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
  onCenters: (centers: MedicalCenter[]) => void;
}

export default function MedicalCentersFetcher({ lat, lng, onCenters }: MedicalCentersFetcherProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchCenters = useCallback(async (latitude: number, longitude: number) => {
    setLoading(true);
    setError(null);

    try {
      // Overpass API query for hospitals and clinics within 3km
      const query = `
        [out:json][timeout:25];
        (
          node(around:3000,${latitude},${longitude})[amenity=hospital];
          node(around:3000,${latitude},${longitude})[amenity=clinic];
        );
        out;
      `;

      const response = await fetch('https://overpass-api.de/api/interpreter', {
        method: 'POST',
        body: query,
      });

      if (!response.ok) {
        throw new Error('Failed to fetch data from Overpass API');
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
  }, [onCenters]);

  useEffect(() => {
    if (lat !== null && lng !== null) {
      fetchCenters(lat, lng);
    }
  }, [lat, lng, fetchCenters]);

  if (!lat || !lng) return null;

  return (
    <div className="mb-4">
      {loading && <p>Loading medical centers...</p>}
      {error && <p className="text-red-500">Error: {error}</p>}
    </div>
  );
}