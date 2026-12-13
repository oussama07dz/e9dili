import React from 'react';

export function EqdiliMark({ className = 'w-9 h-9' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={`${className} shrink-0`}
      fill="none"
      viewBox="0 0 36 36"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect fill="#0b3b48" height="36" rx="10" width="36" />
      <path
        d="M18 8V28M18 14C14.5 11.5 11 12 9 14.5M18 14C21.5 11.5 25 12 27 14.5M18 19C15 17 12.5 17.5 10.5 19.5M18 19C21 17 23.5 17.5 25.5 19.5"
        stroke="#faf9fc"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
      />
      <circle cx="18" cy="28" fill="#d97706" r="2" />
    </svg>
  );
}
