export type OsmElementType = 'node' | 'way' | 'relation';

export type ServiceCategoryId =
  | 'hospital'
  | 'clinic'
  | 'pharmacy'
  | 'chemist'
  | 'laboratory'
  | 'care_home'
  | 'doctors'
  | 'nurse'
  | 'dentist'
  | 'optometrist'
  | 'optician'
  | 'physiotherapist'
  | 'midwife';

export type OverpassFilter =
  | { kind: 'eq'; key: string; value: string }
  | { kind: 're'; key: string; valueRegex: string };

export interface ServiceCategory {
  id: ServiceCategoryId;
  label: string;
  icon: string;
  filters: OverpassFilter[];
}

export const SERVICE_CATEGORIES: readonly ServiceCategory[] = [
  {
    id: 'hospital',
    label: 'Hospitals',
    icon: '🏥',
    filters: [
      { kind: 'eq', key: 'amenity', value: 'hospital' },
      { kind: 'eq', key: 'healthcare', value: 'hospital' },
    ],
  },
  {
    id: 'clinic',
    label: 'Clinics',
    icon: '🏥',
    filters: [
      { kind: 'eq', key: 'amenity', value: 'clinic' },
      { kind: 'eq', key: 'healthcare', value: 'clinic' },
    ],
  },
  {
    id: 'pharmacy',
    label: 'Pharmacies',
    icon: '💊',
    filters: [
      { kind: 'eq', key: 'amenity', value: 'pharmacy' },
      { kind: 'eq', key: 'healthcare', value: 'pharmacy' },
    ],
  },
  {
    id: 'chemist',
    label: 'Chemists',
    icon: '🧪',
    filters: [{ kind: 'eq', key: 'shop', value: 'chemist' }],
  },
  {
    id: 'laboratory',
    label: 'Medical Labs',
    icon: '🧫',
    filters: [{ kind: 'eq', key: 'healthcare', value: 'laboratory' }],
  },
  {
    id: 'care_home',
    label: 'Care Homes',
    icon: '🏠',
    filters: [
      { kind: 'eq', key: 'amenity', value: 'nursing_home' },
      { kind: 'eq', key: 'social_facility', value: 'nursing_home' },
      { kind: 're', key: 'social_facility', valueRegex: 'assisted_living|group_home|care_home' },
    ],
  },
  {
    id: 'doctors',
    label: 'Doctors',
    icon: '🩺',
    filters: [
      { kind: 'eq', key: 'amenity', value: 'doctors' },
      { kind: 'eq', key: 'healthcare', value: 'doctor' },
    ],
  },
  {
    id: 'nurse',
    label: 'Nurses',
    icon: '🧑‍⚕️',
    filters: [{ kind: 'eq', key: 'healthcare', value: 'nurse' }],
  },
  {
    id: 'dentist',
    label: 'Dentists',
    icon: '🦷',
    filters: [
      { kind: 'eq', key: 'amenity', value: 'dentist' },
      { kind: 'eq', key: 'healthcare', value: 'dentist' },
    ],
  },
  {
    id: 'optometrist',
    label: 'Optometrists',
    icon: '👁️',
    filters: [{ kind: 'eq', key: 'healthcare', value: 'optometrist' }],
  },
  {
    id: 'optician',
    label: 'Opticians',
    icon: '👓',
    filters: [{ kind: 'eq', key: 'shop', value: 'optician' }],
  },
  {
    id: 'physiotherapist',
    label: 'Physiotherapists',
    icon: '🦴',
    filters: [{ kind: 'eq', key: 'healthcare', value: 'physiotherapist' }],
  },
  {
    id: 'midwife',
    label: 'Midwives',
    icon: '🤱',
    filters: [{ kind: 'eq', key: 'healthcare', value: 'midwife' }],
  },
] as const;

export interface HealthService {
  osmType: OsmElementType;
  id: number;
  lat: number;
  lon: number;
  tags: Record<string, string>;
}

export function buildOverpassQuery(params: {
  latitude: number;
  longitude: number;
  radiusMeters: number;
  categoryIds: ServiceCategoryId[];
  timeoutSeconds?: number;
  maxResults?: number;
  groupedByKey?: boolean;
}): string {
  const { latitude, longitude, radiusMeters, categoryIds } = params;
  const timeoutSeconds = params.timeoutSeconds ?? 60;
  const maxResults = params.maxResults ?? 100;
  const groupedByKey = params.groupedByKey ?? true;
  const around = `(around:${radiusMeters},${latitude},${longitude})`;

  const categories = SERVICE_CATEGORIES.filter((c) => categoryIds.includes(c.id));
  const uniqueFilters = new Map<string, OverpassFilter>();
  for (const category of categories) {
    for (const filter of category.filters) {
      const filterKey =
        filter.kind === 'eq'
          ? `${filter.kind}:${filter.key}=${filter.value}`
          : `${filter.kind}:${filter.key}~${filter.valueRegex}`;
      uniqueFilters.set(filterKey, filter);
    }
  }

  if (!groupedByKey) {
    const filterLines = Array.from(uniqueFilters.values()).map((filter) => {
      const tag =
        filter.kind === 'eq'
          ? `[${filter.key}=${filter.value}]`
          : `[${filter.key}~"${filter.valueRegex}"]`;
      return `nwr${around}${tag};`;
    });

    return `
      [out:json][timeout:${timeoutSeconds}];
      (
        ${filterLines.join('\n        ')}
      );
      out center ${maxResults};
    `;
  }

  const grouped = new Map<string, { eqValues: Set<string>; reValues: Set<string> }>();
  const ensureGroup = (key: string) => {
    let group = grouped.get(key);
    if (!group) {
      group = { eqValues: new Set<string>(), reValues: new Set<string>() };
      grouped.set(key, group);
    }
    return group;
  };

  for (const filter of uniqueFilters.values()) {
    const group = ensureGroup(filter.key);
    if (filter.kind === 'eq') group.eqValues.add(filter.value);
    else group.reValues.add(filter.valueRegex);
  }

  const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const escapeOverpassString = (value: string) => value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');

  const filterLines: string[] = [];
  for (const [key, group] of grouped) {
    if (group.eqValues.size > 0) {
      const exactRegex = `^(${Array.from(group.eqValues).map(escapeRegex).join('|')})$`;
      filterLines.push(`nwr${around}[${key}~"${escapeOverpassString(exactRegex)}"];`);
    }
    if (group.reValues.size > 0) {
      const combinedRegex = Array.from(group.reValues)
        .map((re) => `(${re})`)
        .join('|');
      filterLines.push(`nwr${around}[${key}~"${escapeOverpassString(combinedRegex)}"];`);
    }
  }

  return `
    [out:json][timeout:${timeoutSeconds}];
    (
      ${filterLines.join('\n      ')}
    );
    out center ${maxResults};
  `;
}

export function formatPrimaryType(tags: Record<string, string>): string {
  return (
    tags.healthcare ||
    tags.amenity ||
    tags.social_facility ||
    tags.shop ||
    'healthcare'
  );
}

export function iconForTags(tags: Record<string, string>): string {
  const primary = formatPrimaryType(tags);
  switch (primary) {
    case 'hospital':
      return '🏥';
    case 'clinic':
      return '🏥';
    case 'pharmacy':
      return '💊';
    case 'chemist':
      return '🧪';
    case 'laboratory':
      return '🧫';
    case 'dentist':
      return '🦷';
    case 'optometrist':
      return '👁️';
    case 'optician':
      return '👓';
    case 'physiotherapist':
      return '🦴';
    case 'midwife':
      return '🤱';
    case 'nursing_home':
    case 'nurse':
      return '🧑‍⚕️';
    case 'doctors':
    case 'doctor':
      return '🩺';
    default:
      return '🏥';
  }
}

export function haversineDistanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
