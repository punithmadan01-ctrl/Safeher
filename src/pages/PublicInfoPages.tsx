import { AlertCircle, CheckCircle2, PhoneCall } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { PublicLayout } from '../components/PublicLayout.tsx';
import { apiFetch } from '../lib/api.ts';
import { useNavigate } from '../lib/router.ts';
import type { SafetyGuideline } from '../types.ts';

export function AboutPage() {
  const nav = useNavigate();
  return (
    <PublicLayout>
      <section className="max-w-4xl mx-auto px-6 py-16">
        <p className="text-sm font-medium text-[#6C3CE9] mb-2">About SafeHer</p>
        <h1 className="text-4xl font-bold tracking-tight text-[#17152B] text-balance">
          A practical, privacy-first personal safety platform.
        </h1>
        <div className="mt-8 space-y-6 text-base text-[#4A4665] leading-relaxed">
          <p>
            SafeHer is a full-stack women safety and emergency SOS management system built to connect rapid emergency coordination with everyday commute awareness. Designed with real security and ethical privacy boundaries, the platform avoids covert tracking, fake delivery claims, and unrestricted data sharing.
          </p>
          <p>
            Registered users can maintain trusted emergency contacts, trigger structured SOS incidents with optional GPS coordinates, monitor planned journeys with grace-period check-ins, report poorly lit or unsafe public spaces, and query a reviewed AI safety guidance assistant.
          </p>
          <div className="bg-white border border-[#E5E2F0] rounded-xl p-6 mt-8">
            <h2 className="text-lg font-semibold text-[#17152B] mb-3">Important Safety Scope</h2>
            <ul className="space-y-2.5 text-sm text-[#4A4665]">
              <li>• SafeHer does not directly dispatch police or ambulance services unless formally integrated with authorities.</li>
              <li>• In life-safety emergencies, always call 112 (India National Emergency Helpline) or 1091 directly.</li>
              <li>• Browser-based GPS tracking works only while permission is granted and the tab remains active.</li>
              <li>• Guardian links grant strictly scoped access to the active emergency session—never personal account history.</li>
            </ul>
          </div>
          <div className="pt-4">
            <button
              type="button"
              onClick={() => nav('/register')}
              className="px-6 py-3 text-sm font-semibold text-white bg-[#6C3CE9] hover:bg-[#5828D1] rounded-lg cursor-pointer"
            >
              Create Your Account
            </button>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}

export function FeaturesPage() {
  const modules = [
    {
      title: '01. Emergency SOS & Countdown',
      desc: 'Large touch-friendly red SOS button, configurable 0–15 second countdown against accidental triggers, immediate activation option, unique incident code, and one-tap resolution.',
    },
    {
      title: '02. Live GPS & OpenStreetMap Tracking',
      desc: 'Browser Geolocation API with accuracy circle, latitude/longitude readout, OpenStreetMap share URL, and clear error states when permission is denied or unavailable.',
    },
    {
      title: '03. Trusted Emergency Contacts',
      desc: 'Add, edit, delete, prioritize, mark primary, verify in demo mode, and log test notifications with duplicate phone prevention and per-user contact limits.',
    },
    {
      title: '04. Smart Journey Monitoring',
      desc: 'Plan origin, destination, departure, arrival, and grace period. Confirm safe arrival or escalate missed check-ins clearly marked as unconfirmed journeys.',
    },
    {
      title: '05. Community Safety Map & Reporting',
      desc: 'Submit unsafe area reports with optional evidence upload, duplicate detection, admin moderation queue, and privacy-rounded approximate public map coordinates.',
    },
    {
      title: '06. Nearby Emergency Services',
      desc: 'Live OpenStreetMap Overpass query for nearby police stations, hospitals, and emergency clinics with distance calculation and navigation links.',
    },
    {
      title: '07. Optional Shake & Voice Triggers',
      desc: 'DeviceMotion shake detection and Web Speech API keyword detection ("help me", "emergency", "bachao", "madad") disabled by default with explicit opt-in.',
    },
    {
      title: '08. AI Safety Assistant',
      desc: 'Immediate danger classifier prioritised before chat, reviewed rule-based app guidance, and server-side Gemini AI assistance when configured.',
    },
    {
      title: '09. Role-Based Admin Console',
      desc: 'Manage user accounts, review SOS incident statuses, moderate unsafe reports, track notification delivery logs, inspect audit logs, and export CSV reports.',
    },
  ];
  return (
    <PublicLayout>
      <section className="max-w-7xl mx-auto px-6 py-16">
        <p className="text-sm font-medium text-[#6C3CE9] mb-2">System Modules</p>
        <h1 className="text-4xl font-bold tracking-tight text-[#17152B] mb-10">Platform Features</h1>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {modules.map((m) => (
            <div key={m.title} className="bg-white border border-[#E5E2F0] rounded-xl p-6">
              <h2 className="text-base font-bold text-[#17152B]">{m.title}</h2>
              <p className="mt-2.5 text-sm text-[#4A4665] leading-relaxed">{m.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </PublicLayout>
  );
}

export function HowItWorksPage() {
  const steps = [
    ['Step 1', 'Account Registration & Privacy Setup', 'Sign up with hashed scrypt passwords, provide emergency contact consent, and configure countdown and location intervals.'],
    ['Step 2', 'Add Trusted Emergency Contacts', 'Store family or friend numbers and emails. Verify details and set your primary guardian contact.'],
    ['Step 3', 'Plan Journeys or Activate SOS', 'Before solo travel, create a Journey Monitoring record. If unsafe, press SOS—SafeHer creates an incident even if GPS is unavailable.'],
    ['Step 4', 'Honest Notification Logging & Fallback', 'Because no paid SMS gateway is mandatory, SafeHer logs email payloads in demo mode and provides instant SMS URI, mailto, and call buttons.'],
    ['Step 5', 'Scoped Guardian Acknowledgement', 'Share the incident link with trusted contacts so they can view current emergency coordinates and submit an acknowledgement.'],
    ['Step 6', 'Mark Safe & Automatic Tracking Stop', 'When the situation ends, mark yourself safe. Location tracking stops immediately and contacts receive the resolution notice.'],
  ];
  return (
    <PublicLayout>
      <section className="max-w-4xl mx-auto px-6 py-16">
        <p className="text-sm font-medium text-[#6C3CE9] mb-2">Workflow Guide</p>
        <h1 className="text-4xl font-bold tracking-tight text-[#17152B] mb-10">How SafeHer Works</h1>
        <div className="space-y-4">
          {steps.map(([num, title, desc]) => (
            <div key={num} className="bg-white border border-[#E5E2F0] rounded-xl p-6 flex flex-col sm:flex-row gap-4 sm:gap-8">
              <span className="font-mono text-sm font-semibold text-[#6C3CE9] shrink-0 w-20">{num}</span>
              <div>
                <h2 className="text-lg font-semibold text-[#17152B]">{title}</h2>
                <p className="mt-1.5 text-sm text-[#4A4665] leading-relaxed">{desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </PublicLayout>
  );
}

export function PublicGuidelinesPage() {
  const [guidelines, setGuidelines] = useState<SafetyGuideline[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<{ guidelines: SafetyGuideline[] }>('/api/public/guidelines')
      .then((d) => setGuidelines(d.guidelines))
      .catch((e) => setError(e instanceof Error ? e.message : 'Unable to load guidelines.'));
  }, []);

  return (
    <PublicLayout>
      <section className="max-w-5xl mx-auto px-6 py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-sm font-medium text-[#6C3CE9] mb-2">Safety Awareness</p>
            <h1 className="text-4xl font-bold tracking-tight text-[#17152B]">Safety Guidelines &amp; Helplines</h1>
          </div>
          <a
            href="tel:112"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#E53935] text-white text-sm font-semibold whitespace-nowrap shrink-0"
          >
            <PhoneCall size={16} />
            Call 112 Now
          </a>
        </div>
        {error && (
          <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-center gap-2">
            <AlertCircle size={16} />
            {error}
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {guidelines.map((g) => (
            <article key={g.id} className="bg-white border border-[#E5E2F0] rounded-xl p-6">
              <p className="text-xs font-medium text-[#6C3CE9] mb-2">{g.category}</p>
              <h2 className="text-lg font-bold text-[#17152B]">{g.title}</h2>
              <p className="mt-2 text-sm text-[#4A4665] leading-relaxed">{g.content}</p>
              <ul className="mt-4 pt-4 border-t border-[#E5E2F0] space-y-2 text-xs text-[#17152B]">
                {g.emergencySteps.map((s, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {idx + 1}. {s}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>
    </PublicLayout>
  );
}

export function ContactPage() {
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState('');
  const [error, setError] = useState('');

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setDone('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/public/contact', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setDone(res.message);
      setForm({ name: '', email: '', subject: '', message: '' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PublicLayout>
      <section className="max-w-3xl mx-auto px-6 py-16">
        <p className="text-sm font-medium text-[#6C3CE9] mb-2">Support &amp; Inquiries</p>
        <h1 className="text-4xl font-bold tracking-tight text-[#17152B]">Contact SafeHer</h1>
        <p className="mt-3 text-sm text-[#4A4665]">
          Send general feedback or platform questions below. For urgent personal danger, do not use this form—dial 112 immediately.
        </p>

        <form onSubmit={onSubmit} className="mt-8 bg-white border border-[#E5E2F0] rounded-xl p-8 space-y-5">
          {error && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>
          )}
          {done && (
            <div className="p-3.5 rounded-lg bg-green-50 border border-green-200 text-sm text-green-800 flex items-center gap-2">
              <CheckCircle2 size={16} />
              {done}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-[#17152B]">Full Name</span>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3.5 py-2.5 text-sm focus:border-[#6C3CE9] focus:outline-none"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-[#17152B]">Email Address</span>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3.5 py-2.5 text-sm focus:border-[#6C3CE9] focus:outline-none"
              />
            </label>
          </div>
          <label className="block text-sm">
            <span className="font-medium text-[#17152B]">Subject</span>
            <input
              type="text"
              required
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3.5 py-2.5 text-sm focus:border-[#6C3CE9] focus:outline-none"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-[#17152B]">Message</span>
            <textarea
              required
              rows={5}
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3.5 py-2.5 text-sm focus:border-[#6C3CE9] focus:outline-none"
            />
          </label>
          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-2.5 rounded-lg bg-[#6C3CE9] hover:bg-[#5828D1] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
          >
            {submitting ? 'Sending...' : 'Submit Message'}
          </button>
        </form>
      </section>
    </PublicLayout>
  );
}

export function LegalPage({ type }: { type: 'privacy' | 'terms' }) {
  const isPrivacy = type === 'privacy';
  return (
    <PublicLayout>
      <section className="max-w-3xl mx-auto px-6 py-16">
        <p className="text-sm font-medium text-[#6C3CE9] mb-2">Legal Information</p>
        <h1 className="text-4xl font-bold tracking-tight text-[#17152B] mb-8">
          {isPrivacy ? 'Privacy Policy' : 'Terms and Conditions'}
        </h1>
        <div className="bg-white border border-[#E5E2F0] rounded-xl p-8 space-y-5 text-sm text-[#4A4665] leading-relaxed">
          {isPrivacy ? (
            <>
              <p>SafeHer collects only the data necessary to operate personal safety coordination, emergency SOS logging, journey check-ins, and moderated community safety reports.</p>
              <p><strong>Location Privacy:</strong> Browser GPS coordinates are requested only with explicit user permission and stopped automatically when an SOS session is ended. Community safety reports displayed publicly use rounded approximate coordinates and never disclose reporter names or personal contact details.</p>
              <p><strong>Guardian Access:</strong> Secure emergency links grant scoped access strictly to the active incident status, available coordinates, and acknowledgement action—never full account access or unrelated history.</p>
              <p><strong>No Covert Surveillance:</strong> Optional shake detection and voice activation are disabled by default, require explicit permission, display clear active indicators, and do not secretly record or upload continuous audio.</p>
              <p><strong>Security:</strong> Passwords are stored using salted scrypt cryptographic hashes. Sessions use secure server-verified tokens and role-based access control.</p>
            </>
          ) : (
            <>
              <p>By creating a SafeHer account, you agree to use the platform responsibly for genuine personal safety coordination and community awareness.</p>
              <p><strong>No Replacement for Emergency Services:</strong> SafeHer is a supplementary coordination tool. It does not guarantee automatic police dispatch, ambulance arrival, or external SMS delivery when gateways are not configured. Always contact 112 during urgent emergencies.</p>
              <p><strong>Community Reports:</strong> Unsafe area submissions must be truthful and free of personal accusations or defamatory details. Administrators review, approve, reject, or resolve reports according to safety moderation guidelines.</p>
              <p><strong>Account Misuse:</strong> Fraudulent SOS abuse or abusive reporting may result in account suspension following administrative review.</p>
            </>
          )}
        </div>
      </section>
    </PublicLayout>
  );
}
