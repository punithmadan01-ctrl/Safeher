import { AlertCircle, CheckCircle2, MapPin, Trash2 } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { AppShell } from '../components/AppShell.tsx';
import { LeafletMap } from '../components/LeafletMap.tsx';
import { apiFetch } from '../lib/api.ts';
import { formatDate, getBrowserPosition, statusLabel } from '../lib/format.ts';
import type { ReportCategory, SafetyReport } from '../types.ts';

const CATEGORIES: ReportCategory[] = [
  'Harassment',
  'Stalking',
  'Poor lighting',
  'Suspicious activity',
  'Unsafe public transport area',
  'Isolated location',
  'Other safety concern',
];

export function ReportAreaPage() {
  const [reports, setReports] = useState<SafetyReport[]>([]);
  const [form, setForm] = useState({
    category: 'Poor lighting' as ReportCategory,
    areaName: '',
    city: '',
    description: '',
    incidentDate: new Date().toISOString().slice(0, 10),
    latitude: null as number | null,
    longitude: null as number | null,
    evidenceFileName: null as string | null,
    evidenceMime: null as string | null,
    evidenceBase64: null as string | null,
    consentConfirmed: false,
  });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function loadMine() {
    try {
      const res = await apiFetch<{ reports: SafetyReport[] }>('/api/reports/mine');
      setReports(res.reports);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your reports.');
    }
  }

  useEffect(() => {
    void loadMine();
  }, []);

  async function fillCurrentGps() {
    setError('');
    try {
      const pos = await getBrowserPosition(10000);
      setForm((prev) => ({
        ...prev,
        latitude: Number(pos.latitude.toFixed(5)),
        longitude: Number(pos.longitude.toFixed(5)),
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read GPS.');
    }
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('Evidence file must be smaller than 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((prev) => ({
        ...prev,
        evidenceFileName: file.name,
        evidenceMime: file.type,
        evidenceBase64: typeof reader.result === 'string' ? reader.result : null,
      }));
    };
    reader.readAsDataURL(file);
  }

  async function submitReport(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ duplicateWarning: boolean }>('/api/reports', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setNotice(
        res.duplicateWarning
          ? 'Report submitted and flagged for duplicate review by an administrator.'
          : 'Report submitted for administrator moderation. It will appear on the community map only after approval.',
      );
      setForm({
        category: 'Poor lighting',
        areaName: '',
        city: '',
        description: '',
        incidentDate: new Date().toISOString().slice(0, 10),
        latitude: null,
        longitude: null,
        evidenceFileName: null,
        evidenceMime: null,
        evidenceBase64: null,
        consentConfirmed: false,
      });
      await loadMine();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit report.');
    } finally {
      setSubmitting(false);
    }
  }

  async function withdrawReport(id: string) {
    try {
      await apiFetch(`/api/reports/${id}`, { method: 'DELETE' });
      setNotice('Pending report withdrawn.');
      await loadMine();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to withdraw report.');
    }
  }

  return (
    <AppShell title="Report Unsafe Area" breadcrumb="SafeHer / Community Reporting">
      {error && (
        <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-center gap-2">
          <AlertCircle size={16} />
          {error}
        </div>
      )}
      {notice && (
        <div className="mb-5 p-3.5 rounded-xl bg-[#F1EEF9] border border-[#D8D3E8] text-sm text-[#17152B] flex items-center gap-2">
          <CheckCircle2 size={16} className="text-[#16A34A] shrink-0" />
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form onSubmit={submitReport} className="lg:col-span-7 bg-white border border-[#E5E2F0] rounded-xl p-6 space-y-4">
          <h2 className="text-base font-bold text-[#17152B]">Submit Safety Concern</h2>
          <p className="text-xs text-[#645E80]">
            Reporter names and exact coordinates are never published publicly. Avoid writing personal accusations or victim identities.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-[#17152B]">Category *</span>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as ReportCategory })}
                className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm bg-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-[#17152B]">Date Observed *</span>
              <input
                type="date"
                required
                value={form.incidentDate}
                onChange={(e) => setForm({ ...form, incidentDate: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-[#17152B]">Area / Landmark *</span>
              <input
                type="text"
                required
                placeholder="e.g., East Metro Footpath"
                value={form.areaName}
                onChange={(e) => setForm({ ...form, areaName: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-[#17152B]">City *</span>
              <input
                type="text"
                required
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
              />
            </label>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[#17152B]">Optional Coordinates (Rounded on Public Map)</span>
              <button
                type="button"
                onClick={fillCurrentGps}
                className="text-xs font-semibold text-[#6C3CE9] inline-flex items-center gap-1 cursor-pointer"
              >
                <MapPin size={13} /> Use Current GPS
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                step="any"
                placeholder="Latitude"
                value={form.latitude ?? ''}
                onChange={(e) => setForm({ ...form, latitude: e.target.value ? Number(e.target.value) : null })}
                className="rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm font-mono"
              />
              <input
                type="number"
                step="any"
                placeholder="Longitude"
                value={form.longitude ?? ''}
                onChange={(e) => setForm({ ...form, longitude: e.target.value ? Number(e.target.value) : null })}
                className="rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <label className="block text-sm">
            <span className="font-medium text-[#17152B]">Description *</span>
            <textarea
              required
              rows={4}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Describe the safety condition clearly (lighting, crowd, time of day)."
              className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
            />
          </label>

          <label className="block text-sm">
            <span className="font-medium text-[#17152B]">Optional Evidence (PNG/JPEG/PDF, max 2 MB, private)</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              onChange={handleFile}
              className="mt-1.5 block w-full text-xs text-[#645E80]"
            />
            {form.evidenceFileName && (
              <p className="text-xs text-[#16A34A] mt-1">Attached: {form.evidenceFileName}</p>
            )}
          </label>

          <label className="flex items-start gap-2.5 text-xs text-[#4A4665] cursor-pointer">
            <input
              type="checkbox"
              required
              checked={form.consentConfirmed}
              onChange={(e) => setForm({ ...form, consentConfirmed: e.target.checked })}
              className="mt-0.5 accent-[#6C3CE9]"
            />
            <span>
              I confirm this report is truthful and consent to SafeHer publishing an anonymised summary with approximate location after review.
            </span>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-2.5 rounded-lg bg-[#6C3CE9] hover:bg-[#5828D1] text-white text-sm font-semibold cursor-pointer"
          >
            {submitting ? 'Submitting...' : 'Submit Safety Report'}
          </button>
        </form>

        <div className="lg:col-span-5 bg-white border border-[#E5E2F0] rounded-xl p-6">
          <h2 className="text-base font-bold text-[#17152B] mb-4">My Submitted Reports</h2>
          {reports.length === 0 ? (
            <p className="text-sm text-[#645E80] py-6">You have not submitted any reports yet.</p>
          ) : (
            <div className="divide-y divide-[#F0EDF8]">
              {reports.map((r) => (
                <div key={r.id} className="py-3.5 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-[#17152B]">{r.areaName}</p>
                    <span className="text-xs font-semibold text-[#6C3CE9] shrink-0">{statusLabel(r.status)}</span>
                  </div>
                  <p className="text-xs text-[#645E80]">
                    {r.category} · {r.city} · {formatDate(r.incidentDate)}
                  </p>
                  <p className="text-xs text-[#4A4665]">{r.description}</p>
                  {r.moderatorNotes && (
                    <p className="text-[11px] text-[#645E80] italic">Moderator: {r.moderatorNotes}</p>
                  )}
                  {(r.status === 'submitted' || r.status === 'under_review') && (
                    <button
                      type="button"
                      onClick={() => withdrawReport(r.id)}
                      className="text-xs text-[#E53935] inline-flex items-center gap-1 pt-1 cursor-pointer"
                    >
                      <Trash2 size={12} /> Withdraw
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}

interface PublicCommunityReport {
  id: string;
  category: ReportCategory;
  areaName: string;
  city: string;
  description: string;
  incidentDate: string;
  approximateLat: number | null;
  approximateLng: number | null;
  status: string;
}

export function CommunityMapPage() {
  const [reports, setReports] = useState<PublicCommunityReport[]>([]);
  const [zones, setZones] = useState<
    Array<{
      id: string;
      lat: number;
      lng: number;
      areaName: string;
      city: string;
      reportCount: number;
      level: 'high' | 'moderate' | 'low';
      categories: string[];
      latestDate: string;
      descriptions: string[];
    }>
  >([]);
  const [category, setCategory] = useState('All');
  const [days, setDays] = useState('0');
  const [error, setError] = useState('');

  useEffect(() => {
    const qs = new URLSearchParams();
    if (category !== 'All') qs.set('category', category);
    if (days !== '0') qs.set('days', days);
    Promise.all([
      apiFetch<{ reports: PublicCommunityReport[] }>(`/api/public/community-reports?${qs.toString()}`),
      apiFetch<{
        zones: Array<{
          id: string;
          lat: number;
          lng: number;
          areaName: string;
          city: string;
          reportCount: number;
          level: 'high' | 'moderate' | 'low';
          categories: string[];
          latestDate: string;
          descriptions: string[];
        }>;
      }>(`/api/public/heatmap?${qs.toString()}`),
    ])
      .then(([rData, zData]) => {
        setReports(rData.reports);
        setZones(zData.zones);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Unable to load community danger heatmap.'));
  }, [category, days]);

  const mapped = reports.filter((r) => r.approximateLat !== null && r.approximateLng !== null);
  const center: [number, number] =
    zones.length > 0
      ? [zones[0].lat, zones[0].lng]
      : mapped.length > 0
        ? [mapped[0].approximateLat!, mapped[0].approximateLng!]
        : [12.9716, 77.5946];

  const highZones = zones.filter((z) => z.level === 'high').length;
  const moderateZones = zones.filter((z) => z.level === 'moderate').length;

  return (
    <AppShell title="Community Danger Heatmap" breadcrumb="SafeHer / Moderated Awareness Map">
      <div className="mb-5 p-4 rounded-xl bg-white border border-[#E5E2F0] text-xs text-[#4A4665] leading-relaxed">
        <strong>Awareness Disclaimer:</strong> Heatmap zones display moderated community reports at rounded approximate locations only. They are not verified crime statistics, may be incomplete, and an area with no reports should never be assumed universally safe.
      </div>

      {error && (
        <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>
      )}

      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-lg border border-[#D8D3E8] bg-white px-3 py-2 text-xs font-medium"
          >
            <option value="All">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={days}
            onChange={(e) => setDays(e.target.value)}
            className="rounded-lg border border-[#D8D3E8] bg-white px-3 py-2 text-xs font-medium"
          >
            <option value="0">All Dates</option>
            <option value="7">Last 7 Days</option>
            <option value="30">Last 30 Days</option>
            <option value="90">Last 90 Days</option>
          </select>
        </div>

        {/* Heatmap Legend */}
        <div className="flex flex-wrap items-center gap-4 text-xs text-[#4A4665]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#E53935]" />
            Multiple reports ({highZones})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#F97316]" />
            Some reports ({moderateZones})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#16A34A]" />
            No recent reports (stay alert)
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-[#E5E2F0] rounded-xl p-5">
          <LeafletMap
            center={center}
            zoom={12}
            heightClass="h-[460px]"
            heatCircles={zones.map((z) => ({
              id: z.id,
              lat: z.lat,
              lng: z.lng,
              radiusMeters: z.level === 'high' ? 850 : 550,
              color: z.level === 'high' ? '#E53935' : '#F97316',
              fillOpacity: z.level === 'high' ? 0.28 : 0.18,
              label: `${z.areaName} (${z.reportCount} report${z.reportCount === 1 ? '' : 's'})`,
              detail: `${z.categories.join(', ')} · Latest: ${formatDate(z.latestDate)}`,
            }))}
            markers={mapped.map((r) => ({
              id: r.id,
              lat: r.approximateLat!,
              lng: r.approximateLng!,
              label: `${r.category} — ${r.areaName}`,
              detail: `${r.description} (${formatDate(r.incidentDate)})`,
              color: r.category === 'Poor lighting' ? '#F97316' : '#E53935',
              radius: 7,
            }))}
          />
        </div>

        <div className="lg:col-span-4 bg-white border border-[#E5E2F0] rounded-xl p-5 max-h-[500px] overflow-y-auto">
          <h3 className="text-sm font-bold text-[#17152B] mb-3">
            Reported Areas ({zones.length}) · Total Reports ({reports.length})
          </h3>
          {reports.length === 0 ? (
            <p className="text-xs text-[#645E80] py-6">No approved reports match these filters.</p>
          ) : (
            <div className="divide-y divide-[#F0EDF8]">
              {reports.map((r) => (
                <div key={r.id} className="py-3">
                  <p className="text-xs font-semibold text-[#6C3CE9]">{r.category}</p>
                  <p className="text-sm font-semibold text-[#17152B] mt-0.5">{r.areaName}</p>
                  <p className="text-xs text-[#645E80] mt-1 leading-relaxed">{r.description}</p>
                  <p className="text-[11px] text-[#8B85A3] mt-1">
                    {r.city} · Reported {formatDate(r.incidentDate)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
