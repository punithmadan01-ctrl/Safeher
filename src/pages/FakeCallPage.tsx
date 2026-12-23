import { MicOff, Phone, PhoneCall, PhoneOff, Volume2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AppShell } from '../components/AppShell.tsx';

const CALLER_PRESETS = [
  { name: 'Mom', number: '+91 98451 11222' },
  { name: 'Dad', number: '+91 98450 22334' },
  { name: 'Sister', number: '+91 98453 33444' },
  { name: 'Office Manager', number: '+91 80 4123 8900' },
];

type RingMode = 'idle' | 'scheduled' | 'ringing' | 'answered';

export function FakeCallPage() {
  const [callerName, setCallerName] = useState('Mom');
  const [callerNumber, setCallerNumber] = useState('+91 98451 11222');
  const [delaySec, setDelaySec] = useState(5);
  const [ringtone, setRingtone] = useState<'classic' | 'gentle' | 'silent'>('classic');
  const [mode, setMode] = useState<RingMode>('idle');
  const [countdown, setCountdown] = useState<number>(0);
  const [callSec, setCallSec] = useState<number>(0);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const ringIntervalRef = useRef<number | null>(null);
  const countdownRef = useRef<number | null>(null);
  const callTimerRef = useRef<number | null>(null);

  function stopRingtone() {
    if (ringIntervalRef.current) {
      window.clearInterval(ringIntervalRef.current);
      ringIntervalRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => null);
      audioCtxRef.current = null;
    }
  }

  function playToneCycle() {
    if (ringtone === 'silent') return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = audioCtxRef.current || new AudioCtx();
      audioCtxRef.current = ctx;

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc1.type = ringtone === 'classic' ? 'sine' : 'triangle';
      osc2.type = 'sine';
      osc1.frequency.value = ringtone === 'classic' ? 440 : 523.25;
      osc2.frequency.value = ringtone === 'classic' ? 480 : 659.25;
      gain.gain.value = 0.08;

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);
      const now = ctx.currentTime;
      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 1.1);
      osc2.stop(now + 1.1);
    } catch {
      // Browser may block audio until user interaction
    }
  }

  function startRinging() {
    setMode('ringing');
    playToneCycle();
    ringIntervalRef.current = window.setInterval(playToneCycle, 2200);
    if ('vibrate' in navigator) {
      try {
        navigator.vibrate([400, 200, 400]);
      } catch {
        // ignore unsupported vibration
      }
    }
  }

  function scheduleCall() {
    if (delaySec === 0) {
      startRinging();
      return;
    }
    setMode('scheduled');
    setCountdown(delaySec);
    if (countdownRef.current) window.clearInterval(countdownRef.current);
    countdownRef.current = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          if (countdownRef.current) {
            window.clearInterval(countdownRef.current);
            countdownRef.current = null;
          }
          startRinging();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }

  function answerCall() {
    stopRingtone();
    setCallSec(0);
    setMode('answered');
    callTimerRef.current = window.setInterval(() => {
      setCallSec((s) => s + 1);
    }, 1000);
  }

  function endOrCancel() {
    stopRingtone();
    if (countdownRef.current) window.clearInterval(countdownRef.current);
    if (callTimerRef.current) window.clearInterval(callTimerRef.current);
    countdownRef.current = null;
    callTimerRef.current = null;
    setMode('idle');
    setCallSec(0);
    setCountdown(0);
  }

  useEffect(() => {
    return () => {
      endOrCancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mm = String(Math.floor(callSec / 60)).padStart(2, '0');
  const ss = String(callSec % 60).padStart(2, '0');

  return (
    <AppShell title="Smart Fake Call Generator" breadcrumb="SafeHer / Discreet Exit Tool">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-[#E5E2F0] rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-lg font-bold text-[#17152B]">Configure Simulated Incoming Call</h2>
            <p className="text-sm text-[#645E80] mt-1">
              Creates a realistic full-screen incoming call with synthesized offline ringtone so you can politely step away from an uncomfortable situation.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {CALLER_PRESETS.map((p) => (
              <button
                key={p.name}
                type="button"
                onClick={() => {
                  setCallerName(p.name);
                  setCallerNumber(p.number);
                }}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                  callerName === p.name
                    ? 'bg-[#6C3CE9] text-white border-[#6C3CE9]'
                    : 'border-[#D8D3E8] text-[#4A4665]'
                }`}
              >
                {p.name}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-sm">
              <span className="font-medium text-[#17152B]">Caller Name</span>
              <input
                type="text"
                value={callerName}
                onChange={(e) => setCallerName(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-[#17152B]">Displayed Number</span>
              <input
                type="text"
                value={callerNumber}
                onChange={(e) => setCallerNumber(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm font-mono"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-[#17152B]">Call Delay</span>
              <select
                value={delaySec}
                onChange={(e) => setDelaySec(Number(e.target.value))}
                className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm bg-white"
              >
                <option value={0}>Instant</option>
                <option value={5}>5 seconds</option>
                <option value={10}>10 seconds</option>
                <option value={30}>30 seconds</option>
                <option value={60}>60 seconds</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium text-[#17152B]">Ringtone</span>
              <select
                value={ringtone}
                onChange={(e) => setRingtone(e.target.value as 'classic' | 'gentle' | 'silent')}
                className="mt-1.5 w-full rounded-lg border border-[#D8D3E8] px-3 py-2 text-sm bg-white"
              >
                <option value="classic">Classic Phone Tone</option>
                <option value="gentle">Gentle Chime</option>
                <option value="silent">Silent / Vibrate Only</option>
              </select>
            </label>
          </div>

          {mode === 'scheduled' ? (
            <div className="p-4 rounded-xl bg-[#F7F5FC] border border-[#D8D3E8] flex items-center justify-between gap-4">
              <p className="text-sm font-semibold text-[#17152B]">
                Incoming call from {callerName} in <span className="font-mono">{countdown}s</span>...
              </p>
              <button
                type="button"
                onClick={endOrCancel}
                className="px-3.5 py-1.5 rounded-lg border border-[#D8D3E8] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={scheduleCall}
              className="px-6 py-3 rounded-lg bg-[#6C3CE9] hover:bg-[#5828D1] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <PhoneCall size={16} />
              Trigger Fake Call
            </button>
          )}
        </div>

        <aside className="lg:col-span-5 bg-white border border-[#E5E2F0] rounded-xl p-6 space-y-3 text-xs text-[#4A4665] leading-relaxed">
          <h3 className="text-sm font-bold text-[#17152B]">Suggested Exit Script</h3>
          <p>"Hi, yeah I just stepped out—no worries, I am walking toward the main road now. Wait two minutes, I will meet you right outside the gate."</p>
          <p className="pt-3 border-t border-[#F0EDF8] text-[#645E80]">
            Note: Audio ringtones rely on your browser permitting sound playback after clicking the trigger button. Always keep real emergency calling (112) accessible if the situation escalates.
          </p>
        </aside>
      </div>

      {/* Realistic Full-Screen Incoming / Active Fake Call Overlay */}
      {(mode === 'ringing' || mode === 'answered') && (
        <div className="fixed inset-0 z-50 bg-[#0F0E17] text-white flex flex-col items-center justify-between py-14 px-6">
          <div className="text-center space-y-2 mt-6">
            <p className="text-sm text-white/65">
              {mode === 'ringing' ? 'Incoming mobile call' : `Connected · ${mm}:${ss}`}
            </p>
            <h2 className="text-4xl font-bold tracking-tight">{callerName}</h2>
            <p className="text-sm font-mono text-white/60">{callerNumber}</p>
          </div>

          {mode === 'answered' && (
            <div className="flex items-center gap-8">
              <button
                type="button"
                onClick={() => setMuted((v) => !v)}
                className={`h-14 w-14 rounded-full flex items-center justify-center cursor-pointer ${
                  muted ? 'bg-white text-[#17152B]' : 'bg-white/15 text-white'
                }`}
                aria-label="Toggle mute"
              >
                <MicOff size={20} />
              </button>
              <button
                type="button"
                onClick={() => setSpeaker((v) => !v)}
                className={`h-14 w-14 rounded-full flex items-center justify-center cursor-pointer ${
                  speaker ? 'bg-white text-[#17152B]' : 'bg-white/15 text-white'
                }`}
                aria-label="Toggle speaker"
              >
                <Volume2 size={20} />
              </button>
            </div>
          )}

          <div className="flex items-center justify-center gap-12 mb-6">
            <button
              type="button"
              onClick={endOrCancel}
              className="flex flex-col items-center gap-2 cursor-pointer"
            >
              <span className="h-16 w-16 rounded-full bg-[#E53935] flex items-center justify-center">
                <PhoneOff size={26} />
              </span>
              <span className="text-xs text-white/80">{mode === 'ringing' ? 'Decline' : 'End Call'}</span>
            </button>

            {mode === 'ringing' && (
              <button
                type="button"
                onClick={answerCall}
                className="flex flex-col items-center gap-2 cursor-pointer"
              >
                <span className="h-16 w-16 rounded-full bg-[#16A34A] flex items-center justify-center">
                  <Phone size={26} />
                </span>
                <span className="text-xs text-white/80">Answer</span>
              </button>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
