import { Menu, X } from 'lucide-react';
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import { useNavigate, usePathname } from '../lib/router.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { SafetyBackdrop } from './SafetyBackdrop.tsx';

const NAV_LINKS = [
  { label: 'About', href: '/about' },
  { label: 'Features', href: '/features' },
  { label: 'How It Works', href: '/how-it-works' },
  { label: 'Guidelines', href: '/safety-guidelines' },
  { label: 'Contact', href: '/contact' },
];

export function PublicLayout({ children }: { children: React.ReactNode }) {
  const nav = useNavigate();
  const pathname = usePathname();
  const { user } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const primaryActionHref = user ? (user.role === 'admin' ? '/admin' : '/app') : '/login';
  const primaryActionLabel = user ? (user.role === 'admin' ? 'Admin Panel' : 'Dashboard') : 'Get Started';

  return (
    <div className="min-h-screen flex flex-col safeher-theme-canvas text-[#17152B] relative">
      <SafetyBackdrop variant="subtle" />
      <header className="sticky top-0 z-30 bg-white/88 backdrop-blur-md border-b border-[#E5E2F0]">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => nav('/')}
            className="text-left focus-visible:outline-2 focus-visible:outline-offset-4 cursor-pointer"
          >
            <BrandLogo />
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4A4665]">
            {NAV_LINKS.map((link) => (
              <button
                key={link.href}
                type="button"
                onClick={() => nav(link.href)}
                className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#6C3CE9] ${
                  pathname === link.href ? 'text-[#6C3CE9] underline underline-offset-8 decoration-2' : ''
                }`}
              >
                {link.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => nav(primaryActionHref)}
              className="px-4 py-2 text-sm font-medium text-white bg-[#6C3CE9] hover:bg-[#5828D1] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {primaryActionLabel}
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="md:hidden p-2 rounded-lg text-[#17152B] hover:bg-[#F1EEF9]"
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="md:hidden border-t border-[#E5E2F0] bg-white px-6 py-4 flex flex-col gap-3">
            {NAV_LINKS.map((link) => (
              <button
                key={link.href}
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  nav(link.href);
                }}
                className="text-left text-sm font-medium text-[#17152B] py-1.5"
              >
                {link.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                nav('/register');
              }}
              className="text-left text-sm font-medium text-[#6C3CE9] py-1.5"
            >
              Create Account
            </button>
          </div>
        )}
      </header>

      <main className="flex-1 relative z-10">{children}</main>

      <footer className="relative z-10 overflow-hidden bg-[#17152B] text-white/80 border-t border-white/10">
        <SafetyBackdrop variant="dark" />
        <div className="relative z-10 max-w-7xl mx-auto px-6 py-14 grid grid-cols-1 md:grid-cols-4 gap-10">
          <div className="md:col-span-1 space-y-4">
            <BrandLogo light />
            <p className="text-sm leading-relaxed text-white/65">
              Personal safety coordination, trusted emergency contacts, journey check-ins, and privacy-conscious community reporting.
            </p>
            <p className="text-xs text-white/55 font-mono tabular-nums">
              Official India Helpline: 112 · Women: 181
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Platform</h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <button type="button" onClick={() => nav('/about')} className="hover:text-white cursor-pointer">
                  About SafeHer
                </button>
              </li>
              <li>
                <button type="button" onClick={() => nav('/features')} className="hover:text-white cursor-pointer">
                  Features
                </button>
              </li>
              <li>
                <button type="button" onClick={() => nav('/how-it-works')} className="hover:text-white cursor-pointer">
                  How It Works
                </button>
              </li>
              <li>
                <button type="button" onClick={() => nav('/safety-guidelines')} className="hover:text-white cursor-pointer">
                  Safety Guidelines
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Access</h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <button type="button" onClick={() => nav('/login')} className="hover:text-white cursor-pointer">
                  User Login
                </button>
              </li>
              <li>
                <button type="button" onClick={() => nav('/register')} className="hover:text-white cursor-pointer">
                  Register Account
                </button>
              </li>
              <li>
                <button type="button" onClick={() => nav('/admin-login')} className="hover:text-white cursor-pointer">
                  Administrator Login
                </button>
              </li>
              <li>
                <button type="button" onClick={() => nav('/contact')} className="hover:text-white cursor-pointer">
                  Contact Support
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white mb-4">Legal &amp; Notice</h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <button type="button" onClick={() => nav('/privacy')} className="hover:text-white cursor-pointer">
                  Privacy Policy
                </button>
              </li>
              <li>
                <button type="button" onClick={() => nav('/terms')} className="hover:text-white cursor-pointer">
                  Terms &amp; Conditions
                </button>
              </li>
            </ul>
            <p className="text-xs text-white/50 mt-5 leading-relaxed">
              SafeHer assists personal emergency coordination and does not replace official police or ambulance dispatch.
            </p>
          </div>
        </div>

        <div className="border-t border-white/10">
          <div className="max-w-7xl mx-auto px-6 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-white/50">
            <span>&copy; 2026 SafeHer Safety Platform. All rights reserved.</span>
            <span>Built for privacy-conscious personal safety demonstration.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
