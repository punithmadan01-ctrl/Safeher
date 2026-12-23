import {
  AlertTriangle,
  Bell,
  Compass,
  Lock,
  Map,
  MapPin,
  MessageSquare,
  Navigation,
  PhoneCall,
  PhoneIncoming,
  Route,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { AppShell } from '../components/AppShell.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { apiFetch } from '../lib/api.ts';
import { formatDateTime, statusLabel } from '../lib/format.ts';
import { useNavigate } from '../lib/router.ts';
import type { DashboardSummary } from '../types.ts';

export function UserDashboard() {
  const { user, profile } = useAuth();
  const nav = useNavigate();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [error, setError] = useState('');
  const [gpsStatus, setGpsStatus] = useState<string>('Checking...');

  useEffect(() => {
    apiFetch<DashboardSummary>('/api/dashboard/summary')
      .then(setSummary)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load dashboard.'));

    if (!('geolocation' in navigator)) {
      setGpsStatus('Unsupported');
    } else if ('permissions' in navigator && typeof navigator.permissions.query === 'function') {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((res) => setGpsStatus(statusLabel(res.state)))
        .catch(() => setGpsStatus('Prompt Required'));
    } else {
      setGpsStatus('Available');
    }
  }, []);

  return (
    <AppShell title="User Dashboard" breadcrumb={`SafeHer / ${user?.fullName || 'Workspace'}`}>
      {error && (
        <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>
      )}

      {/* Active Emergency Banner */}
      {summary?.activeEmergency && (
        <div className="mb-6 bg-[#E53935] text-white rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-white/80">Active Emergency Session</p>
            <p className="text-lg font-bold font-mono mt-0.5">{summary.activeEmergency.incidentCode}</p>
            <p className="text-xs text-white/85 mt-1">
              Started {formatDateTime(summary.activeEmergency.startedAt)} · {summary.activeEmergency.emergencyType}
            </p>
          </div>
          <button
            type="button"
            onClick={() => nav('/app/sos')}
            className="px-4 py-2.5 bg-white text-[#E53935] text-sm font-semibold rounded-lg hover:bg-white/90 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Manage Active SOS
          </button>
        </div>
      )}

      {/* Welcome & Prominent SOS Anchor */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-8 items-stretch">
        <div className="lg:col-span-8 bg-white border border-[#E5E2F0] rounded-xl p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-[#6C3CE9]">Personal Safety Overview</p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#17152B] mt-1">
              Welcome, {user?.fullName?.split(' ')[0] || 'User'}
            </h2>
            <p className="text-sm text-[#645E80] mt-2">
              {profile?.city ? `${profile.city}, ${profile.state}` : 'Profile location not set'} · Emergency Helpline: 112 · Women Helpline: 181
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 pt-6 mt-6 border-t border-[#E5E2F0]">
            <div>
              <p className="text-xs text-[#645E80]">Contacts</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#17152B] mt-0.5">
                {summary ? summary.contactCount : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#645E80]">GPS Permission</p>
              <p className="text-sm font-semibold text-[#17152B] mt-2">{gpsStatus}</p>
            </div>
            <div>
              <p className="text-xs text-[#645E80]">Unread Alerts</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#17152B] mt-0.5">
                {summary ? summary.unreadNotifications : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#645E80]">SOS History</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#17152B] mt-0.5">
                {summary ? summary.totalEmergencies : '—'}
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 bg-[#17152B] text-white rounded-xl p-6 flex flex-col items-center justify-center text-center gap-4">
          <button
            type="button"
            onClick={() => nav('/app/sos')}
            className="h-32 w-32 rounded-full bg-[#E53935] hover:bg-[#C62828] active:scale-95 transition-transform text-white font-bold text-2xl flex flex-col items-center justify-center border-8 border-white/15 cursor-pointer"
          >
            <AlertTriangle size={28} className="mb-1" />
            SOS
          </button>
          <div>
            <p className="text-sm font-semibold">Emergency SOS Control</p>
            <p className="text-xs text-white/65 mt-1">
              Opens cancelable countdown &amp; live GPS tracking.
            </p>
          </div>
          <a
            href="tel:112"
            className="inline-flex items-center gap-2 text-xs font-medium text-[#FCA5A5] hover:text-white"
          >
            <PhoneCall size={14} />
            Direct Dial 112 (India)
          </a>
        </div>
      </section>

      {/* Quick Actions */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <button
          type="button"
          onClick={() => nav('/app/contacts')}
          className="bg-white border border-[#E5E2F0] hover:border-[#6C3CE9] rounded-xl p-5 text-left transition-colors cursor-pointer"
        >
          <Users size={19} className="text-[#6C3CE9] mb-3" />
          <p className="text-sm font-semibold text-[#17152B]">Emergency Contacts</p>
          <p className="text-xs text-[#645E80] mt-1">
            {summary?.verifiedContactCount ?? 0} verified guardians ready
          </p>
        </button>

        <button
          type="button"
          onClick={() => nav('/app/journeys')}
          className="bg-white border border-[#E5E2F0] hover:border-[#6C3CE9] rounded-xl p-5 text-left transition-colors cursor-pointer"
        >
          <Route size={19} className="text-[#6C3CE9] mb-3" />
          <p className="text-sm font-semibold text-[#17152B]">Journey Monitor</p>
          <p className="text-xs text-[#645E80] mt-1">
            {summary?.activeJourney
              ? `${statusLabel(summary.activeJourney.status)}: ${summary.activeJourney.destination}`
              : 'Plan a safe commute check-in'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => nav('/app/nearby')}
          className="bg-white border border-[#E5E2F0] hover:border-[#6C3CE9] rounded-xl p-5 text-left transition-colors cursor-pointer"
        >
          <Compass size={19} className="text-[#16A34A] mb-3" />
          <p className="text-sm font-semibold text-[#17152B]">Nearby Services</p>
          <p className="text-xs text-[#645E80] mt-1">Police stations &amp; hospitals</p>
        </button>

        <button
          type="button"
          onClick={() => nav('/app/assistant')}
          className="bg-white border border-[#E5E2F0] hover:border-[#6C3CE9] rounded-xl p-5 text-left transition-colors cursor-pointer"
        >
          <MessageSquare size={19} className="text-[#EC4899] mb-3" />
          <p className="text-sm font-semibold text-[#17152B]">AI Safety Assistant</p>
          <p className="text-xs text-[#645E80] mt-1">English, Kannada &amp; Hindi guidance</p>
        </button>

        <button
          type="button"
          onClick={() => nav('/app/safe-routes')}
          className="bg-white border border-[#E5E2F0] hover:border-[#6C3CE9] rounded-xl p-5 text-left transition-colors cursor-pointer"
        >
          <Navigation size={19} className="text-[#6C3CE9] mb-3" />
          <p className="text-sm font-semibold text-[#17152B]">Safe Route Advisor</p>
          <p className="text-xs text-[#645E80] mt-1">Compare OSM routes &amp; nearby help</p>
        </button>

        <button
          type="button"
          onClick={() => nav('/app/community-map')}
          className="bg-white border border-[#E5E2F0] hover:border-[#6C3CE9] rounded-xl p-5 text-left transition-colors cursor-pointer"
        >
          <Map size={19} className="text-[#D97706] mb-3" />
          <p className="text-sm font-semibold text-[#17152B]">Danger Heatmap</p>
          <p className="text-xs text-[#645E80] mt-1">Community-reported risk zones</p>
        </button>

        <button
          type="button"
          onClick={() => nav('/app/fake-call')}
          className="bg-white border border-[#E5E2F0] hover:border-[#6C3CE9] rounded-xl p-5 text-left transition-colors cursor-pointer"
        >
          <PhoneIncoming size={19} className="text-[#16A34A] mb-3" />
          <p className="text-sm font-semibold text-[#17152B]">Smart Fake Call</p>
          <p className="text-xs text-[#645E80] mt-1">Timed incoming call exit tool</p>
        </button>

        <button
          type="button"
          onClick={() => nav('/app/vault')}
          className="bg-white border border-[#E5E2F0] hover:border-[#6C3CE9] rounded-xl p-5 text-left transition-colors cursor-pointer"
        >
          <Lock size={19} className="text-[#17152B] mb-3" />
          <p className="text-sm font-semibold text-[#17152B]">Evidence Vault</p>
          <p className="text-xs text-[#645E80] mt-1">Private audio &amp; photo storage</p>
        </button>
      </section>

      {/* Activity & Notifications */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E5E2F0] rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-[#17152B]">Recent Emergency Activity</h3>
            <button
              type="button"
              onClick={() => nav('/app/history')}
              className="text-xs font-medium text-[#6C3CE9] hover:underline cursor-pointer"
            >
              View all
            </button>
          </div>

          {!summary || summary.recentEmergencies.length === 0 ? (
            <p className="text-sm text-[#645E80] py-6">No emergency incidents recorded yet.</p>
          ) : (
            <div className="divide-y divide-[#F0EDF8]">
              {summary.recentEmergencies.map((inc) => (
                <div key={inc.id} className="py-3 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#17152B] font-mono">{inc.incidentCode}</p>
                    <p className="text-xs text-[#645E80] mt-0.5">
                      {inc.emergencyType} · {formatDateTime(inc.startedAt)}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold shrink-0 ${
                      inc.status === 'active'
                        ? 'text-[#E53935]'
                        : inc.status === 'resolved'
                          ? 'text-[#16A34A]'
                          : 'text-[#645E80]'
                    }`}
                  >
                    {statusLabel(inc.status)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E5E2F0] rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-[#17152B] inline-flex items-center gap-2">
              <Bell size={16} />
              Recent Notifications
            </h3>
            <button
              type="button"
              onClick={() => nav('/app/notifications')}
              className="text-xs font-medium text-[#6C3CE9] hover:underline cursor-pointer"
            >
              Open inbox
            </button>
          </div>

          {!summary || summary.recentNotifications.length === 0 ? (
            <p className="text-sm text-[#645E80] py-6">No notifications yet.</p>
          ) : (
            <div className="divide-y divide-[#F0EDF8]">
              {summary.recentNotifications.map((n) => (
                <div key={n.id} className="py-3">
                  <p className="text-sm font-medium text-[#17152B]">{n.title}</p>
                  <p className="text-xs text-[#645E80] mt-0.5 leading-relaxed">{n.body}</p>
                  <p className="text-[11px] text-[#8B85A3] mt-1">{formatDateTime(n.createdAt)}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Safety reminder note */}
      <div className="mt-6 bg-white border border-[#E5E2F0] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <MapPin size={18} className="text-[#6C3CE9] shrink-0 mt-0.5" />
          <p className="text-xs text-[#4A4665] leading-relaxed">
            <strong>Browser GPS Note:</strong> Web browsers share live GPS only while SafeHer is open with permission enabled. Keep your emergency contacts updated and dial <strong>112</strong> directly if you need immediate police dispatch.
          </p>
        </div>
        {summary && summary.contactCount === 0 && (
          <button
            type="button"
            onClick={() => nav('/app/contacts')}
            className="px-4 py-2 rounded-lg bg-[#6C3CE9] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Add First Contact
          </button>
        )}
      </div>
    </AppShell>
  );
}
