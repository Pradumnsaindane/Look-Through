import React from 'react';
import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';
import './module-ui.css';

export type ModuleTone = 'neutral' | 'accent' | 'ok' | 'warn' | 'bad';

const cx = (...parts: Array<string | false | null | undefined>): string => parts.filter(Boolean).join(' ');

/** Shared page frame: one max width, one vertical rhythm for every module. */
export const ModulePage: React.FC<{ children: React.ReactNode; narrow?: boolean }> = ({ children, narrow }) => (
  <div className={cx('lt-mu-page', narrow && 'is-narrow')}>{children}</div>
);

/** Page title block. The shell already shows the module name, so this is the working title. */
export const ModuleHeader: React.FC<{
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}> = ({ eyebrow, title, description, actions }) => (
  <header className="lt-mu-header">
    <div className="lt-mu-header-copy">
      {eyebrow && <p className="lt-mu-eyebrow">{eyebrow}</p>}
      <h1>{title}</h1>
      {description && <p className="lt-mu-desc">{description}</p>}
    </div>
    {actions && <div className="lt-mu-header-actions">{actions}</div>}
  </header>
);

export interface ModuleTabItem<T extends string> {
  id: T;
  label: string;
  count?: number;
  icon?: React.ReactNode;
}

/** Segmented tab control shared by every module. Keeps arrow-key focus behaviour native. */
export function ModuleTabs<T extends string>({
  items,
  value,
  onChange,
  label,
}: {
  items: ReadonlyArray<ModuleTabItem<T>>;
  value: T;
  onChange: (id: T) => void;
  label: string;
}): React.ReactElement {
  return (
    <div className="lt-mu-tabs" role="tablist" aria-label={label}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={value === item.id}
          className={cx('lt-mu-tab', value === item.id && 'is-active')}
          onClick={() => onChange(item.id)}
        >
          {item.icon}
          <span>{item.label}</span>
          {item.count !== undefined && <span className="lt-mu-tab-count">{item.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Standard surface used for tables, forms and content sections. */
export const ModuleCard: React.FC<{
  title?: string;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  flush?: boolean;
  className?: string;
}> = ({ title, meta, actions, children, flush, className }) => (
  <section className={cx('lt-mu-card', flush && 'is-flush', className)}>
    {(title || meta || actions) && (
      <div className="lt-mu-card-head">
        <div className="lt-mu-card-title">
          {title && <h2>{title}</h2>}
          {meta && <span>{meta}</span>}
        </div>
        {actions && <div className="lt-mu-card-actions">{actions}</div>}
      </div>
    )}
    <div className={cx('lt-mu-card-body', flush && 'is-flush')}>{children}</div>
  </section>
);

export const ModuleStat: React.FC<{ label: string; value: React.ReactNode; note?: string; tone?: ModuleTone }> = ({
  label,
  value,
  note,
  tone = 'neutral',
}) => (
  <div className={cx('lt-mu-stat', `tone-${tone}`)}>
    <p className="lt-mu-stat-label">{label}</p>
    <p className="lt-mu-stat-value">{value}</p>
    {note && <p className="lt-mu-stat-note">{note}</p>}
  </div>
);

export const ModulePill: React.FC<{ tone?: ModuleTone; children: React.ReactNode }> = ({ tone = 'neutral', children }) => (
  <span className={cx('lt-mu-pill', `tone-${tone}`)}>{children}</span>
);

export const ModuleEmpty: React.FC<{ title: string; body?: string; action?: React.ReactNode; icon?: React.ReactNode }> = ({
  title,
  body,
  action,
  icon,
}) => (
  <div className="lt-mu-empty" role="status">
    <span className="lt-mu-empty-icon" aria-hidden="true">{icon ?? <Inbox />}</span>
    <strong>{title}</strong>
    {body && <p>{body}</p>}
    {action && <div className="lt-mu-empty-action">{action}</div>}
  </div>
);

export const ModuleError: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => (
  <div className="lt-mu-empty is-error" role="alert">
    <span className="lt-mu-empty-icon" aria-hidden="true"><AlertCircle /></span>
    <strong>This could not be loaded</strong>
    <p>{message}</p>
    {onRetry && (
      <div className="lt-mu-empty-action">
        <button type="button" className="lt-mu-btn" onClick={onRetry}>
          <RefreshCw size={14} /> Retry
        </button>
      </div>
    )}
  </div>
);

export const ModuleLoading: React.FC<{ label?: string }> = ({ label = 'Loading' }) => (
  <div className="lt-mu-loading" role="status" aria-live="polite">
    <span className="lt-mu-skeleton" />
    <span className="lt-mu-skeleton is-short" />
    <span className="lt-sr">{label}</span>
  </div>
);

export const ModuleToolbar: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className }) => (
  <div className={cx('lt-mu-toolbar', className)}>{children}</div>
);

export const ModuleField: React.FC<{ label: string; hint?: string; children: React.ReactNode }> = ({ label, hint, children }) => (
  <label className="lt-mu-field">
    <span className="lt-mu-field-label">{label}</span>
    {children}
    {hint && <span className="lt-mu-field-hint">{hint}</span>}
  </label>
);
