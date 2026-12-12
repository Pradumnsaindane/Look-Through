import React, { useEffect, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { LookThroughLogo } from '../brand/LookThroughLogo';
import { jumpTo } from './navigation';

const navItems = [
  { id: 'top', label: 'Home' },
  { id: 'features', label: 'Features' },
  { id: 'pricing', label: 'Pricing' },
  { id: 'about', label: 'About' },
  { id: 'comparison', label: 'Comparison' },
];

export const LandingNav: React.FC = () => {
  const [open, setOpen] = useState(false);
  const burgerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        burgerRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const navigate = (id: string) => {
    setOpen(false);
    if (id === 'top') window.scrollTo({ top: 0, behavior: 'smooth' });
    else jumpTo(id);
  };

  return (
    <div className="lp-nav-shell">
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="lp-nav">
        <a className="lp-nav-brand" href="#top" aria-label="Look Through home" onClick={(e) => { e.preventDefault(); navigate('top'); }}>
          <LookThroughLogo variant="lockup" style={{ height: 30, width: 'auto' }} />
        </a>
        <nav className="lp-nav-links" aria-label="Primary">
          {navItems.map((item) => (
            <button key={item.id} type="button" onClick={() => navigate(item.id)}>{item.label}</button>
          ))}
        </nav>
        <div className="lp-nav-actions">
          <button type="button" className="lp-pill-btn is-outline" onClick={() => jumpTo('trial')}>Join Waitlist</button>
          <button type="button" className="lp-pill-btn lp-primary" onClick={() => jumpTo('contact')}>Contact Us</button>
          <button
            ref={burgerRef}
            type="button" className="lp-icon-btn lp-burger"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open} aria-controls="pr-mobile-menu"
            aria-label={open ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {open ? <X size={19} aria-hidden="true" /> : <Menu size={19} aria-hidden="true" />}
          </button>
        </div>
      </header>
      {open && (
        <nav id="pr-mobile-menu" className="lp-mobile-panel" aria-label="Mobile">
          {navItems.map((item) => (
            <button key={item.id} type="button" onClick={() => navigate(item.id)}>
              {item.label}<span aria-hidden="true">→</span>
            </button>
          ))}
          <button type="button" onClick={() => { setOpen(false); jumpTo('trial'); }}>
            Join Waitlist<span aria-hidden="true">→</span>
          </button>
          <button type="button" className="lp-mobile-cta" onClick={() => { setOpen(false); jumpTo('contact'); }}>
            Contact Us
          </button>
        </nav>
      )}
    </div>
  );
};
export default LandingNav;
