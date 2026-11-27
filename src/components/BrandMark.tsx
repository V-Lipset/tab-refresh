import React from 'react';

interface BrandMarkProps {
  className?: string;
  size?: number;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ className = '', size = 20 }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M71 27.5H59C39.9462 27.5 24.5 42.9462 24.5 62V66C24.5 85.0538 39.9462 100.5 59 100.5H71"
        stroke="currentColor"
        strokeWidth="13"
        strokeLinecap="butt"
      />
      <rect x="59" y="46" width="46" height="36" rx="12" fill="currentColor" />
    </svg>
  );
};
