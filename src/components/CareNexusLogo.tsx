interface CareNexusLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  theme?: 'light' | 'dark';
}

const SIZE_MAP = {
  sm: { box: 'w-7 h-7', text: 'text-lg', gap: 'gap-2' },
  md: { box: 'w-8 h-8', text: 'text-xl', gap: 'gap-2.5' },
  lg: { box: 'w-11 h-11', text: 'text-2xl', gap: 'gap-3' },
};

export default function CareNexusLogo({
  size = 'md',
  showWordmark = true,
  theme = 'light',
}: CareNexusLogoProps) {
  const s = SIZE_MAP[size];

  return (
    <span className={`inline-flex items-center ${s.gap} whitespace-nowrap shrink-0`}>
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${s.box} shrink-0`}
        aria-hidden="true"
      >
        <rect width="40" height="40" rx="10" fill="#102A43" />
        <rect
          x="1.5"
          y="1.5"
          width="37"
          height="37"
          rx="8.5"
          stroke="#2563EB"
          strokeOpacity="0.35"
          strokeWidth="1.5"
        />
        {/* Clean medical cross silhouette */}
        <path
          d="M17 9.5C17 8.67157 17.6716 8 18.5 8H21.5C22.3284 8 23 8.67157 23 9.5V17H30.5C31.3284 17 32 17.6716 32 18.5V21.5C32 22.3284 31.3284 23 30.5 23H23V30.5C23 31.3284 22.3284 32 21.5 32H18.5C17.6716 32 17 31.3284 17 30.5V23H9.5C8.67157 23 8 22.3284 8 21.5V18.5C8 17.6716 8.67157 17 9.5 17H17V9.5Z"
          fill="#2563EB"
        />
        {/* Interconnected alert pulse wave ("Nexus") */}
        <path
          d="M9 20H14.5L17.2 14.5L21 25.5L23.8 18L25.5 20H31"
          stroke="#FFFFFF"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Accent nexus node */}
        <circle cx="30.5" cy="10" r="3" fill="#14B8A6" />
      </svg>

      {showWordmark && (
        <span
          className={`${s.text} font-bold tracking-tight leading-none ${
            theme === 'dark' ? 'text-white' : 'text-[#102A43]'
          }`}
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Care<span className={theme === 'dark' ? 'text-[#2DD4BF]' : 'text-[#2563EB]'}>Nexus</span>
        </span>
      )}
    </span>
  );
}
