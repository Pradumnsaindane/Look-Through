import React from 'react';
import { Check } from 'lucide-react';

/** Small "G" mark used beside the rating row in the reference. */
export const GIcon: React.FC = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" focusable="false">
    <path d="M21 12.2c0-1.5-.1-2.4-.5-3.4H12v6.1h5.3c-.6 2.9-2.6 3.8-5.3 3.8a6.6 6.6 0 1 1 0-13.2c1.6 0 3 .6 4.2 1.6l3.2-3.1A11 11 0 1 0 12 23c6 0 9-4.2 9-10.8Z" strokeLinejoin="round" />
  </svg>
);

export const CheckSq: React.FC = () => (
  <span className="pr-checksq" aria-hidden="true"><Check size={14} strokeWidth={3.2} /></span>
);

export const SectionPill: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="lp-label">{children}</span>
);
