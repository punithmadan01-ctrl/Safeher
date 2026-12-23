import L from 'leaflet';
import { useEffect, useRef } from 'react';

export interface MapMarkerItem {
  id: string;
  lat: number;
  lng: number;
  label: string;
  detail?: string;
  color?: string;
  radius?: number;
  isUser?: boolean;
  iconHtml?: string;
  iconSize?: [number, number];
  popupHtml?: string;
  zIndexOffset?: number;
}

export interface MapHeatCircle {
  id: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  color: string;
  fillOpacity?: number;
  label: string;
  detail?: string;
}

export interface MapRouteLine {
  id: string;
  coords: Array<[number, number]>;
  color: string;
  weight?: number;
  opacity?: number;
  dashed?: boolean;
}

interface LeafletMapProps {
  center: [number, number];
  zoom?: number;
  markers?: MapMarkerItem[];
  heatCircles?: MapHeatCircle[];
  routes?: MapRouteLine[];
  polyline?: Array<[number, number]>;
  heightClass?: string;
  onMapClick?: (lat: number, lng: number) => void;
  accuracyMeters?: number | null;
  fitRoutesBounds?: boolean;
  fitMarkersBounds?: boolean;
  enableScrollZoom?: boolean;
  selectedMarkerId?: string | null;
  onMarkerSelect?: (id: string) => void;
}

export function LeafletMap({
  center,
  zoom = 13,
  markers = [],
  heatCircles = [],
  routes = [],
  polyline = [],
  heightClass = 'h-80',
  onMapClick,
  accuracyMeters = null,
  fitRoutesBounds = false,
  fitMarkersBounds = false,
  enableScrollZoom = false,
  selectedMarkerId = null,
  onMarkerSelect,
}: LeafletMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const markerInstancesRef = useRef<Map<string, L.Layer & { openPopup: () => L.Layer; getLatLng: () => L.LatLng }>>(
    new Map(),
  );
  const onClickRef = useRef(onMapClick);
  onClickRef.current = onMapClick;
  const onSelectRef = useRef(onMarkerSelect);
  onSelectRef.current = onMarkerSelect;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center,
      zoom,
      scrollWheelZoom: enableScrollZoom,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (onClickRef.current) {
        onClickRef.current(e.latlng.lat, e.latlng.lng);
      }
    });

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      markerInstancesRef.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mapRef.current || fitRoutesBounds || fitMarkersBounds) return;
    mapRef.current.setView(center, zoom, { animate: true });
  }, [center[0], center[1], zoom, fitRoutesBounds, fitMarkersBounds]);

  useEffect(() => {
    const group = layerGroupRef.current;
    const map = mapRef.current;
    if (!group || !map) return;
    group.clearLayers();
    markerInstancesRef.current.clear();

    // Render danger heatmap zones first so markers/routes sit cleanly on top
    for (const h of heatCircles) {
      if (!Number.isFinite(h.lat) || !Number.isFinite(h.lng)) continue;
      const outer = L.circle([h.lat, h.lng], {
        radius: h.radiusMeters,
        color: h.color,
        fillColor: h.color,
        fillOpacity: h.fillOpacity ?? 0.22,
        weight: 1.5,
      });
      const safeLabel = h.label.replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const safeDetail = (h.detail || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      outer.bindPopup(
        `<div style="font-family:DM Sans,sans-serif;min-width:170px;">
          <strong style="color:#17152B;font-size:13px;">${safeLabel}</strong>
          ${safeDetail ? `<div style="color:#475569;font-size:12px;margin-top:4px;line-height:1.4;">${safeDetail}</div>` : ''}
        </div>`,
      );
      outer.addTo(group);
    }

    // Multi-route lines
    const boundsPoints: Array<[number, number]> = [];
    for (const rt of routes) {
      if (rt.coords.length < 2) continue;
      L.polyline(rt.coords, {
        color: rt.color,
        weight: rt.weight ?? 5,
        opacity: rt.opacity ?? 0.85,
        dashArray: rt.dashed ? '8 6' : undefined,
      }).addTo(group);
      rt.coords.forEach((p) => boundsPoints.push(p));
    }

    if (polyline.length > 1) {
      L.polyline(polyline, {
        color: '#6C3CE9',
        weight: 3,
        opacity: 0.75,
        dashArray: '6 6',
      }).addTo(group);
    }

    const markerBoundsPoints: Array<[number, number]> = [];
    for (const m of markers) {
      if (!Number.isFinite(m.lat) || !Number.isFinite(m.lng)) continue;
      markerBoundsPoints.push([m.lat, m.lng]);

      if (m.isUser && accuracyMeters && accuracyMeters > 0) {
        L.circle([m.lat, m.lng], {
          radius: Math.min(accuracyMeters, 1500),
          color: '#6C3CE9',
          fillColor: '#6C3CE9',
          fillOpacity: 0.12,
          weight: 1,
        }).addTo(group);
      }

      const safeLabel = m.label.replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const safeDetail = (m.detail || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const popupContent =
        m.popupHtml ||
        `<div style="font-family:DM Sans,sans-serif;min-width:160px;">
          <strong style="color:#17152B;font-size:13px;">${safeLabel}</strong>
          ${safeDetail ? `<div style="color:#475569;font-size:12px;margin-top:4px;line-height:1.4;">${safeDetail}</div>` : ''}
        </div>`;

      let layer: L.CircleMarker | L.Marker;
      if (m.iconHtml) {
        const [w, h] = m.iconSize || [32, 32];
        const icon = L.divIcon({
          className: 'safeher-map-pin',
          html: m.iconHtml,
          iconSize: [w, h],
          iconAnchor: [w / 2, h / 2],
          popupAnchor: [0, -h / 2],
        });
        layer = L.marker([m.lat, m.lng], {
          icon,
          zIndexOffset: m.zIndexOffset ?? (m.isUser ? 1000 : 100),
        });
      } else {
        layer = L.circleMarker([m.lat, m.lng], {
          radius: m.radius ?? (m.isUser ? 9 : 7),
          fillColor: m.color ?? (m.isUser ? '#6C3CE9' : '#E53935'),
          color: '#FFFFFF',
          weight: 2.5,
          fillOpacity: 0.92,
        });
      }

      layer.bindPopup(popupContent, { maxWidth: 280 });
      layer.on('click', () => {
        if (onSelectRef.current) onSelectRef.current(m.id);
      });
      layer.addTo(group);
      markerInstancesRef.current.set(m.id, layer);
    }

    if (fitRoutesBounds && boundsPoints.length > 1) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [36, 36] });
    } else if (fitMarkersBounds && markerBoundsPoints.length > 1) {
      map.fitBounds(L.latLngBounds(markerBoundsPoints), { padding: [40, 40], maxZoom: 15 });
    } else if (fitMarkersBounds && markerBoundsPoints.length === 1) {
      map.setView(markerBoundsPoints[0], zoom, { animate: true });
    }
  }, [markers, heatCircles, routes, polyline, accuracyMeters, fitRoutesBounds, fitMarkersBounds, zoom]);

  useEffect(() => {
    if (!selectedMarkerId || !mapRef.current) return;
    const layer = markerInstancesRef.current.get(selectedMarkerId);
    if (!layer) return;
    const ll = layer.getLatLng();
    mapRef.current.setView(ll, Math.max(mapRef.current.getZoom(), 15), { animate: true });
    layer.openPopup();
  }, [selectedMarkerId]);

  return (
    <div
      ref={containerRef}
      className={`${heightClass} w-full rounded-xl overflow-hidden border border-[#E5E2F0] bg-[#ECE8F8]`}
      aria-label="Interactive OpenStreetMap"
    />
  );
}
