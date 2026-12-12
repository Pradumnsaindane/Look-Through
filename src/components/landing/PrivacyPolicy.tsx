import React from 'react';
import { LookThroughLogo } from '../brand/LookThroughLogo';

export const PrivacyPolicyPage: React.FC = () => (
  <main style={{ maxWidth: 760, margin: '0 auto', padding: '48px 20px 80px', fontFamily: 'var(--font-sans)' }}>
    <a href="/" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: '#0d0d0d', textDecoration: 'none', fontWeight: 700 }}>
      <LookThroughLogo variant="symbol" style={{ height: 24, width: 'auto' }} /> Look Through
    </a>
    <h1 style={{ fontSize: 36, letterSpacing: '-.03em', margin: '28px 0 14px' }}>Privacy Policy</h1>
    <p style={{ color: '#6b6b6b', lineHeight: 1.65 }}>
      This page is a placeholder for the Look Through marketing site. Replace this text with the approved Look Through
      privacy policy before launch, and have it reviewed by qualified counsel.
    </p>
    <h2 style={{ fontSize: 20, marginTop: 32 }}>What we collect</h2>
    <p style={{ color: '#6b6b6b', lineHeight: 1.65 }}>
      When you contact us or join the waitlist, we store the details you submit (name, email address, subject,
      and message) so we can reply and manage early access. We do not sell this information.
    </p>
    <h2 style={{ fontSize: 20, marginTop: 28 }}>How to reach us</h2>
    <p style={{ color: '#6b6b6b', lineHeight: 1.65 }}>
      Questions about this policy: <a href="mailto:hello@lookthrough.com" style={{ color: '#0d0d0d' }}>hello@lookthrough.com</a>.
    </p>
    <p style={{ marginTop: 36 }}><a href="/" style={{ color: '#0d0d0d', fontWeight: 650 }}>← Back to Look Through home</a></p>
  </main>
);
export default PrivacyPolicyPage;
