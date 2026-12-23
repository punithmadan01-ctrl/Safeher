import React from 'react';

interface SafetyBackdropProps {
  variant?: 'hero' | 'workspace' | 'dark' | 'subtle';
  className?: string;
}

/**
 * Pure vector atmospheric backdrop crafted for the SafeHer title:
 * concentric protective radar arcs, geometric shield lattice, and
 * connected safe-route waypoint nodes. Strictly decorative and non-interactive.
 */
export function SafetyBackdrop({ variant = 'workspace', className = '' }: SafetyBackdropProps) {
  if (variant === 'hero') {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none select-none absolute inset-0 overflow-hidden ${className}`}
      >
        {/* Atmospheric protective horizon wash */}
        <div
          className="absolute -top-32 -left-24 h-[520px] w-[520px] rounded-full opacity-55"
          style={{
            background:
              'radial-gradient(circle, rgba(108, 60, 233, 0.16) 0%, rgba(108, 60, 233, 0.04) 48%, transparent 72%)',
          }}
        />
        <div
          className="absolute -bottom-36 right-[-8%] h-[560px] w-[560px] rounded-full opacity-60"
          style={{
            background:
              'radial-gradient(circle, rgba(236, 72, 153, 0.14) 0%, rgba(108, 60, 233, 0.08) 42%, transparent 72%)',
          }}
        />

        {/* Large protective shield & beacon SVG */}
        <svg
          viewBox="0 0 1440 720"
          fill="none"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full opacity-80"
        >
          <defs>
            <linearGradient id="safeher-shield-stroke" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#6C3CE9" stopOpacity="0.22" />
              <stop offset="55%" stopColor="#EC4899" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#6C3CE9" stopOpacity="0.03" />
            </linearGradient>
            <linearGradient id="safeher-route-line" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#6C3CE9" stopOpacity="0" />
              <stop offset="35%" stopColor="#6C3CE9" stopOpacity="0.26" />
              <stop offset="70%" stopColor="#EC4899" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#EC4899" stopOpacity="0" />
            </linearGradient>
            <pattern id="safeher-coord-dots" width="44" height="44" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1" fill="#6C3CE9" fillOpacity="0.12" />
            </pattern>
          </defs>

          {/* Subtle latitude/longitude dot grid */}
          <rect width="1440" height="720" fill="url(#safeher-coord-dots)" />

          {/* Concentric protective beacon arcs anchored behind hero visual */}
          <circle cx="1060" cy="360" r="190" stroke="url(#safeher-shield-stroke)" strokeWidth="1.2" />
          <circle
            cx="1060"
            cy="360"
            r="285"
            stroke="#6C3CE9"
            strokeOpacity="0.1"
            strokeWidth="1"
            strokeDasharray="6 10"
          />
          <circle cx="1060" cy="360" r="395" stroke="#EC4899" strokeOpacity="0.08" strokeWidth="1" />
          <circle
            cx="1060"
            cy="360"
            r="510"
            stroke="#6C3CE9"
            strokeOpacity="0.06"
            strokeWidth="1"
            strokeDasharray="2 12"
          />

          {/* Iconic faint protective shield emblem contours (left-bottom watermark) */}
          <g transform="translate(-45, 210) scale(1.15)">
            <path
              d="M170 20 L300 72 V188 C300 282 242 356 170 392 C98 356 40 282 40 188 V72 L170 20 Z"
              stroke="url(#safeher-shield-stroke)"
              strokeWidth="1.5"
              fill="#6C3CE9"
              fillOpacity="0.025"
            />
            <path
              d="M170 52 L272 93 V186 C272 260 227 320 170 350 C113 320 68 260 68 186 V93 L170 52 Z"
              stroke="#EC4899"
              strokeOpacity="0.1"
              strokeWidth="1"
              strokeDasharray="4 6"
            />
          </g>

          {/* Safe-route constellation path sweeping behind content */}
          <path
            d="M 40 590 C 210 540, 290 430, 470 465 C 650 500, 740 310, 920 280 C 1100 250, 1240 140, 1410 110"
            stroke="url(#safeher-route-line)"
            strokeWidth="1.6"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M -20 165 C 180 215, 280 95, 490 120 C 680 142, 790 255, 995 215"
            stroke="url(#safeher-route-line)"
            strokeWidth="1.1"
            strokeDasharray="5 8"
            fill="none"
          />

          {/* Waypoint nodes along the safe route */}
          <g fill="#6C3CE9">
            <circle cx="470" cy="465" r="4" fillOpacity="0.28" />
            <circle cx="470" cy="465" r="10" stroke="#6C3CE9" strokeOpacity="0.18" fill="none" />
            <circle cx="490" cy="120" r="3.5" fillOpacity="0.22" />
            <circle cx="490" cy="120" r="8" stroke="#6C3CE9" strokeOpacity="0.14" fill="none" />
          </g>
          <g fill="#EC4899">
            <circle cx="920" cy="280" r="4" fillOpacity="0.25" />
            <circle cx="920" cy="280" r="11" stroke="#EC4899" strokeOpacity="0.18" fill="none" />
          </g>
        </svg>
      </div>
    );
  }

  if (variant === 'dark') {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none select-none absolute inset-0 overflow-hidden ${className}`}
      >
        <div
          className="absolute -top-24 right-[-60px] h-80 w-80 rounded-full opacity-45"
          style={{
            background:
              'radial-gradient(circle, rgba(108, 60, 233, 0.48) 0%, rgba(236, 72, 153, 0.18) 45%, transparent 72%)',
          }}
        />
        <div
          className="absolute -bottom-28 left-[-40px] h-72 w-72 rounded-full opacity-35"
          style={{
            background:
              'radial-gradient(circle, rgba(236, 72, 153, 0.35) 0%, transparent 70%)',
          }}
        />
        <svg
          viewBox="0 0 1200 400"
          fill="none"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full opacity-50"
        >
          <circle cx="1020" cy="200" r="120" stroke="white" strokeOpacity="0.12" strokeWidth="1" />
          <circle
            cx="1020"
            cy="200"
            r="195"
            stroke="#EC4899"
            strokeOpacity="0.18"
            strokeWidth="1"
            strokeDasharray="5 9"
          />
          <circle cx="1020" cy="200" r="275" stroke="#6C3CE9" strokeOpacity="0.2" strokeWidth="1" />
          <g transform="translate(860, 32) scale(0.75)">
            <path
              d="M170 20 L300 72 V188 C300 282 242 356 170 392 C98 356 40 282 40 188 V72 L170 20 Z"
              stroke="white"
              strokeOpacity="0.14"
              strokeWidth="1.4"
              fill="white"
              fillOpacity="0.02"
            />
          </g>
          <path
            d="M 0 330 Q 280 260, 560 295 T 1200 120"
            stroke="white"
            strokeOpacity="0.1"
            strokeWidth="1.2"
            strokeDasharray="4 8"
          />
        </svg>
      </div>
    );
  }

  // 'workspace' or 'subtle' — crisp, calm shield-constellation backdrop behind cards
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none fixed inset-0 overflow-hidden z-0 ${className}`}
    >
      {/* Top-right protective violet aura & bottom-left rose glow */}
      <div
        className="absolute -top-40 right-[-120px] h-[520px] w-[520px] rounded-full"
        style={{
          background:
            variant === 'subtle'
              ? 'radial-gradient(circle, rgba(108, 60, 233, 0.08) 0%, transparent 70%)'
              : 'radial-gradient(circle, rgba(108, 60, 233, 0.12) 0%, rgba(236, 72, 153, 0.04) 45%, transparent 72%)',
        }}
      />
      <div
        className="absolute bottom-[-160px] left-[10%] h-[460px] w-[460px] rounded-full"
        style={{
          background:
            variant === 'subtle'
              ? 'radial-gradient(circle, rgba(236, 72, 153, 0.06) 0%, transparent 70%)'
              : 'radial-gradient(circle, rgba(236, 72, 153, 0.1) 0%, rgba(108, 60, 233, 0.04) 45%, transparent 72%)',
        }}
      />
      <svg
        viewBox="0 0 1440 900"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
        className={`w-full h-full ${variant === 'subtle' ? 'opacity-50' : 'opacity-70'}`}
      >
        {/* Subtle giant watermark shield crest in lower right */}
        <g transform="translate(1060, 390) scale(1.15)">
          <path
            d="M170 20 L300 72 V188 C300 282 242 356 170 392 C98 356 40 282 40 188 V72 L170 20 Z"
            stroke="#6C3CE9"
            strokeOpacity="0.085"
            strokeWidth="1.4"
            fill="#6C3CE9"
            fillOpacity="0.015"
          />
          <path
            d="M170 58 L266 96 V184 C266 254 224 312 170 340 C116 312 74 254 74 184 V96 L170 58 Z"
            stroke="#EC4899"
            strokeOpacity="0.075"
            strokeWidth="1"
            strokeDasharray="4 7"
          />
        </g>

        {/* Distant radar contour arcs */}
        <circle cx="1255" cy="120" r="210" stroke="#6C3CE9" strokeOpacity="0.06" strokeWidth="1" />
        <circle
          cx="1255"
          cy="120"
          r="320"
          stroke="#EC4899"
          strokeOpacity="0.055"
          strokeWidth="1"
          strokeDasharray="6 10"
        />
        <circle cx="240" cy="780" r="230" stroke="#6C3CE9" strokeOpacity="0.05" strokeWidth="1" />
      </svg>
    </div>
  );
}
