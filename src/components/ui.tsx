import { cloneElement, isValidElement, useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactElement, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ChevronLeft, ChevronRight, Eye, EyeOff, Inbox, Star, X } from 'lucide-react';
import { initials } from '../lib/format';
import { useI18n } from '../lib/i18n';

export function Avatar({ name, color = '#1a7f3c', size = 36, square = false }: { name?: string | null; color?: string; size?: number; square?: boolean }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center font-semibold text-white ${square ? 'rounded-[7px]' : 'rounded-full'}`}
      style={{ width: size, height: size, background: color, fontSize: Math.max(10, size * 0.36) }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}

export function Verified({ verified, label }: { verified?: boolean; label?: string }) {
  if (!verified) return null;
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700">
      <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M8 1.6 9.8 3l2.3-.2.6 2.2 1.9 1.4-1 2.1.4 2.3-2.2.7L10.5 14 8 12.9 5.5 14l-1.3-2.5-2.2-.7.4-2.3-1-2.1 1.9-1.4.6-2.2L6.2 3 8 1.6Z" fill="currentColor" opacity=".16" />
        <path d="m5.4 8.1 1.7 1.7 3.5-3.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {label ?? 'Verified'}
    </span>
  );
}

export function DemoTag({ className = '' }: { className?: string }) {
  const { t } = useI18n();
  return (
    <span className={`inline-flex items-center rounded-[3px] border border-line-2 bg-paper/85 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.09em] text-muted backdrop-blur ${className}`}>
      {t('common.demo')}
    </span>
  );
}

export function Chip({ children, tone = 'default', className = '' }: { children: ReactNode; tone?: 'default' | 'brand' | 'amber' | 'rose' | 'sky' | 'plum' | 'dark'; className?: string }) {
  const tones: Record<string, string> = {
    default: 'chip', brand: 'chip chip-brand', amber: 'chip chip-amber', rose: 'chip chip-rose',
    sky: 'chip chip-sky', plum: 'chip chip-plum', dark: 'chip chip-dark',
  };
  return <span className={`${tones[tone]} ${className}`}>{children}</span>;
}

export function Spinner({ size = 18 }: { size?: number }) {
  return (
    <span
      className="inline-block animate-spin rounded-full border-2 border-current border-t-transparent align-[-2px]"
      style={{ width: size, height: size }}
      role="status"
      aria-label="Loading"
    />
  );
}

export function LoadingBlock({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div className="flex min-h-[220px] flex-col items-center justify-center gap-3 text-muted">
      <Spinner size={22} />
      <p className="text-[13px]">{label ?? t('common.loading')}</p>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <div className="flex min-h-[220px] flex-col items-center justify-center gap-3 px-6 text-center">
      <AlertTriangle size={22} className="text-[#b3261e]" />
      <p className="max-w-md text-[13.5px] text-ink-2">{message || t('common.error')}</p>
      {onRetry && <button type="button" className="btn btn-outline btn-sm" onClick={onRetry}>{t('actions.retry')}</button>}
    </div>
  );
}

export function EmptyState({ title, body, action, icon }: { title: string; body?: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-sand text-muted">
        {icon ?? <Inbox size={19} />}
      </div>
      <h3 className="font-display text-[16px] font-bold text-ink">{title}</h3>
      {body && <p className="max-w-sm text-[13px] leading-relaxed text-muted">{body}</p>}
      {action}
    </div>
  );
}

export function Pagination({ page, pages, onChange }: { page: number; pages: number; onChange: (page: number) => void }) {
  if (pages <= 1) return null;
  const items: (number | 'gap')[] = [];
  for (let i = 1; i <= pages; i += 1) {
    if (i === 1 || i === pages || Math.abs(i - page) <= 1) items.push(i);
    else if (items[items.length - 1] !== 'gap') items.push('gap');
  }
  return (
    <nav className="flex items-center justify-center gap-1 pt-8" aria-label="Pagination">
      <button type="button" className="btn btn-quiet btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Previous page">
        <ChevronLeft size={15} className="flip-x" />
      </button>
      {items.map((item, i) => item === 'gap' ? (
        <span key={`gap-${i}`} className="px-1.5 text-muted">…</span>
      ) : (
        <button
          key={item}
          type="button"
          onClick={() => onChange(item)}
          aria-current={item === page ? 'page' : undefined}
          className={`h-8 min-w-8 rounded-[6px] px-2 text-[12.5px] font-semibold ${item === page ? 'bg-forest-900 text-white' : 'text-ink-2 hover:bg-sand'}`}
        >
          {item}
        </button>
      ))}
      <button type="button" className="btn btn-quiet btn-sm" disabled={page >= pages} onClick={() => onChange(page + 1)} aria-label="Next page">
        <ChevronRight size={15} className="flip-x" />
      </button>
    </nav>
  );
}

export function Modal({
  open, onClose, title, children, footer, width = 520,
}: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; width?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.querySelector<HTMLElement>('input, select, textarea, button')?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-forest-950/55 p-0 sm:items-center sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="fade-up max-h-[92vh] w-full overflow-y-auto rounded-t-xl bg-white shadow-[0_30px_80px_-30px_rgba(7,28,21,0.6)] sm:rounded-xl"
        style={{ maxWidth: width }}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="font-display text-[15px] font-bold">{title}</h2>
          <button type="button" onClick={onClose} className="rounded p-1 text-muted hover:bg-sand hover:text-ink" aria-label="Close dialog">
            <X size={16} />
          </button>
        </div>
        <div className="px-5 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line bg-cream/60 px-5 py-3.5">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({
  label, htmlFor, error, hint, required, children, className = '',
}: { label: string; htmlFor?: string; error?: string; hint?: string; required?: boolean; children: ReactNode; className?: string }) {
  const autoId = useId();
  const id = htmlFor ?? autoId;
  const noteId = `${id}-note`;
  const note = error ?? hint;

  // Bind the label to the control so clicking it focuses the input and screen
  // readers announce the field name.
  const control =
    !htmlFor && isValidElement(children)
      ? cloneElement(children as ReactElement<{ id?: string; 'aria-describedby'?: string }>, {
          id,
          ...(note ? { 'aria-describedby': noteId } : {}),
        })
      : children;

  return (
    <div className={className}>
      <label className="label" htmlFor={id}>
        {label} {required && <span className="text-[#b3261e]">*</span>}
      </label>
      {control}
      {note ? <p id={noteId} className={error ? 'error-text' : 'hint'}>{note}</p> : null}
    </div>
  );
}

export function Tabs({ tabs, value, onChange, className = '' }: { tabs: { id: string; label: string; count?: number }[]; value: string; onChange: (id: string) => void; className?: string }) {
  return (
    <div className={`flex gap-1 overflow-x-auto border-b border-line hide-scrollbar ${className}`} role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          role="tab"
          type="button"
          aria-selected={value === tab.id}
          onClick={() => onChange(tab.id)}
          className={`relative whitespace-nowrap px-3.5 py-2.5 text-[13px] font-semibold transition-colors ${
            value === tab.id ? 'text-forest-900' : 'text-muted hover:text-ink'
          }`}
        >
          {tab.label}
          {tab.count != null && <span className="ms-1.5 rounded bg-sand px-1.5 py-0.5 text-[10.5px] text-ink-2 num">{tab.count}</span>}
          {value === tab.id && <span className="absolute inset-x-2 bottom-0 h-[2px] bg-brand-600" />}
        </button>
      ))}
    </div>
  );
}

export function SectionHead({
  eyebrow, title, sub, action, align = 'center', light = false,
}: { eyebrow?: string; title: string; sub?: string; action?: ReactNode; align?: 'center' | 'start'; light?: boolean }) {
  return (
    <div className={`flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between ${align === 'center' ? 'text-center sm:text-start' : ''}`}>
      <div className={align === 'center' ? 'mx-auto max-w-2xl sm:mx-0' : ''}>
        {eyebrow && <span className={`rule-label ${light ? 'eyebrow-light' : ''}`}>{eyebrow}</span>}
        <h2 className={`section-title mt-3 ${light ? 'text-white' : ''}`}>{title}</h2>
        {sub && <p className={`mt-2.5 text-[14.5px] leading-relaxed ${light ? 'text-white/65' : 'text-muted'}`}>{sub}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function Rating({ value, count }: { value?: number | null; count?: number }) {
  if (!value) return null;
  return (
    <span className="inline-flex items-center gap-1 text-[12px] text-ink-2">
      <Star size={13} className="fill-gold text-gold" />
      <span className="font-semibold num">{value.toFixed(1)}</span>
      {count != null && <span className="text-muted">({count})</span>}
    </span>
  );
}

export function Breadcrumb({ items }: { items: { label: string; to?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted">
      {items.map((item, i) => (
        <span key={`${item.label}-${i}`} className="flex items-center gap-1.5">
          {i > 0 && <span className="text-line-2">/</span>}
          {item.to ? <Link to={item.to} className="hover:text-forest-800">{item.label}</Link> : <span className="text-ink-2">{item.label}</span>}
        </span>
      ))}
    </nav>
  );
}

export function PageHeader({ eyebrow, title, sub, action }: { eyebrow?: string; title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="mt-2 font-display text-[clamp(23px,2.4vw,29px)] font-extrabold tracking-[-0.025em]">{title}</h1>
        {sub && <p className="mt-2 max-w-2xl text-[13.5px] leading-relaxed text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function SkeletonCard() {
  return (
    <div className="overflow-hidden rounded-[10px] border border-line bg-white">
      <div className="skeleton aspect-[4/3]" />
      <div className="space-y-2 p-3.5">
        <div className="skeleton h-3 w-20 rounded" />
        <div className="skeleton h-4 w-4/5 rounded" />
        <div className="skeleton h-3 w-1/2 rounded" />
      </div>
    </div>
  );
}

export function PasswordInput({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <input {...props} type={shown ? 'text' : 'password'} className={`input pe-10 ${className}`} />
      <button
        type="button"
        onClick={() => setShown((v) => !v)}
        aria-label={shown ? 'Hide password' : 'Show password'}
        aria-pressed={shown}
        className="absolute end-0 top-0 flex h-full w-10 items-center justify-center rounded-e-[8px] text-muted hover:text-ink"
      >
        {shown ? <EyeOff size={15} /> : <Eye size={15} />}
      </button>
    </div>
  );
}
