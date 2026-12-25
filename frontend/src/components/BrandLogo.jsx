import React from 'react';

export default function BrandLogo({ className = 'size-8' }) {
  return (
    <span
      className={`relative inline-block overflow-hidden rounded-lg ring-1 ring-ink/10 dark:ring-white/15 shrink-0 ${className}`}
      aria-hidden="true"
    >
      <img
        src="/logo-light.png"
        alt=""
        draggable="false"
        className="absolute inset-0 size-full object-cover transition-[opacity,transform] duration-300 ease-out opacity-100 scale-100 rotate-0 dark:opacity-0 dark:scale-75 dark:-rotate-12"
      />
      <img
        src="/logo-dark.png"
        alt=""
        draggable="false"
        className="absolute inset-0 size-full object-cover transition-[opacity,transform] duration-300 ease-out opacity-0 scale-75 rotate-12 dark:opacity-100 dark:scale-100 dark:rotate-0"
      />
    </span>
  );
}
