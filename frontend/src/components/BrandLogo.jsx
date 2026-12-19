import React from 'react';

export default function BrandLogo({ className = 'size-8', variant = 'dark' }) {
  const bg = variant === 'light' ? '#E6F2EC' : '#18221D';
  const border = variant === 'light' ? '#2D6A4F' : '#E6F2EC';
  const frame = variant === 'light' ? '#18221D' : '#E6F2EC';
  const check = variant === 'light' ? '#2D6A4F' : '#74C69D';
  const tick = variant === 'light' ? '#8A5300' : '#FDF3DF';

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="16" fill={bg} />
      <rect x="2" y="2" width="60" height="60" rx="14" stroke={border} strokeOpacity="0.16" strokeWidth="1.5" />
      <rect x="14" y="16" width="36" height="32" rx="7" stroke={frame} strokeWidth="2.75" />
      <path
        d="M23.5 32.5L29.5 38.5L41 26.5"
        stroke={check}
        strokeWidth="3.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line x1="20" y1="42" x2="44" y2="42" stroke={frame} strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" />
      <line x1="39" y1="40" x2="39" y2="44" stroke={tick} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
