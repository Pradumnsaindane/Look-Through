import React from 'react';
import { Lock, ShieldCheck, Users } from 'lucide-react';
import { useReveal } from './useReveal';
import { DemoVideoPlayer } from './DemoVideoPlayer';

const securityPillars = [
  {
    icon: Lock,
    title: 'Server-verified sessions',
    body: 'Every API request verifies the Neon Auth session cookie server-side before loading or mutating any organization data.',
    footer: 'HTTP-only same-origin cookies',
  },
  {
    icon: Users,
    title: 'Organization isolation',
    body: 'Identity, organization ID, and role permissions are derived from PostgreSQL memberships—never accepted from client headers or payloads.',
    footer: 'Owner · Admin · Manager · Employee · Viewer',
  },
  {
    icon: ShieldCheck,
    title: 'Approval-gated AI actions',
    body: 'AI workflows inspect only authorized records in your active organization and prepare drafts for explicit human approval.',
    footer: 'Auditable runs & SSRF-protected research',
  },
];

const architectureSpecs = [
  { label: 'Authentication', value: 'Neon Auth / Better Auth' },
  { label: 'Data isolation', value: 'Organization-scoped queries' },
  { label: 'Access control', value: 'Role-based permissions' },
  { label: 'Audit trail', value: 'Persisted action logs' },
];

export const ProofSection: React.FC = () => {
  const ref = useReveal<HTMLElement>();

  return (
    <>
      <section id="security" ref={ref} className="story-section" aria-labelledby="lp-security-title">
        <div className="lp-label">Security &amp; product architecture</div>
        <div className="story-split-heading">
          <h2 id="lp-security-title" className="lp-h2 lp-reveal">Built with server-enforced<br /><em>boundaries from day one.</em></h2>
          <p className="lp-reveal">
            Look Through separates public product pages from organization-backed data. Guests cannot query
            customer, financial, or AI endpoints without a verified session and active organization membership.
          </p>
        </div>

        <div className="lp-proof-grid">
          {securityPillars.map((item, index) => {
            const Icon = item.icon;
            return (
              <article className="lp-proof-card lp-reveal" key={item.title} style={{ transitionDelay: `${index * 80}ms` }}>
                <Icon size={22} aria-hidden="true" />
                <h3>{item.title}</h3>
                <p>{item.body}</p>
                <footer>{item.footer}</footer>
              </article>
            );
          })}
        </div>

        <div className="lp-video" aria-label="Product Walkthrough Video" style={{ padding: 0, border: 'none', background: 'transparent', minHeight: 'unset' }}>
          <DemoVideoPlayer />
        </div>
      </section>

      <section id="about" className="story-section" aria-labelledby="lp-about-title">
        <div className="lp-label">Platform foundations</div>
        <div className="story-split-heading">
          <h2 id="lp-about-title" className="lp-h2">Built for teams who<br /><em>run the work.</em></h2>
          <p className="lp-lead">
            Look Through brings customer records, deals, invoices, tasks, and grounded AI intelligence into one
            operating system—without sacrificing data isolation or auditability.
          </p>
        </div>

        <div className="lp-team">
          {architectureSpecs.map((spec) => (
            <article className="lp-team-card" key={spec.label}>
              <strong>{spec.value}</strong>
              <small>{spec.label}</small>
            </article>
          ))}
        </div>
      </section>
    </>
  );
};

export default ProofSection;
