import { AlertCircle, CheckCircle2, MapPin, Play, Plus, Route, XCircle } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { AppShell } from '../components/AppShell.tsx';
import { apiFetch } from '../lib/api.ts';
import { formatDateTime, getBrowserPosition, statusLabel } from '../lib/format.ts';
import type { EmergencyContact, Journey } from '../types.ts';

function computeJourneyProgress(j: Journey): number {
  const start = new Date(`${j.journeyDate}T${j.expectedDeparture}:00`).getTime();
  const end = new Date(`${j.journeyDate}T${j.expectedArrival}:00`).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 50;
  const now = Date.now();
  if (now <= start) return 4;
  if (now >= end) return 100;
  return Math.round(((now - start) / (end - start)) * 100);
}

export function JourneysPage() {
  const [journeys, setJourneys] = useState<Journey[]>([]);
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pingingId, setPingingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    origin: '',
    destination: '',
    journeyDate: new Date().toISOString().slice(0, 10),
    expectedDeparture: '18:00',
    expectedArrival: '18:45',
    gracePeriodMin: 15,
    description: '',
    contactIds: [] as string[],
  });

  async function loadAll() {
    try {
      const [jr, cr] = await Promise.all([
        apiFetch<{ journeys: Journey[] }>('/api/journeys'),
        apiFetch<{ contacts: EmergencyContact[] }>('/api/contacts'),
      ]);
      setJourneys(jr.journeys);
      setContacts(cr.contacts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load journeys.');
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  function toggleContact(id: string) {
    setForm((prev) => ({
      ...prev,
      contactIds: prev.contactIds.includes(id)
        ? prev.contactIds.filter((x) => x !== id)
        : [...prev.contactIds, id],
    }));
  }

  async function createJourney(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiFetch('/api/journeys', { method: 'POST', body: JSON.stringify(form) });
      setNotice('Journey planned. Press Start Monitoring when you depart.');
      setShowForm(false);
      setForm({
        ...form,
        origin: '',
        destination: '',
        description: '',
        contactIds: [],
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create journey.');
    }
  }

  async function setStatus(id: string, status: Journey['status']) {
    setError('');
    setNotice('');
    try {
      await apiFetch(`/api/journeys/${id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      if (status === 'completed') setNotice('Marked as reached safely. Journey completed.');
      if (status === 'unconfirmed')
        setNotice('Journey flagged as Unconfirmed (not assumed as an emergency). Escalation notice logged.');
      if (status === 'active') setNotice('Journey monitoring started.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed.');
    }
  }

  async function pingSafe(id: string) {
    setPingingId(id);
    setError('');
    setNotice('');
    let coords: { latitude: number | null; longitude: number | null; accuracy: number | null } = {
      latitude: null,
      longitude: null,
      accuracy: null,
    };
    try {
      coords = await getBrowserPosition(6000);
    } catch {
      // Optional GPS: continue check-in ping without coordinates
    }
    try {
      await apiFetch(`/api/journeys/${id}/ping`, {
        method: 'POST',
        body: JSON.stringify(coords),
      });
      setNotice(
        coords.latitude !== null
          ? `Check-in ping saved with GPS (${coords.latitude.toFixed(4)}, ${coords.longitude?.toFixed(4)}).`
          : 'Check-in ping saved. Your status remains safe.',
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send check-in ping.');
    } finally {
      setPingingId(null);
    }
  }

  const activeList = journeys.filter((j) => ['planned', 'active', 'check_in_due', 'unconfirmed'].includes(j.status));
  const pastList = journeys.filter((j) => ['completed', 'cancelled'].includes(j.status));

  return (
    <AppShell
      title="Smart Journey Monitoring"
      breadcrumb="SafeHer / Commute Check-In"
      actions={
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="px-3.5 py-2 rounded-lg bg-[#6C3CE9] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <Plus size={15} />
          Plan Journey
        </button>
      }
    >
      {error && (
        <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>
      )}
      {notice && (
        <div className="mb-5 p-3.5 rounded-xl bg-[#F1EEF9] border border-[#D8D3E8] text-sm text-[#17152B]">{notice}</div>
      )}

      {showForm && (
        <form onSubmit={createJourney} className="mb-6 bg-white border border-[#E5E2F0] rounded-xl p-6 space-y-4">
          <h2 className="text-base font-bold text-[#17152B]">Plan a New Journey</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-[#17152B]">Starting Location *</span>
              <input
                type="text"
                required
                value={form.origin}
                onChange={(e) => setForm({ ...form, origin: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-[#17152B]">Destination *</span>
              <input
                type="text"
                required
                value={form.destination}
                onChange={(e) => setForm({ ...form, destination: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-[#17152B]">Journey Date</span>
              <input
                type="date"
                required
                value={form.journeyDate}
                onChange={(e) => setForm({ ...form, journeyDate: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-[#17152B]">Expected Departure</span>
              <input
                type="time"
                required
                value={form.expectedDeparture}
                onChange={(e) => setForm({ ...form, expectedDeparture: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-[#17152B]">Expected Arrival</span>
              <input
                type="time"
                required
                value={form.expectedArrival}
                onChange={(e) => setForm({ ...form, expectedArrival: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-[#17152B]">Grace Period (Minutes)</span>
              <input
                type="number"
                min={5}
                max={120}
                value={form.gracePeriodMin}
                onChange={(e) => setForm({ ...form, gracePeriodMin: Number(e.target.value) })}
                className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm font-mono"
              />
            </label>
          </div>
          <label className="block text-sm">
            <span className="font-medium text-[#17152B]">Notes / Transport Details (Optional)</span>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="e.g., Taking Metro Purple Line then auto"
              className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
            />
          </label>
          {contacts.length > 0 && (
            <div>
              <p className="text-xs font-medium text-[#4A4665] mb-2">Notify Selected Contacts on Missed Check-In</p>
              <div className="flex flex-wrap gap-2">
                {contacts.map((c) => {
                  const selected = form.contactIds.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleContact(c.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                        selected
                          ? 'bg-[#6C3CE9] text-white border-[#6C3CE9]'
                          : 'bg-white text-[#4A4665] border-[#D8D3E8]'
                      }`}
                    >
                      {c.name} ({c.relationship})
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <div className="flex gap-3 pt-2">
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#6C3CE9] text-white text-sm font-semibold cursor-pointer">
              Save Journey
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-lg border border-[#D8D3E8] text-sm text-[#4A4665] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Active / Planned */}
      <section className="mb-8">
        <h2 className="text-base font-bold text-[#17152B] mb-4">Active &amp; Planned Journeys</h2>
        {activeList.length === 0 ? (
          <div className="bg-white border border-[#E5E2F0] rounded-xl p-10 text-center">
            <Route size={28} className="text-[#8B85A3] mx-auto mb-2" />
            <p className="text-sm text-[#645E80]">No active or planned journeys right now.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {activeList.map((j) => (
              <div key={j.id} className="bg-white border border-[#E5E2F0] rounded-xl p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#645E80]">
                      {j.journeyDate} · {j.expectedDeparture} → {j.expectedArrival} (Grace: {j.gracePeriodMin}m)
                    </p>
                    <h3 className="text-base font-bold text-[#17152B] mt-1">
                      {j.origin} → {j.destination}
                    </h3>
                    {j.description && <p className="text-xs text-[#4A4665] mt-1">{j.description}</p>}
                  </div>
                  <span
                    className={`text-xs font-semibold shrink-0 ${
                      j.status === 'unconfirmed'
                        ? 'text-[#E53935]'
                        : j.status === 'check_in_due'
                          ? 'text-[#D97706]'
                          : 'text-[#6C3CE9]'
                    }`}
                  >
                    {statusLabel(j.status)}
                  </span>
                </div>

                {j.contacts && j.contacts.length > 0 && (
                  <p className="text-xs text-[#645E80]">
                    Contacts: {j.contacts.map((c) => c.name).join(', ')}
                  </p>
                )}

                {['active', 'check_in_due', 'unconfirmed'].includes(j.status) && (() => {
                  const pct = computeJourneyProgress(j);
                  return (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[11px] text-[#645E80]">
                        <span>Elapsed Journey Progress</span>
                        <span className="font-mono tabular-nums font-semibold text-[#17152B]">{pct}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#F1EEF9] overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            j.status === 'unconfirmed'
                              ? 'bg-[#E53935]'
                              : pct >= 90
                                ? 'bg-[#D97706]'
                                : 'bg-[#6C3CE9]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-[#645E80]">
                        {j.lastCheckInPingAt
                          ? `Last safety check-in: ${formatDateTime(j.lastCheckInPingAt)}`
                          : 'No mid-journey check-in ping recorded yet.'}
                      </p>
                      {j.status === 'unconfirmed' && (
                        <p className="text-[11px] text-[#991B1B] bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                          Journey arrival is unconfirmed (not automatically treated as an emergency). Tap "I Have Reached Safely" or "I'm Still Safe" to update contacts.
                        </p>
                      )}
                    </div>
                  );
                })()}

                <div className="pt-3 border-t border-[#F0EDF8] flex flex-wrap gap-2">
                  {j.status === 'planned' && (
                    <button
                      type="button"
                      onClick={() => setStatus(j.id, 'active')}
                      className="px-3 py-1.5 rounded-lg bg-[#6C3CE9] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Play size={13} /> Start Monitoring
                    </button>
                  )}
                  {['active', 'check_in_due', 'unconfirmed'].includes(j.status) && (
                    <>
                      <button
                        type="button"
                        disabled={pingingId === j.id}
                        onClick={() => pingSafe(j.id)}
                        className="px-3 py-1.5 rounded-lg border border-[#6C3CE9] text-[#6C3CE9] hover:bg-[#6C3CE9]/5 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                      >
                        <MapPin size={13} /> {pingingId === j.id ? 'Pinging...' : "I'm Still Safe"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setStatus(j.id, 'completed')}
                        className="px-3.5 py-1.5 rounded-lg bg-[#16A34A] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 size={13} /> I Have Reached Safely
                      </button>
                    </>
                  )}
                  {j.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => setStatus(j.id, 'unconfirmed')}
                      className="px-3 py-1.5 rounded-lg border border-amber-300 text-amber-800 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <AlertCircle size={13} /> Simulate Missed Check-In
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setStatus(j.id, 'cancelled')}
                    className="px-3 py-1.5 rounded-lg border border-[#D8D3E8] text-[#4A4665] text-xs font-medium inline-flex items-center gap-1 cursor-pointer ml-auto"
                  >
                    <XCircle size={13} /> Cancel
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* History */}
      <section className="bg-white border border-[#E5E2F0] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E5E2F0]">
          <h2 className="text-base font-bold text-[#17152B]">Journey History</h2>
        </div>
        {pastList.length === 0 ? (
          <p className="text-sm text-[#645E80] p-6">No completed or cancelled journeys yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F7F5FC] text-xs text-[#645E80]">
                <tr>
                  <th className="px-6 py-3 font-medium">Route</th>
                  <th className="px-6 py-3 font-medium">Date</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                  <th className="px-6 py-3 font-medium">Checked In</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDF8]">
                {pastList.map((j) => (
                  <tr key={j.id}>
                    <td className="px-6 py-3 font-medium text-[#17152B]">
                      {j.origin} → {j.destination}
                    </td>
                    <td className="px-6 py-3 font-mono text-xs text-[#645E80] tabular-nums">{j.journeyDate}</td>
                    <td className="px-6 py-3 text-xs font-semibold text-[#16A34A]">{statusLabel(j.status)}</td>
                    <td className="px-6 py-3 text-xs text-[#645E80]">{formatDateTime(j.checkedInAt || j.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AppShell>
  );
}
