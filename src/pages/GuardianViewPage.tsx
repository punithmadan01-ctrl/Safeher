import { AlertTriangle, CheckCircle2, ExternalLink, PhoneCall, ShieldCheck } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { LeafletMap } from '../components/LeafletMap.tsx';
import { apiFetch } from '../lib/api.ts';
import { formatDateTime, statusLabel } from '../lib/format.ts';
import type { ContactAcknowledgement, LocationLog } from '../types.ts';

interface ScopedEmergency {
  incidentCode: string;
  userName: string;
  userPhone: string;
  emergencyType: string;
  status: 'active' | 'resolved' | 'cancelled';
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  mapUrl: string | null;
  startedAt: string;
  endedAt: string | null;
  updatedAt: string;
  locations: LocationLog[];
  acknowledgements: ContactAcknowledgement[];
}

export function GuardianViewPage({ token }: { token: string }) {
  const [data, setData] = useState<ScopedEmergency | null>(null);
  const [error, setError] = useState('');
  const [contactName, setContactName] = useState('');
  const [note, setNote] = useState('Alert seen. Trying to call you now.');
  const [ackDone, setAckDone] = useState(false);

  async function load() {
    try {
      const res = await apiFetch<{ emergency: ScopedEmergency }>(`/api/guardian/${encodeURIComponent(token)}`);
      setData(res.emergency);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Emergency link unavailable.');
    }
  }

  useEffect(() => {
    void load();
    const id = window.setInterval(() => void load(), 8000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function sendAck(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch(`/api/guardian/${encodeURIComponent(token)}/acknowledge`, {
        method: 'POST',
        body: JSON.stringify({ contactName, note }),
      });
      setAckDone(true);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send acknowledgement.');
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F5FC] text-[#17152B]">
      <header className="bg-white border-b border-[#E5E2F0] h-16 px-6 flex items-center justify-between">
        <BrandLogo />
        <a
          href="tel:112"
          className="px-3.5 py-2 rounded-lg bg-[#E53935] text-white text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <PhoneCall size={14} /> Dial 112
        </a>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-10">
        {error && !data && (
          <div className="bg-white border border-red-200 rounded-xl p-8 text-center text-sm text-red-700">{error}</div>
        )}

        {data && (
          <div className="space-y-6">
            <div
              className={`rounded-2xl p-6 text-white ${
                data.status === 'active' ? 'bg-[#E53935]' : 'bg-[#16A34A]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-white/85 inline-flex items-center gap-1.5">
                    {data.status === 'active' ? <AlertTriangle size={14} /> : <ShieldCheck size={14} />}
                    Scoped Guardian Emergency View · {statusLabel(data.status)}
                  </p>
                  <h1 className="text-2xl sm:text-3xl font-bold mt-1">{data.userName}</h1>
                  <p className="text-sm text-white/90 font-mono mt-0.5">
                    {data.incidentCode} · {data.emergencyType}
                  </p>
                </div>
                {data.userPhone && (
                  <a
                    href={`tel:${data.userPhone}`}
                    className="px-4 py-2.5 rounded-lg bg-white text-[#17152B] text-sm font-semibold inline-flex items-center gap-2"
                  >
                    <PhoneCall size={15} /> Call {data.userName.split(' ')[0]}
                  </a>
                )}
              </div>
              <p className="text-xs text-white/80 mt-4 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Started {formatDateTime(data.startedAt)}
                  {data.endedAt ? ` · Ended ${formatDateTime(data.endedAt)}` : ' · Auto-refreshing every 8s'}
                </span>
                {data.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => void load()}
                    className="px-2.5 py-1 rounded bg-white/20 hover:bg-white/30 text-white text-xs font-semibold cursor-pointer"
                  >
                    Refresh Location
                  </button>
                )}
              </p>
            </div>

            {data.latitude !== null && data.longitude !== null ? (
              <div className="bg-white border border-[#E5E2F0] rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-[#17152B]">
                    Available Emergency Location ({data.latitude.toFixed(5)}, {data.longitude.toFixed(5)})
                  </p>
                  {data.mapUrl && (
                    <a
                      href={data.mapUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-semibold text-[#6C3CE9] inline-flex items-center gap-1 hover:underline"
                    >
                      <ExternalLink size={13} /> Open Map
                    </a>
                  )}
                </div>
                <LeafletMap
                  center={[data.latitude, data.longitude]}
                  zoom={15}
                  accuracyMeters={data.accuracy}
                  markers={[
                    {
                      id: data.incidentCode,
                      lat: data.latitude,
                      lng: data.longitude,
                      label: data.userName,
                      detail: `Updated ${formatDateTime(data.updatedAt)}`,
                      color: data.status === 'active' ? '#E53935' : '#16A34A',
                      isUser: true,
                    },
                  ]}
                  polyline={data.locations.map((l) => [l.latitude, l.longitude])}
                />
              </div>
            ) : (
              <div className="bg-white border border-[#E5E2F0] rounded-xl p-5 text-sm text-[#645E80]">
                GPS location is not available for this emergency yet. Call {data.userName.split(' ')[0]} directly or check back as this view refreshes every 15 seconds.
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <form onSubmit={sendAck} className="bg-white border border-[#E5E2F0] rounded-xl p-6 space-y-4">
                <h2 className="text-base font-bold text-[#17152B]">Acknowledge Alert</h2>
                <p className="text-xs text-[#645E80]">
                  Let {data.userName.split(' ')[0]} know you have seen this alert. This link grants no access to account data or past history.
                </p>
                {ackDone && (
                  <div className="p-3 rounded-lg bg-green-50 text-xs text-green-800 flex items-center gap-2">
                    <CheckCircle2 size={15} /> Acknowledgement recorded.
                  </div>
                )}
                <label className="block text-sm">
                  <span className="font-medium text-[#17152B]">Your Name *</span>
                  <input
                    type="text"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="e.g., Meera Rao"
                    className="mt-1 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-[#17152B]">Short Message</span>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
                  />
                </label>
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-lg bg-[#6C3CE9] text-white text-sm font-semibold cursor-pointer"
                >
                  Confirm Receipt
                </button>
              </form>

              <div className="bg-white border border-[#E5E2F0] rounded-xl p-6">
                <h2 className="text-base font-bold text-[#17152B] mb-3">Acknowledgements</h2>
                {data.acknowledgements.length === 0 ? (
                  <p className="text-xs text-[#645E80]">No guardian acknowledgements recorded yet.</p>
                ) : (
                  <div className="space-y-3">
                    {data.acknowledgements.map((a) => (
                      <div key={a.id} className="text-xs pb-2.5 border-b border-[#F0EDF8] last:border-0">
                        <p className="font-semibold text-[#17152B]">{a.contactName}</p>
                        <p className="text-[#4A4665] mt-0.5">{a.note}</p>
                        <p className="text-[11px] text-[#8B85A3] mt-0.5">{formatDateTime(a.acknowledgedAt)}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
