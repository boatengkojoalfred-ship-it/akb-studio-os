import React from 'react';

export const ChromeIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor">
    <circle cx="12" cy="12" r="10" strokeWidth="2" className="stroke-blue-500" />
    <circle cx="12" cy="12" r="4" className="fill-blue-500 stroke-blue-500" strokeWidth="1.5" />
    <line x1="12" y1="2" x2="12" y2="8" strokeWidth="2" className="stroke-rose-500" />
    <line x1="20.66" y1="7" x2="15.46" y2="10" strokeWidth="2" className="stroke-amber-500" />
    <line x1="6.8" y1="18.9" x2="9.4" y2="14.4" strokeWidth="2" className="stroke-emerald-500" />
  </svg>
);
