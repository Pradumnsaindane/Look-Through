import React from 'react';

type Props = {
  /** 'lockup' = full “look through” wordmark image; 'symbol' = glasses-only mark. */
  variant?: 'lockup' | 'symbol';
  /** light = white artwork for dark surfaces. */
  tone?: 'dark' | 'light';
  className?: string;
  style?: React.CSSProperties;
};

/**
 * Look Through brand logo, built from the supplied artwork in public/brand/.
 * Black artwork for light surfaces, white artwork (`tone="light"`) for dark surfaces.
 */
export const LookThroughLogo: React.FC<Props> = ({ variant = 'symbol', tone = 'dark', className = '', style }) => {
  const base = variant === 'lockup' ? 'look-through-lockup' : 'look-through-symbol';
  const toneSuffix = tone === 'light' ? '-white' : '';
  return (
    <img
      src={`/brand/${base}${toneSuffix}.png`}
      alt=""
      aria-hidden="true"
      className={`look-through-logo look-through-logo--${variant} ${className}`}
      style={style}
      draggable={false}
    />
  );
};

export default LookThroughLogo;
