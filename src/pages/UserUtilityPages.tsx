import { CheckCircle2, ExternalLink } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { AppShell } from '../components/AppShell.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { apiFetch } from '../lib/api.ts';
import { formatDateTime, notificationStatusText, statusLabel } from '../lib/format.ts';
import type {
  EmergencyIncident,
  NotificationLog,
  SafetyGuideline,
  UserNotification,
  UserPrivacySetting,
  UserProfile,
} from '../types.ts';

export function EmergencyHistoryPage() {
  const [incidents, setIncidents] = useState<EmergencyIncident[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [selected, setSelected] = useState<EmergencyIncident | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<{ incidents: EmergencyIncident[] }>(`/api/sos?status=${statusFilter}`)
      .then((d) => setIncidents(d.incidents))
      .catch((e) => setError(e instanceof Error ? e.message : 'Unable to load history.'));
  }, [statusFilter]);

  return (
    <AppShell title="Emergency History" breadcrumb="SafeHer / Past SOS Incidents">
      {error && (
        <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>
      )}

      <div className="mb-5 flex items-center gap-2">
        <div className="inline-flex p-1 bg-white border border-[#E5E2F0] rounded-lg">
          {['all', 'active', 'resolved', 'cancelled'].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                statusFilter === s ? 'bg-[#6C3CE9] text-white' : 'text-[#4A4665]'
              }`}
            >
              {statusLabel(s)}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-[#E5E2F0] rounded-xl overflow-hidden">
        {incidents.length === 0 ? (
          <p className="p-10 text-center text-sm text-[#645E80]">No emergency records match this filter.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F7F5FC] text-xs text-[#645E80]">
                <tr>
                  <th className="px-5 py-3 font-medium">Incident ID</th>
                  <th className="px-5 py-3 font-medium">Type</th>
                  <th className="px-5 py-3 font-medium">Trigger</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Started</th>
                  <th className="px-5 py-3 font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDF8]">
                {incidents.map((inc) => (
                  <tr key={inc.id} className="hover:bg-[#FAF9FE]">
                    <td className="px-5 py-3 font-mono text-xs font-semibold text-[#17152B]">{inc.incidentCode}</td>
                    <td className="px-5 py-3 text-xs text-[#4A4665]">{inc.emergencyType}</td>
                    <td className="px-5 py-3 text-xs text-[#645E80]">{statusLabel(inc.activationMethod)}</td>
                    <td className="px-5 py-3 text-xs font-semibold">
                      <span
                        className={
                          inc.status === 'active'
                            ? 'text-[#E53935]'
                            : inc.status === 'resolved'
                              ? 'text-[#16A34A]'
                              : 'text-[#645E80]'
                        }
                      >
                        {statusLabel(inc.status)}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-xs text-[#645E80] tabular-nums">{formatDateTime(inc.startedAt)}</td>
                    <td className="px-5 py-3">
                      <button
                        type="button"
                        onClick={() => setSelected(inc)}
                        className="text-xs font-semibold text-[#6C3CE9] hover:underline cursor-pointer"
                      >
                        Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selected && (
        <div className="mt-6 bg-white border border-[#E5E2F0] rounded-xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold font-mono text-[#17152B]">{selected.incidentCode}</h3>
              <p className="text-xs text-[#645E80]">
                {selected.emergencyType} · {formatDateTime(selected.startedAt)} → {formatDateTime(selected.endedAt)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="text-xs text-[#645E80] hover:text-[#17152B] cursor-pointer"
            >
              Close
            </button>
          </div>
          {selected.mapUrl && (
            <a
              href={selected.mapUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6C3CE9] hover:underline"
            >
              <ExternalLink size={13} /> Open Recorded Map Coordinates
            </a>
          )}
          <pre className="p-4 rounded-lg bg-[#F7F5FC] border border-[#E5E2F0] text-xs font-mono whitespace-pre-wrap text-[#17152B]">
            {selected.messageText}
          </pre>
        </div>
      )}
    </AppShell>
  );
}

export function NotificationsPage() {
  const [items, setItems] = useState<UserNotification[]>([]);
  const [logs, setLogs] = useState<NotificationLog[]>([]);
  const [tab, setTab] = useState<'inbox' | 'delivery'>('inbox');

  async function load() {
    const res = await apiFetch<{ notifications: UserNotification[]; deliveryLogs: NotificationLog[] }>(
      '/api/notifications',
    );
    setItems(res.notifications);
    setLogs(res.deliveryLogs);
  }

  useEffect(() => {
    void load();
  }, []);

  async function markAllRead() {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    await load();
  }

  return (
    <AppShell
      title="Notifications"
      breadcrumb="SafeHer / Alerts & Delivery Logs"
      actions={
        <button
          type="button"
          onClick={markAllRead}
          className="px-3 py-1.5 rounded-lg border border-[#D8D3E8] text-xs font-semibold text-[#17152B] cursor-pointer"
        >
          Mark All Read
        </button>
      }
    >
      <div className="mb-5 inline-flex p-1 bg-white border border-[#E5E2F0] rounded-lg">
        <button
          type="button"
          onClick={() => setTab('inbox')}
          className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
            tab === 'inbox' ? 'bg-[#6C3CE9] text-white' : 'text-[#4A4665]'
          }`}
        >
          In-App Inbox ({items.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('delivery')}
          className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
            tab === 'delivery' ? 'bg-[#6C3CE9] text-white' : 'text-[#4A4665]'
          }`}
        >
          Delivery Attempts ({logs.length})
        </button>
      </div>

      {tab === 'inbox' ? (
        <div className="bg-white border border-[#E5E2F0] rounded-xl divide-y divide-[#F0EDF8]">
          {items.length === 0 ? (
            <p className="p-10 text-center text-sm text-[#645E80]">No notifications yet.</p>
          ) : (
            items.map((n) => (
              <div key={n.id} className={`p-5 ${n.isRead ? '' : 'bg-[#FAF8FF]'}`}>
                <div className="flex items-start justify-between gap-4">
                  <p className="text-sm font-semibold text-[#17152B]">{n.title}</p>
                  <span className="text-xs text-[#8B85A3] shrink-0">{formatDateTime(n.createdAt)}</span>
                </div>
                <p className="text-xs text-[#4A4665] mt-1">{n.body}</p>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="bg-white border border-[#E5E2F0] rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F7F5FC] text-[#645E80]">
              <tr>
                <th className="px-5 py-3 font-medium">Recipient</th>
                <th className="px-5 py-3 font-medium">Channel</th>
                <th className="px-5 py-3 font-medium">Event</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDF8]">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="px-5 py-3">
                    <div className="font-semibold text-[#17152B]">{l.recipientName}</div>
                    <div className="text-[#8B85A3] font-mono">{l.recipientTarget}</div>
                  </td>
                  <td className="px-5 py-3 uppercase font-mono">{l.channel}</td>
                  <td className="px-5 py-3">{statusLabel(l.messageType)}</td>
                  <td className="px-5 py-3 font-semibold">{notificationStatusText(l.status, l.channel)}</td>
                  <td className="px-5 py-3 tabular-nums text-[#645E80]">{formatDateTime(l.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AppShell>
  );
}

export function UserGuidelinesPage() {
  const [guidelines, setGuidelines] = useState<SafetyGuideline[]>([]);
  useEffect(() => {
    apiFetch<{ guidelines: SafetyGuideline[] }>('/api/public/guidelines')
      .then((d) => setGuidelines(d.guidelines))
      .catch(() => null);
  }, []);

  return (
    <AppShell title="Safety Guidelines" breadcrumb="SafeHer / Preparedness">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {guidelines.map((g) => (
          <article key={g.id} className="bg-white border border-[#E5E2F0] rounded-xl p-6">
            <p className="text-xs font-medium text-[#6C3CE9] mb-1.5">{g.category}</p>
            <h2 className="text-base font-bold text-[#17152B]">{g.title}</h2>
            <p className="text-sm text-[#4A4665] mt-2 leading-relaxed">{g.content}</p>
            <ul className="mt-4 pt-4 border-t border-[#F0EDF8] space-y-1.5 text-xs text-[#17152B]">
              {g.emergencySteps.map((s, idx) => (
                <li key={idx}>
                  {idx + 1}. {s}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </AppShell>
  );
}

export function FeedbackPage() {
  const [form, setForm] = useState({ subject: '', message: '', category: 'feedback' as 'feedback' | 'safety_suggestion' });
  const [done, setDone] = useState('');
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setDone('');
    try {
      await apiFetch('/api/feedback', { method: 'POST', body: JSON.stringify(form) });
      setDone('Feedback submitted for administrator review. Thank you.');
      setForm({ subject: '', message: '', category: 'feedback' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send feedback.');
    }
  }

  return (
    <AppShell title="Feedback" breadcrumb="SafeHer / Suggestions">
      <form onSubmit={submit} className="max-w-2xl bg-white border border-[#E5E2F0] rounded-xl p-6 space-y-4">
        {error && <div className="p-3 rounded-lg bg-red-50 text-xs text-red-700">{error}</div>}
        {done && (
          <div className="p-3 rounded-lg bg-green-50 text-xs text-green-800 flex items-center gap-2">
            <CheckCircle2 size={15} /> {done}
          </div>
        )}
        <label className="block text-sm">
          <span className="font-medium text-[#17152B]">Type</span>
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value as 'feedback' | 'safety_suggestion' })}
            className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm bg-white"
          >
            <option value="feedback">General Feedback</option>
            <option value="safety_suggestion">Safety Feature Suggestion</option>
          </select>
        </label>
        <label className="block text-sm">
          <span className="font-medium text-[#17152B]">Subject</span>
          <input
            type="text"
            required
            value={form.subject}
            onChange={(e) => setForm({ ...form, subject: e.target.value })}
            className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
          />
        </label>
        <label className="block text-sm">
          <span className="font-medium text-[#17152B]">Message</span>
          <textarea
            required
            rows={5}
            value={form.message}
            onChange={(e) => setForm({ ...form, message: e.target.value })}
            className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
          />
        </label>
        <button type="submit" className="px-5 py-2.5 rounded-lg bg-[#6C3CE9] text-white text-sm font-semibold cursor-pointer">
          Submit Feedback
        </button>
      </form>
    </AppShell>
  );
}

export function ProfilePage() {
  const { user, profile, refresh } = useAuth();
  const [form, setForm] = useState({
    fullName: user?.fullName || '',
    phone: user?.phone || '',
    dateOfBirth: profile?.dateOfBirth || '',
    city: profile?.city || '',
    state: profile?.state || '',
    address: profile?.address || '',
    bloodGroup: profile?.bloodGroup || '',
    medicalNote: profile?.medicalNote || '',
    photoDataUrl: profile?.photoDataUrl || null,
  });
  const [done, setDone] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setForm({
      fullName: user?.fullName || '',
      phone: user?.phone || '',
      dateOfBirth: profile?.dateOfBirth || '',
      city: profile?.city || '',
      state: profile?.state || '',
      address: profile?.address || '',
      bloodGroup: profile?.bloodGroup || '',
      medicalNote: profile?.medicalNote || '',
      photoDataUrl: profile?.photoDataUrl || null,
    });
  }, [user, profile]);

  function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      setError('Photo must be smaller than 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({ ...prev, photoDataUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setDone('');
    try {
      await apiFetch<{ profile: UserProfile }>('/api/user/profile', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      await refresh();
      setDone('Profile saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    }
  }

  return (
    <AppShell title="My Profile" breadcrumb="SafeHer / Personal Details">
      <form onSubmit={saveProfile} className="max-w-3xl bg-white border border-[#E5E2F0] rounded-xl p-6 space-y-5">
        {error && <div className="p-3 rounded-lg bg-red-50 text-xs text-red-700">{error}</div>}
        {done && <div className="p-3 rounded-lg bg-green-50 text-xs text-green-800">{done}</div>}

        <div className="flex items-center gap-4">
          <div className="h-16 w-16 rounded-full overflow-hidden bg-[#ECE8F8] flex items-center justify-center text-lg font-bold text-[#6C3CE9] shrink-0">
            {form.photoDataUrl ? (
              <img src={form.photoDataUrl} alt="Profile" className="h-full w-full object-cover" />
            ) : (
              (user?.fullName || 'U').slice(0, 1).toUpperCase()
            )}
          </div>
          <div className="text-xs space-y-1">
            <p className="font-semibold text-[#17152B]">{user?.email}</p>
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={onPhoto} className="text-xs" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block text-sm">
            <span className="font-medium text-[#17152B]">Full Name</span>
            <input
              type="text"
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-[#17152B]">Mobile Number</span>
            <input
              type="tel"
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-[#17152B]">City</span>
            <input
              type="text"
              required
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-[#17152B]">State</span>
            <input
              type="text"
              required
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-[#17152B]">Date of Birth</span>
            <input
              type="date"
              value={form.dateOfBirth}
              onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-[#17152B]">Blood Group (Optional)</span>
            <input
              type="text"
              value={form.bloodGroup}
              onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
            />
          </label>
        </div>

        <label className="block text-sm">
          <span className="font-medium text-[#17152B]">Address</span>
          <input
            type="text"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
          />
        </label>

        <label className="block text-sm">
          <span className="font-medium text-[#17152B]">Emergency Medical Note (Optional, never public)</span>
          <textarea
            rows={2}
            value={form.medicalNote}
            onChange={(e) => setForm({ ...form, medicalNote: e.target.value })}
            className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
          />
        </label>

        <button type="submit" className="px-5 py-2.5 rounded-lg bg-[#6C3CE9] text-white text-sm font-semibold cursor-pointer">
          Save Profile
        </button>
      </form>
    </AppShell>
  );
}

export function SettingsPage() {
  const { privacy, refresh } = useAuth();
  const [form, setForm] = useState<Omit<UserPrivacySetting, 'userId' | 'updatedAt'>>({
    shareLiveLocationOnSos: true,
    allowGuardianHistoryAccess: false,
    locationUpdateIntervalSec: 15,
    sosCountdownSec: 5,
    shakeDetectionEnabled: false,
    shakeThreshold: 22,
    voiceActivationEnabled: false,
    dataRetentionDays: 90,
    emailAlertsEnabled: true,
    inAppAlertsEnabled: true,
    discreetTripleTapEnabled: true,
    discreetCancelPin: '',
    escalationWindowSec: 60,
  });
  const [done, setDone] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!privacy) return;
    setForm({
      shareLiveLocationOnSos: privacy.shareLiveLocationOnSos,
      allowGuardianHistoryAccess: privacy.allowGuardianHistoryAccess,
      locationUpdateIntervalSec: privacy.locationUpdateIntervalSec,
      sosCountdownSec: privacy.sosCountdownSec,
      shakeDetectionEnabled: privacy.shakeDetectionEnabled,
      shakeThreshold: privacy.shakeThreshold,
      voiceActivationEnabled: privacy.voiceActivationEnabled,
      dataRetentionDays: privacy.dataRetentionDays,
      emailAlertsEnabled: privacy.emailAlertsEnabled,
      inAppAlertsEnabled: privacy.inAppAlertsEnabled,
      discreetTripleTapEnabled: privacy.discreetTripleTapEnabled ?? true,
      discreetCancelPin: privacy.discreetCancelPin ?? '',
      escalationWindowSec: privacy.escalationWindowSec ?? 60,
    });
  }, [privacy]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setDone('');
    try {
      await apiFetch('/api/user/privacy', { method: 'PUT', body: JSON.stringify(form) });
      await refresh();
      setDone('Privacy and SOS settings updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    }
  }

  return (
    <AppShell title="Privacy & Settings" breadcrumb="SafeHer / Preferences">
      <form onSubmit={save} className="max-w-2xl bg-white border border-[#E5E2F0] rounded-xl p-6 space-y-5">
        {error && <div className="p-3 rounded-lg bg-red-50 text-xs text-red-700">{error}</div>}
        {done && <div className="p-3 rounded-lg bg-green-50 text-xs text-green-800">{done}</div>}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block text-sm">
            <span className="font-medium text-[#17152B]">SOS Countdown (Seconds)</span>
            <input
              type="number"
              min={0}
              max={15}
              value={form.sosCountdownSec}
              onChange={(e) => setForm({ ...form, sosCountdownSec: Number(e.target.value) })}
              className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm font-mono"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-[#17152B]">GPS Update Interval (Seconds)</span>
            <input
              type="number"
              min={5}
              max={120}
              value={form.locationUpdateIntervalSec}
              onChange={(e) => setForm({ ...form, locationUpdateIntervalSec: Number(e.target.value) })}
              className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm font-mono"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-[#17152B]">Shake Sensitivity Threshold</span>
            <input
              type="number"
              min={12}
              max={40}
              value={form.shakeThreshold}
              onChange={(e) => setForm({ ...form, shakeThreshold: Number(e.target.value) })}
              className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm font-mono"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-[#17152B]">Location Data Retention (Days)</span>
            <input
              type="number"
              min={7}
              max={365}
              value={form.dataRetentionDays}
              onChange={(e) => setForm({ ...form, dataRetentionDays: Number(e.target.value) })}
              className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm font-mono"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-[#17152B]">Discreet Cancel PIN (Optional, 4–6 digits)</span>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              placeholder="Leave blank for no PIN"
              value={form.discreetCancelPin || ''}
              onChange={(e) => setForm({ ...form, discreetCancelPin: e.target.value.replace(/\D/g, '').slice(0, 6) })}
              className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm font-mono"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-[#17152B]">Escalation Window (Seconds)</span>
            <input
              type="number"
              min={15}
              max={600}
              value={form.escalationWindowSec ?? 60}
              onChange={(e) => setForm({ ...form, escalationWindowSec: Number(e.target.value) })}
              className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm font-mono"
            />
          </label>
          <label className="block text-sm sm:col-span-2">
            <span className="font-medium text-[#17152B]">Personal Discord Webhook URL (Optional — Free Instant Family Alerts)</span>
            <input
              type="url"
              placeholder="https://discord.com/api/webhooks/..."
              value={form.discordWebhookUrl || ''}
              onChange={(e) => setForm({ ...form, discordWebhookUrl: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm font-mono"
            />
          </label>
        </div>

        <div className="space-y-3 pt-2 border-t border-[#F0EDF8] text-sm">
          {(
            [
              ['shareLiveLocationOnSos', 'Share live browser GPS location during active SOS sessions'],
              ['emailAlertsEnabled', 'Queue email notifications for configured emergency contacts'],
              ['inAppAlertsEnabled', 'Show in-app safety and check-in alerts'],
              ['shakeDetectionEnabled', 'Allow optional mobile shake trigger on SOS page'],
              ['voiceActivationEnabled', 'Allow optional voice keyword trigger on SOS page'],
              ['discreetTripleTapEnabled', 'Enable discreet triple-tap / triple-Shift secret SOS gesture'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-start gap-2.5 cursor-pointer text-[#17152B]">
              <input
                type="checkbox"
                checked={Boolean(form[key])}
                onChange={(e) => setForm({ ...form, [key]: e.target.checked })}
                className="mt-1 accent-[#6C3CE9]"
              />
              <span>{label}</span>
            </label>
          ))}
        </div>

        <button type="submit" className="px-5 py-2.5 rounded-lg bg-[#6C3CE9] text-white text-sm font-semibold cursor-pointer">
          Save Privacy Settings
        </button>
      </form>
    </AppShell>
  );
}
