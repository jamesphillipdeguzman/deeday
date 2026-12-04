function BalloonsClusterSvg({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 180 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      {/* Strings */}
      <path
        d="M52 108C46 138 64 166 56 208"
        stroke="#A855F7"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M94 94C98 130 82 164 88 210"
        stroke="#EC4899"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M134 114C142 142 124 172 130 208"
        stroke="#F59E0B"
        strokeWidth="3"
        strokeLinecap="round"
      />

      {/* Left Purple Balloon */}
      <ellipse
        cx="52"
        cy="68"
        rx="28"
        ry="34"
        fill="#DDD6FE"
        stroke="#9333EA"
        strokeWidth="3.5"
      />
      <path
        d="M40 52C42 44 48 40 54 40"
        stroke="#FFFFFF"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path d="M48 102L56 102L52 109Z" fill="#DDD6FE" stroke="#9333EA" strokeWidth="2.5" strokeLinejoin="round" />

      {/* Right Amber Balloon */}
      <ellipse
        cx="134"
        cy="74"
        rx="26"
        ry="32"
        fill="#FDE68A"
        stroke="#D97706"
        strokeWidth="3.5"
      />
      <path
        d="M124 58C126 51 131 47 136 47"
        stroke="#FFFFFF"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path d="M130 106L138 106L134 113Z" fill="#FDE68A" stroke="#D97706" strokeWidth="2.5" strokeLinejoin="round" />

      {/* Center Pink Balloon */}
      <ellipse
        cx="94"
        cy="54"
        rx="30"
        ry="36"
        fill="#FBCFE8"
        stroke="#DB2777"
        strokeWidth="3.5"
      />
      <path
        d="M81 36C83 28 89 24 96 24"
        stroke="#FFFFFF"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path d="M90 90L98 90L94 97Z" fill="#FBCFE8" stroke="#DB2777" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  )
}

function PartyHatSvg({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 160 170"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      {/* Pom-pom */}
      <circle cx="80" cy="24" r="14" fill="#FDE68A" stroke="#D97706" strokeWidth="3.5" />
      {/* Hat cone */}
      <path
        d="M80 34L26 140C56 152 104 152 134 140L80 34Z"
        fill="#FBCFE8"
        stroke="#DB2777"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      {/* Polka dots */}
      <circle cx="76" cy="76" r="6" fill="#A855F7" />
      <circle cx="58" cy="108" r="7" fill="#F59E0B" />
      <circle cx="96" cy="102" r="6.5" fill="#38BDF8" />
      <circle cx="78" cy="126" r="6" fill="#A855F7" />
      {/* Scalloped brim */}
      <path
        d="M24 140C38 148 52 140 64 146C76 152 88 144 100 148C112 152 124 144 136 140"
        stroke="#9333EA"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </svg>
  )
}

function MiniCakeSvg({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 180 170"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      {/* Candles */}
      <rect x="64" y="34" width="10" height="28" rx="4" fill="#A5F3FC" stroke="#0891B2" strokeWidth="3" />
      <rect x="106" y="34" width="10" height="28" rx="4" fill="#DDD6FE" stroke="#7C3AED" strokeWidth="3" />
      {/* Flames */}
      <path
        d="M69 14C73 20 75 26 69 30C63 26 65 20 69 14Z"
        fill="#FCD34D"
        stroke="#D97706"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M111 14C115 20 117 26 111 30C105 26 107 20 111 14Z"
        fill="#FCD34D"
        stroke="#D97706"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />

      {/* Cake body */}
      <rect x="36" y="62" width="108" height="72" rx="14" fill="#FDE68A" stroke="#D97706" strokeWidth="3.5" />
      {/* Frosting drips */}
      <path
        d="M36 76C48 76 48 92 60 92C72 92 72 78 84 78C96 78 96 94 108 94C120 94 120 78 132 78C138 78 144 82 144 82V74C144 67 138 62 130 62H50C42 62 36 67 36 74V76Z"
        fill="#FBCFE8"
        stroke="#DB2777"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      {/* Plate */}
      <path d="M22 136H158" stroke="#9333EA" strokeWidth="4.5" strokeLinecap="round" />
    </svg>
  )
}

function ConfettiStreamersSvg({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 200 180"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      {/* Curly streamers */}
      <path
        d="M28 40C42 26 52 54 66 40C80 26 90 54 104 40"
        stroke="#EC4899"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M118 118C130 104 146 130 160 116C174 102 182 122 190 114"
        stroke="#8B5CF6"
        strokeWidth="4"
        strokeLinecap="round"
      />
      {/* Sparkle star */}
      <path
        d="M148 34L153 47L166 52L153 57L148 70L143 57L130 52L143 47L148 34Z"
        fill="#FDE68A"
        stroke="#D97706"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Confetti pieces */}
      <rect x="44" y="102" width="16" height="10" rx="3" transform="rotate(-24 44 102)" fill="#A5F3FC" stroke="#0891B2" strokeWidth="2.5" />
      <circle cx="96" cy="92" r="6" fill="#FBCFE8" stroke="#DB2777" strokeWidth="2.5" />
      <circle cx="74" cy="142" r="5" fill="#DDD6FE" stroke="#7C3AED" strokeWidth="2.5" />
    </svg>
  )
}

export function CelebrationOverlay() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 overflow-hidden z-0"
    >
      <div className="relative w-full h-full opacity-[0.12] dark:opacity-[0.08]">
        {/* Top-left floating balloons */}
        <div className="absolute -top-2 -left-4 sm:left-4 w-32 sm:w-44 animate-float-slow">
          <BalloonsClusterSvg className="w-full h-auto" />
        </div>

        {/* Top-right party hat */}
        <div className="absolute top-12 -right-4 sm:right-6 w-28 sm:w-36 rotate-12 animate-float-slow-delayed">
          <PartyHatSvg className="w-full h-auto" />
        </div>

        {/* Mid-left confetti & streamers */}
        <div className="hidden md:block absolute top-1/2 -left-4 w-36 -translate-y-1/2 animate-float-slow-delayed">
          <ConfettiStreamersSvg className="w-full h-auto" />
        </div>

        {/* Bottom-left confetti */}
        <div className="absolute bottom-14 left-2 sm:left-8 w-32 sm:w-40 animate-float-slow">
          <ConfettiStreamersSvg className="w-full h-auto" />
        </div>

        {/* Bottom-right mini birthday cake */}
        <div className="absolute bottom-14 -right-2 sm:right-8 w-32 sm:w-40 -rotate-6 animate-float-slow-delayed">
          <MiniCakeSvg className="w-full h-auto" />
        </div>
      </div>
    </div>
  )
}
