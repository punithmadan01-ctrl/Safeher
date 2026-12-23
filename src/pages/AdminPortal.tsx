import {
  AlertTriangle,
  Bell,
  Download,
  FileWarning,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Settings,
  Shield,
  Users,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { SafetyBackdrop } from '../components/SafetyBackdrop.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { apiFetch, getStoredToken } from '../lib/api.ts';
import { formatDate, formatDateTime, notificationStatusText, statusLabel } from '../lib/format.ts';
import { useNavigate } from '../lib/router.ts';
import type {
  AdminAnalytics,
  AdminAuditLog,
  EmergencyIncident,
  FeedbackItem,
  NotificationLog,
  ReportStatus,
  SafetyReport,
  SystemSettings,
} from '../types.ts';

type AdminTab =
  | 'overview'
  | 'users'
  | 'incidents'
  | 'reports'
  | 'notifications'
  | 'feedback'
  | 'audit'
  | 'settings';

interface AdminUserRow {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: string;
  isSuspended: boolean;
  city: string;
  state: string;
  contactCount: number;
  sosCount: number;
  createdAt: string;
}

const ADMIN_TABS: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ size?: number }> }> = [
  { id: 'overview', label: 'Analytics Overview', icon: LayoutDashboard },
  { id: 'users', label: 'User Management', icon: Users },
  { id: 'incidents', label: 'Emergency Alerts', icon: AlertTriangle },
  { id: 'reports', label: 'Unsafe Reports', icon: FileWarning },
  { id: 'notifications', label: 'Notification Logs', icon: Bell },
  { id: 'feedback', label: 'Feedback Review', icon: MessageSquare },
  { id: 'audit', label: 'Audit Logs', icon: Shield },
  { id: 'settings', label: 'System Settings', icon: Settings },
];

export function AdminPortal() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [incidents, setIncidents] = useState<EmergencyIncident[]>([]);
  const [reports, setReports] = useState<SafetyReport[]>([]);
  const [notifLogs, setNotifLogs] = useState<NotificationLog[]>([]);
  const [feedbacks, setFeedbacks] = useState<FeedbackItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function loadTabData(target: AdminTab) {
    setError('');
    try {
      if (target === 'overview') {
        setAnalytics(await apiFetch<AdminAnalytics>('/api/admin/analytics'));
      } else if (target === 'users') {
        const res = await apiFetch<{ users: AdminUserRow[] }>(
          `/api/admin/users?q=${encodeURIComponent(userSearch)}`,
        );
        setUsers(res.users);
      } else if (target === 'incidents') {
        const res = await apiFetch<{ incidents: EmergencyIncident[] }>('/api/admin/incidents');
        setIncidents(res.incidents);
      } else if (target === 'reports') {
        const res = await apiFetch<{ reports: SafetyReport[] }>('/api/admin/reports');
        setReports(res.reports);
      } else if (target === 'notifications') {
        const res = await apiFetch<{ logs: NotificationLog[] }>('/api/admin/notifications');
        setNotifLogs(res.logs);
      } else if (target === 'feedback') {
        const res = await apiFetch<{ feedbacks: FeedbackItem[] }>('/api/admin/feedback');
        setFeedbacks(res.feedbacks);
      } else if (target === 'audit') {
        const res = await apiFetch<{ logs: AdminAuditLog[] }>('/api/admin/audit-logs');
        setAuditLogs(res.logs);
      } else if (target === 'settings') {
        const res = await apiFetch<{ settings: SystemSettings }>('/api/admin/settings');
        setSettings(res.settings);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin data.');
    }
  }

  useEffect(() => {
    void loadTabData(tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  async function downloadCsv(type: 'incidents' | 'reports') {
    const token = getStoredToken();
    const res = await fetch(`/api/admin/export/${type}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'same-origin',
    });
    if (!res.ok) {
      setError('Failed to export CSV.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `safeher-${type}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function toggleSuspend(id: string) {
    try {
      await apiFetch(`/api/admin/users/${id}/toggle-suspend`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Account status updated via Admin Console.' }),
      });
      setNotice('User account status updated and logged.');
      await loadTabData('users');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    }
  }

  async function updateIncidentReview(id: string, adminReviewStatus: EmergencyIncident['adminReviewStatus']) {
    try {
      await apiFetch(`/api/admin/incidents/${id}/review`, {
        method: 'PUT',
        body: JSON.stringify({ adminReviewStatus, adminNotes: `Marked ${adminReviewStatus} by ${user?.email}` }),
      });
      setNotice('Incident review status saved.');
      await loadTabData('incidents');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    }
  }

  async function moderateReport(id: string, status: ReportStatus) {
    try {
      await apiFetch(`/api/admin/reports/${id}/moderate`, {
        method: 'PUT',
        body: JSON.stringify({ status, moderatorNotes: `Status set to ${status} after moderation.` }),
      });
      setNotice(`Report marked ${statusLabel(status)}.`);
      await loadTabData('reports');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Moderation failed.');
    }
  }

  async function updateFeedbackStatus(id: string, status: FeedbackItem['status']) {
    try {
      await apiFetch(`/api/admin/feedback/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ status, adminReply: status === 'resolved' ? 'Reviewed and resolved.' : '' }),
      });
      setNotice('Feedback updated.');
      await loadTabData('feedback');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Feedback update failed.');
    }
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    try {
      const res = await apiFetch<{ settings: SystemSettings }>('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          maxContactsPerUser: settings.maxContactsPerUser,
          defaultCountdownSec: settings.defaultCountdownSec,
          defaultGracePeriodMin: settings.defaultGracePeriodMin,
          defaultLocationIntervalSec: settings.defaultLocationIntervalSec,
          emergencyHelplineNumber: settings.emergencyHelplineNumber,
          womenHelplineNumber: settings.womenHelplineNumber,
          allowCommunityMap: settings.allowCommunityMap,
        }),
      });
      setSettings(res.settings);
      setNotice('System settings saved and logged.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    }
  }

  const sidebar = (
    <div className="flex flex-col h-full safeher-sidebar-pattern text-white">
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
        <button type="button" onClick={() => nav('/')} className="cursor-pointer">
          <BrandLogo light size="sm" />
        </button>
        <button type="button" onClick={() => setSidebarOpen(false)} className="lg:hidden text-white/70">
          <X size={18} />
        </button>
      </div>
      <div className="px-5 pt-4 pb-2 text-[11px] font-medium text-white/45">Administration</div>
      <nav className="flex-1 overflow-y-auto px-3 space-y-0.5">
        {ADMIN_TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setSidebarOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-left cursor-pointer ${
                active ? 'bg-[#6C3CE9] text-white' : 'text-white/75 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon size={16} />
              <span className="truncate">{t.label}</span>
            </button>
          );
        })}
      </nav>
      <div className="p-3 border-t border-white/10 space-y-1.5">
        <button
          type="button"
          onClick={() => nav('/app')}
          className="w-full text-left px-3 py-2 rounded-lg text-xs text-white/75 hover:bg-white/10 cursor-pointer"
        >
          Open User Workspace
        </button>
        <button
          type="button"
          onClick={async () => {
            await logout();
            nav('/');
          }}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-white/80 hover:bg-white/10 cursor-pointer"
        >
          <LogOut size={15} /> Logout
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex safeher-theme-canvas text-[#17152B] relative">
      <SafetyBackdrop variant="workspace" />
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen z-20">{sidebar}</aside>
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full">{sidebar}</div>
          <button type="button" onClick={() => setSidebarOpen(false)} className="flex-1 bg-black/50" />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        <header className="sticky top-0 z-20 h-16 bg-white/88 backdrop-blur-md border-b border-[#E5E2F0] px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button type="button" onClick={() => setSidebarOpen(true)} className="lg:hidden p-2 rounded-lg hover:bg-[#F1EEF9]">
              <Menu size={20} />
            </button>
            <div>
              <p className="text-xs text-[#645E80]">Admin Console</p>
              <h1 className="text-base sm:text-lg font-bold text-[#17152B]">
                {ADMIN_TABS.find((t) => t.id === tab)?.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void downloadCsv('incidents')}
              className="px-3 py-1.5 rounded-lg border border-[#D8D3E8] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#F7F5FC] cursor-pointer whitespace-nowrap"
            >
              <Download size={13} /> Incidents CSV
            </button>
            <button
              type="button"
              onClick={() => void downloadCsv('reports')}
              className="hidden sm:inline-flex px-3 py-1.5 rounded-lg border border-[#D8D3E8] text-xs font-semibold items-center gap-1.5 hover:bg-[#F7F5FC] cursor-pointer whitespace-nowrap"
            >
              <Download size={13} /> Reports CSV
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {error && <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}
          {notice && <div className="p-3.5 rounded-xl bg-[#F1EEF9] border border-[#D8D3E8] text-sm text-[#17152B]">{notice}</div>}

          {/* OVERVIEW */}
          {tab === 'overview' && analytics && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  ['Registered Users', analytics.totals.users],
                  ['Active Emergencies', analytics.totals.sosActive],
                  ['Resolved SOS Alerts', analytics.totals.sosResolved],
                  ['Pending Reports', analytics.totals.reportsPending],
                ].map(([label, val]) => (
                  <div key={String(label)} className="bg-white border border-[#E5E2F0] rounded-xl p-5">
                    <p className="text-xs text-[#645E80]">{label}</p>
                    <p className="text-3xl font-bold font-mono tabular-nums text-[#17152B] mt-1">{val}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-[#E5E2F0] rounded-xl p-5">
                  <p className="text-xs text-[#645E80]">Verified Reports</p>
                  <p className="text-xl font-bold font-mono tabular-nums text-[#16A34A] mt-1">
                    {analytics.totals.reportsVerified}
                  </p>
                </div>
                <div className="bg-white border border-[#E5E2F0] rounded-xl p-5">
                  <p className="text-xs text-[#645E80]">Confirmed Notifications</p>
                  <p className="text-xl font-bold font-mono tabular-nums text-[#16A34A] mt-1">
                    {analytics.totals.notifConfirmed}
                  </p>
                </div>
                <div className="bg-white border border-[#E5E2F0] rounded-xl p-5">
                  <p className="text-xs text-[#645E80]">Logged (Demo Email)</p>
                  <p className="text-xl font-bold font-mono tabular-nums text-[#6C3CE9] mt-1">
                    {analytics.totals.notifDemo}
                  </p>
                </div>
                <div className="bg-white border border-[#E5E2F0] rounded-xl p-5">
                  <p className="text-xs text-[#645E80]">Failed / Fallback Required</p>
                  <p className="text-xl font-bold font-mono tabular-nums text-[#E53935] mt-1">
                    {analytics.totals.notifFailed}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-[#E5E2F0] rounded-xl p-6">
                  <h2 className="text-sm font-bold text-[#17152B] mb-4">SOS Alerts by Month (Database Records)</h2>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.monthlySos}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#EFEAF8" />
                        <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="alerts" fill="#E53935" name="Total SOS" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="resolved" fill="#16A34A" name="Resolved" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white border border-[#E5E2F0] rounded-xl p-6">
                  <h2 className="text-sm font-bold text-[#17152B] mb-4">Safety Reports by Category</h2>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.reportCategories} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" stroke="#EFEAF8" />
                        <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                        <YAxis type="category" dataKey="category" width={140} tick={{ fontSize: 10 }} />
                        <Tooltip />
                        <Bar dataKey="count" fill="#6C3CE9" name="Reports" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* USERS */}
          {tab === 'users' && (
            <div className="bg-white border border-[#E5E2F0] rounded-xl overflow-hidden">
              <div className="p-4 border-b border-[#E5E2F0] flex flex-wrap gap-3 items-center justify-between">
                <input
                  type="search"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search by name or email..."
                  className="rounded-lg border border-[#D8D3E8] px-3 py-1.5 text-sm w-64"
                />
                <button
                  type="button"
                  onClick={() => void loadTabData('users')}
                  className="px-3.5 py-1.5 rounded-lg bg-[#6C3CE9] text-white text-xs font-semibold cursor-pointer"
                >
                  Filter
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F7F5FC] text-[#645E80]">
                    <tr>
                      <th className="px-5 py-3 font-medium">User</th>
                      <th className="px-5 py-3 font-medium">Location</th>
                      <th className="px-5 py-3 font-medium">Contacts</th>
                      <th className="px-5 py-3 font-medium">SOS</th>
                      <th className="px-5 py-3 font-medium">Joined</th>
                      <th className="px-5 py-3 font-medium">Status</th>
                      <th className="px-5 py-3 font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0EDF8]">
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td className="px-5 py-3">
                          <div className="font-semibold text-[#17152B]">{u.fullName}</div>
                          <div className="text-[#645E80]">{u.email}</div>
                        </td>
                        <td className="px-5 py-3">{u.city ? `${u.city}, ${u.state}` : '—'}</td>
                        <td className="px-5 py-3 font-mono tabular-nums">{u.contactCount}</td>
                        <td className="px-5 py-3 font-mono tabular-nums">{u.sosCount}</td>
                        <td className="px-5 py-3 tabular-nums">{formatDate(u.createdAt)}</td>
                        <td className="px-5 py-3 font-semibold">
                          {u.isSuspended ? (
                            <span className="text-[#E53935]">Suspended</span>
                          ) : (
                            <span className="text-[#16A34A]">Active</span>
                          )}
                        </td>
                        <td className="px-5 py-3">
                          {u.role !== 'admin' && (
                            <button
                              type="button"
                              onClick={() => void toggleSuspend(u.id)}
                              className="text-xs font-semibold text-[#6C3CE9] hover:underline cursor-pointer"
                            >
                              {u.isSuspended ? 'Reactivate' : 'Suspend'}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* INCIDENTS */}
          {tab === 'incidents' && (
            <div className="bg-white border border-[#E5E2F0] rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F7F5FC] text-[#645E80]">
                  <tr>
                    <th className="px-5 py-3 font-medium">Incident</th>
                    <th className="px-5 py-3 font-medium">User</th>
                    <th className="px-5 py-3 font-medium">Type</th>
                    <th className="px-5 py-3 font-medium">SOS Status</th>
                    <th className="px-5 py-3 font-medium">Review</th>
                    <th className="px-5 py-3 font-medium">Update Review</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EDF8]">
                  {incidents.map((inc) => (
                    <tr key={inc.id}>
                      <td className="px-5 py-3">
                        <div className="font-mono font-semibold text-[#17152B]">{inc.incidentCode}</div>
                        <div className="text-[#8B85A3]">{formatDateTime(inc.startedAt)}</div>
                      </td>
                      <td className="px-5 py-3">{inc.userName || '—'}</td>
                      <td className="px-5 py-3">{inc.emergencyType}</td>
                      <td className="px-5 py-3 font-semibold">{statusLabel(inc.status)}</td>
                      <td className="px-5 py-3">{statusLabel(inc.adminReviewStatus)}</td>
                      <td className="px-5 py-3 space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => void updateIncidentReview(inc.id, 'reviewing')}
                          className="text-[#6C3CE9] font-semibold hover:underline cursor-pointer"
                        >
                          Review
                        </button>
                        <button
                          type="button"
                          onClick={() => void updateIncidentReview(inc.id, 'closed')}
                          className="text-[#16A34A] font-semibold hover:underline cursor-pointer"
                        >
                          Close
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* REPORTS MODERATION */}
          {tab === 'reports' && (
            <div className="space-y-4">
              {reports.map((r) => (
                <div key={r.id} className="bg-white border border-[#E5E2F0] rounded-xl p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#6C3CE9]">
                        {r.category} · {r.city} · Reported {formatDate(r.incidentDate)}
                      </p>
                      <h3 className="text-base font-bold text-[#17152B] mt-0.5">{r.areaName}</h3>
                      <p className="text-xs text-[#645E80] mt-0.5">Submitted by {r.reporterName || 'User'}</p>
                    </div>
                    <span className="text-xs font-semibold text-[#17152B]">{statusLabel(r.status)}</span>
                  </div>
                  <p className="text-sm text-[#4A4665]">{r.description}</p>
                  {r.duplicateOfId && (
                    <p className="text-xs text-amber-800">Potential duplicate of {r.duplicateOfId}</p>
                  )}
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-[#F0EDF8]">
                    {(['under_review', 'verified', 'resolved', 'rejected'] as ReportStatus[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => void moderateReport(r.id, st)}
                        className="px-3 py-1.5 rounded-md border border-[#D8D3E8] hover:border-[#6C3CE9] text-xs font-semibold cursor-pointer"
                      >
                        Mark {statusLabel(st)}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* NOTIFICATION LOGS */}
          {tab === 'notifications' && (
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
                  {notifLogs.map((n) => (
                    <tr key={n.id}>
                      <td className="px-5 py-3">
                        <div className="font-semibold">{n.recipientName}</div>
                        <div className="font-mono text-[#8B85A3]">{n.recipientTarget}</div>
                      </td>
                      <td className="px-5 py-3 font-mono uppercase">{n.channel}</td>
                      <td className="px-5 py-3">{statusLabel(n.messageType)}</td>
                      <td className="px-5 py-3 font-semibold">{notificationStatusText(n.status, n.channel)}</td>
                      <td className="px-5 py-3 tabular-nums">{formatDateTime(n.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* FEEDBACK */}
          {tab === 'feedback' && (
            <div className="space-y-4">
              {feedbacks.map((fb) => (
                <div key={fb.id} className="bg-white border border-[#E5E2F0] rounded-xl p-5 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#6C3CE9] font-medium">
                        {statusLabel(fb.category)} · {fb.name} ({fb.email})
                      </p>
                      <h3 className="text-sm font-bold text-[#17152B] mt-0.5">{fb.subject}</h3>
                    </div>
                    <span className="text-xs font-semibold text-[#645E80]">{statusLabel(fb.status)}</span>
                  </div>
                  <p className="text-sm text-[#4A4665]">{fb.message}</p>
                  <div className="pt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => void updateFeedbackStatus(fb.id, 'reviewed')}
                      className="px-3 py-1 rounded border border-[#D8D3E8] text-xs font-semibold cursor-pointer"
                    >
                      Mark Reviewed
                    </button>
                    <button
                      type="button"
                      onClick={() => void updateFeedbackStatus(fb.id, 'resolved')}
                      className="px-3 py-1 rounded bg-[#16A34A] text-white text-xs font-semibold cursor-pointer"
                    >
                      Resolve
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* AUDIT LOGS */}
          {tab === 'audit' && (
            <div className="bg-white border border-[#E5E2F0] rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F7F5FC] text-[#645E80]">
                  <tr>
                    <th className="px-5 py-3 font-medium">Time</th>
                    <th className="px-5 py-3 font-medium">Admin</th>
                    <th className="px-5 py-3 font-medium">Action</th>
                    <th className="px-5 py-3 font-medium">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EDF8]">
                  {auditLogs.map((a) => (
                    <tr key={a.id}>
                      <td className="px-5 py-3 tabular-nums whitespace-nowrap">{formatDateTime(a.createdAt)}</td>
                      <td className="px-5 py-3 font-mono">{a.adminEmail}</td>
                      <td className="px-5 py-3 font-mono font-semibold text-[#6C3CE9]">{a.action}</td>
                      <td className="px-5 py-3">{a.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* SETTINGS */}
          {tab === 'settings' && settings && (
            <form onSubmit={saveSettings} className="max-w-2xl bg-white border border-[#E5E2F0] rounded-xl p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block text-sm">
                  <span className="font-medium">Max Contacts per User</span>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    value={settings.maxContactsPerUser}
                    onChange={(e) => setSettings({ ...settings, maxContactsPerUser: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm font-mono"
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium">Default SOS Countdown (s)</span>
                  <input
                    type="number"
                    min={0}
                    max={15}
                    value={settings.defaultCountdownSec}
                    onChange={(e) => setSettings({ ...settings, defaultCountdownSec: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm font-mono"
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium">Emergency Helpline</span>
                  <input
                    type="text"
                    value={settings.emergencyHelplineNumber}
                    onChange={(e) => setSettings({ ...settings, emergencyHelplineNumber: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm font-mono"
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium">Women Helpline</span>
                  <input
                    type="text"
                    value={settings.womenHelplineNumber}
                    onChange={(e) => setSettings({ ...settings, womenHelplineNumber: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm font-mono"
                  />
                </label>
              </div>
              <label className="flex items-center gap-2.5 text-sm cursor-pointer pt-2">
                <input
                  type="checkbox"
                  checked={settings.allowCommunityMap}
                  onChange={(e) => setSettings({ ...settings, allowCommunityMap: e.target.checked })}
                  className="accent-[#6C3CE9]"
                />
                Enable public Community Safety Map display
              </label>
              <button type="submit" className="px-5 py-2.5 rounded-lg bg-[#6C3CE9] text-white text-sm font-semibold cursor-pointer">
                Save Global Settings
              </button>
            </form>
          )}
        </main>
      </div>
    </div>
  );
}
