import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Compass,
  MapPin,
  MessageSquare,
  PhoneCall,
  Route,
  Shield,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { PublicLayout } from '../components/PublicLayout.tsx';
import { SafetyBackdrop } from '../components/SafetyBackdrop.tsx';
import { apiFetch } from '../lib/api.ts';
import { useNavigate } from '../lib/router.ts';

export function LandingPage() {
  const nav = useNavigate();
  const [overview, setOverview] = useState<{
    guidelinesCount: number;
    verifiedCommunityReportsCount: number;
    emergencyHelpline: string;
    womenHelpline: string;
  } | null>(null);

  useEffect(() => {
    apiFetch<{
      guidelinesCount: number;
      verifiedCommunityReportsCount: number;
      emergencyHelpline: string;
      womenHelpline: string;
    }>('/api/public/overview')
      .then(setOverview)
      .catch(() => null);
  }, []);

  return (
    <PublicLayout>
      {/* Hero Section */}
      <section className="relative overflow-hidden safeher-hero-surface border-b border-[#E5E2F0]">
        <SafetyBackdrop variant="hero" />
        <div className="relative z-10 max-w-7xl mx-auto px-6 py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm font-medium text-[#6C3CE9] mb-4">
              Personal Safety &amp; Emergency SOS Platform
            </p>
            <h1
              className="text-[#17152B] font-bold tracking-tight leading-[1.1] text-balance"
              style={{ fontSize: 'clamp(2.35rem, 4.2vw, 3.6rem)' }}
            >
              Your Safety. Your Power. Our Priority.
            </h1>
            <p className="mt-6 text-base lg:text-lg text-[#4A4665] leading-relaxed max-w-xl">
              Trigger a structured emergency SOS alert in seconds, share browser GPS coordinates with trusted contacts, monitor evening journeys, and review community safety reports without compromising your privacy.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => nav('/register')}
                className="px-6 py-3 text-sm font-semibold text-white bg-[#6C3CE9] hover:bg-[#5828D1] rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                Get Started
                <ArrowRight size={16} />
              </button>
              <a
                href={`tel:${overview?.emergencyHelpline || '112'}`}
                className="px-5 py-3 text-sm font-semibold text-[#E53935] border border-[#E53935]/30 hover:bg-[#E53935]/5 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap"
              >
                <PhoneCall size={16} />
                Dial {overview?.emergencyHelpline || '112'} Emergency
              </a>
            </div>

            <div className="mt-10 pt-6 border-t border-[#E5E2F0] flex flex-wrap items-center gap-x-8 gap-y-3 text-xs text-[#645E80]">
              <span>Browser Geolocation API</span>
              <span aria-hidden="true">·</span>
              <span>OpenStreetMap &amp; Leaflet</span>
              <span aria-hidden="true">·</span>
              <span>Scoped Guardian Links</span>
            </div>
          </div>

          <div className="lg:col-span-6 relative">
            <div className="relative h-full min-h-[340px] lg:min-h-[460px] rounded-2xl overflow-hidden bg-[#17152B]">
              <img
                src="/src/assets/images/safeher_hero_1797917677292.jpg"
                alt="Young woman walking confidently along a brightly lit city promenade at dusk"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#17152B]/85 via-[#17152B]/20 to-transparent" />
              <div className="absolute bottom-6 left-6 right-6 text-white">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-white/75 mb-1">Emergency SOS Workflow</p>
                    <p className="text-lg font-semibold leading-snug">
                      5-second cancelable countdown, unique incident ID, and instant map link.
                    </p>
                  </div>
                  <div className="shrink-0 h-14 w-14 rounded-full bg-[#E53935] text-white font-bold text-sm flex items-center justify-center border-4 border-white/25">
                    SOS
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Proof Strip */}
      <section className="bg-white/75 backdrop-blur-sm border-b border-[#E5E2F0]">
        <div className="max-w-7xl mx-auto px-6 py-8 grid grid-cols-2 md:grid-cols-4 gap-6">
          <div>
            <p className="text-2xl font-bold text-[#17152B] font-mono tabular-nums">
              {overview?.emergencyHelpline || '112'}
            </p>
            <p className="text-xs text-[#645E80] mt-1">National emergency helpline (India)</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-[#17152B] font-mono tabular-nums">
              {overview?.womenHelpline || '181'}
            </p>
            <p className="text-xs text-[#645E80] mt-1">24x7 women support helpline</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-[#17152B] font-mono tabular-nums">
              {overview ? overview.verifiedCommunityReportsCount : '—'}
            </p>
            <p className="text-xs text-[#645E80] mt-1">Verified community safety reports</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-[#17152B] font-mono tabular-nums">
              {overview ? overview.guidelinesCount : '—'}
            </p>
            <p className="text-xs text-[#645E80] mt-1">Published safety guideline briefs</p>
          </div>
        </div>
      </section>

      {/* Asymmetric Feature Overview */}
      <section className="max-w-7xl mx-auto px-6 py-20">
        <div className="max-w-2xl mb-14">
          <h2 className="text-3xl font-bold tracking-tight text-[#17152B] text-balance">
            Built for clear action during stressful moments.
          </h2>
          <p className="mt-3 text-base text-[#4A4665] leading-relaxed">
            Every workflow stays honest about GPS availability, browser permissions, and message delivery status so you always know what was actually sent.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <article className="md:col-span-2 bg-white border border-[#E5E2F0] rounded-xl p-8 flex flex-col justify-between">
            <div>
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#E53935]/10 text-[#E53935] mb-5">
                <AlertTriangle size={20} />
              </span>
              <h3 className="text-xl font-bold text-[#17152B]">01. Emergency SOS &amp; Incident Record</h3>
              <p className="mt-3 text-sm text-[#4A4665] leading-relaxed max-w-xl">
                Pressing SOS opens a configurable countdown to avoid accidental alerts, with an immediate trigger option. SafeHer saves a unique incident code, attaches GPS coordinates when permitted, and generates a scoped guardian link plus SMS/email fallback actions.
              </p>
            </div>
            <div className="mt-8 pt-5 border-t border-[#E5E2F0] flex flex-wrap gap-6 text-xs text-[#645E80]">
              <span>Truthful delivery states</span>
              <span aria-hidden="true">·</span>
              <span>Optional shake &amp; voice triggers</span>
              <span aria-hidden="true">·</span>
              <span>One-tap safe resolution</span>
            </div>
          </article>

          <article className="bg-white border border-[#E5E2F0] rounded-xl p-8 flex flex-col justify-between">
            <div>
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#6C3CE9]/10 text-[#6C3CE9] mb-5">
                <Users size={20} />
              </span>
              <h3 className="text-lg font-bold text-[#17152B]">02. Trusted Guardians</h3>
              <p className="mt-3 text-sm text-[#4A4665] leading-relaxed">
                Manage priority emergency contacts. Secure links show only the active incident and live coordinates—never full account data or past history.
              </p>
            </div>
          </article>

          <article className="bg-white border border-[#E5E2F0] rounded-xl overflow-hidden flex flex-col">
            <div className="h-44 overflow-hidden bg-[#17152B]">
              <img
                src="/src/assets/images/safeher_journey_1797917677202.jpg"
                alt="Woman checking her evening journey route from a brightly lit cafe"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 flex-1">
              <div className="flex items-center gap-2 text-[#6C3CE9] mb-2">
                <Route size={17} />
                <span className="text-xs font-semibold">03. Smart Journey Monitoring</span>
              </div>
              <p className="text-sm text-[#4A4665] leading-relaxed">
                Plan routes with expected arrival times and grace periods. Missed check-ins flag the journey as unconfirmed rather than assuming an emergency.
              </p>
            </div>
          </article>

          <article className="bg-white border border-[#E5E2F0] rounded-xl overflow-hidden flex flex-col">
            <div className="h-44 overflow-hidden bg-[#17152B]">
              <img
                src="/src/assets/images/safeher_community_1797917677369.jpg"
                alt="Brightly lit urban pedestrian plaza at evening"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 flex-1">
              <div className="flex items-center gap-2 text-[#6C3CE9] mb-2">
                <MapPin size={17} />
                <span className="text-xs font-semibold">04. Community Safety Map</span>
              </div>
              <p className="text-sm text-[#4A4665] leading-relaxed">
                Moderated reports highlight poor lighting or isolated stretches using approximate locations only. Never exposes reporter identities.
              </p>
            </div>
          </article>

          <article className="bg-white border border-[#E5E2F0] rounded-xl p-6 flex flex-col justify-between gap-6">
            <div>
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#16A34A]/10 text-[#16A34A] mb-4">
                <Compass size={20} />
              </span>
              <h3 className="text-lg font-bold text-[#17152B]">05. Nearby Services &amp; AI Guidance</h3>
              <p className="mt-2.5 text-sm text-[#4A4665] leading-relaxed">
                Locate nearby police stations and hospitals via OpenStreetMap Overpass data, and ask the Safety Assistant immediate personal safety questions.
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-[#645E80] pt-4 border-t border-[#E5E2F0]">
              <span className="inline-flex items-center gap-1.5"><MessageSquare size={14} /> Safety Assistant</span>
              <span className="inline-flex items-center gap-1.5"><Bell size={14} /> Notification Logs</span>
            </div>
          </article>
        </div>
      </section>

      {/* How It Works */}
      <section className="bg-white/80 backdrop-blur-sm border-y border-[#E5E2F0]">
        <div className="max-w-7xl mx-auto px-6 py-20">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
            <div>
              <h2 className="text-3xl font-bold tracking-tight text-[#17152B]">How SafeHer works</h2>
              <p className="mt-2 text-sm text-[#4A4665]">Three calm steps from setup to emergency coordination.</p>
            </div>
            <button
              type="button"
              onClick={() => nav('/how-it-works')}
              className="text-sm font-semibold text-[#6C3CE9] hover:underline cursor-pointer whitespace-nowrap"
            >
              Read full workflow
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="pt-6 border-t border-[#17152B]">
              <p className="font-mono text-sm text-[#6C3CE9] tabular-nums mb-2">Step 01</p>
              <h3 className="text-lg font-semibold text-[#17152B]">Register &amp; configure contacts</h3>
              <p className="mt-2 text-sm text-[#4A4665] leading-relaxed">
                Create an encrypted account, add trusted emergency contacts with phone numbers or emails, and review privacy controls.
              </p>
            </div>
            <div className="pt-6 border-t border-[#17152B]">
              <p className="font-mono text-sm text-[#6C3CE9] tabular-nums mb-2">Step 02</p>
              <h3 className="text-lg font-semibold text-[#17152B]">Monitor journeys or trigger SOS</h3>
              <p className="mt-2 text-sm text-[#4A4665] leading-relaxed">
                Start a journey check-in plan for solo commutes. In urgent situations, activate SOS—even if GPS permission is denied or unavailable.
              </p>
            </div>
            <div className="pt-6 border-t border-[#17152B]">
              <p className="font-mono text-sm text-[#6C3CE9] tabular-nums mb-2">Step 03</p>
              <h3 className="text-lg font-semibold text-[#17152B]">Coordinate &amp; mark yourself safe</h3>
              <p className="mt-2 text-sm text-[#4A4665] leading-relaxed">
                Guardians acknowledge via the secure incident link. Once safe, resolve the alert to immediately stop location updates.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Safety Awareness CTA */}
      <section className="max-w-7xl mx-auto px-6 py-20">
        <div className="relative overflow-hidden bg-[#17152B] text-white rounded-2xl p-10 lg:p-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <SafetyBackdrop variant="dark" />
          <div className="relative z-10 lg:col-span-8">
            <span className="inline-flex items-center gap-2 text-xs font-medium text-[#EC4899] mb-3">
              <Shield size={15} />
              Privacy &amp; Safety First
            </span>
            <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-balance">
              Ready to test the full safety dashboard and emergency workflow?
            </h2>
            <p className="mt-3 text-sm text-white/70 leading-relaxed max-w-2xl">
              Sign in with the demo account on the login page or register your own profile to test SOS alerts, Leaflet GPS tracking, journey check-ins, and the administrator analytics console.
            </p>
          </div>
          <div className="relative z-10 lg:col-span-4 flex flex-wrap lg:justify-end gap-3">
            <button
              type="button"
              onClick={() => nav('/register')}
              className="px-6 py-3 text-sm font-semibold text-white bg-[#6C3CE9] hover:bg-[#5828D1] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => nav('/login')}
              className="px-5 py-3 text-sm font-semibold text-white border border-white/25 hover:bg-white/10 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Sign In
            </button>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
