import { useEffect, useRef, useState } from 'react';
import { Globe, Check } from 'lucide-react';
import { LANGUAGES, useI18n, type Lang } from '../lib/i18n';

export function LanguageMenu({ dark = false, align = 'end' }: { dark?: boolean; align?: 'start' | 'end' }) {
  const { lang, setLang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = LANGUAGES.find((l) => l.code === lang);

  useEffect(() => {
    const onClick = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onClick); document.removeEventListener('keydown', onKey); };
  }, []);

  const choose = (code: Lang) => {
    setLang(code);
    setOpen(false);
  };

  return (
    <div className="relative z-[60]" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`inline-flex items-center gap-1.5 text-[12px] font-medium transition-colors ${
          dark ? 'text-white/70 hover:text-white' : 'text-ink-2 hover:text-forest-800'
        }`}
      >
        <Globe size={14} />
        <span>{current?.label}</span>
        <svg width="9" height="6" viewBox="0 0 10 6" fill="none" aria-hidden="true" className={`transition-transform ${open ? 'rotate-180' : ''}`}>
          <path d="M1 1l4 4 4-4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label={t('common.language')}
          className={`absolute ${align === 'end' ? 'end-0' : 'start-0'} z-[60] mt-2 w-48 overflow-hidden rounded-lg border border-line bg-white py-1 shadow-[0_18px_40px_-20px_rgba(12,42,32,0.4)]`}
        >
          {LANGUAGES.map((l) => (
            <li key={l.code} role="option" aria-selected={l.code === lang}>
              <button
                type="button"
                onClick={() => choose(l.code)}
                className="flex w-full items-center justify-between px-3 py-2 text-start text-[12.5px] text-ink-2 hover:bg-cream"
              >
                <span>
                  <span className="block font-medium text-ink">{l.native}</span>
                  <span className="block text-[10.5px] text-muted">{l.label}</span>
                </span>
                {l.code === lang && <Check size={13} className="text-brand-600" />}
              </button>
            </li>
          ))}
          <li className="mt-1 border-t border-line px-3 py-2 text-[10.5px] leading-snug text-muted" aria-hidden="true">
            {t('common.mtNote')}
          </li>
        </ul>
      )}
    </div>
  );
}
