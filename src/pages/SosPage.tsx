import {
  AlertTriangle,
  ArrowUpCircle,
  CheckCircle2,
  Copy,
  ExternalLink,
  EyeOff,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Mic,
  MicOff,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppShell } from '../components/AppShell.tsx';
import { LeafletMap } from '../components/LeafletMap.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { apiFetch } from '../lib/api.ts';
import {
  buildEmergencySmsText,
  buildMailtoHref,
  buildSmsHref,
  buildWhatsAppHref,
  buildTelHref,
  formatDateTime,
  getBrowserPosition,
  isMobileDevice,
  maskPhoneNumber,
  notificationStatusText,
} from '../lib/format.ts';
import { useNavigate } from '../lib/router.ts';
import type { EmergencyContact, EmergencyIncident } from '../types.ts';

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const VOICE_KEYWORDS = ['help me', 'i need help', 'emergency', 'bachao', 'madad'];

export function SosPage() {
  const { user, privacy } = useAuth();
  const nav = useNavigate();

  const [active, setActive] = useState<EmergencyIncident | null>(null);
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [smsConfigured, setSmsConfigured] = useState<boolean>(true);
  const [loading, setLoading] = useState(true);
  const [retryingLogId, setRetryingLogId] = useState<string | null>(null);
  const [refreshingLog, setRefreshingLog] = useState(false);
  const [showCall112Tip, setShowCall112Tip] = useState(false);
  const [confirmResolve, setConfirmResolve] = useState<'resolved' | 'cancelled' | null>(null);
  const [emergencyType, setEmergencyType] = useState('Emergency SOS Alert');
  const [countdown, setCountdown] = useState<number | null>(null);
  const [activationMethod, setActivationMethod] = useState<'manual' | 'shake' | 'voice' | 'secret_gesture'>('manual');
  const [gpsText, setGpsText] = useState<string>('Checking location availability...');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [updatingLoc, setUpdatingLoc] = useState(false);
  const [autoTrack, setAutoTrack] = useState(false);
  const [voiceActive, setVoiceActive] = useState(false);
  const [shakeActive, setShakeActive] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedContactId, setCopiedContactId] = useState<string | null>(null);
  const [callModal, setCallModal] = useState<{ name: string; phone: string; telHref: string } | null>(null);
  const [modalCopied, setModalCopied] = useState(false);
  const [discreetMode, setDiscreetMode] = useState(false);
  const [decoyNote, setDecoyNote] = useState(
    'Exam Prep Notes — Unit 4\n- Review DBMS normalization (1NF, 2NF, 3NF)\n- Finish software testing lab sheet by Friday\n- Library books due next Tuesday',
  );
  const [pinInput, setPinInput] = useState('');
  const [showPinCancel, setShowPinCancel] = useState(false);
  const [escalating, setEscalating] = useState(false);

  const timerRef = useRef<number | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const tapTimesRef = useRef<number[]>([]);
  const shiftTimesRef = useRef<number[]>([]);

  const loadState = useCallback(async () => {
    try {
      const [activeRes, contactRes] = await Promise.all([
        apiFetch<{ active: EmergencyIncident | null; smsConfigured?: boolean }>('/api/sos/active'),
        apiFetch<{ contacts: EmergencyContact[] }>('/api/contacts'),
      ]);
      setActive(activeRes.active);
      setContacts(contactRes.contacts);
      if (typeof activeRes.smsConfigured === 'boolean') {
        setSmsConfigured(activeRes.smsConfigured);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load SOS state.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadState();
    if (!('geolocation' in navigator)) {
      setGpsText('Geolocation unsupported by this browser. You can still trigger SOS.');
    } else if ('permissions' in navigator && typeof navigator.permissions.query === 'function') {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((p) => {
          if (p.state === 'granted') setGpsText('GPS permission granted.');
          else if (p.state === 'denied') setGpsText('GPS permission denied. SOS still works without coordinates.');
          else setGpsText('GPS will request permission when you activate SOS.');
        })
        .catch(() => setGpsText('GPS ready (permission prompt may appear).'));
    } else {
      setGpsText('GPS ready.');
    }
  }, [loadState]);

  const triggerSosNow = useCallback(
    async (method: 'manual' | 'shake' | 'voice' | 'secret_gesture' = 'manual') => {
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setCountdown(null);
      setError('');
      setNotice('');

      let coords: { latitude: number | null; longitude: number | null; accuracy: number | null } = {
        latitude: null,
        longitude: null,
        accuracy: null,
      };
      try {
        const pos = await getBrowserPosition(7000);
        coords = pos;
      } catch (gpsErr) {
        setNotice(
          gpsErr instanceof Error
            ? `${gpsErr.message} Proceeding with SOS without GPS coordinates.`
            : 'GPS unavailable. Proceeding with SOS.',
        );
      }

      try {
        const res = await apiFetch<{ incident: EmergencyIncident }>('/api/sos/activate', {
          method: 'POST',
          body: JSON.stringify({
            emergencyType,
            activationMethod: method,
            ...coords,
          }),
        });
        setActive(res.incident);
        setAutoTrack(Boolean(coords.latitude !== null));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to activate SOS.');
        void loadState();
      }
    },
    [emergencyType, loadState],
  );

  const startCountdown = useCallback(
    (method: 'manual' | 'shake' | 'voice' | 'secret_gesture' = 'manual') => {
      if (active) return;
      const secs = privacy?.sosCountdownSec ?? 5;
      setActivationMethod(method);
      if (secs <= 0) {
        void triggerSosNow(method);
        return;
      }
      setCountdown(secs);
      if (timerRef.current) window.clearInterval(timerRef.current);
      timerRef.current = window.setInterval(() => {
        setCountdown((prev) => {
          if (prev === null) return null;
          if (prev <= 1) {
            if (timerRef.current) {
              window.clearInterval(timerRef.current);
              timerRef.current = null;
            }
            void triggerSosNow(method);
            return null;
          }
          return prev - 1;
        });
      }, 1000);
    },
    [active, privacy?.sosCountdownSec, triggerSosNow],
  );

  function cancelCountdown(bypassPin = false) {
    const requiredPin = (privacy?.discreetCancelPin || '').trim();
    if (!bypassPin && requiredPin.length >= 4) {
      setShowPinCancel(true);
      setPinInput('');
      return;
    }
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setCountdown(null);
    setShowPinCancel(false);
    setPinInput('');
    setNotice('SOS countdown cancelled. No emergency alert was created.');
  }

  function submitPinCancel() {
    const requiredPin = (privacy?.discreetCancelPin || '').trim();
    if (pinInput.trim() === requiredPin) {
      cancelCountdown(true);
    } else {
      setError('Incorrect cancellation PIN. Countdown continues.');
      setPinInput('');
    }
  }

  function handleDecoyTripleTap() {
    if (privacy?.discreetTripleTapEnabled === false) return;
    const now = Date.now();
    const recent = tapTimesRef.current.filter((t) => now - t < 1800);
    recent.push(now);
    tapTimesRef.current = recent;
    if (recent.length >= 3) {
      tapTimesRef.current = [];
      if (!active && countdown === null) {
        startCountdown('secret_gesture');
      }
    }
  }

  async function escalateEmergency() {
    if (!active) return;
    const currentTier = active.escalationTier ?? 1;
    if (currentTier >= 3) return;
    setEscalating(true);
    setError('');
    try {
      const res = await apiFetch<{ incident: EmergencyIncident }>(`/api/sos/${active.id}/escalate`, {
        method: 'POST',
        body: JSON.stringify({ tier: currentTier + 1 }),
      });
      setActive(res.incident);
      setNotice(`Emergency escalated to Tier ${currentTier + 1}. Additional contacts logged.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to escalate emergency.');
    } finally {
      setEscalating(false);
    }
  }

  const refreshLocation = useCallback(async () => {
    if (!active) return;
    setUpdatingLoc(true);
    setError('');
    try {
      const pos = await getBrowserPosition(10000);
      const res = await apiFetch<{ incident: EmergencyIncident }>(`/api/sos/${active.id}/location`, {
        method: 'POST',
        body: JSON.stringify(pos),
      });
      setActive(res.incident);
      setNotice(`Location updated (${pos.latitude.toFixed(5)}, ${pos.longitude.toFixed(5)}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update location.');
    } finally {
      setUpdatingLoc(false);
    }
  }, [active]);

  // Interval tracking during active emergency
  useEffect(() => {
    if (!active || !autoTrack) return;
    const intervalMs = Math.max(5, privacy?.locationUpdateIntervalSec ?? 15) * 1000;
    const id = window.setInterval(() => {
      void refreshLocation();
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [active, autoTrack, privacy?.locationUpdateIntervalSec, refreshLocation]);

  // Optional DeviceMotion Shake Detection
  useEffect(() => {
    if (!shakeActive || active) return;
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) {
      setError('Device motion API is not supported on this device/browser.');
      setShakeActive(false);
      return;
    }
    const threshold = privacy?.shakeThreshold ?? 22;
    let lastHit = 0;
    let hits = 0;
    const handler = (event: DeviceMotionEvent) => {
      const acc = event.accelerationIncludingGravity;
      if (!acc) return;
      const magnitude = Math.sqrt((acc.x || 0) ** 2 + (acc.y || 0) ** 2 + (acc.z || 0) ** 2);
      if (magnitude > threshold) {
        const now = Date.now();
        // Ignore rapid sensor ticks from the same single shake gesture
        if (now - lastHit < 300) return;
        if (now - lastHit <= 2500) {
          hits += 1;
        } else {
          hits = 1;
        }
        lastHit = now;
        if (hits >= 3) {
          hits = 0;
          lastHit = 0;
          startCountdown('shake');
        }
      }
    };
    window.addEventListener('devicemotion', handler);
    return () => window.removeEventListener('devicemotion', handler);
  }, [shakeActive, active, privacy?.shakeThreshold, startCountdown]);

  async function toggleShakeTrigger() {
    if (shakeActive) {
      setShakeActive(false);
      return;
    }
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) {
      setError('Device motion API is not supported on this device/browser.');
      return;
    }
    // iOS 13+ requires explicit permission requested from a user tap
    const dm = DeviceMotionEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof dm.requestPermission === 'function') {
      try {
        const res = await dm.requestPermission();
        if (res !== 'granted') {
          setError('Motion sensor permission denied. Allow motion access in browser settings to use Shake SOS.');
          return;
        }
      } catch {
        setError('Unable to request motion sensor permission.');
        return;
      }
    }
    setError('');
    setNotice('Shake detection armed. Shake your phone firmly 3 times to trigger SOS.');
    setShakeActive(true);
  }

  // Optional Web Speech API Voice Trigger
  function toggleVoiceTrigger() {
    if (voiceActive) {
      recognitionRef.current?.stop();
      recognitionRef.current = null;
      setVoiceActive(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError('Web Speech API is not supported in this browser. Use the manual SOS button.');
      return;
    }
    const rec = new SpeechRec();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-IN';
    rec.onresult = (ev) => {
      const last = ev.results[ev.results.length - 1];
      const text = (last?.[0]?.transcript || '').toLowerCase();
      if (VOICE_KEYWORDS.some((kw) => text.includes(kw))) {
        rec.stop();
        setVoiceActive(false);
        startCountdown('voice');
      }
    };
    rec.onerror = (ev) => {
      setError(`Voice trigger stopped: ${ev.error}.`);
      setVoiceActive(false);
    };
    rec.onend = () => {
      setVoiceActive(false);
    };
    recognitionRef.current = rec;
    rec.start();
    setVoiceActive(true);
    setNotice('Listening locally for emergency phrases: "help me", "emergency", "bachao", "madad".');
  }

  // Keyboard triple-Shift secret gesture when triple-tap/discreet gesture is enabled
  useEffect(() => {
    if (privacy?.discreetTripleTapEnabled === false) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key !== 'Shift' || ev.repeat) return;
      const now = Date.now();
      const recent = shiftTimesRef.current.filter((t) => now - t < 1800);
      recent.push(now);
      shiftTimesRef.current = recent;
      if (recent.length >= 3) {
        shiftTimesRef.current = [];
        if (!active && countdown === null) {
          startCountdown('secret_gesture');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [privacy?.discreetTripleTapEnabled, active, countdown, startCountdown]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      recognitionRef.current?.stop();
    };
  }, []);

  async function retryNotification(logId: string) {
    if (!active) return;
    setRetryingLogId(logId);
    setError('');
    try {
      const res = await apiFetch<{ incident: EmergencyIncident; smsConfigured?: boolean }>(
        `/api/sos/${active.id}/notifications/${logId}/retry`,
        { method: 'POST' },
      );
      setActive(res.incident);
      if (typeof res.smsConfigured === 'boolean') setSmsConfigured(res.smsConfigured);
      setNotice(
        res.smsConfigured === false
          ? 'Automatic SMS is not configured on the server. Use the SMS App button above as a fallback.'
          : 'Notification retry completed.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to retry notification.');
    } finally {
      setRetryingLogId(null);
    }
  }

  async function refreshNotificationLog() {
    setRefreshingLog(true);
    await loadState();
    setRefreshingLog(false);
  }

  async function resolveEmergency(status: 'resolved' | 'cancelled') {
    if (!active) return;
    setError('');
    setConfirmResolve(null);
    try {
      await apiFetch(`/api/sos/${active.id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      setAutoTrack(false);
      setActive(null);
      setNotice(
        status === 'resolved'
          ? 'You are marked safe. Tracking has stopped and contacts received the resolution log.'
          : 'Emergency session cancelled and tracking stopped.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to end emergency.');
    }
  }

  const guardianUrl = active ? `${window.location.origin}/guardian/${active.shareToken}` : '';

  async function copyContactNumber(contactId: string, phone: string) {
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedContactId(contactId);
      setNotice(`Copied phone number ${phone} to clipboard.`);
      setTimeout(() => setCopiedContactId(null), 2000);
    } catch {
      setNotice(`Please copy this phone number manually: ${phone}`);
    }
  }

  async function copyGuardianLink() {
    if (!guardianUrl) return;
    try {
      await navigator.clipboard.writeText(guardianUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setNotice('Copy manually from the link box below.');
    }
  }

  if (discreetMode) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] text-[#27272A] flex flex-col">
        <header
          onClick={handleDecoyTripleTap}
          className="h-14 px-5 border-b border-[#E7E5E4] bg-white flex items-center justify-between select-none cursor-pointer"
        >
          <span className="text-sm font-semibold tracking-tight text-[#3F3F46]">Quick Study Notes</span>
          <div className="flex items-center gap-3">
            {countdown !== null && (
              <span className="text-[11px] font-mono text-[#A1A1AA] tabular-nums">Sync {countdown}</span>
            )}
            {active && (
              <span className="text-[11px] font-mono text-[#A1A1AA]">Synced</span>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDiscreetMode(false);
              }}
              className="text-xs text-[#71717A] hover:text-[#18181B] px-2.5 py-1 rounded border border-[#E7E5E4] cursor-pointer"
            >
              Back
            </button>
          </div>
        </header>
        <main className="flex-1 max-w-2xl w-full mx-auto p-6 space-y-4">
          <textarea
            value={decoyNote}
            onChange={(e) => setDecoyNote(e.target.value)}
            rows={14}
            className="w-full rounded-lg border border-[#E7E5E4] bg-white p-4 text-sm leading-relaxed text-[#27272A] focus:outline-none"
          />
          {countdown !== null && (
            <div className="flex items-center justify-between text-xs text-[#71717A] border border-[#E7E5E4] bg-white rounded-lg px-4 py-2.5">
              <span>Background draft saving...</span>
              <button
                type="button"
                onClick={() => cancelCountdown()}
                className="underline cursor-pointer"
              >
                Stop
              </button>
            </div>
          )}
          {showPinCancel && (
            <div className="border border-[#E7E5E4] bg-white rounded-lg p-3 flex items-center gap-2">
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                placeholder="PIN"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                className="flex-1 rounded border border-[#E7E5E4] px-3 py-1.5 text-sm font-mono"
              />
              <button
                type="button"
                onClick={submitPinCancel}
                className="px-3 py-1.5 rounded bg-[#27272A] text-white text-xs font-medium cursor-pointer"
              >
                Confirm
              </button>
            </div>
          )}
        </main>
      </div>
    );
  }

  return (
    <AppShell
      title="SOS Emergency"
      breadcrumb="SafeHer / Emergency Control"
      actions={
        <button
          type="button"
          onClick={() => setDiscreetMode(true)}
          className="px-3 py-2 rounded-lg border border-[#D8D3E8] hover:bg-[#F1EEF9] text-[#17152B] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <EyeOff size={14} />
          Discreet Mode
        </button>
      }
    >
      {error && (
        <div className="mb-5 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>
      )}
      {notice && (
        <div className="mb-5 p-4 rounded-xl bg-[#F1EEF9] border border-[#D8D3E8] text-sm text-[#17152B]">{notice}</div>
      )}

      {loading ? (
        <div className="bg-white border border-[#E5E2F0] rounded-xl p-12 text-center text-sm text-[#645E80]">
          Loading emergency status...
        </div>
      ) : active ? (
        /* ACTIVE EMERGENCY SCREEN */
        <div className="space-y-6">
          <div className="bg-[#E53935] text-white rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <p className="text-xs font-medium text-white/85">Active Emergency Incident</p>
              <h2 className="text-3xl font-bold font-mono tracking-tight mt-1">{active.incidentCode}</h2>
              <p className="text-sm text-white/90 mt-2">
                {active.emergencyType} · Started {formatDateTime(active.startedAt)} · Trigger: {active.activationMethod}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <a
                href="tel:112"
                onClick={() => {
                  if (!isMobileDevice()) {
                    setCallModal({ name: 'Emergency Services (India)', phone: '112', telHref: 'tel:112' });
                    setModalCopied(false);
                  } else {
                    setShowCall112Tip(true);
                  }
                }}
                className="px-5 py-3 rounded-lg bg-[#17152B] hover:bg-black text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap"
              >
                <PhoneCall size={16} />
                Call 112
              </a>
              <button
                type="button"
                onClick={() => setConfirmResolve('resolved')}
                className="px-5 py-3 rounded-lg bg-white text-[#16A34A] hover:bg-white/95 text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <ShieldCheck size={17} />
                Mark Myself Safe
              </button>
            </div>
          </div>

          {showCall112Tip && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              Calling <strong>112</strong> (India&apos;s emergency number): on supported mobile devices your phone dialer will open. If you are on a desktop computer without a calling app, please dial <strong>112</strong> directly on your mobile phone.
            </div>
          )}

          {callModal && (
            <div
              className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
              role="dialog"
              aria-modal="true"
              aria-labelledby="call-modal-title"
              onClick={() => setCallModal(null)}
            >
              <div
                className="bg-white border border-[#E5E2F0] rounded-2xl max-w-sm w-full p-6 shadow-xl space-y-4"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-[#645E80]">Emergency Call (Desktop Fallback)</p>
                    <h3 id="call-modal-title" className="text-lg font-bold text-[#17152B] mt-0.5">
                      {callModal.name}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCallModal(null)}
                    className="text-xs text-[#645E80] hover:text-[#17152B] px-2 py-1 rounded border border-[#E5E2F0] cursor-pointer"
                  >
                    Close
                  </button>
                </div>

                <div className="p-3.5 rounded-xl bg-[#F7F5FC] border border-[#E5E2F0] flex items-center justify-between gap-3">
                  <span className="font-mono text-base font-bold text-[#17152B] select-all">
                    {callModal.phone}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(callModal.phone);
                        setModalCopied(true);
                        setTimeout(() => setModalCopied(false), 2000);
                      } catch {
                        setNotice(`Please copy this phone number manually: ${callModal.phone}`);
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#6C3CE9] hover:bg-[#5B30CC] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Copy size={13} />
                    {modalCopied ? 'Copied!' : 'Copy Number'}
                  </button>
                </div>

                <p className="text-xs text-[#645E80] leading-relaxed">
                  We attempted to open your calling app via <code>{callModal.telHref}</code>. If nothing opened, your Windows laptop does not have a linked calling app (such as Phone Link). Please dial <strong>{callModal.phone}</strong> directly from your mobile phone.
                </p>
              </div>
            </div>
          )}

          {confirmResolve && (
            <div className="p-4 rounded-xl bg-white border-2 border-[#16A34A] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-[#17152B]">
                  {confirmResolve === 'resolved'
                    ? 'Confirm you are safe?'
                    : 'Cancel this emergency alert?'}
                </p>
                <p className="text-xs text-[#645E80] mt-0.5">
                  This will close incident {active.incidentCode}, stop automatic GPS tracking, and log the update for your emergency contacts.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmResolve(null)}
                  className="px-3.5 py-2 rounded-lg border border-[#D8D3E8] text-xs font-semibold text-[#4A4665] cursor-pointer"
                >
                  Keep Active
                </button>
                <button
                  type="button"
                  onClick={() => void resolveEmergency(confirmResolve)}
                  className="px-4 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold cursor-pointer"
                >
                  {confirmResolve === 'resolved' ? 'Yes, I Am Safe' : 'Yes, Cancel Alert'}
                </button>
              </div>
            </div>
          )}

          {!smsConfigured && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              <strong>Automatic SMS is not configured:</strong> Twilio credentials (<code>TWILIO_ACCOUNT_SID</code>, <code>TWILIO_AUTH_TOKEN</code>, <code>TWILIO_FROM_NUMBER</code>) are missing in the server <code>.env</code> file. Use the <strong>Call</strong> or <strong>SMS App</strong> buttons below to contact your guardians directly.
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Map & GPS update */}
            <div className="lg:col-span-7 bg-white border border-[#E5E2F0] rounded-xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-[#17152B]">Live Emergency Coordinates</h3>
                  <p className="text-xs text-[#645E80] font-mono tabular-nums mt-0.5">
                    {active.latitude !== null && active.longitude !== null
                      ? `${active.latitude.toFixed(5)}, ${active.longitude.toFixed(5)}${active.accuracy ? ` (±${active.accuracy}m)` : ''} · Last updated ${formatDateTime(active.updatedAt)}`
                      : 'Coordinates unavailable (GPS denied or offline)'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAutoTrack((v) => !v)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                      autoTrack
                        ? 'bg-[#16A34A]/10 border-[#16A34A]/30 text-[#16A34A]'
                        : 'bg-white border-[#D8D3E8] text-[#4A4665]'
                    }`}
                  >
                    {autoTrack ? 'Auto-update On' : 'Auto-update Off'}
                  </button>
                  <button
                    type="button"
                    onClick={refreshLocation}
                    disabled={updatingLoc}
                    className="px-3 py-1.5 rounded-lg bg-[#6C3CE9] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw size={13} className={updatingLoc ? 'animate-spin' : ''} />
                    Update GPS
                  </button>
                </div>
              </div>

              {active.latitude !== null && active.longitude !== null ? (
                <LeafletMap
                  center={[active.latitude, active.longitude]}
                  zoom={16}
                  accuracyMeters={active.accuracy}
                  markers={[
                    {
                      id: active.id,
                      lat: active.latitude,
                      lng: active.longitude,
                      label: `SOS ${active.incidentCode}`,
                      detail: `Updated ${formatDateTime(active.updatedAt)}`,
                      color: '#E53935',
                      isUser: true,
                    },
                  ]}
                  polyline={(active.locations || []).map((l) => [l.latitude, l.longitude])}
                />
              ) : (
                <div className="h-64 rounded-xl border border-dashed border-[#D8D3E8] bg-[#F7F5FC] flex flex-col items-center justify-center text-center px-6">
                  <MapPin size={28} className="text-[#8B85A3] mb-2" />
                  <p className="text-sm font-medium text-[#17152B]">No GPS coordinates attached yet</p>
                  <p className="text-xs text-[#645E80] mt-1 max-w-sm">
                    Press "Update GPS" after granting browser location permission. Your emergency incident remains active either way.
                  </p>
                </div>
              )}

              {/* Guardian link */}
              <div className="pt-4 border-t border-[#E5E2F0]">
                <p className="text-xs font-semibold text-[#17152B] mb-2">Scoped Guardian Secure Link</p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    readOnly
                    value={guardianUrl}
                    className="flex-1 rounded-lg border border-[#D8D3E8] bg-[#F7F5FC] px-3 py-2 text-xs font-mono text-[#17152B]"
                  />
                  <button
                    type="button"
                    onClick={copyGuardianLink}
                    className="px-3.5 py-2 rounded-lg border border-[#D8D3E8] hover:bg-[#F1EEF9] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Copy size={14} />
                    {copiedLink ? 'Copied' : 'Copy Link'}
                  </button>
                  <a
                    href={guardianUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3.5 py-2 rounded-lg bg-[#17152B] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <ExternalLink size={14} />
                    Open View
                  </a>
                </div>
              </div>
            </div>

            {/* Contact fallback & Notification Status */}
            <div className="lg:col-span-5 space-y-6">
              <div className="bg-white border border-[#E5E2F0] rounded-xl p-6">
                <h3 className="text-base font-bold text-[#17152B] mb-1">Contact Guardians Directly</h3>
                <p className="text-xs text-[#645E80] mb-4">
                  Use prepared SMS or email links below as guaranteed fallbacks when external SMS gateways are unconfigured.
                </p>
                {contacts.length === 0 ? (
                  <div className="text-xs text-[#645E80] py-4">
                    No emergency contacts saved yet. Dial 112 directly or{' '}
                    <button type="button" onClick={() => nav('/app/contacts')} className="text-[#6C3CE9] underline">
                      add contacts
                    </button>
                    .
                  </div>
                ) : (
                  <div className="divide-y divide-[#F0EDF8]">
                    {contacts.map((c) => {
                      const telHref = buildTelHref(c.phone);
                      const smsBody = buildEmergencySmsText({
                        userName: user?.fullName || active.userName || 'SafeHer User',
                        incidentCode: active.incidentCode,
                        latitude: active.latitude,
                        longitude: active.longitude,
                        timestamp: active.updatedAt || active.startedAt,
                        guardianUrl,
                      });
                      const smsHref = buildSmsHref(c.phone, smsBody);
                      const waHref = buildWhatsAppHref(c.phone, smsBody);
                      return (
                      <div key={c.id} className="py-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-[#17152B]">{c.name}</p>
                            <p className="text-xs text-[#645E80] font-mono">
                              {c.relationship} · {c.phone}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {telHref ? (
                            <a
                              href={telHref}
                              onClick={() => {
                                if (!isMobileDevice()) {
                                  setCallModal({ name: c.name, phone: c.phone, telHref });
                                  setModalCopied(false);
                                }
                              }}
                              className="px-2.5 py-1.5 rounded-md bg-[#16A34A] text-white text-xs font-medium inline-flex items-center gap-1"
                            >
                              <PhoneCall size={12} /> Call
                            </a>
                          ) : (
                            <span className="px-2.5 py-1.5 rounded-md bg-red-50 text-red-700 text-xs">
                              Invalid phone
                            </span>
                          )}
                          {waHref && (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2.5 py-1.5 rounded-md bg-[#25D366] text-white text-xs font-medium inline-flex items-center gap-1"
                            >
                              <MessageSquare size={12} /> WhatsApp
                            </a>
                          )}
                          {smsHref && (
                            <a
                              href={smsHref}
                              onClick={() => {
                                setNotice(
                                  isMobileDevice()
                                    ? `Opening your SMS app for ${c.name}. Remember to press Send to deliver the emergency message.`
                                    : `Opening SMS app for ${c.name} (${c.phone}): on Windows desktop, this requires a linked messaging app (e.g., Phone Link). If it does not open, text ${c.phone} manually from your phone and press Send.`,
                                );
                              }}
                              className="px-2.5 py-1.5 rounded-md border border-[#D8D3E8] text-[#17152B] text-xs font-medium inline-flex items-center gap-1"
                            >
                              <MessageSquare size={12} /> SMS App
                            </a>
                          )}
                          {telHref && (
                            <button
                              type="button"
                              onClick={() => void copyContactNumber(c.id, c.phone)}
                              className="px-2.5 py-1.5 rounded-md border border-[#D8D3E8] hover:bg-[#F1EEF9] text-[#17152B] text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Copy size={12} /> {copiedContactId === c.id ? 'Copied' : 'Copy Number'}
                            </button>
                          )}
                          {c.email && (
                            <a
                              href={buildMailtoHref(
                                c.email,
                                `EMERGENCY SOS: ${active.incidentCode}`,
                                smsBody,
                              )}
                              className="px-2.5 py-1.5 rounded-md border border-[#D8D3E8] text-[#17152B] text-xs font-medium inline-flex items-center gap-1"
                            >
                              <Mail size={12} /> Email
                            </a>
                          )}
                        </div>
                      </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="bg-white border border-[#E5E2F0] rounded-xl p-6">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 className="text-base font-bold text-[#17152B]">Notification Delivery Log</h3>
                  <button
                    type="button"
                    onClick={() => void refreshNotificationLog()}
                    disabled={refreshingLog}
                    className="px-2.5 py-1 rounded-md border border-[#D8D3E8] hover:bg-[#F1EEF9] text-xs font-medium text-[#4A4665] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw size={12} className={refreshingLog ? 'animate-spin' : ''} />
                    Refresh
                  </button>
                </div>
                {!active.notifications || active.notifications.length === 0 ? (
                  <p className="text-xs text-[#645E80]">No outbound attempts recorded.</p>
                ) : (
                  <div className="space-y-3">
                    {active.notifications.map((n) => (
                      <div key={n.id} className="text-xs border-b border-[#F0EDF8] pb-2.5 last:border-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#17152B]">
                            {n.recipientName} ({n.channel.toUpperCase()})
                            {n.channel === 'sms' && (
                              <span className="font-normal font-mono text-[#645E80] ml-1.5">
                                {maskPhoneNumber(n.recipientTarget)}
                              </span>
                            )}
                          </span>
                          <span
                            className={`font-medium ${
                              n.status === 'confirmed' || n.status === 'sent' || n.status === 'delivered'
                                ? 'text-[#16A34A]'
                                : n.status === 'failed'
                                  ? 'text-[#E53935]'
                                  : n.status === 'not_configured'
                                    ? 'text-amber-700'
                                    : 'text-[#6C3CE9]'
                            }`}
                          >
                            {notificationStatusText(n.status, n.channel)}
                          </span>
                        </div>
                        <p className="text-[#645E80] mt-0.5">{n.providerResponse}</p>
                        {n.providerMessageSid && (
                          <p className="text-[11px] font-mono text-[#645E80] mt-0.5">
                            Twilio SID: {n.providerMessageSid}
                          </p>
                        )}
                        <div className="flex items-center justify-between gap-2 mt-1">
                          <span className="text-[11px] font-mono text-[#8B85A3]">
                            {formatDateTime(n.createdAt)}
                            {n.retryCount > 0 ? ` · Retried ${n.retryCount}x` : ''}
                          </span>
                          {n.status === 'failed' && n.channel === 'sms' && smsConfigured && (n.retryCount || 0) < 3 && (
                            <button
                              type="button"
                              disabled={retryingLogId === n.id}
                              onClick={() => void retryNotification(n.id)}
                              className="text-[11px] font-semibold text-[#6C3CE9] hover:underline cursor-pointer disabled:opacity-50"
                            >
                              {retryingLogId === n.id ? 'Retrying...' : 'Retry'}
                            </button>
                          )}
                          {n.status === 'not_configured' && (
                            <span className="text-[11px] font-medium text-amber-700">
                              SMS Provider Not Configured
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {active.acknowledgements && active.acknowledgements.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-[#E5E2F0]">
                    <p className="text-xs font-semibold text-[#16A34A] mb-2">Guardian Acknowledgements</p>
                    {active.acknowledgements.map((ack) => (
                      <div key={ack.id} className="text-xs text-[#17152B] flex items-start gap-2 mb-1.5">
                        <CheckCircle2 size={14} className="text-[#16A34A] shrink-0 mt-0.5" />
                        <span>
                          <strong>{ack.contactName}:</strong> {ack.note}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Multi-Level Escalation */}
              <div className="bg-white border border-[#E5E2F0] rounded-xl p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-[#17152B]">Multi-Level Escalation</h3>
                    <p className="text-xs text-[#645E80] mt-0.5">
                      Tier 1 notifies Primary contact first, then Tier 2 Secondary, then Tier 3 all trusted contacts + 112 reminder.
                    </p>
                  </div>
                  <span className="text-xs font-bold font-mono text-[#E53935] shrink-0">
                    Tier {active.escalationTier ?? 1}/3
                  </span>
                </div>

                {active.escalationHistory && active.escalationHistory.length > 0 && (
                  <div className="space-y-2 border-t border-[#F0EDF8] pt-3">
                    {active.escalationHistory.map((step, i) => (
                      <div key={i} className="text-xs flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-[#17152B]">
                            Tier {step.tier}: {step.label}
                          </p>
                          <p className="text-[#645E80]">
                            {step.recipients.length > 0 ? step.recipients.join(', ') : 'Direct 112 reminder'}
                          </p>
                        </div>
                        <span className="text-[11px] font-mono text-[#8B85A3] shrink-0">
                          {formatDateTime(step.triggeredAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {(active.escalationTier ?? 1) < 3 ? (
                  <button
                    type="button"
                    disabled={escalating}
                    onClick={escalateEmergency}
                    className="w-full py-2.5 rounded-lg bg-[#17152B] hover:bg-black text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <ArrowUpCircle size={15} />
                    {escalating
                      ? 'Escalating...'
                      : `Escalate to Tier ${(active.escalationTier ?? 1) + 1} Now`}
                  </button>
                ) : (
                  <p className="text-xs font-medium text-[#E53935]">
                    Maximum escalation reached. Call 112 directly if you need police or medical dispatch.
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setConfirmResolve('cancelled')}
                className="w-full py-2.5 rounded-lg border border-[#D8D3E8] text-xs font-semibold text-[#4A4665] hover:bg-white cursor-pointer"
              >
                Cancel Accidental Alert
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* STANDBY SOS ACTIVATION SCREEN */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white border border-[#E5E2F0] rounded-2xl p-8 sm:p-10 flex flex-col items-center text-center">
            <p className="text-xs font-semibold text-[#E53935] mb-2">Emergency Standby</p>
            <h2 className="text-2xl font-bold text-[#17152B]">Press SOS when you need urgent help</h2>
            <p className="text-sm text-[#645E80] mt-2 max-w-md">
              SOS creates a unique incident, captures available GPS coordinates, and prepares guardian sharing links. You can still activate even if GPS is turned off.
            </p>

            <div className="mt-6 w-full max-w-xs text-left">
              <label className="block text-xs font-medium text-[#4A4665] mb-1.5">Emergency Category</label>
              <select
                value={emergencyType}
                onChange={(e) => setEmergencyType(e.target.value)}
                className="w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm bg-white"
              >
                <option>Emergency SOS Alert</option>
                <option>Being Followed / Stalking</option>
                <option>Unsafe Transit / Ride</option>
                <option>Harassment Incident</option>
                <option>Medical Emergency</option>
                <option>Academic Drill / Test Alert</option>
              </select>
            </div>

            {countdown !== null ? (
              <div className="my-10 flex flex-col items-center gap-4">
                <div className="h-44 w-44 rounded-full bg-[#E53935] text-white flex flex-col items-center justify-center border-8 border-[#E53935]/20">
                  <span className="text-6xl font-bold font-mono tabular-nums">{countdown}</span>
                  <span className="text-xs font-medium mt-1">Activating ({activationMethod})</span>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => cancelCountdown()}
                    className="px-5 py-2.5 rounded-lg border border-[#D8D3E8] text-sm font-semibold text-[#17152B] hover:bg-[#F7F5FC] cursor-pointer"
                  >
                    Cancel Alert
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerSosNow(activationMethod)}
                    className="px-5 py-2.5 rounded-lg bg-[#E53935] text-white text-sm font-semibold hover:bg-[#C62828] cursor-pointer"
                  >
                    Activate Immediately
                  </button>
                </div>
                {showPinCancel && (
                  <div className="w-full max-w-xs p-3 rounded-xl border border-[#D8D3E8] bg-[#F7F5FC] space-y-2">
                    <label className="text-xs font-medium text-[#17152B] flex items-center gap-1.5">
                      <Lock size={12} /> Enter Cancellation PIN
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={pinInput}
                        onChange={(e) => setPinInput(e.target.value)}
                        placeholder="4-6 digits"
                        className="flex-1 rounded-lg border border-[#D8D3E8] bg-white px-3 py-1.5 text-sm font-mono"
                      />
                      <button
                        type="button"
                        onClick={submitPinCancel}
                        className="px-3 py-1.5 rounded-lg bg-[#17152B] text-white text-xs font-semibold cursor-pointer"
                      >
                        Verify
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="my-10 flex flex-col items-center gap-5">
                <button
                  type="button"
                  onClick={() => startCountdown('manual')}
                  className="h-44 w-44 rounded-full bg-[#E53935] hover:bg-[#C62828] active:scale-95 transition-transform text-white font-bold flex flex-col items-center justify-center border-8 border-[#E53935]/20 cursor-pointer"
                >
                  <AlertTriangle size={40} className="mb-1" />
                  <span className="text-3xl tracking-tight">SOS</span>
                  <span className="text-[11px] font-medium text-white/85 mt-1">
                    {privacy?.sosCountdownSec ?? 5}s Countdown
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerSosNow('manual')}
                  className="text-xs font-semibold text-[#E53935] hover:underline cursor-pointer"
                >
                  Skip countdown and activate immediately
                </button>
              </div>
            )}

            <a
              href="tel:112"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#17152B] text-white text-sm font-semibold hover:bg-black"
            >
              <PhoneCall size={15} />
              Direct Call 112 (Official India Helpline)
            </a>
          </div>

          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-[#E5E2F0] rounded-xl p-6 space-y-4">
              <h3 className="text-base font-bold text-[#17152B]">Pre-Activation Readiness</h3>
              <div className="space-y-3 text-sm">
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#F0EDF8]">
                  <span className="text-[#4A4665]">Emergency Contacts</span>
                  <span className="font-semibold text-[#17152B] tabular-nums">
                    {contacts.length} configured
                  </span>
                </div>
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#F0EDF8]">
                  <span className="text-[#4A4665]">Browser GPS Status</span>
                  <span className="text-xs text-[#645E80] text-right max-w-[180px]">{gpsText}</span>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[#4A4665]">Countdown Timer</span>
                  <span className="font-semibold font-mono text-[#17152B] tabular-nums">
                    {privacy?.sosCountdownSec ?? 5}s
                  </span>
                </div>
              </div>
              {contacts.length === 0 && (
                <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  No emergency contacts added yet. You can still activate SOS, or{' '}
                  <button
                    type="button"
                    onClick={() => nav('/app/contacts')}
                    className="font-semibold underline cursor-pointer"
                  >
                    add trusted contacts first
                  </button>
                  .
                </div>
              )}
            </div>

            <div className="bg-white border border-[#E5E2F0] rounded-xl p-6 space-y-4">
              <h3 className="text-base font-bold text-[#17152B]">Optional Hands-Free Triggers</h3>
              <p className="text-xs text-[#645E80] leading-relaxed">
                Disabled by default for privacy. Never records or uploads audio in the background; always runs a cancelable countdown before activation.
              </p>

              <button
                type="button"
                onClick={toggleVoiceTrigger}
                className={`w-full px-4 py-3 rounded-lg border text-sm font-medium flex items-center justify-between cursor-pointer ${
                  voiceActive
                    ? 'bg-[#E53935]/10 border-[#E53935] text-[#E53935]'
                    : 'border-[#D8D3E8] text-[#17152B] hover:bg-[#F7F5FC]'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  {voiceActive ? <Mic size={16} /> : <MicOff size={16} />}
                  Voice Trigger ("help me", "bachao")
                </span>
                <span className="text-xs font-semibold">{voiceActive ? 'Listening' : 'Off'}</span>
              </button>

              <button
                type="button"
                onClick={toggleShakeTrigger}
                className={`w-full px-4 py-3 rounded-lg border text-sm font-medium flex items-center justify-between cursor-pointer ${
                  shakeActive
                    ? 'bg-[#6C3CE9]/10 border-[#6C3CE9] text-[#6C3CE9]'
                    : 'border-[#D8D3E8] text-[#17152B] hover:bg-[#F7F5FC]'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Smartphone size={16} />
                  Mobile Shake Detection
                </span>
                <span className="text-xs font-semibold">{shakeActive ? 'Armed' : 'Off'}</span>
              </button>

              <button
                type="button"
                onClick={() => setDiscreetMode(true)}
                className="w-full px-4 py-3 rounded-lg border border-[#D8D3E8] text-sm font-medium text-[#17152B] hover:bg-[#F7F5FC] flex items-center justify-between cursor-pointer"
              >
                <span className="inline-flex items-center gap-2.5">
                  <EyeOff size={16} />
                  Discreet Notes Decoy Screen
                </span>
                <span className="text-xs font-semibold text-[#6C3CE9]">Open</span>
              </button>

              <p className="text-[11px] text-[#645E80] leading-relaxed pt-2 border-t border-[#F0EDF8]">
                <strong>Secret Gesture &amp; Hardware Note:</strong> Triple-tap the Discreet Notes header or press <span className="font-mono">Shift</span> 3 times to start a silent countdown. Web browsers cannot intercept physical power/volume buttons when locked—dedicated volume-button triggers require a native Android app service.
              </p>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
