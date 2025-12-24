'use client';

import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import dynamic from 'next/dynamic';
import GeolocationButton from '../components/GeolocationButton';
import MedicalCentersFetcher from '../components/MedicalCentersFetcher';
import type { HealthService, ServiceCategoryId } from '../lib/healthServices';
import { SERVICE_CATEGORIES, formatPrimaryType, haversineDistanceKm, iconForTags } from '../lib/healthServices';

const Map = dynamic(() => import('../components/Map'), { ssr: false });

type CountryPreset = 'US' | 'NG';

const COUNTRY_PRESET_LABEL: Record<CountryPreset, string> = {
  US: 'United States',
  NG: 'Nigeria',
};

const DEFAULT_CATEGORY_IDS: ServiceCategoryId[] = [
  'hospital',
  'clinic',
  'pharmacy',
  'chemist',
  'laboratory',
  'doctors',
  'dentist',
];

const COUNTRY_CATEGORY_PRESETS: Record<CountryPreset, ServiceCategoryId[]> = {
  US: [
    'hospital',
    'clinic',
    'pharmacy',
    'laboratory',
    'care_home',
    'doctors',
    'nurse',
    'dentist',
    'optometrist',
    'optician',
    'physiotherapist',
    'midwife',
  ],
  NG: [
    'hospital',
    'clinic',
    'pharmacy',
    'chemist',
    'laboratory',
    'doctors',
    'nurse',
    'dentist',
    'optometrist',
    'physiotherapist',
    'midwife',
  ],
};

const STORAGE_KEYS = {
  countryPreset: 'health-finder:country-preset',
  categoryIds: 'health-finder:category-ids',
  autoScrollResults: 'health-finder:auto-scroll-results',
} as const;

export default function Home() {
  const [userLat, setUserLat] = useState<number | null>(null);
  const [userLng, setUserLng] = useState<number | null>(null);
  const [manualLat, setManualLat] = useState<number | null>(null);
  const [manualLng, setManualLng] = useState<number | null>(null);
  const [address, setAddress] = useState('');
  const [radius, setRadius] = useState(3);
  const [geocoding, setGeocoding] = useState(false);
  const [geocodeError, setGeocodeError] = useState<string | null>(null);
  const [countryPreset, setCountryPreset] = useState<CountryPreset>('NG');
  const [categoryIds, setCategoryIds] = useState<ServiceCategoryId[]>(DEFAULT_CATEGORY_IDS);
  const [centers, setCenters] = useState<HealthService[]>([]);
  const [selectedCenter, setSelectedCenter] = useState<HealthService | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [autoScrollResults, setAutoScrollResults] = useState(true);
  const resultsAnchorRef = useRef<HTMLDivElement | null>(null);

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

  const handleCenters = useCallback((fetchedCenters: HealthService[]) => {
    setCenters(fetchedCenters);
  }, []);

  const openModal = (center: HealthService) => {
    setSelectedCenter(center);
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setSelectedCenter(null);
  };

  const effectiveLat = userLat ?? manualLat;
  const effectiveLng = userLng ?? manualLng;

  useEffect(() => {
    try {
      const savedCountry = window.localStorage.getItem(STORAGE_KEYS.countryPreset);
      const savedCategories = window.localStorage.getItem(STORAGE_KEYS.categoryIds);
      const savedAutoScrollResults = window.localStorage.getItem(STORAGE_KEYS.autoScrollResults);

      if (savedCountry === 'US' || savedCountry === 'NG') {
        setCountryPreset(savedCountry);
      }

      if (savedCategories) {
        const parsed = JSON.parse(savedCategories) as unknown;
        if (Array.isArray(parsed) && parsed.every((x) => typeof x === 'string')) {
          const validIds = new Set(SERVICE_CATEGORIES.map((c) => c.id));
          const filtered = (parsed as string[]).filter((id): id is ServiceCategoryId => validIds.has(id as ServiceCategoryId));
          if (filtered.length > 0) setCategoryIds(filtered);
        }
      } else if (savedCountry === 'US' || savedCountry === 'NG') {
        setCategoryIds(COUNTRY_CATEGORY_PRESETS[savedCountry]);
      }

      if (savedAutoScrollResults === 'true' || savedAutoScrollResults === 'false') {
        setAutoScrollResults(savedAutoScrollResults === 'true');
      }
    } catch {
      // ignore invalid localStorage state
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEYS.countryPreset, countryPreset);
      window.localStorage.setItem(STORAGE_KEYS.categoryIds, JSON.stringify(categoryIds));
      window.localStorage.setItem(STORAGE_KEYS.autoScrollResults, String(autoScrollResults));
    } catch {
      // ignore storage errors
    }
  }, [autoScrollResults, categoryIds, countryPreset, hydrated]);

  useEffect(() => {
    if (!showModal) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [showModal]);

  const centersWithDistance = useMemo(() => {
    if (effectiveLat === null || effectiveLng === null) return centers.map((c) => ({ center: c, distanceKm: null as number | null }));
    return centers
      .map((c) => ({
        center: c,
        distanceKm: haversineDistanceKm({ lat: effectiveLat, lon: effectiveLng }, { lat: c.lat, lon: c.lon }),
      }))
      .sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
  }, [centers, effectiveLat, effectiveLng]);

  const toggleCategory = (id: ServiceCategoryId) => {
    setCategoryIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectAllCategories = () => setCategoryIds(SERVICE_CATEGORIES.map((c) => c.id));
  const clearAllCategories = () => setCategoryIds([]);

  const applyCountryPreset = (preset: CountryPreset) => {
    setCountryPreset(preset);
    setCategoryIds(COUNTRY_CATEGORY_PRESETS[preset]);
  };

  const handleSearchComplete = useCallback(() => {
    if (!autoScrollResults) return;
    if (showModal) return;

    const anchor = resultsAnchorRef.current;
    if (!anchor) return;

    const rect = anchor.getBoundingClientRect();
    const alreadyNear = rect.top >= 0 && rect.top <= Math.max(180, window.innerHeight * 0.25);
    if (alreadyNear) return;

    anchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [autoScrollResults, showModal]);

  return (
    <main className="min-h-screen bg-gray-50">
      {/* Hero Section */}
      <div className="bg-[#00ACB1] text-white py-12 sm:py-16">
        <div className="max-w-4xl mx-auto px-4 sm:px-8 text-center">
          <h1 className="text-3xl sm:text-4xl font-bold mb-4">🏥 Health Services Finder</h1>
          <p className="text-lg sm:text-xl opacity-90">
            Find hospitals, clinics, pharmacies, and more within your chosen radius
          </p>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-8 py-6 sm:py-8">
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
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="address"
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g., 123 Main St, City, Country"
                  className="flex-1 px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#00ACB1] focus:border-transparent"
                  onKeyPress={(e) => e.key === 'Enter' && handleGeocode()}
                  suppressHydrationWarning
                />
                <button
                  onClick={handleGeocode}
                  disabled={geocoding || !address.trim()}
                  className="px-6 py-3 bg-[#00ACB1] text-white rounded-lg hover:bg-[#008A8E] disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors font-medium whitespace-nowrap"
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
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <input
                  id="radius"
                  type="number"
                  min="1"
                  max="50"
                  value={radius}
                  onChange={(e) => setRadius(Number(e.target.value))}
                  className="px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#00ACB1] focus:border-transparent w-32"
                  suppressHydrationWarning
                />

                <label className="inline-flex items-center gap-2 text-sm text-gray-700 select-none">
                  <input
                    type="checkbox"
                    checked={autoScrollResults}
                    onChange={(e) => setAutoScrollResults(e.target.checked)}
                    className="h-4 w-4 accent-[#00ACB1]"
                  />
                  Auto-scroll to results after search
                </label>
              </div>
              <p className="text-sm text-gray-500 mt-1">Choose between 1-50 km. Larger radii may take longer to search.</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Country preset:
              </label>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(COUNTRY_PRESET_LABEL) as CountryPreset[]).map((preset) => {
                  const active = preset === countryPreset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => applyCountryPreset(preset)}
                      className={`px-4 py-2 rounded-lg border text-sm font-medium transition-colors ${
                        active ? 'bg-[#00ACB1] text-white border-[#00ACB1]' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                      }`}
                    >
                      {COUNTRY_PRESET_LABEL[preset]}
                    </button>
                  );
                })}
              </div>
              <p className="text-sm text-gray-500 mt-1">
                This adjusts the recommended service types for local mapping patterns.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <label className="block text-sm font-medium text-gray-700">
                  Services to include:
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={selectAllCategories}
                    className="text-sm text-[#00ACB1] hover:underline"
                  >
                    Select all
                  </button>
                  <span className="text-gray-300">|</span>
                  <button
                    type="button"
                    onClick={clearAllCategories}
                    className="text-sm text-[#00ACB1] hover:underline"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {SERVICE_CATEGORIES.map((category) => {
                  const checked = categoryIds.includes(category.id);
                  return (
                    <label
                      key={category.id}
                      className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer transition-colors ${
                        checked ? 'border-[#00ACB1] bg-[#E6F7F8]' : 'border-gray-200 bg-white hover:bg-gray-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCategory(category.id)}
                        className="accent-[#00ACB1]"
                      />
                      <span className="text-sm">
                        <span className="mr-1">{category.icon}</span>
                        {category.label}
                      </span>
                    </label>
                  );
                })}
              </div>

              {categoryIds.length === 0 && (
                <p className="text-sm text-orange-700 mt-2">
                  Select at least one service type to search.
                </p>
              )}
            </div>
          </div>
        </div>

        <MedicalCentersFetcher
          lat={effectiveLat}
          lng={effectiveLng}
          radius={radius}
          categoryIds={categoryIds}
          onCenters={handleCenters}
          onSearchComplete={handleSearchComplete}
        />

        <div ref={resultsAnchorRef} className="scroll-mt-6" />

        {/* Results Section */}
        {centersWithDistance.length > 0 && (
          <div className="mb-8">
            <h2 className="text-2xl font-semibold mb-6 text-gray-800 flex items-center">
              <span className="mr-2">📋</span> Found {centersWithDistance.length} Result{centersWithDistance.length !== 1 ? 's' : ''} within {radius}km
              {centersWithDistance.length >= Math.min(150, Math.max(30, radius * 3)) && (
                <span className="ml-2 text-sm text-orange-600">(showing first {centersWithDistance.length})</span>
              )}
            </h2>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 mb-8">
              {centersWithDistance.map(({ center, distanceKm }) => (
                <div
                  key={`${center.osmType}-${center.id}`}
                  className="bg-white rounded-lg shadow-md p-4 hover:shadow-lg transition-shadow cursor-pointer"
                  onClick={() => openModal(center)}
                >
                  <div className="flex items-start">
                    <div className="text-2xl mr-3">
                      {iconForTags(center.tags)}
                    </div>
                    <div className="flex-1">
                      <h3 className="font-bold text-gray-900 mb-1">
                        {center.tags.name || 'Unnamed'}
                      </h3>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <p className="text-sm text-[#00ACB1] font-medium capitalize">
                          {formatPrimaryType(center.tags)}
                        </p>
                        {distanceKm !== null && (
                          <p className="text-sm text-gray-500">
                            {distanceKm.toFixed(distanceKm < 10 ? 1 : 0)} km
                          </p>
                        )}
                      </div>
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

        {/* Modal */}
        {showModal && selectedCenter && (
          <div className="fixed inset-0 backdrop-blur-sm flex items-center justify-center z-9999 p-4">
            <div className="bg-white w-full max-w-2xl rounded-2xl p-4 sm:p-6 max-h-[80vh] overflow-y-auto shadow-2xl animate-slide-up">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-2xl font-bold text-gray-900 flex items-center">
                  <span className="text-3xl mr-3">
                    {iconForTags(selectedCenter.tags)}
                  </span>
                  {selectedCenter.tags.name || 'Unnamed'}
                </h3>
                <button
                  onClick={closeModal}
                  className="text-gray-400 hover:text-gray-600 text-2xl"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <h4 className="font-semibold text-gray-700 mb-2">Type</h4>
                    <p className="text-[#00ACB1] font-medium capitalize">{formatPrimaryType(selectedCenter.tags)}</p>
                  </div>

                  {selectedCenter.tags['addr:street'] && (
                    <div>
                      <h4 className="font-semibold text-gray-700 mb-2">Address</h4>
                      <p className="text-gray-600">
                        {selectedCenter.tags['addr:street']}
                        {selectedCenter.tags['addr:housenumber'] && ` ${selectedCenter.tags['addr:housenumber']}`}
                        {selectedCenter.tags['addr:city'] && `, ${selectedCenter.tags['addr:city']}`}
                        {selectedCenter.tags['addr:postcode'] && ` ${selectedCenter.tags['addr:postcode']}`}
                      </p>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {selectedCenter.tags.phone && (
                    <div>
                      <h4 className="font-semibold text-gray-700 mb-2">Phone</h4>
                      <p className="text-gray-600">📞 {selectedCenter.tags.phone}</p>
                    </div>
                  )}

                  {selectedCenter.tags.website && (
                    <div>
                      <h4 className="font-semibold text-gray-700 mb-2">Website</h4>
                      <a
                        href={selectedCenter.tags.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#00ACB1] hover:underline"
                      >
                        🌐 Visit Website
                      </a>
                    </div>
                  )}
                </div>

                {selectedCenter.tags.opening_hours && (
                  <div>
                    <h4 className="font-semibold text-gray-700 mb-2">Hours</h4>
                    <p className="text-gray-600">{selectedCenter.tags.opening_hours}</p>
                  </div>
                )}

                <div>
                  <h4 className="font-semibold text-gray-700 mb-2">Location</h4>
                  <p className="text-sm text-gray-600">
                    📍 Coordinates: {selectedCenter.lat.toFixed(6)}, {selectedCenter.lon.toFixed(6)}
                  </p>
                </div>

                {/* Additional OSM tags */}
                {Object.keys(selectedCenter.tags).length > 2 && (
                  <div>
                    <h4 className="font-semibold text-gray-700 mb-2">Additional Information</h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm">
                      {Object.entries(selectedCenter.tags)
                        .filter(([key]) =>
                          ![
                            'name',
                            'amenity',
                            'healthcare',
                            'social_facility',
                            'shop',
                            'addr:street',
                            'addr:housenumber',
                            'addr:city',
                            'addr:postcode',
                            'phone',
                            'website',
                            'opening_hours',
                          ].includes(key)
                        )
                        .map(([key, value]) => (
                          <div key={key} className="bg-gray-50 p-2 rounded">
                            <span className="font-medium text-gray-600">{key.replace('addr:', '').replace('_', ' ')}:</span>
                            <span className="ml-1 text-gray-800">{value}</span>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
