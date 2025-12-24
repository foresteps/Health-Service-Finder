'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { HealthService, ServiceCategoryId } from '../lib/healthServices';
import { buildOverpassQuery } from '../lib/healthServices';

interface MedicalCentersFetcherProps {
  lat: number | null;
  lng: number | null;
  radius: number;
  categoryIds: ServiceCategoryId[];
  onCenters: (centers: HealthService[]) => void;
  onSearchComplete?: (resultCount: number) => void;
}

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.nchc.org.tw/api/interpreter',
] as const;

type OverpassElement = {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

export default function MedicalCentersFetcher({ lat, lng, radius, categoryIds, onCenters, onSearchComplete }: MedicalCentersFetcherProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [updatedMessage, setUpdatedMessage] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const updatedToastTimerRef = useRef<number | null>(null);

  const clearUpdatedToastTimer = () => {
    if (updatedToastTimerRef.current === null) return;
    window.clearTimeout(updatedToastTimerRef.current);
    updatedToastTimerRef.current = null;
  };

  const showUpdatedToast = (message: string) => {
    setUpdatedMessage(message);
    clearUpdatedToastTimer();
    updatedToastTimerRef.current = window.setTimeout(() => {
      setUpdatedMessage(null);
      updatedToastTimerRef.current = null;
    }, 5000);
  };

  const query = useMemo(() => {
    if (lat === null || lng === null) return null;
    const radiusMeters = radius * 1000;
    const maxResults = Math.min(150, Math.max(30, radius * 3));
    return buildOverpassQuery({
      latitude: lat,
      longitude: lng,
      radiusMeters,
      categoryIds,
      timeoutSeconds: 120,
      maxResults,
    });
  }, [categoryIds, lat, lng, radius]);

  useEffect(() => {
    if (!query) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (categoryIds.length === 0) {
      clearUpdatedToastTimer();
      setUpdatedMessage(null);
      setLoading(false);
      setError(null);
      setNotice(null);
      onCenters([]);
      return () => controller.abort();
    }

    const fetchCenters = async () => {
      setLoading(true);
      setError(null);
      setNotice(null);
      clearUpdatedToastTimer();
      setUpdatedMessage(null);

      const sleep = (ms: number, signal: AbortSignal) =>
        new Promise<void>((resolve, reject) => {
          if (signal.aborted) {
            reject(new DOMException('Aborted', 'AbortError'));
            return;
          }
          const timeout = setTimeout(() => {
            signal.removeEventListener('abort', onAbort);
            resolve();
          }, ms);
          const onAbort = () => {
            clearTimeout(timeout);
            reject(new DOMException('Aborted', 'AbortError'));
          };
          signal.addEventListener('abort', onAbort, { once: true });
        });

      const fetchWithTimeout = async (url: string, body: string, signal: AbortSignal, timeoutMs: number) => {
        const requestController = new AbortController();
        const abort = () => requestController.abort();
        signal.addEventListener('abort', abort, { once: true });
        const timer = setTimeout(() => requestController.abort(), timeoutMs);
        try {
          return await fetch(url, { method: 'POST', body, signal: requestController.signal });
        } finally {
          clearTimeout(timer);
          signal.removeEventListener('abort', abort);
        }
      };

      try {
        const buildQuery = (radiusKm: number, groupedByKey: boolean) =>
          buildOverpassQuery({
            latitude: lat!,
            longitude: lng!,
            radiusMeters: radiusKm * 1000,
            categoryIds,
            timeoutSeconds: 120,
            maxResults: Math.min(150, Math.max(30, radiusKm * 3)),
            groupedByKey,
          });

        const tryRequest = async (queryBody: string) => {
          let lastRateLimit: number | null = null;
          for (const endpoint of OVERPASS_ENDPOINTS) {
            let response: Response;
            try {
              response = await fetchWithTimeout(endpoint, queryBody, controller.signal, 90_000);
            } catch (err) {
              if (err instanceof DOMException && err.name === 'AbortError') throw err;
              continue;
            }
            if (response.ok) return response;

            if (response.status === 429) {
              const retryAfterHeader = response.headers.get('retry-after');
              const retryAfterSeconds = retryAfterHeader ? Number.parseInt(retryAfterHeader, 10) : NaN;
              lastRateLimit = Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : 2;
              continue;
            }

            if (response.status === 504) continue;
            return response;
          }

          if (lastRateLimit !== null) {
            await sleep(lastRateLimit * 1000, controller.signal);
            const endpoint = OVERPASS_ENDPOINTS[0];
            return await fetchWithTimeout(endpoint, queryBody, controller.signal, 90_000);
          }

          return null;
        };

        let response = await tryRequest(query);
        let usedFallbackRadius = false;
        let usedLegacyQuery = false;

        if (response?.status === 400) {
          response = await tryRequest(buildQuery(radius, false));
          usedLegacyQuery = true;
          if (response?.ok) setNotice('Using compatibility mode to avoid Overpass query errors.');
        }

        if (!response || (response.status === 504 && radius > 1)) {
          const fallbackRadiusKm = Math.max(1, Math.floor(radius * 0.5));
          response = await tryRequest(buildQuery(fallbackRadiusKm, true));
          usedFallbackRadius = true;
          if (response?.status === 400) {
            response = await tryRequest(buildQuery(fallbackRadiusKm, false));
            usedLegacyQuery = true;
          }
          if (response?.ok) {
            setNotice(`Overpass is busy — showing results within ${fallbackRadiusKm} km to avoid timeouts.`);
          }
        }

        if (!response) throw new Error('Search timed out. Try a smaller radius or different location.');
        if (!response.ok) {
          if (response.status === 504) throw new Error('Search timed out. Try a smaller radius or different location.');
          if (response.status === 429) throw new Error('Too many requests. Please wait a moment and try again.');
          if (response.status === 400) {
            let details = '';
            try {
              const text = await response.text();
              const normalized = text.replace(/\s+/g, ' ').trim();
              details = normalized ? `: ${normalized.slice(0, 220)}` : '';
            } catch {
              // ignore
            }
            throw new Error(`API error: 400 Bad Request${details}`);
          }
          throw new Error(`API error: ${response.status} ${response.statusText}`);
        }

        const data: { elements: OverpassElement[] } = await response.json();
        const services: HealthService[] = data.elements
          .map((element) => {
            const latValue = element.type === 'node' ? element.lat : element.center?.lat;
            const lonValue = element.type === 'node' ? element.lon : element.center?.lon;
            if (latValue === undefined || lonValue === undefined) return null;
            return {
              osmType: element.type,
              id: element.id,
              lat: latValue,
              lon: lonValue,
              tags: element.tags ?? {},
            } satisfies HealthService;
          })
          .filter((s): s is HealthService => s !== null);

        onCenters(services);
        onSearchComplete?.(services.length);
        showUpdatedToast(
          services.length === 0
            ? 'No health services found for this search.'
            : `Updated: showing ${services.length} result${services.length === 1 ? '' : 's'}.`
        );
        if (!usedFallbackRadius && !usedLegacyQuery) setNotice(null);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          if (controller.signal.aborted) return;
          setError('Search timed out. Try a smaller radius or different location.');
          return;
        }
        setError(err instanceof Error ? err.message : 'An error occurred');
      } finally {
        setLoading(false);
      }
    };

    void fetchCenters();
    return () => controller.abort();
  }, [categoryIds, lat, lng, onCenters, query, radius]);

  useEffect(() => {
    return () => clearUpdatedToastTimer();
  }, []);

  if (lat === null || lng === null) return null;

  if (!loading && !error && !notice && !updatedMessage) return null;

  return (
    <div className="fixed bottom-4 left-0 right-0 z-[9998] px-4">
      <div className="mx-auto max-w-4xl flex flex-col items-center gap-2">
        {loading && (
          <div
            className="inline-flex items-center px-4 py-2 bg-[#00ACB1] text-white rounded-lg shadow-lg"
            aria-live="polite"
          >
            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
            Searching health services…
          </div>
        )}

        {error && !loading && (
          <div
            className="w-full max-w-xl bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg shadow-lg"
            role="alert"
            aria-live="assertive"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start">
                <span className="text-red-500 mr-2">⚠️</span>
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => setError(null)}
                className="text-red-700/70 hover:text-red-700"
                aria-label="Dismiss error"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {notice && !error && !loading && (
          <div className="w-full max-w-xl bg-yellow-50 border border-yellow-200 text-yellow-800 px-4 py-3 rounded-lg shadow-lg">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start">
                <span className="mr-2">ℹ️</span>
                <span>{notice}</span>
              </div>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="text-yellow-800/70 hover:text-yellow-800"
                aria-label="Dismiss notice"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {updatedMessage && !error && !loading && (
          <div
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg shadow-lg"
            aria-live="polite"
          >
            <span>✅</span>
            <span>{updatedMessage}</span>
            <button
              type="button"
              onClick={() => {
                clearUpdatedToastTimer();
                setUpdatedMessage(null);
              }}
              className="ml-1 text-emerald-800/70 hover:text-emerald-800"
              aria-label="Dismiss update"
            >
              ✕
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
