import React from 'react';

interface BrandLogoProps {
  variant?: 'main' | 'icon';
  surface?: 'auto' | 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
}

export function BrandLogo({ variant = 'main', surface = 'auto', size = 'md' }: BrandLogoProps) {
  const iconDim = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-10 h-10' : 'w-8 h-8';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-xl' : 'text-lg';

  const textColor =
    surface === 'dark'
      ? 'text-white'
      : surface === 'light'
      ? 'text-[#071B3A]'
      : 'text-[#071B3A] dark:text-white';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconDim} shrink-0`}
        aria-hidden="true"
      >
        <rect width="64" height="64" rx="14" fill="#071B3A" />
        <path
          d="M32 10L54 24V46C54 49.3137 51.3137 52 48 52H16C12.6863 52 10 49.3137 10 46V24L32 10Z"
          stroke="#16B8E8"
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
        <path
          d="M22 30V42H42V30L32 23L22 30Z"
          fill="#1264D8"
          fillOpacity="0.4"
          stroke="#FFFFFF"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <circle cx="32" cy="14" r="3" fill="#FF9417" />
        <circle cx="22" cy="42" r="2.6" fill="#16B8E8" />
        <circle cx="42" cy="42" r="2.6" fill="#16B8E8" />
        <circle cx="32" cy="34" r="3.4" fill="#FF9417" />
        <path d="M32 23V30.5" stroke="#16B8E8" strokeWidth="2.2" />
      </svg>
      {variant === 'main' && (
        <span className={`font-display font-bold tracking-tight ${textSize} ${textColor}`}>
          LOOL <span className="text-[#1264D8] dark:text-[#16B8E8]">TECH</span>
        </span>
      )}
    </span>
  );
}
