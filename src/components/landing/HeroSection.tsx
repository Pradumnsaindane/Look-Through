import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { jumpTo } from './navigation';
import { DashboardPreview, Stars } from './DashboardPreview';
import { GIcon } from './shared';

const LOGOS = [
  { cls: 'lg-a', text: 'IPSUM' },
  { cls: 'lg-b', text: 'logoipsum+' },
  { cls: 'lg-c', text: 'LOGO' },
  { cls: 'lg-a', text: 'LOGOIPSUM', small: true },
  { cls: 'lg-c', text: 'LOGO IPSUM' },
  { cls: 'lg-b', text: 'logoipsum' },
];

export const HeroSection: React.FC = () => {
  const reduce = useReducedMotion();
  const fade = (delay: number) =>
    reduce ? {} : {
      initial: { opacity: 0, y: 22 },
      animate: { opacity: 1, y: 0 },
      transition: { duration: 0.7, delay, ease: [0.16, 1, 0.3, 1] as const },
    };

  return (
    <section className="lp-hero" id="top" aria-labelledby="pr-hero-title">
      <div className="pr-hero-bg" aria-hidden="true">
        <div className="pr-hero-bands" />
        <div className="pr-grain" />
      </div>
      <div className="pr-hero-inner">
        <motion.p className="pr-hero-pill" {...fade(0.05)}>
          <span className="pr-grad-text" style={{ fontWeight: 750 }}>200K+</span> Projects Managed Daily with Look Through
        </motion.p>
        <motion.h1 id="pr-hero-title" {...fade(0.14)}>
          Task Management Made Simple and Powerful
        </motion.h1>
        <motion.p className="lp-hero-sub" {...fade(0.24)}>
          Boost productivity with seamless task and team management.
        </motion.p>
        <motion.div className="lp-hero-actions" {...fade(0.34)}>
          <button type="button" className="lp-pill-btn" onClick={() => jumpTo('trial')}>Join Waitlist</button>
        </motion.div>
        <motion.div className="pr-rating" {...fade(0.44)}>
          <GIcon /> <Stars />
          <span className="sep" aria-hidden="true" />
          <span><b>4.9 rating</b> Based on 300k Users</span>
        </motion.div>

        <motion.div className="pr-grad-frame" style={{ marginTop: 40 }}
          {...(reduce ? {} : { initial: { opacity: 0, y: 34 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.9, delay: 0.5, ease: [0.16, 1, 0.3, 1] as const } })}>
          <div className="pr-frame-inner">
            <DashboardPreview interactiveTheme />
          </div>
        </motion.div>
      </div>

      <div className="pr-logos story-section" style={{ paddingTop: 0, paddingBottom: 0, position: 'relative', zIndex: 1 }}>
        <p className="lbl">Backed by the best</p>
        <div className="pr-logo-row" role="img" aria-label="Placeholder company logos from the reference design (logoipsum) — replace with verified customer logos before launch">
          {LOGOS.map((l, i) => (
            <span className={`lg ${l.cls}`} key={i} aria-hidden="true" style={l.small ? { fontSize: 17 } : undefined}>{l.text}</span>
          ))}
        </div>
      </div>
    </section>
  );
};
export default HeroSection;
