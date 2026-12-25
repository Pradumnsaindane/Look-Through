import React, { useState } from 'react';
import { AlertCircle, Loader2, Mail, MapPin, Phone, Send } from 'lucide-react';
import { safeFetchJson } from '../../shared/http/safeFetch';
import { useReveal } from './useReveal';

type FieldName = 'name' | 'subject' | 'email' | 'message' | 'website';
type Status = { kind: 'idle' } | { kind: 'submitting' } | { kind: 'success'; message: string } | { kind: 'error'; message: string };

const empty = { name: '', subject: '', email: '', message: '', website: '' };
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateContact(values: typeof empty): Partial<Record<FieldName, string>> {
  const errors: Partial<Record<FieldName, string>> = {};
  if (values.name.trim().length < 2) errors.name = 'Please enter your name (at least 2 characters).';
  else if (values.name.trim().length > 120) errors.name = 'Please keep your name under 120 characters.';
  if (values.subject.trim().length > 160) errors.subject = 'Please keep the subject under 160 characters.';
  if (!values.email.trim()) errors.email = 'Please enter your email address.';
  else if (!emailPattern.test(values.email.trim())) errors.email = 'That email address does not look valid.';
  if (values.message.trim().length < 20) errors.message = 'Tell us a little more — at least 20 characters.';
  else if (values.message.trim().length > 3000) errors.message = 'Please keep the message under 3000 characters.';
  return errors;
}

export const ContactSection: React.FC = () => {
  const ref = useReveal<HTMLElement>();
  const [values, setValues] = useState(empty);
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  const update = (field: FieldName, value: string) => {
    setValues((c) => ({ ...c, [field]: value }));
    if (errors[field]) setErrors((c) => ({ ...c, [field]: undefined }));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const found = validateContact(values);
    setErrors(found);
    if (Object.keys(found).length > 0 || values.website.trim()) {
      setStatus(values.website.trim()
        ? { kind: 'error', message: 'This submission was rejected as automated. Nothing was sent.' }
        : { kind: 'error', message: 'Some fields need attention before the message can be sent.' });
      return;
    }
    setStatus({ kind: 'submitting' });
    try {
      const result = await safeFetchJson<{ reference?: string }>('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: values.name.trim(),
          email: values.email.trim(),
          company: '',
          topic: 'other',
          message: `Subject: ${values.subject.trim() || '(no subject)'}\n\n${values.message.trim()}`,
          website: values.website,
        }),
      });
      if (result.ok) {
        const reference = result.data?.reference;
        setStatus({
          kind: 'success',
          message: reference
            ? `Message received. Your reference is ${reference}. Keep it if you need to follow up.`
            : 'Message received. We will reply to the email address you provided.',
        });
        setValues(empty);
        return;
      }
      setStatus({ kind: 'error', message: result.error?.message || 'The message could not be sent. Nothing was delivered — please try again.' });
    } catch {
      setStatus({ kind: 'error', message: 'The contact service could not be reached, so nothing was sent. Please try again shortly.' });
    }
  };

  const fc = (f: FieldName) => `lp-field${errors[f] ? ' has-error' : ''}`;

  return (
    <section id="contact" ref={ref} className="story-section" aria-labelledby="pr-contact-title">
      <div className="pr-contact">
        <div>
          <span className="lp-label lp-reveal">Contact</span>
          <h2 id="pr-contact-title" className="lp-h2 lp-reveal" style={{ marginTop: 20 }}>We’d Love to Hear<br />From You</h2>
          <p className="lp-reveal" style={{ color: 'var(--pr-muted)', fontSize: 16.5, lineHeight: 1.6, marginTop: 16, maxWidth: '42ch' }}>
            Contact us for inquiries, support, or feedback. We’re here to assist you every step of the way.
          </p>
          <div className="pr-contact-opts lp-reveal">
            <div className="pr-contact-opt">
              <Mail size={19} aria-hidden="true" /><span className="v">hello@lookthrough.com</span>
              <a className="lp-pill-btn" href="mailto:hello@lookthrough.com?subject=Look Through%20enquiry">Email Us</a>
            </div>
            <div className="pr-contact-opt">
              <Phone size={19} aria-hidden="true" /><span className="v">+00 0000 000 00</span>
              <a className="lp-pill-btn" href="tel:+0000000000" aria-label="Call Look Through (placeholder number from the reference design — configure the real number)">Call Us</a>
            </div>
            <div className="pr-contact-opt">
              <MapPin size={19} aria-hidden="true" /><span className="v">Office</span>
              <a className="lp-pill-btn" href="https://www.google.com/maps/search/?api=1&query=Look Through+office" target="_blank" rel="noreferrer">Get Direction</a>
            </div>
          </div>
          <p style={{ color: '#a39d97', fontSize: 12.5, marginTop: 14 }}>
            Phone number and office location are placeholders from the reference design — configure real contact details before launch.
          </p>
        </div>

        <div className="pr-contact-form lp-reveal">
          <form className="in" onSubmit={submit} noValidate aria-label="Send us your query">
            <h3>Send us your query</h3>
            <div className="lp-field-row">
              <div className={fc('name')}>
                <label htmlFor="pr-c-name">Name</label>
                <input id="pr-c-name" name="name" type="text" autoComplete="name" placeholder="Enter your name" value={values.name}
                  onChange={(e) => update('name', e.target.value)} aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? 'pr-c-name-e' : undefined} />
                {errors.name && <span className="lp-error" id="pr-c-name-e">{errors.name}</span>}
              </div>
              <div className={fc('subject')}>
                <label htmlFor="pr-c-subject">Subject</label>
                <input id="pr-c-subject" name="subject" type="text" placeholder="Enter your subject" value={values.subject}
                  onChange={(e) => update('subject', e.target.value)} aria-invalid={Boolean(errors.subject)}
                  aria-describedby={errors.subject ? 'pr-c-subject-e' : undefined} />
                {errors.subject && <span className="lp-error" id="pr-c-subject-e">{errors.subject}</span>}
              </div>
            </div>
            <div className={fc('email')}>
              <label htmlFor="pr-c-email">E-Mail</label>
              <input id="pr-c-email" name="email" type="email" autoComplete="email" placeholder="Enter your email" value={values.email}
                onChange={(e) => update('email', e.target.value)} aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'pr-c-email-e' : undefined} />
              {errors.email && <span className="lp-error" id="pr-c-email-e">{errors.email}</span>}
            </div>
            <div className={fc('message')}>
              <label htmlFor="pr-c-message">Message</label>
              <textarea id="pr-c-message" name="message" placeholder="Enter your message" value={values.message}
                onChange={(e) => update('message', e.target.value)} aria-invalid={Boolean(errors.message)}
                aria-describedby={errors.message ? 'pr-c-message-e' : undefined} />
              {errors.message && <span className="lp-error" id="pr-c-message-e">{errors.message}</span>}
            </div>
            <div className="lp-honeypot" aria-hidden="true">
              <label htmlFor="pr-c-website">Leave this field empty</label>
              <input id="pr-c-website" name="website" type="text" tabIndex={-1} autoComplete="off" value={values.website} onChange={(e) => update('website', e.target.value)} />
            </div>
            <button className="lp-submit" type="submit" disabled={status.kind === 'submitting'} style={{ width: 'auto', padding: '0 26px' }}>
              {status.kind === 'submitting' ? <Loader2 size={16} className="lp-spin" aria-hidden="true" /> : <Send size={15} aria-hidden="true" />}
              {status.kind === 'submitting' ? 'Sending…' : 'Send Your Message'}
            </button>
            {status.kind === 'success' && <p className="lp-form-status is-ok" role="status">{status.message}</p>}
            {status.kind === 'error' && (
              <p className="lp-form-status is-error" role="alert"><AlertCircle size={14} aria-hidden="true" style={{ verticalAlign: -2 }} /> {status.message}</p>
            )}
          </form>
        </div>
      </div>
    </section>
  );
};
export default ContactSection;
