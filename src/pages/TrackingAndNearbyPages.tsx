import {
  AlertCircle,
  Ambulance,
  Clock,
  Compass,
  Crosshair,
  ExternalLink,
  Flame,
  HeartHandshake,
  Hospital,
  Loader2,
  MapPin,
  Navigation,
  PhoneCall,
  RefreshCw,
  Search,
  Shield,
  Stethoscope,
  WifiOff,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppShell } from '../components/AppShell.tsx';
import { LeafletMap, type MapMarkerItem } from '../components/LeafletMap.tsx';
import { apiFetch } from '../lib/api.ts';
import { formatDateTime, GeolocationError, getBrowserPosition, haversineKm } from '../lib/format.ts';
import type { NearbyServiceCategory, NearbyServiceItem } from '../types.ts';

export function TrackingPage() {
  const [coords, setCoords] = useState<{ latitude: number; longitude: number; accuracy: number } | null>(null);
  const [history, setHistory] = useState<Array<[number, number]>>([]);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [watching, setWatching] = useState(false);
  const [permStatus, setPermStatus] = useState<
    'not_requested' | 'granted' | 'denied' | 'fetching' | 'retrieved' | 'insecure' | 'unsupported' | 'unavailable' | 'timeout'
  >('not_requested');
  const watchIdRef = useRef<number | null>(null);

  const isInsecureHttp =
    typeof window !== 'undefined' &&
    !window.isSecureContext &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1';

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setPermStatus('unsupported');
      setError('Geolocation is not supported by this browser.');
      return;
    }
    if (isInsecureHttp) {
      setPermStatus('insecure');
      setError(
        'Browser GPS requires HTTPS when accessed over a local IP address (like http://192.168.x.x:3000). Use an HTTPS tunnel (e.g., ngrok http 3000) or deploy with HTTPS to enable live GPS on your phone.',
      );
      return;
    }
    if ('permissions' in navigator && typeof navigator.permissions.query === 'function') {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((p) => {
          if (p.state === 'granted') setPermStatus('granted');
          else if (p.state === 'denied') setPermStatus('denied');
          else setPermStatus('not_requested');
          p.onchange = () => {
            if (p.state === 'granted') setPermStatus('granted');
            else if (p.state === 'denied') setPermStatus('denied');
            else setPermStatus('not_requested');
          };
        })
        .catch(() => {});
    }
    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, [isInsecureHttp]);

  const applyPosition = useCallback((pos: { latitude: number; longitude: number; accuracy: number }) => {
    setCoords(pos);
    setPermStatus('retrieved');
    setError('');
    setHistory((prev) => [...prev.slice(-19), [pos.latitude, pos.longitude]]);
    setLastUpdated(new Date().toISOString());
    void apiFetch('/api/tracking/log', {
      method: 'POST',
      body: JSON.stringify(pos),
    }).catch(() => null);
  }, []);

  async function captureLocation() {
    if (isInsecureHttp) {
      setPermStatus('insecure');
      setError(
        'Browser GPS requires HTTPS when accessed over a local IP address. Open via HTTPS (e.g., ngrok http 3000) on your mobile phone.',
      );
      return;
    }
    setLoading(true);
    setPermStatus('fetching');
    setError('');
    try {
      const pos = await getBrowserPosition(10000);
      applyPosition(pos);
    } catch (err) {
      if (err instanceof GeolocationError) {
        setPermStatus(err.code === 'permission_denied' ? 'denied' : err.code);
        setError(err.message);
      } else {
        setPermStatus('unavailable');
        setError(err instanceof Error ? err.message : 'Unable to fetch GPS location.');
      }
    } finally {
      setLoading(false);
    }
  }

  function toggleWatchPosition() {
    if (watching) {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setWatching(false);
      return;
    }
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setPermStatus('unsupported');
      setError('Geolocation is not supported by this browser.');
      return;
    }
    if (isInsecureHttp) {
      setPermStatus('insecure');
      setError('Continuous GPS tracking requires HTTPS when accessed over a local IP address.');
      return;
    }
    setPermStatus('fetching');
    setError('');
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        applyPosition({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
        });
      },
      (geoErr) => {
        if (geoErr.code === 1) {
          setPermStatus('denied');
          setError('Location permission denied. Enable location access in browser settings and retry.');
          setWatching(false);
        } else if (geoErr.code === 2) {
          setPermStatus('unavailable');
          setError('GPS signal unavailable or location services disabled.');
        } else if (geoErr.code === 3) {
          setPermStatus('timeout');
          setError('GPS request timed out. You can retry.');
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 },
    );
    watchIdRef.current = id;
    setWatching(true);
  }

  const statusHeading: Record<typeof permStatus, string> = {
    not_requested: 'Location permission not requested',
    granted: 'Permission granted',
    denied: 'Permission denied',
    fetching: 'GPS location fetching...',
    retrieved: 'Location retrieved successfully',
    insecure: 'HTTPS required for mobile GPS',
    unsupported: 'Geolocation unsupported',
    unavailable: 'GPS signal unavailable',
    timeout: 'GPS request timed out',
  };

  const statusColorClass: Record<typeof permStatus, string> = {
    not_requested: 'bg-[#F1EEF9] text-[#4A4665] border-[#D8D3E8]',
    granted: 'bg-green-50 text-green-700 border-green-200',
    denied: 'bg-red-50 text-red-700 border-red-200',
    fetching: 'bg-blue-50 text-blue-700 border-blue-200',
    retrieved: 'bg-green-50 text-green-700 border-green-200',
    insecure: 'bg-amber-50 text-amber-800 border-amber-200',
    unsupported: 'bg-red-50 text-red-700 border-red-200',
    unavailable: 'bg-amber-50 text-amber-800 border-amber-200',
    timeout: 'bg-amber-50 text-amber-800 border-amber-200',
  };

  const osmUrl = coords
    ? `https://www.openstreetmap.org/?mlat=${coords.latitude.toFixed(6)}&mlon=${coords.longitude.toFixed(6)}#map=16/${coords.latitude.toFixed(6)}/${coords.longitude.toFixed(6)}`
    : '';

  return (
    <AppShell
      title="Live Location Tracking"
      breadcrumb="SafeHer / Browser GPS"
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleWatchPosition}
            className={`px-3 py-2 rounded-lg border text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap ${
              watching
                ? 'bg-[#16A34A]/10 border-[#16A34A]/30 text-[#16A34A]'
                : 'bg-white border-[#D8D3E8] text-[#4A4665]'
            }`}
          >
            {watching ? 'Live Watch: On' : 'Live Watch: Off'}
          </button>
          <button
            type="button"
            onClick={captureLocation}
            disabled={loading}
            className="px-3.5 py-2 rounded-lg bg-[#6C3CE9] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            {coords ? 'Refresh GPS' : 'Get My Location'}
          </button>
        </div>
      }
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <span className={`px-3 py-1 rounded-full border text-xs font-semibold ${statusColorClass[permStatus]}`}>
          {statusHeading[permStatus]}
        </span>
      </div>

      {error && (
        <div className="mb-5 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex flex-wrap items-center justify-between gap-3">
          <span>{error}</span>
          {permStatus !== 'unsupported' && permStatus !== 'insecure' && (
            <button
              type="button"
              onClick={captureLocation}
              disabled={loading}
              className="px-3 py-1.5 rounded-lg bg-red-700 text-white text-xs font-semibold cursor-pointer shrink-0"
            >
              Retry Location
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-[#E5E2F0] rounded-xl p-5">
          {coords ? (
            <LeafletMap
              center={[coords.latitude, coords.longitude]}
              zoom={16}
              heightClass="h-[420px]"
              accuracyMeters={coords.accuracy}
              markers={[
                {
                  id: 'current-user',
                  lat: coords.latitude,
                  lng: coords.longitude,
                  label: 'Your Current GPS Position',
                  detail: `Accuracy ±${coords.accuracy}m`,
                  color: '#6C3CE9',
                  isUser: true,
                },
              ]}
              polyline={history}
            />
          ) : (
            <div className="h-[420px] rounded-xl border border-dashed border-[#D8D3E8] bg-[#F7F5FC] flex flex-col items-center justify-center text-center px-6">
              <MapPin size={32} className="text-[#6C3CE9] mb-3" />
              <h2 className="text-base font-bold text-[#17152B]">{statusHeading[permStatus]}</h2>
              <p className="text-sm text-[#645E80] mt-1.5 max-w-md">
                {error ||
                  'SafeHer never displays fake coordinates as real GPS positions. Click "Get My Location" to read your device\'s browser Geolocation coordinates.'}
              </p>
              <button
                type="button"
                onClick={captureLocation}
                disabled={loading}
                className="mt-5 px-5 py-2.5 rounded-lg bg-[#6C3CE9] text-white text-sm font-semibold cursor-pointer"
              >
                {permStatus === 'denied' || permStatus === 'unavailable' || permStatus === 'timeout'
                  ? 'Retry Location'
                  : 'Request GPS Location'}
              </button>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 space-y-5">
          <div className="bg-white border border-[#E5E2F0] rounded-xl p-6 space-y-3 text-sm">
            <h3 className="text-base font-bold text-[#17152B]">Coordinate Readout</h3>
            <div className="flex justify-between py-2 border-b border-[#F0EDF8]">
              <span className="text-[#645E80]">Latitude</span>
              <span className="font-mono font-medium tabular-nums">
                {coords ? coords.latitude.toFixed(6) : '—'}
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-[#F0EDF8]">
              <span className="text-[#645E80]">Longitude</span>
              <span className="font-mono font-medium tabular-nums">
                {coords ? coords.longitude.toFixed(6) : '—'}
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-[#F0EDF8]">
              <span className="text-[#645E80]">Accuracy</span>
              <span className="font-mono font-medium tabular-nums">
                {coords ? `±${coords.accuracy} m` : '—'}
              </span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-[#645E80]">Last Updated</span>
              <span className="text-xs text-[#17152B]">{lastUpdated ? formatDateTime(lastUpdated) : '—'}</span>
            </div>

            {osmUrl && (
              <a
                href={osmUrl}
                target="_blank"
                rel="noreferrer"
                className="w-full mt-2 py-2.5 px-4 rounded-lg bg-[#17152B] text-white text-xs font-semibold inline-flex items-center justify-center gap-2"
              >
                <ExternalLink size={14} />
                Open in OpenStreetMap
              </a>
            )}
          </div>

          <div className="bg-white border border-[#E5E2F0] rounded-xl p-5 text-xs text-[#4A4665] leading-relaxed">
            <p className="font-semibold text-[#17152B] mb-1.5">Browser Tracking Limitations</p>
            <p>
              Standard web browsers pause geolocation updates when a tab is closed or the device screen locks. For continuous emergency tracking, keep this SafeHer tab active during urgent use.
            </p>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

type CategoryFilter = 'all' | NearbyServiceCategory;

interface CategoryMeta {
  label: string;
  shortLabel: string;
  color: string;
  badgeClass: string;
  svgPath: string;
}

const CATEGORY_META: Record<NearbyServiceCategory, CategoryMeta> = {
  police: {
    label: 'Police Station',
    shortLabel: 'Police',
    color: '#1E3A8A',
    badgeClass: 'bg-blue-50 text-blue-900 border-blue-200',
    svgPath:
      '<path d="M12 2 4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3Z" fill="none" stroke="white" stroke-width="2" stroke-linejoin="round"/>',
  },
  hospital: {
    label: 'Hospital',
    shortLabel: 'Hospitals',
    color: '#DC2626',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    svgPath:
      '<path d="M12 6v12M6 12h12" stroke="white" stroke-width="2.6" stroke-linecap="round"/>',
  },
  ambulance: {
    label: 'Ambulance Service',
    shortLabel: 'Ambulance',
    color: '#EA580C',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
    svgPath:
      '<path d="M3 16V7a1 1 0 0 1 1-1h10v10M14 9h4l3 3v4h-7" fill="none" stroke="white" stroke-width="1.9" stroke-linejoin="round"/><circle cx="7.5" cy="17.5" r="1.7" fill="white"/><circle cx="17.5" cy="17.5" r="1.7" fill="white"/>',
  },
  fire_station: {
    label: 'Fire Station',
    shortLabel: 'Fire',
    color: '#B91C1C',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    svgPath:
      '<path d="M12 3c1.5 3 5 4.8 5 9a5 5 0 0 1-10 0c0-1.8.8-3.4 2-4.6 0 1.6 1 2.6 1.8 2.6 1.2 0 .7-3.4 1.2-7Z" fill="white"/>',
  },
  women_support: {
    label: 'Women Support Centre',
    shortLabel: 'Women Support',
    color: '#9333EA',
    badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
    svgPath:
      '<path d="M12 20s-7-4.4-7-9.6A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 7 3.4C19 15.6 12 20 12 20Z" fill="none" stroke="white" stroke-width="2" stroke-linejoin="round"/>',
  },
  medical_center: {
    label: 'Emergency Medical Centre',
    shortLabel: 'Medical Centres',
    color: '#0D9488',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
    svgPath:
      '<path d="M5 12h3l2-5 4 10 2-5h3" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  },
};

function renderCategoryIcon(category: NearbyServiceCategory, size = 14) {
  switch (category) {
    case 'police':
      return <Shield size={size} />;
    case 'hospital':
      return <Hospital size={size} />;
    case 'ambulance':
      return <Ambulance size={size} />;
    case 'fire_station':
      return <Flame size={size} />;
    case 'women_support':
      return <HeartHandshake size={size} />;
    case 'medical_center':
      return <Stethoscope size={size} />;
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildMarkerIconHtml(category: NearbyServiceCategory, isSelected: boolean): string {
  const meta = CATEGORY_META[category];
  const size = isSelected ? 38 : 30;
  const ring = isSelected ? '0 0 0 4px rgba(108,60,233,0.35), 0 4px 12px rgba(0,0,0,0.32)' : '0 2px 8px rgba(0,0,0,0.28)';
  return `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${meta.color};border:2.5px solid #ffffff;box-shadow:${ring};display:flex;align-items:center;justify-content:center;transition:transform 0.15s;">
    <svg viewBox="0 0 24 24" width="${Math.round(size * 0.56)}" height="${Math.round(size * 0.56)}" xmlns="http://www.w3.org/2000/svg">${meta.svgPath}</svg>
  </div>`;
}

function buildServicePopupHtml(f: NearbyServiceItem): string {
  const meta = CATEGORY_META[f.category];
  const safeName = escapeHtml(f.name);
  const safeCat = escapeHtml(meta.label);
  const safeAddr = escapeHtml(f.address || 'Address not listed on OpenStreetMap');
  const safePhone = f.phone ? escapeHtml(f.phone) : '';
  const telHref = f.phone ? `tel:${encodeURIComponent(f.phone.replace(/[^\d+]/g, ''))}` : '';
  const safeDir = escapeHtml(f.directionsUrl);

  return `<div style="font-family:'DM Sans',system-ui,sans-serif;min-width:210px;max-width:260px;line-height:1.4;">
    <div style="display:inline-block;padding:2px 8px;border-radius:9999px;background:${meta.color};color:#fff;font-size:10px;font-weight:700;letter-spacing:0.02em;margin-bottom:5px;">${safeCat}</div>
    <div style="font-size:13.5px;font-weight:700;color:#17152B;">${safeName}</div>
    <div style="font-size:11.5px;color:#475569;margin-top:4px;">${safeAddr}</div>
    <div style="font-size:11.5px;color:#17152B;font-weight:600;margin-top:5px;">${f.distanceKm.toFixed(2)} km away</div>
    <div style="font-size:11.5px;margin-top:4px;color:${f.phone ? '#15803D' : '#64748B'};">
      ${f.phone ? `Phone: <strong>${safePhone}</strong>` : 'Contact number unavailable'}
    </div>
    <div style="display:flex;gap:6px;margin-top:9px;flex-wrap:wrap;">
      ${
        f.phone
          ? `<a href="${telHref}" style="padding:5px 10px;border-radius:6px;background:#16A34A;color:#fff;font-size:11px;font-weight:600;text-decoration:none;">Call Now</a>`
          : ''
      }
      <a href="${safeDir}" target="_blank" rel="noreferrer" style="padding:5px 10px;border-radius:6px;background:#6C3CE9;color:#fff;font-size:11px;font-weight:600;text-decoration:none;">Directions (Maps)</a>
    </div>
  </div>`;
}

interface ErrorState {
  kind: 'gps_denied' | 'gps_error' | 'offline' | 'api' | 'geocode';
  title: string;
  message: string;
}

const RADIUS_OPTIONS = [3000, 6000, 10000, 15000] as const;
const CATEGORY_ORDER: NearbyServiceCategory[] = [
  'police',
  'hospital',
  'ambulance',
  'fire_station',
  'women_support',
  'medical_center',
];

export function NearbyServicesPage() {
  const [coords, setCoords] = useState<{ latitude: number; longitude: number; accuracy: number | null } | null>(null);
  const [locationLabel, setLocationLabel] = useState<string>('');
  const [locationSource, setLocationSource] = useState<'gps' | 'manual' | null>(null);
  const [radiusMeters, setRadiusMeters] = useState<number>(6000);
  const [facilities, setFacilities] = useState<NearbyServiceItem[]>([]);
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [fetchingServices, setFetchingServices] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [dataProvider, setDataProvider] = useState<string>('');
  const [error, setError] = useState<ErrorState | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchingPlace, setSearchingPlace] = useState(false);

  const lastFetchedCoordsRef = useRef<{ lat: number; lng: number; radius: number } | null>(null);
  const activeRequestIdRef = useRef(0);
  const watchIdRef = useRef<number | null>(null);

  const reverseLookup = useCallback(async (lat: number, lng: number) => {
    try {
      const res = await apiFetch<{ label: string | null }>(
        `/api/nearby/reverse?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`,
      );
      if (res.label) setLocationLabel(res.label);
    } catch {
      // non-critical display enrichment
    }
  }, []);

  const searchNearby = useCallback(
    async (lat: number, lng: number, radius: number) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setError({
          kind: 'offline',
          title: 'No internet connection',
          message: 'Please reconnect to the internet to load nearby emergency services. In urgent emergencies, dial 112 directly.',
        });
        return;
      }
      const reqId = ++activeRequestIdRef.current;
      setFetchingServices(true);
      setError(null);
      try {
        const res = await apiFetch<{
          services: NearbyServiceItem[];
          provider: string;
          radiusMeters: number;
          cached: boolean;
        }>(
          `/api/nearby/services?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}&radius=${encodeURIComponent(radius)}`,
        );
        if (reqId !== activeRequestIdRef.current) return;
        setFacilities(res.services);
        setDataProvider(res.provider || 'OpenStreetMap Overpass');
        setLastUpdated(new Date().toISOString());
        lastFetchedCoordsRef.current = { lat, lng, radius };
      } catch (err) {
        if (reqId !== activeRequestIdRef.current) return;
        const msg = err instanceof Error ? err.message : 'Unable to fetch nearby emergency services.';
        setError({
          kind: 'api',
          title: 'Emergency services API unavailable',
          message: msg,
        });
      } finally {
        if (reqId === activeRequestIdRef.current) {
          setFetchingServices(false);
        }
      }
    },
    [],
  );

  const locateAndSearch = useCallback(
    async (radiusOverride?: number) => {
      const targetRadius = radiusOverride ?? radiusMeters;
      setError(null);
      setLocating(true);
      setSelectedId(null);
      try {
        const pos = await getBrowserPosition(12000);
        setCoords({ latitude: pos.latitude, longitude: pos.longitude, accuracy: pos.accuracy });
        setLocationSource('gps');
        setLocationLabel('');
        void reverseLookup(pos.latitude, pos.longitude);
        setLocating(false);
        await searchNearby(pos.latitude, pos.longitude, targetRadius);
      } catch (err) {
        setLocating(false);
        if (err instanceof GeolocationError && err.code === 'permission_denied') {
          setError({
            kind: 'gps_denied',
            title: 'Location permission denied',
            message: err.message,
          });
        } else {
          setError({
            kind: 'gps_error',
            title: err instanceof GeolocationError && err.code === 'timeout' ? 'GPS request timed out' : 'GPS unavailable',
            message: err instanceof Error ? err.message : 'Unable to determine your current location.',
          });
        }
      }
    },
    [radiusMeters, reverseLookup, searchNearby],
  );

  async function handleManualSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setError({
        kind: 'offline',
        title: 'No internet connection',
        message: 'Reconnect to the internet to search a location manually.',
      });
      return;
    }
    setSearchingPlace(true);
    setError(null);
    setSelectedId(null);
    try {
      const geo = await apiFetch<{ lat: number; lng: number; displayName: string }>(
        `/api/nearby/geocode?q=${encodeURIComponent(q)}`,
      );
      setCoords({ latitude: geo.lat, longitude: geo.lng, accuracy: null });
      setLocationSource('manual');
      setLocationLabel(geo.displayName.split(',').slice(0, 3).join(', '));
      await searchNearby(geo.lat, geo.lng, radiusMeters);
    } catch (err) {
      setError({
        kind: 'geocode',
        title: 'Location search failed',
        message: err instanceof Error ? err.message : 'Could not find that location. Try adding your city or state.',
      });
    } finally {
      setSearchingPlace(false);
    }
  }

  function handleRadiusChange(nextRadius: number) {
    setRadiusMeters(nextRadius);
    if (coords) {
      void searchNearby(coords.latitude, coords.longitude, nextRadius);
    }
  }

  function handleRetry() {
    if (coords) {
      void searchNearby(coords.latitude, coords.longitude, radiusMeters);
    } else {
      void locateAndSearch();
    }
  }

  // Automatically detect live GPS position on page open
  useEffect(() => {
    void locateAndSearch(6000);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live updates when the user physically moves > 250 m while using GPS mode
  useEffect(() => {
    if (locationSource !== 'gps' || typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      return;
    }
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const nextLat = pos.coords.latitude;
        const nextLng = pos.coords.longitude;
        setCoords({ latitude: nextLat, longitude: nextLng, accuracy: Math.round(pos.coords.accuracy) });
        const last = lastFetchedCoordsRef.current;
        if (!last || haversineKm(last.lat, last.lng, nextLat, nextLng) > 0.25) {
          void searchNearby(nextLat, nextLng, radiusMeters);
          void reverseLookup(nextLat, nextLng);
        }
      },
      () => {
        // ignore transient watch errors; explicit actions surface errors cleanly
      },
      { enableHighAccuracy: false, maximumAge: 30000, timeout: 15000 },
    );

    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [locationSource, radiusMeters, searchNearby, reverseLookup]);

  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryFilter, number> = {
      all: facilities.length,
      police: 0,
      hospital: 0,
      ambulance: 0,
      fire_station: 0,
      women_support: 0,
      medical_center: 0,
    };
    for (const f of facilities) {
      counts[f.category] += 1;
    }
    return counts;
  }, [facilities]);

  const visible = useMemo(
    () => (filter === 'all' ? facilities : facilities.filter((f) => f.category === filter)),
    [facilities, filter],
  );

  const mapMarkers: MapMarkerItem[] = useMemo(() => {
    if (!coords) return [];
    const userMarker: MapMarkerItem = {
      id: 'me',
      lat: coords.latitude,
      lng: coords.longitude,
      label: locationSource === 'manual' ? 'Searched Location' : 'Your Current GPS Location',
      detail: locationLabel || `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`,
      isUser: true,
      iconSize: [20, 20],
      iconHtml:
        '<div class="safeher-user-dot" style="width:18px;height:18px;border-radius:9999px;background:#6C3CE9;border:3px solid #ffffff;box-shadow:0 2px 8px rgba(108,60,233,0.45);"></div>',
      zIndexOffset: 2000,
    };
    const serviceMarkers: MapMarkerItem[] = visible.map((f) => ({
      id: f.id,
      lat: f.lat,
      lng: f.lng,
      label: f.name,
      color: CATEGORY_META[f.category].color,
      iconSize: selectedId === f.id ? [38, 38] : [30, 30],
      iconHtml: buildMarkerIconHtml(f.category, selectedId === f.id),
      popupHtml: buildServicePopupHtml(f),
      zIndexOffset: selectedId === f.id ? 1500 : 200,
    }));
    return [userMarker, ...serviceMarkers];
  }, [coords, locationSource, locationLabel, visible, selectedId]);

  const isBusy = locating || fetchingServices || searchingPlace;

  return (
    <AppShell
      title="Nearby Emergency Services"
      breadcrumb="SafeHer / Police, Hospitals & Helplines"
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void locateAndSearch()}
            disabled={isBusy}
            className="px-3.5 py-2 rounded-lg bg-[#6C3CE9] hover:bg-[#5828D1] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {locating ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Crosshair size={14} />
            )}
            {locating ? 'Detecting GPS...' : coords ? 'Refresh Location' : 'Use My Location'}
          </button>
        </div>
      }
    >
      {/* Top Location Status & Manual Fallback Bar */}
      <div className="mb-5 bg-white border border-[#E5E2F0] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#6C3CE9]">
            <MapPin size={14} />
            <span>
              {locating
                ? 'Detecting your current GPS location...'
                : coords
                  ? locationSource === 'manual'
                    ? 'Using manual search location'
                    : 'Live GPS location detected'
                  : 'Waiting for location'}
            </span>
            {fetchingServices && (
              <span className="inline-flex items-center gap-1 text-[#645E80] font-medium">
                · <Loader2 size={12} className="animate-spin" /> Loading services...
              </span>
            )}
          </div>
          {coords ? (
            <p className="text-xs text-[#4A4665] mt-1 font-mono tabular-nums truncate">
              {locationLabel ? `${locationLabel} · ` : ''}
              {coords.latitude.toFixed(5)}, {coords.longitude.toFixed(5)}
              {coords.accuracy !== null ? ` (±${coords.accuracy}m)` : ''}
              {lastUpdated ? ` · Updated ${formatDateTime(lastUpdated)}` : ''}
            </p>
          ) : (
            <p className="text-xs text-[#645E80] mt-1">
              Allow browser location permission or enter a city/area below to find real nearby services.
            </p>
          )}
        </div>

        <form onSubmit={handleManualSearch} className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
          <div className="relative flex-1 sm:w-64">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8B85A3]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search city or area (fallback)..."
              className="w-full rounded-lg border border-[#D8D3E8] pl-9 pr-3 py-2 text-xs focus:border-[#6C3CE9] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={searchingPlace || searchQuery.trim().length < 2}
            className="px-3 py-2 rounded-lg border border-[#D8D3E8] hover:bg-[#F1EEF9] disabled:opacity-50 text-xs font-semibold text-[#17152B] cursor-pointer whitespace-nowrap"
          >
            {searchingPlace ? 'Finding...' : 'Search Area'}
          </button>
          <select
            aria-label="Search radius"
            value={radiusMeters}
            onChange={(e) => handleRadiusChange(Number(e.target.value))}
            className="rounded-lg border border-[#D8D3E8] px-2.5 py-2 text-xs font-medium text-[#17152B] bg-white focus:border-[#6C3CE9] focus:outline-none cursor-pointer"
          >
            {RADIUS_OPTIONS.map((r) => (
              <option key={r} value={r}>
                Within {r / 1000} km
              </option>
            ))}
          </select>
        </form>
      </div>

      {/* Error Banner with Retry & Direct Emergency Call */}
      {error && (
        <div
          className={`mb-5 p-4 rounded-xl border text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            error.kind === 'offline'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {error.kind === 'offline' ? (
              <WifiOff size={18} className="shrink-0 mt-0.5" />
            ) : (
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
            )}
            <div>
              <p className="font-semibold text-xs sm:text-sm">{error.title}</p>
              <p className="text-xs mt-0.5 opacity-90">{error.message}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRetry}
              disabled={isBusy}
              className="px-3 py-1.5 rounded-lg bg-white border border-current/25 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={12} className={isBusy ? 'animate-spin' : ''} />
              Retry
            </button>
            <a
              href="tel:112"
              className="px-3 py-1.5 rounded-lg bg-[#E53935] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <PhoneCall size={12} /> Call 112
            </a>
          </div>
        </div>
      )}

      {/* Category Filters */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setSelectedId(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
              filter === 'all'
                ? 'bg-[#6C3CE9] text-white border-[#6C3CE9]'
                : 'bg-white text-[#4A4665] border-[#E5E2F0] hover:border-[#6C3CE9]/40'
            }`}
          >
            All ({categoryCounts.all})
          </button>
          {CATEGORY_ORDER.map((cat) => {
            const meta = CATEGORY_META[cat];
            const active = filter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setFilter(cat);
                  setSelectedId(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  active
                    ? 'text-white border-transparent'
                    : 'bg-white text-[#4A4665] border-[#E5E2F0] hover:border-[#6C3CE9]/40'
                }`}
                style={active ? { backgroundColor: meta.color } : undefined}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: active ? '#FFFFFF' : meta.color }}
                />
                {meta.shortLabel} ({categoryCounts[cat]})
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-[#645E80]">
          Live data: OpenStreetMap ({dataProvider || 'Overpass API'} · {radiusMeters / 1000} km radius)
        </p>
      </div>

      {/* Map & Service List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E5E2F0] rounded-xl p-4 sm:p-5 flex flex-col gap-3">
          {coords ? (
            <>
              <LeafletMap
                center={[coords.latitude, coords.longitude]}
                zoom={13}
                heightClass="h-[460px]"
                accuracyMeters={coords.accuracy}
                markers={mapMarkers}
                enableScrollZoom
                fitMarkersBounds={visible.length > 0 && !selectedId}
                selectedMarkerId={selectedId}
                onMarkerSelect={(id) => {
                  if (id !== 'me') setSelectedId(id);
                }}
              />
              {/* Compact legend */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#4A4665] pt-1">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#6C3CE9] border border-white shadow-sm" />
                  Your Location
                </span>
                {CATEGORY_ORDER.map((cat) => (
                  <span key={cat} className="inline-flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: CATEGORY_META[cat].color }}
                    />
                    {CATEGORY_META[cat].shortLabel}
                  </span>
                ))}
              </div>
            </>
          ) : (
            <div className="h-[460px] rounded-xl border border-dashed border-[#D8D3E8] bg-[#F7F5FC] flex flex-col items-center justify-center text-center px-6">
              {locating ? (
                <>
                  <Loader2 size={32} className="text-[#6C3CE9] animate-spin mb-3" />
                  <h2 className="text-base font-bold text-[#17152B]">Detecting your current location...</h2>
                  <p className="text-sm text-[#645E80] mt-1.5 max-w-sm">
                    Please allow location access when your browser prompts you.
                  </p>
                </>
              ) : (
                <>
                  <Compass size={32} className="text-[#6C3CE9] mb-3" />
                  <h2 className="text-base font-bold text-[#17152B]">Location needed to find nearby services</h2>
                  <p className="text-sm text-[#645E80] mt-1.5 max-w-sm">
                    Enable GPS permission or use the area search bar above to display real nearby police stations, hospitals, ambulance services, fire stations, and support centres.
                  </p>
                  <button
                    type="button"
                    onClick={() => void locateAndSearch()}
                    className="mt-5 px-5 py-2.5 rounded-lg bg-[#6C3CE9] hover:bg-[#5828D1] text-white text-sm font-semibold cursor-pointer inline-flex items-center gap-2"
                  >
                    <Crosshair size={15} />
                    Detect My Location
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Service Cards List */}
        <div className="lg:col-span-5 bg-white border border-[#E5E2F0] rounded-xl p-4 sm:p-5 flex flex-col max-h-[540px]">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#F0EDF8]">
            <h3 className="text-sm font-bold text-[#17152B]">
              Nearby Services ({visible.length})
            </h3>
            {coords && (
              <button
                type="button"
                onClick={() => void searchNearby(coords.latitude, coords.longitude, radiusMeters)}
                disabled={fetchingServices}
                className="text-xs font-semibold text-[#6C3CE9] hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw size={12} className={fetchingServices ? 'animate-spin' : ''} />
                Reload
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto pt-3 space-y-3 pr-1">
            {fetchingServices && visible.length === 0 ? (
              <div className="py-12 flex flex-col items-center justify-center text-center text-xs text-[#645E80]">
                <Loader2 size={24} className="text-[#6C3CE9] animate-spin mb-2" />
                Searching real nearby facilities within {radiusMeters / 1000} km...
              </div>
            ) : visible.length === 0 ? (
              <div className="py-10 text-center space-y-3 px-4">
                <p className="text-xs text-[#645E80]">
                  {coords
                    ? `No ${filter === 'all' ? 'emergency services' : CATEGORY_META[filter].shortLabel.toLowerCase()} found within ${radiusMeters / 1000} km of this location.`
                    : 'Waiting for your location to load nearby services.'}
                </p>
                {coords && radiusMeters < 15000 && (
                  <button
                    type="button"
                    onClick={() => handleRadiusChange(radiusMeters < 10000 ? 10000 : 15000)}
                    className="px-3.5 py-2 rounded-lg border border-[#D8D3E8] text-xs font-semibold text-[#6C3CE9] hover:bg-[#F7F5FC] cursor-pointer"
                  >
                    Expand search to {radiusMeters < 10000 ? '10 km' : '15 km'}
                  </button>
                )}
              </div>
            ) : (
              visible.map((f) => {
                const meta = CATEGORY_META[f.category];
                const isSelected = selectedId === f.id;
                return (
                  <div
                    key={f.id}
                    onClick={() => setSelectedId(f.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedId(f.id);
                      }
                    }}
                    className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#6C3CE9] bg-[#F7F5FC] shadow-sm'
                        : 'border-[#E5E2F0] bg-white hover:border-[#6C3CE9]/45'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${meta.badgeClass}`}
                      >
                        {renderCategoryIcon(f.category, 11)}
                        {meta.label}
                      </span>
                      <span className="text-xs font-bold font-mono tabular-nums text-[#17152B] shrink-0">
                        {f.distanceKm.toFixed(2)} km
                      </span>
                    </div>

                    <h4 className="text-sm font-bold text-[#17152B] mt-2 leading-snug">{f.name}</h4>

                    <p className="text-xs text-[#645E80] mt-1 leading-relaxed flex items-start gap-1.5">
                      <MapPin size={12} className="shrink-0 mt-0.5 text-[#8B85A3]" />
                      <span>{f.address || 'Address not listed in OpenStreetMap'}</span>
                    </p>

                    {f.openingHours && (
                      <p className="text-[11px] text-[#645E80] mt-1 flex items-center gap-1.5">
                        <Clock size={11} className="shrink-0 text-[#8B85A3]" />
                        <span>{f.openingHours}</span>
                      </p>
                    )}

                    <p
                      className={`text-xs mt-1.5 flex items-center gap-1.5 ${
                        f.phone ? 'text-[#15803D] font-medium font-mono' : 'text-[#8B85A3]'
                      }`}
                    >
                      <PhoneCall size={12} className="shrink-0" />
                      <span>{f.phone || 'Contact number unavailable'}</span>
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-2" onClick={(e) => e.stopPropagation()}>
                      {f.phone && (
                        <a
                          href={`tel:${f.phone.replace(/[^\d+]/g, '')}`}
                          className="px-3 py-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <PhoneCall size={12} /> Call Now
                        </a>
                      )}
                      <a
                        href={f.directionsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-[#6C3CE9] hover:bg-[#5828D1] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Navigation size={12} /> Directions
                      </a>
                      {f.website && (
                        <a
                          href={f.website}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1.5 rounded-lg border border-[#D8D3E8] hover:bg-[#F1EEF9] text-[#4A4665] text-xs font-medium inline-flex items-center gap-1"
                        >
                          <ExternalLink size={11} /> Website
                        </a>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Official National Emergency Helplines (Clearly Separate from Nearby Map Results) */}
      <div className="mt-6 bg-white border border-[#E5E2F0] rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-bold text-[#17152B]">Official National Emergency Helplines (India)</h3>
            <p className="text-xs text-[#645E80]">
              Toll-free official numbers available even if GPS or internet services are unavailable.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { num: '112', label: 'National Emergency' },
            { num: '181', label: 'Women Helpline (24x7)' },
            { num: '1091', label: 'Women Police Helpline' },
            { num: '108', label: 'Emergency Ambulance' },
          ].map((h) => (
            <a
              key={h.num}
              href={`tel:${h.num}`}
              className="p-3 rounded-lg border border-[#E5E2F0] hover:border-[#E53935] hover:bg-red-50/40 flex items-center justify-between gap-2 transition-colors"
            >
              <div>
                <p className="text-base font-extrabold font-mono text-[#E53935]">{h.num}</p>
                <p className="text-[11px] font-medium text-[#4A4665]">{h.label}</p>
              </div>
              <PhoneCall size={15} className="text-[#E53935] shrink-0" />
            </a>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
