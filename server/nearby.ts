import type { NearbyServiceCategory, NearbyServiceItem } from '../src/types.ts';

interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

const OVERPASS_ENDPOINTS = [
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
];

const USER_AGENT = 'SafeHer-EmergencySafetyApp/1.0 (https://localhost)';
const CACHE_TTL_MS = 5 * 60 * 1000;
const cache = new Map<string, { expiresAt: number; services: NearbyServiceItem[]; provider: string }>();

const CATEGORY_LABELS: Record<NearbyServiceCategory, string> = {
  police: 'Police Station',
  hospital: 'Hospital',
  ambulance: 'Ambulance Service',
  fire_station: 'Fire Station',
  women_support: 'Women Support Centre',
  medical_center: 'Emergency Medical Centre',
};

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function classifyElement(tags: Record<string, string>): NearbyServiceCategory | null {
  const amenity = (tags.amenity || '').toLowerCase();
  const emergency = (tags.emergency || '').toLowerCase();
  const healthcare = (tags.healthcare || '').toLowerCase();
  const socialFor = (tags['social_facility:for'] || '').toLowerCase();
  const socialFacility = (tags.social_facility || '').toLowerCase();
  const name = (tags.name || tags['name:en'] || '').toLowerCase();

  const isWomenKeyword =
    /\b(women|woman|mahila|sakhi|vanitha|she team|one stop cent|girls shelter|nari niketan|swadhar)\b/i.test(name);
  const isSupportContext =
    /help|support|cell|cent|shelter|welfare|counsel|crisis|rescue|safety|protection|helpline/i.test(name);

  if (
    ((amenity === 'social_facility' || socialFacility === 'shelter' || socialFacility === 'outreach') &&
      /woman|women|female|victim|domestic/i.test(socialFor)) ||
    (isWomenKeyword && isSupportContext)
  ) {
    return 'women_support';
  }

  if (emergency === 'ambulance_station' || amenity === 'ambulance_station' || healthcare === 'ambulance') {
    return 'ambulance';
  }
  if (/\bambulance\b/i.test(name) && (amenity === 'hospital' || amenity === 'clinic' || emergency === 'yes')) {
    return 'ambulance';
  }
  if (amenity === 'fire_station') {
    return 'fire_station';
  }
  if (amenity === 'police') {
    return 'police';
  }
  if (amenity === 'hospital' || healthcare === 'hospital') {
    return 'hospital';
  }
  if (
    amenity === 'clinic' ||
    healthcare === 'clinic' ||
    healthcare === 'centre' ||
    (emergency === 'yes' && (amenity === 'doctors' || amenity === 'pharmacy'))
  ) {
    return 'medical_center';
  }
  return null;
}

function extractPhone(tags: Record<string, string>): string | null {
  const raw =
    tags['emergency:phone'] ||
    tags['contact:phone'] ||
    tags.phone ||
    tags['contact:mobile'] ||
    tags.mobile ||
    tags.telephone ||
    '';
  if (!raw.trim()) return null;

  const parts = raw
    .split(/[;,]/)
    .map((p) => p.trim())
    .filter(Boolean);
  for (const part of parts) {
    const cleaned = part.replace(/[^\d+\s\-()]/g, '').trim();
    const digits = cleaned.replace(/\D/g, '');
    if (digits.length >= 3 && digits.length <= 15) {
      return cleaned;
    }
  }
  return null;
}

function extractAddress(tags: Record<string, string>): string | null {
  if (tags['addr:full'] && tags['addr:full'].trim().length >= 5) {
    return tags['addr:full'].trim();
  }
  const streetLine = [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' ').trim();
  const parts = [
    streetLine || tags['addr:place'] || tags['addr:block'],
    tags['addr:neighbourhood'] || tags['addr:locality'],
    tags['addr:suburb'] || tags['addr:quarter'],
    tags['addr:city'] || tags['addr:town'] || tags['addr:village'],
    tags['addr:district'] && tags['addr:district'] !== tags['addr:city'] ? tags['addr:district'] : '',
    tags['addr:state'],
    tags['addr:postcode'],
  ]
    .map((s) => (s || '').trim())
    .filter(Boolean);

  const unique = parts.filter((p, idx) => idx === 0 || p.toLowerCase() !== parts[idx - 1].toLowerCase());
  if (unique.length > 0) return unique.join(', ');
  if (tags.address && tags.address.trim()) return tags.address.trim();
  return null;
}

function buildOverpassQuery(lat: number, lng: number, radiusMeters: number): string {
  const supportRadius = Math.min(radiusMeters + 4000, 15000);
  const clinicRadius = Math.min(radiusMeters, 5000);
  return `[out:json][timeout:8];
(
  nwr["amenity"="police"](around:${radiusMeters},${lat},${lng});
  nwr["amenity"="hospital"](around:${radiusMeters},${lat},${lng});
  nwr["healthcare"="hospital"](around:${radiusMeters},${lat},${lng});
  nwr["amenity"="fire_station"](around:${supportRadius},${lat},${lng});
  nwr["emergency"="ambulance_station"](around:${supportRadius},${lat},${lng});
  nwr["amenity"="ambulance_station"](around:${supportRadius},${lat},${lng});
  nwr["healthcare"="ambulance"](around:${supportRadius},${lat},${lng});
  nwr["amenity"="social_facility"]["social_facility:for"~"woman|women|female|victim",i](around:${supportRadius},${lat},${lng});
  nwr["amenity"="clinic"](around:${clinicRadius},${lat},${lng});
);
out center tags 180;`;
}

async function fetchOverpassWithFallback(query: string): Promise<{ elements: OverpassElement[]; provider: string }> {
  const errors: string[] = [];

  for (const endpoint of OVERPASS_ENDPOINTS) {
    const host = new URL(endpoint).hostname;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'User-Agent': USER_AGENT,
          Accept: 'application/json',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      if (!res.ok) {
        errors.push(`${host}: HTTP ${res.status}`);
        continue;
      }
      const text = await res.text();
      if (!text.trim().startsWith('{')) {
        errors.push(`${host}: non-JSON response`);
        continue;
      }
      const data = JSON.parse(text) as { elements?: OverpassElement[]; remark?: string };
      if (!Array.isArray(data.elements)) {
        errors.push(`${host}: missing elements array`);
        continue;
      }
      return { elements: data.elements, provider: host };
    } catch (err) {
      const msg = err instanceof Error ? (err.name === 'AbortError' ? 'timeout' : err.message) : 'request failed';
      errors.push(`${host}: ${msg}`);
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error(`Overpass mirrors unavailable (${errors.join('; ')})`);
}

async function fetchNominatimFallback(
  lat: number,
  lng: number,
  radiusMeters: number,
): Promise<NearbyServiceItem[]> {
  const latDelta = radiusMeters / 111320;
  const lngDelta = radiusMeters / (111320 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
  const viewbox = `${(lng - lngDelta).toFixed(5)},${(lat + latDelta).toFixed(5)},${(lng + lngDelta).toFixed(5)},${(lat - latDelta).toFixed(5)}`;

  const queries: Array<{ q: string; category: NearbyServiceCategory; limit: number }> = [
    { q: 'police', category: 'police', limit: 20 },
    { q: 'hospital', category: 'hospital', limit: 20 },
    { q: 'fire station', category: 'fire_station', limit: 10 },
    { q: 'ambulance', category: 'ambulance', limit: 10 },
    { q: 'women police', category: 'women_support', limit: 8 },
    { q: 'clinic', category: 'medical_center', limit: 12 },
  ];

  const items: NearbyServiceItem[] = [];
  const seen = new Set<string>();

  for (const spec of queries) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&extratags=1&bounded=1&viewbox=${encodeURIComponent(viewbox)}&limit=${spec.limit}&q=${encodeURIComponent(spec.q)}`;
      const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!res.ok) continue;
      const rows = (await res.json()) as Array<{
        place_id: number;
        osm_type?: string;
        osm_id?: number;
        lat: string;
        lon: string;
        name?: string;
        display_name: string;
        extratags?: Record<string, string>;
      }>;
      for (const row of rows) {
        const elLat = Number(row.lat);
        const elLng = Number(row.lon);
        if (!Number.isFinite(elLat) || !Number.isFinite(elLng)) continue;
        const dist = haversineKm(lat, lng, elLat, elLng);
        if (dist * 1000 > radiusMeters + 2500) continue;

        const name = (row.name || row.display_name.split(',')[0] || CATEGORY_LABELS[spec.category]).trim();
        const key = `${spec.category}:${name.toLowerCase().replace(/[^a-z0-9]/g, '')}:${elLat.toFixed(3)}:${elLng.toFixed(3)}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const extra = row.extratags || {};
        const websiteRaw = (extra.website || extra['contact:website'] || '').trim();
        items.push({
          id: `${row.osm_type || 'nom'}_${row.osm_id || row.place_id}`,
          name,
          category: spec.category,
          categoryLabel: CATEGORY_LABELS[spec.category],
          lat: elLat,
          lng: elLng,
          address: row.display_name || null,
          phone: extractPhone(extra),
          website: websiteRaw && /^https?:\/\//i.test(websiteRaw) ? websiteRaw : null,
          openingHours: extra.opening_hours?.trim() || null,
          distanceKm: Number(dist.toFixed(2)),
          directionsUrl: `https://www.google.com/maps/dir/?api=1&origin=${lat.toFixed(6)},${lng.toFixed(6)}&destination=${elLat.toFixed(6)},${elLng.toFixed(6)}`,
        });
      }
    } catch {
      // keep results from other queries
    } finally {
      clearTimeout(timer);
    }
  }

  items.sort((a, b) => a.distanceKm - b.distanceKm);
  return items;
}

export async function fetchNearbyEmergencyServices(
  lat: number,
  lng: number,
  radiusMeters = 6000,
): Promise<{ services: NearbyServiceItem[]; cached: boolean; provider: string; radiusMeters: number }> {
  const safeRadius = Math.max(1000, Math.min(15000, Math.round(radiusMeters)));
  const cacheKey = `${lat.toFixed(3)}:${lng.toFixed(3)}:${safeRadius}`;
  const hit = cache.get(cacheKey);
  if (hit && hit.expiresAt > Date.now()) {
    const recalced = hit.services
      .map((s) => ({
        ...s,
        distanceKm: Number(haversineKm(lat, lng, s.lat, s.lng).toFixed(2)),
        directionsUrl: `https://www.google.com/maps/dir/?api=1&origin=${lat.toFixed(6)},${lng.toFixed(6)}&destination=${s.lat.toFixed(6)},${s.lng.toFixed(6)}`,
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
    return { services: recalced, cached: true, provider: hit.provider, radiusMeters: safeRadius };
  }

  let services: NearbyServiceItem[] = [];
  let provider = '';
  let overpassError: string | null = null;

  try {
    const query = buildOverpassQuery(lat, lng, safeRadius);
    const result = await fetchOverpassWithFallback(query);
    provider = result.provider;

    const seen = new Set<string>();
    for (const el of result.elements) {
      const elLat = typeof el.lat === 'number' ? el.lat : el.center?.lat;
      const elLng = typeof el.lon === 'number' ? el.lon : el.center?.lon;
      if (typeof elLat !== 'number' || typeof elLng !== 'number' || !Number.isFinite(elLat) || !Number.isFinite(elLng)) {
        continue;
      }
      const tags = el.tags || {};
      const category = classifyElement(tags);
      if (!category) continue;

      const rawName = (tags['name:en'] || tags.name || tags.operator || '').trim();
      const name = rawName || `Unnamed ${CATEGORY_LABELS[category]}`;

      const dedupKey = `${category}:${name.toLowerCase().replace(/[^a-z0-9]/g, '')}:${elLat.toFixed(3)}:${elLng.toFixed(3)}`;
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);

      const distanceKm = Number(haversineKm(lat, lng, elLat, elLng).toFixed(2));
      const websiteRaw = (tags.website || tags['contact:website'] || '').trim();
      const website = websiteRaw && /^https?:\/\//i.test(websiteRaw) ? websiteRaw : null;

      services.push({
        id: `${el.type}_${el.id}`,
        name,
        category,
        categoryLabel: CATEGORY_LABELS[category],
        lat: elLat,
        lng: elLng,
        address: extractAddress(tags),
        phone: extractPhone(tags),
        website,
        openingHours: tags.opening_hours?.trim() || null,
        distanceKm,
        directionsUrl: `https://www.google.com/maps/dir/?api=1&origin=${lat.toFixed(6)},${lng.toFixed(6)}&destination=${elLat.toFixed(6)},${elLng.toFixed(6)}`,
      });
    }

    services.sort((a, b) => a.distanceKm - b.distanceKm);
  } catch (err) {
    overpassError = err instanceof Error ? err.message : 'Overpass unavailable';
  }

  // Real Nominatim fallback if every Overpass mirror failed or returned zero items
  if (services.length === 0) {
    const fallbackItems = await fetchNominatimFallback(lat, lng, safeRadius);
    if (fallbackItems.length > 0) {
      services = fallbackItems;
      provider = 'nominatim.openstreetmap.org';
    } else if (overpassError) {
      throw new Error(overpassError);
    }
  }

  const trimmed = services.slice(0, 140);
  if (trimmed.length > 0) {
    cache.set(cacheKey, {
      expiresAt: Date.now() + CACHE_TTL_MS,
      services: trimmed,
      provider,
    });
  }

  return { services: trimmed, cached: false, provider, radiusMeters: safeRadius };
}

export async function geocodeLocation(query: string): Promise<{ lat: number; lng: number; displayName: string } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Geocoding service returned HTTP ${res.status}`);
    const data = (await res.json()) as Array<{ lat: string; lon: string; display_name: string }>;
    if (!data[0]) return null;
    const lat = Number(data[0].lat);
    const lng = Number(data[0].lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return { lat, lng, displayName: data[0].display_name };
  } finally {
    clearTimeout(timer);
  }
}

export async function reverseGeocodeLocation(lat: number, lng: number): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&zoom=15&lat=${lat}&lon=${lng}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      display_name?: string;
      address?: Record<string, string>;
    };
    const addr = data.address;
    if (addr) {
      const compact = [
        addr.suburb || addr.neighbourhood || addr.road,
        addr.city || addr.town || addr.village || addr.state_district,
        addr.state,
      ]
        .filter(Boolean)
        .join(', ');
      if (compact) return compact;
    }
    return data.display_name || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
