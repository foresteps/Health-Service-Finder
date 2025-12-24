'use client';

import { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import { LatLngExpression } from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { HealthService } from '../lib/healthServices';
import { formatPrimaryType, iconForTags } from '../lib/healthServices';

interface MapProps {
  userLat: number | null;
  userLng: number | null;
  centers: HealthService[];
}

// Fix for default markers in react-leaflet
import L from 'leaflet';
delete (L.Icon.Default.prototype as unknown as { _getIconUrl: unknown })._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

export default function Map({ userLat, userLng, centers }: MapProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const defaultCenter: LatLngExpression = userLat && userLng ? [userLat, userLng] : [51.505, -0.09]; // London as fallback

  if (!mounted) {
    return <div className="h-96 w-full bg-gray-200 animate-pulse rounded-lg"></div>;
  }

  return (
    <div className="h-96 w-full">
      <MapContainer center={defaultCenter} zoom={13} style={{ height: '100%', width: '100%' }}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {userLat && userLng && (
          <Marker position={[userLat, userLng]}>
            <Popup>Search location</Popup>
          </Marker>
        )}
        {centers.map((center) => (
          <Marker key={`${center.osmType}-${center.id}`} position={[center.lat, center.lon]}>
            <Popup>
              <div>
                <h3 className="font-bold">
                  {iconForTags(center.tags)} {center.tags.name || 'Unnamed'}
                </h3>
                <p className="capitalize">Type: {formatPrimaryType(center.tags)}</p>
                {center.tags['addr:street'] && (
                  <p>Address: {center.tags['addr:street']} {center.tags['addr:housenumber']}</p>
                )}
                {center.tags.phone && <p>Phone: {center.tags.phone}</p>}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
