/** LifeOS logo: a saffron orbit with an aqua planet ("your life, in one orbit"). */
export function LifeOSMark({ size = 36, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      role="img"
      aria-label="LifeOS"
    >
      <defs>
        <radialGradient id="lifeos-mark-bg" cx="30%" cy="25%" r="90%">
          <stop offset="0" stopColor="#173033" />
          <stop offset="1" stopColor="#0B1416" />
        </radialGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill="url(#lifeos-mark-bg)" />
      <circle
        cx="32"
        cy="32"
        r="19"
        fill="none"
        stroke="#F2A93B"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray="95.5 23.9"
        transform="rotate(-50 32 32)"
      />
      <circle cx="32" cy="32" r="7.5" fill="#F7C46F" />
      <circle cx="45.7" cy="18.3" r="4" fill="#4FD1C5" stroke="#0B1416" strokeWidth="2" />
    </svg>
  );
}
