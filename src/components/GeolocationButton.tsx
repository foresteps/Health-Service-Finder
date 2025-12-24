'use client';

import { useState } from 'react';

interface GeolocationButtonProps {
  onLocation: (lat: number, lng: number) => void;
}

const LAST_LOCATION_STORAGE_KEY = 'health-finder:last-location';

type StoredLocation = {
  lat: number;
  lng: number;
  timestampMs: number;
};

export default function GeolocationButton({ onLocation }: GeolocationButtonProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [geoErrorCode, setGeoErrorCode] = useState<number | null>(null);
  const [diagnostics, setDiagnostics] = useState<string | null>(null);
  const [lastKnown, setLastKnown] = useState<StoredLocation | null>(null);

  const mapGeolocationError = (err: GeolocationPositionError) => {
    switch (err.code) {
      case err.PERMISSION_DENIED:
        return 'Location permission was denied. Enable location access in your browser settings and try again.';
      case err.POSITION_UNAVAILABLE:
        return 'Position update is unavailable. Make sure OS Location Services are enabled and allowed for your browser, then try again.';
      case err.TIMEOUT:
        return 'Location request timed out. Please try again.';
      default:
        return err.message || 'Failed to get your location. Please try again.';
    }
  };

  const readLastLocation = (): StoredLocation | null => {
    try {
      const raw = window.localStorage.getItem(LAST_LOCATION_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as unknown;
      if (
        parsed &&
        typeof parsed === 'object' &&
        'lat' in parsed &&
        'lng' in parsed &&
        'timestampMs' in parsed &&
        typeof (parsed as StoredLocation).lat === 'number' &&
        typeof (parsed as StoredLocation).lng === 'number' &&
        typeof (parsed as StoredLocation).timestampMs === 'number'
      ) {
        return parsed as StoredLocation;
      }
    } catch {
      // ignore
    }
    return null;
  };

  const persistLastLocation = (lat: number, lng: number) => {
    const payload: StoredLocation = { lat, lng, timestampMs: Date.now() };
    setLastKnown(payload);
    try {
      window.localStorage.setItem(LAST_LOCATION_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  };

  const requestPosition = (options: PositionOptions) =>
    new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, options);
    });

  const watchForPosition = (options: PositionOptions, timeoutMs: number) =>
    new Promise<GeolocationPosition>((resolve, reject) => {
      let lastError: GeolocationPositionError | null = null;
      const watchId = navigator.geolocation.watchPosition(
        (pos) => {
          cleanup();
          resolve(pos);
        },
        (err) => {
          lastError = err;
          if (err.code === err.PERMISSION_DENIED) {
            cleanup();
            reject(err);
          }
          // POSITION_UNAVAILABLE and TIMEOUT can be transient on macOS (e.g. kCLErrorLocationUnknown).
          // Keep watching until we either get a fix or the overall timeout expires.
        },
        options,
      );

      const timeout = window.setTimeout(() => {
        cleanup();
        reject(lastError ?? ({ code: 3, message: 'Watch timed out' } satisfies Partial<GeolocationPositionError>));
      }, timeoutMs);

      const cleanup = () => {
        window.clearTimeout(timeout);
        navigator.geolocation.clearWatch(watchId);
      };
    });

  const applyLocation = (lat: number, lng: number) => {
    persistLastLocation(lat, lng);
    onLocation(lat, lng);
  };

  const useLastKnown = () => {
    const stored = readLastLocation();
    if (!stored) {
      setNotice(null);
      setError('No saved location yet. Try entering your address manually.');
      return;
    }
    setLastKnown(stored);
    setNotice(`Using last known location from ${new Date(stored.timestampMs).toLocaleString()}.`);
    setError(null);
    applyLocation(stored.lat, stored.lng);
  };

  const useIpApproximateLocation = async () => {
    setLoading(true);
    setError(null);
    setNotice(null);
    setGeoErrorCode(null);
    setDiagnostics(null);
    try {
      const res = await fetch('https://ipapi.co/json/');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as unknown;
      const lat = (data as { latitude?: unknown }).latitude;
      const lng = (data as { longitude?: unknown }).longitude;
      if (typeof lat !== 'number' || typeof lng !== 'number') {
        throw new Error('No coordinates returned');
      }
      setNotice('Using approximate location based on your IP address (may be less accurate).');
      applyLocation(lat, lng);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Unknown error';
      setError(`Failed to get approximate location via IP. (${message})`);
    } finally {
      setLoading(false);
    }
  };

  const getLocation = async () => {
    setLoading(true);
    setError(null);
    setNotice(null);
    setGeoErrorCode(null);
    setDiagnostics(null);
    setLastKnown(readLastLocation());

    if (!navigator.geolocation) {
      setError('Geolocation is not supported by this browser.');
      setLoading(false);
      return;
    }

    const isLocalhost =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1' ||
        window.location.hostname === '[::1]');
    if (typeof window !== 'undefined' && !window.isSecureContext && !isLocalhost) {
      setError('Geolocation requires HTTPS. Open the site over https:// and try again.');
      setLoading(false);
      return;
    }

    try {
      const context =
        typeof window === 'undefined'
          ? null
          : `context: ${window.location.protocol}//${window.location.host} secure=${window.isSecureContext}`;
      if (typeof navigator !== 'undefined' && 'permissions' in navigator) {
        try {
          const permissionStatus = await (navigator.permissions as Permissions).query({
            name: 'geolocation' as PermissionName,
          });
          setDiagnostics((prev) => {
            const base = prev ?? context ?? '';
            const prefix = base ? `${base} • ` : '';
            return `${prefix}permission=${permissionStatus.state}`;
          });
        } catch {
          // ignore
        }
      }

      let position: GeolocationPosition;
      try {
        position = await requestPosition({
          enableHighAccuracy: false,
          timeout: 15000,
          maximumAge: 300000, // 5 minutes
        });
      } catch (firstErr) {
        if (firstErr && typeof firstErr === 'object' && 'code' in firstErr) {
          const geoErr = firstErr as GeolocationPositionError;
          setGeoErrorCode(geoErr.code);
          if (context) setDiagnostics(context);
          if (geoErr.code === geoErr.PERMISSION_DENIED) throw geoErr;
        }
        position = await requestPosition({
          enableHighAccuracy: true,
          timeout: 25000,
          maximumAge: 0,
        });
      }

      const { latitude, longitude } = position.coords;
      applyLocation(latitude, longitude);
    } catch (err) {
      if (err && typeof err === 'object' && 'code' in err) {
        const geoErr = err as GeolocationPositionError;
        setGeoErrorCode(geoErr.code);
        if (typeof window !== 'undefined') {
          setDiagnostics(`context: ${window.location.protocol}//${window.location.host} secure=${window.isSecureContext}`);
        }

        if (geoErr.code === geoErr.POSITION_UNAVAILABLE || geoErr.code === geoErr.TIMEOUT) {
          try {
            try {
              const watchedPosition = await watchForPosition({ enableHighAccuracy: false, maximumAge: 0 }, 20_000);
              const { latitude, longitude } = watchedPosition.coords;
              applyLocation(latitude, longitude);
              setNotice('Got a location fix after waiting a bit (may be approximate).');
              setError(null);
              return;
            } catch {
              const watchedPosition = await watchForPosition({ enableHighAccuracy: true, maximumAge: 0 }, 45_000);
              const { latitude, longitude } = watchedPosition.coords;
              applyLocation(latitude, longitude);
              setNotice('Got a location fix after waiting a bit (high accuracy).');
              setError(null);
              return;
            }
          } catch {
            // keep trying fallbacks
          }

          try {
            const cachedPosition = await requestPosition({
              enableHighAccuracy: false,
              timeout: 5000,
              maximumAge: 86_400_000, // 24 hours
            });
            const { latitude, longitude } = cachedPosition.coords;
            applyLocation(latitude, longitude);
            setNotice('Using a recent cached location (may be approximate).');
            setError(null);
            return;
          } catch {
            // fall through to the error message below
          }
        }

        const base = mapGeolocationError(geoErr);
        const extra = geoErr.message ? ` (${geoErr.message})` : '';
        setError(`${base}${extra}`);
      } else {
        setError('Failed to get your location. Please try again.');
      }
    } finally {
      setLoading(false);
    }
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
      {notice && <p className="text-yellow-800 bg-yellow-50 border border-yellow-200 rounded-lg px-4 py-2 mt-2">{notice}</p>}
      {error && <p className="text-red-500 mt-2">{error}</p>}
      {error && (
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={useLastKnown}
            disabled={loading}
            className="px-4 py-2 rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            {lastKnown
              ? `Use last known (${new Date(lastKnown.timestampMs).toLocaleDateString()})`
              : 'Use last known location'}
          </button>
          <button
            type="button"
            onClick={useIpApproximateLocation}
            disabled={loading}
            className="px-4 py-2 rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Use approximate location (IP)
          </button>
        </div>
      )}
      {geoErrorCode === 2 && (
        <details className="mt-2 text-left bg-gray-50 border border-gray-200 rounded-lg px-4 py-3">
          <summary className="cursor-pointer text-sm font-medium text-gray-700">Troubleshooting</summary>
          <div className="mt-2 text-sm text-gray-700 space-y-2">
            <p>Common causes for “Position unavailable” even after allowing permission:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>OS Location Services are off, or not allowed for your browser.</li>
              <li>VPN / proxy / strict firewall blocks location provider.</li>
              <li>Weak signal indoors — try near a window or outdoors, or switch Wi‑Fi/cellular.</li>
              <li>Try toggling Location off/on, then reload the page and retry.</li>
            </ul>
            {diagnostics && <p className="text-xs text-gray-500">{diagnostics}</p>}
          </div>
        </details>
      )}
    </div>
  );
}
