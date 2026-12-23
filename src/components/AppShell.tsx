import {
  AlertTriangle,
  Bell,
  BookOpen,
  Compass,
  FileWarning,
  History,
  LayoutDashboard,
  Lock,
  LogOut,
  Map,
  MapPin,
  Menu,
  MessageSquare,
  MessageSquarePlus,
  Navigation,
  PhoneIncoming,
  Route,
  Settings,
  User,
  Users,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import { useNavigate, usePathname } from '../lib/router.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { SafetyBackdrop } from './SafetyBackdrop.tsx';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ size?: number }>;
  danger?: boolean;
}

const USER_NAV: NavItem[] = [
  { label: 'Dashboard', href: '/app', icon: LayoutDashboard },
  { label: 'SOS Emergency', href: '/app/sos', icon: AlertTriangle, danger: true },
  { label: 'Emergency Contacts', href: '/app/contacts', icon: Users },
  { label: 'Live Location', href: '/app/tracking', icon: MapPin },
  { label: 'Journey Monitor', href: '/app/journeys', icon: Route },
  { label: 'Safe Routes', href: '/app/safe-routes', icon: Navigation },
  { label: 'Fake Call', href: '/app/fake-call', icon: PhoneIncoming },
  { label: 'Evidence Vault', href: '/app/vault', icon: Lock },
  { label: 'Emergency History', href: '/app/history', icon: History },
  { label: 'Report Unsafe Area', href: '/app/report', icon: FileWarning },
  { label: 'Community Heatmap', href: '/app/community-map', icon: Map },
  { label: 'Nearby Services', href: '/app/nearby', icon: Compass },
  { label: 'AI Safety Assistant', href: '/app/assistant', icon: MessageSquare },
  { label: 'Safety Guidelines', href: '/app/guidelines', icon: BookOpen },
  { label: 'Notifications', href: '/app/notifications', icon: Bell },
  { label: 'Feedback', href: '/app/feedback', icon: MessageSquarePlus },
  { label: 'My Profile', href: '/app/profile', icon: User },
  { label: 'Settings', href: '/app/settings', icon: Settings },
];

export function AppShell({
  title,
  breadcrumb,
  actions,
  children,
}: {
  title: string;
  breadcrumb?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  async function handleLogout() {
    await logout();
    nav('/');
  }

  const sidebarContent = (
    <div className="flex flex-col h-full safeher-sidebar-pattern text-white">
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
        <button type="button" onClick={() => nav('/')} className="cursor-pointer">
          <BrandLogo light size="sm" />
        </button>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1 text-white/70 hover:text-white"
          aria-label="Close sidebar"
        >
          <X size={18} />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
        {USER_NAV.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <button
              key={item.href}
              type="button"
              onClick={() => {
                setSidebarOpen(false);
                nav(item.href);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors text-left cursor-pointer whitespace-nowrap ${
                active
                  ? item.danger
                    ? 'bg-[#E53935] text-white'
                    : 'bg-[#6C3CE9] text-white'
                  : item.danger
                    ? 'text-[#FCA5A5] hover:bg-[#E53935]/15'
                    : 'text-white/75 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon size={16} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-white/10 space-y-2">
        {user?.role === 'admin' && (
          <button
            type="button"
            onClick={() => nav('/admin')}
            className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium text-white/80 hover:bg-white/10 cursor-pointer"
          >
            Switch to Admin Panel
          </button>
        )}
        <div className="px-3 py-1.5 text-xs text-white/60 truncate">{user?.email}</div>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-white/80 hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <LogOut size={16} />
          Logout
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex safeher-theme-canvas text-[#17152B] relative">
      <SafetyBackdrop variant="workspace" />
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen z-20">{sidebarContent}</aside>

      {/* Mobile drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full">{sidebarContent}</div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="flex-1 bg-black/50"
            aria-label="Close navigation backdrop"
          />
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        <header className="sticky top-0 z-20 h-16 bg-white/88 backdrop-blur-md border-b border-[#E5E2F0] px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg hover:bg-[#F1EEF9] text-[#17152B]"
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>
            <div className="min-w-0">
              {breadcrumb && <p className="text-xs text-[#645E80] truncate">{breadcrumb}</p>}
              <h1 className="text-base sm:text-lg font-bold text-[#17152B] truncate">{title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {actions}
            {pathname !== '/app/sos' && (
              <button
                type="button"
                onClick={() => nav('/app/sos')}
                className="px-3.5 py-2 rounded-lg bg-[#E53935] hover:bg-[#C62828] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                SOS Alert
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
