import { MapPin, Navigation, Route as RouteIcon, ShieldAlert } from 'lucide-react';
import React, { useState } from 'react';
import { AppShell } from '../components/AppShell.tsx';
import { LeafletMap } from '../components/LeafletMap.tsx';
import { apiFetch } from '../lib/api.ts';
import { getBrowserPosition } from '../lib/format.ts';
import type { SafeRouteOption } from '../types.ts';

interface EvaluateResult {
  origin: { lat: number; lng: number; display: string };
  destination: { lat: number; lng: number; display: string };
  routes: SafeRouteOption[];
  disclaimer: string;
}

export function SafeRoutesPage() {
  const [sourceText, setSourceText] = useState('Jayanagar, Bengaluru');
  const [destinationText, setDestinationText] = useState('Indiranagar, Bengaluru');
  const [sourceCoords, setSourceCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [result, setResult] = useState<EvaluateResult | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function useCurrentGps() {
    setError('');
    try {
      const pos = await getBrowserPosition(10000);
      setSourceCoords({ lat: pos.latitude, lng: pos.longitude });
      setSourceText(`Current GPS (${pos.latitude.toFixed(4)}, ${pos.longitude.toFixed(4)})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch GPS.');
    }
  }

  async function evaluateRoutes(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<EvaluateResult>('/api/safe-routes/evaluate', {
        method: 'POST',
        body: JSON.stringify({
          sourceText,
          destinationText,
          sourceLat: sourceCoords?.lat,
          sourceLng: sourceCoords?.lng,
        }),
      });
      setResult(res);
      setSelectedId(res.routes[0]?.id || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to evaluate routes.');
    } finally {
      setLoading(false);
    }
  }

  const mapRoutes = (result?.routes || []).map((rt) => ({
    id: rt.id,
    coords: rt.coordinates,
    color: rt.id === selectedId ? (rt.recommended ? '#16A34A' : '#6C3CE9') : '#94A3B8',
    weight: rt.id === selectedId ? 6 : 4,
    opacity: rt.id === selectedId ? 0.95 : 0.55,
    dashed: rt.id !== selectedId,
  }));

  return (
    <AppShell title="AI-Assisted Safe Routes" breadcrumb="SafeHer / Route Comparison">
      <div className="mb-5 p-4 rounded-xl bg-white border border-[#E5E2F0] flex items-start gap-3 text-xs text-[#4A4665] leading-relaxed">
        <ShieldAlert size={16} className="text-[#D97706] shrink-0 mt-0.5" />
        <p>
          <strong>Important Notice:</strong> Route comparisons weigh distance, travel time, mapped police/hospitals, and recent moderated community reports. SafeHer never guarantees any route is safe, and recommendations rely on incomplete open data.
        </p>
      </div>

      <form
        onSubmit={evaluateRoutes}
        className="mb-6 bg-white border border-[#E5E2F0] rounded-xl p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
      >
        <label className="md:col-span-4 block text-sm">
          <div className="flex items-center justify-between mb-1">
            <span className="font-medium text-[#17152B]">Starting Point</span>
            <button
              type="button"
              onClick={useCurrentGps}
              className="text-xs font-semibold text-[#6C3CE9] inline-flex items-center gap-1 cursor-pointer"
            >
              <MapPin size={12} /> Use GPS
            </button>
          </div>
          <input
            type="text"
            required
            value={sourceText}
            onChange={(e) => {
              setSourceText(e.target.value);
              setSourceCoords(null);
            }}
            placeholder="e.g., Jayanagar, Bengaluru"
            className="w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
          />
        </label>

        <label className="md:col-span-5 block text-sm">
          <span className="font-medium text-[#17152B] block mb-1">Destination</span>
          <input
            type="text"
            required
            value={destinationText}
            onChange={(e) => setDestinationText(e.target.value)}
            placeholder="e.g., Indiranagar, Bengaluru"
            className="w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
          />
        </label>

        <div className="md:col-span-3">
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-lg bg-[#6C3CE9] hover:bg-[#5828D1] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Navigation size={15} />
            {loading ? 'Evaluating...' : 'Compare Routes'}
          </button>
        </div>
      </form>

      {error && (
        <div className="mb-5 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E5E2F0] rounded-xl p-5">
          {result ? (
            <LeafletMap
              center={[result.origin.lat, result.origin.lng]}
              zoom={13}
              heightClass="h-[460px]"
              routes={mapRoutes}
              fitRoutesBounds
              markers={[
                {
                  id: 'orig',
                  lat: result.origin.lat,
                  lng: result.origin.lng,
                  label: 'Origin',
                  detail: result.origin.display,
                  color: '#6C3CE9',
                },
                {
                  id: 'dest',
                  lat: result.destination.lat,
                  lng: result.destination.lng,
                  label: 'Destination',
                  detail: result.destination.display,
                  color: '#17152B',
                },
              ]}
            />
          ) : (
            <div className="h-[460px] rounded-xl border border-dashed border-[#D8D3E8] bg-[#F7F5FC] flex flex-col items-center justify-center text-center px-6">
              <RouteIcon size={32} className="text-[#6C3CE9] mb-3" />
              <h2 className="text-base font-bold text-[#17152B]">Compare route options with safety context</h2>
              <p className="text-sm text-[#645E80] mt-1.5 max-w-sm">
                Enter a source and destination (include city name) to load OpenStreetMap routes overlaid against nearby police, hospitals, and moderated community reports.
              </p>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-4">
          {!result ? (
            <div className="bg-white border border-[#E5E2F0] rounded-xl p-6 text-sm text-[#645E80]">
              Route comparison cards will appear here once evaluated.
            </div>
          ) : (
            result.routes.map((rt) => {
              const isSelected = rt.id === selectedId;
              return (
                <button
                  key={rt.id}
                  type="button"
                  onClick={() => setSelectedId(rt.id)}
                  className={`w-full text-left bg-white border rounded-xl p-5 transition-colors cursor-pointer space-y-2.5 ${
                    isSelected ? 'border-[#6C3CE9] ring-1 ring-[#6C3CE9]/25' : 'border-[#E5E2F0] hover:border-[#6C3CE9]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-[#17152B]">{rt.name}</p>
                      <p className="text-xs text-[#645E80] font-mono tabular-nums mt-0.5">
                        {rt.distanceKm} km · ~{rt.durationMin} min
                      </p>
                    </div>
                    {rt.recommended && (
                      <span className="text-xs font-semibold text-[#16A34A]">Recommended Option</span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#F0EDF8] text-xs">
                    <div>
                      <span className="text-[#645E80] block">Reports</span>
                      <strong className={`font-mono tabular-nums ${rt.nearbyReportsCount > 0 ? 'text-[#E53935]' : 'text-[#16A34A]'}`}>
                        {rt.nearbyReportsCount}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#645E80] block">Police</span>
                      <strong className="font-mono tabular-nums text-[#17152B]">{rt.nearbyPoliceCount}</strong>
                    </div>
                    <div>
                      <span className="text-[#645E80] block">Hospitals</span>
                      <strong className="font-mono tabular-nums text-[#17152B]">{rt.nearbyHospitalCount}</strong>
                    </div>
                  </div>

                  <p className="text-xs text-[#4A4665] leading-relaxed">{rt.explanation}</p>
                </button>
              );
            })
          )}
        </div>
      </div>
    </AppShell>
  );
}
