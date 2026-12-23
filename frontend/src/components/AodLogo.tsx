interface AodLogoProps {
  size?: number;
  className?: string;
}

/**
 * Custom Angels of Death MC emblem (3-piece biker rocker silhouette with winged skull crest).
 */
export function AodLogo({ size = 44, className = "" }: AodLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Angels of Death MC"
    >
      <defs>
        <linearGradient id="aod-bg" x1="16" y1="12" x2="104" y2="108" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1b1d24" />
          <stop offset="100%" stopColor="#090a0d" />
        </linearGradient>
        <linearGradient id="aod-crimson" x1="20" y1="14" x2="100" y2="106" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ef4444" />
          <stop offset="100%" stopColor="#991b1b" />
        </linearGradient>
        <linearGradient id="aod-steel" x1="30" y1="28" x2="90" y2="92" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="65%" stopColor="#cbd5e1" />
          <stop offset="100%" stopColor="#94a3b8" />
        </linearGradient>
        <path id="aod-top-arc" d="M 22 52 A 39 39 0 0 1 98 52" />
        <path id="aod-bottom-arc" d="M 28 76 A 36 36 0 0 0 92 76" />
      </defs>

      {/* Outer patch ring */}
      <circle cx="60" cy="60" r="56" fill="url(#aod-bg)" stroke="url(#aod-crimson)" strokeWidth="2.5" />
      <circle
        cx="60"
        cy="60"
        r="50.5"
        fill="none"
        stroke="rgba(255,255,255,0.14)"
        strokeWidth="1"
      />

      {/* Top Rocker: ANGELS OF DEATH */}
      <text
        fill="#f1f5f9"
        fontSize="8.4"
        fontWeight="800"
        letterSpacing="1.8"
        fontFamily="Inter, system-ui, sans-serif"
      >
        <textPath href="#aod-top-arc" startOffset="50%" textAnchor="middle">
          ANGELS OF DEATH
        </textPath>
      </text>

      {/* Left Wing */}
      <path
        d="M46 61 C36 59 25 54 19 46 C26 49 34 50 43 51 C34 54 27 56 22 54 C28 59 35 61 44 62 C36 64 30 66 26 65 C31 69 38 70 46 68 Z"
        fill="url(#aod-steel)"
        opacity="0.92"
      />
      {/* Right Wing */}
      <path
        d="M74 61 C84 59 95 54 101 46 C94 49 86 50 77 51 C86 54 93 56 98 54 C92 59 85 61 76 62 C84 64 90 66 94 65 C89 69 82 70 74 68 Z"
        fill="url(#aod-steel)"
        opacity="0.92"
      />

      {/* Crimson Halo / Crest Accent behind skull */}
      <circle cx="60" cy="59" r="17" fill="rgba(220,38,38,0.16)" stroke="#dc2626" strokeWidth="1.2" />

      {/* Minimalist MC Skull */}
      <path
        d="M60 44 C51.2 44 45.5 50 45.5 58 C45.5 63.2 48.2 66.8 51.5 68.7 L52.4 74.2 C52.6 75.4 53.6 76.2 54.8 76.2 L65.2 76.2 C66.4 76.2 67.4 75.4 67.6 74.2 L68.5 68.7 C71.8 66.8 74.5 63.2 74.5 58 C74.5 50 68.8 44 60 44 Z"
        fill="url(#aod-steel)"
      />
      {/* Eye sockets */}
      <ellipse cx="54.2" cy="58.2" rx="3.4" ry="3.8" fill="#090a0d" />
      <ellipse cx="65.8" cy="58.2" rx="3.4" ry="3.8" fill="#090a0d" />
      {/* Crimson eye glints */}
      <circle cx="54.2" cy="58.2" r="1.2" fill="#dc2626" />
      <circle cx="65.8" cy="58.2" r="1.2" fill="#dc2626" />
      {/* Nasal cavity */}
      <path d="M60 61.8 L58 66.2 L62 66.2 Z" fill="#090a0d" />
      {/* Jaw teeth lines */}
      <line x1="55.5" y1="70.5" x2="55.5" y2="75.8" stroke="#090a0d" strokeWidth="1.4" strokeLinecap="round" />
      <line x1="60" y1="70.5" x2="60" y2="75.8" stroke="#090a0d" strokeWidth="1.4" strokeLinecap="round" />
      <line x1="64.5" y1="70.5" x2="64.5" y2="75.8" stroke="#090a0d" strokeWidth="1.4" strokeLinecap="round" />

      {/* Bottom MC Diamond & Rocker */}
      <rect
        x="52.5"
        y="83.5"
        width="15"
        height="11.5"
        rx="2"
        fill="#dc2626"
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="0.8"
      />
      <text
        x="60"
        y="92.2"
        textAnchor="middle"
        fill="#ffffff"
        fontSize="8.2"
        fontWeight="800"
        letterSpacing="0.8"
        fontFamily="Inter, system-ui, sans-serif"
      >
        MC
      </text>

      {/* Bottom Rocker: AOD */}
      <text
        fill="#a1a8bc"
        fontSize="7"
        fontWeight="700"
        letterSpacing="2.4"
        fontFamily="Inter, system-ui, sans-serif"
      >
        <textPath href="#aod-bottom-arc" startOffset="50%" textAnchor="middle">
          · DEATH BEFORE DISHONOR ·
        </textPath>
      </text>
    </svg>
  );
}
