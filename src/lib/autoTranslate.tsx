/**
 * Whole-page translation.
 *
 * src/lib/i18n.tsx holds the reviewed catalogue (navigation, forms, the labels
 * that appear on every screen). Everything else — long explanatory copy,
 * page-specific headings, dashboard labels — is translated here, once per
 * language, and stored on the server. The English original is kept on every
 * node we touch so switching back to English restores the page exactly.
 *
 * Only text is touched: inputs, code, numbers, prices and anything marked
 * data-no-translate are left alone, and a failed request leaves the original
 * in place rather than showing a guess.
 */
import { useEffect } from 'react';
import { api } from './api';
import { localisedStrings, useI18n } from './i18n';

const SKIP = 'code, pre, script, style, noscript, textarea, svg, [data-no-translate], [contenteditable="true"]';
const HAS_WORDS = /[A-Za-z\u00C0-\u024F\u0600-\u06FF]{2}/;
const ONLY_SYMBOLS = /^[\s\d\p{Sc}.,:%/–—-]+$/u;
const CACHE_LIMIT = 4000;
const BATCH = 50;

type Cache = Record<string, string>;

const cacheKey = (lang: string) => `sukura.translate.${lang}`;

function readCache(lang: string): Cache {
  try {
    const raw = localStorage.getItem(cacheKey(lang));
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeCache(lang: string, cache: Cache) {
  try {
    const entries = Object.entries(cache);
    const trimmed = entries.length > CACHE_LIMIT ? Object.fromEntries(entries.slice(-CACHE_LIMIT)) : cache;
    localStorage.setItem(cacheKey(lang), JSON.stringify(trimmed));
  } catch {
    /* storage full: the server copy is the source of truth */
  }
}

function acceptable(value: string) {
  const text = value.trim();
  return text.length >= 2 && text.length <= 400 && HAS_WORDS.test(text) && !ONLY_SYMBOLS.test(text);
}

function withSpacing(original: string, translated: string) {
  const lead = original.match(/^\s*/)?.[0] ?? '';
  const trail = original.match(/\s*$/)?.[0] ?? '';
  return `${lead}${translated}${trail}`;
}

export function TranslationBridge() {
  const { lang } = useI18n();

  useEffect(() => {
    if (lang === 'en') return;
    const cache = readCache(lang);
    const originals = new Map<Text, string>();
    // The text we actually wrote, so cleanup only restores nodes we still own.
    const applied = new Map<Text, string>();
    const attributeOriginals = new Map<Element, Record<string, string>>();
    const reviewed = localisedStrings(lang);
    const reviewedLong = [...reviewed].filter((value) => value.length >= 14);
    const alreadyLocalised = (text: string) =>
      reviewed.has(text) ||
      (lang === 'ar' && /[\u0600-\u06FF]/.test(text)) ||
      reviewedLong.some((value) => text.includes(value));
    const queued = new Set<string>();
    // A phrase the model leaves unchanged must not be requested again, or the
    // observer would keep asking for the same string on every pass.
    const attempted = new Set<string>();
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let inFlight = false;

    const applyText = (node: Text) => {
      const raw = node.nodeValue ?? '';
      const source = raw.trim();
      if (!acceptable(source) || alreadyLocalised(source)) return;
      const translated = cache[source];
      if (!translated) {
        if (!originals.has(node)) originals.set(node, raw);
        if (!attempted.has(source)) queued.add(source);
        return;
      }
      if (!originals.has(node)) originals.set(node, raw);
      const original = originals.get(node) ?? raw;
      // React may re-render the same node with new English text; follow it.
      if (original.trim() !== source && !cache[original.trim()]) originals.set(node, raw);
      const next = withSpacing(raw, translated);
      if (raw !== next) { node.nodeValue = next; applied.set(node, next); }
    };

    const applyAttribute = (el: Element, name: string) => {
      const raw = el.getAttribute(name) ?? '';
      const source = raw.trim();
      if (!acceptable(source) || alreadyLocalised(source)) return;
      const store = attributeOriginals.get(el) ?? {};
      if (!(name in store)) store[name] = raw;
      attributeOriginals.set(el, store);
      const translated = cache[source];
      if (!translated) { if (!attempted.has(source)) queued.add(source); return; }
      if (raw !== translated) el.setAttribute(name, translated);
    };

    const scan = () => {
      if (stopped) return;
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          const parent = (node as Text).parentElement;
          if (!parent || parent.closest(SKIP)) return NodeFilter.FILTER_REJECT;
          return acceptable(node.nodeValue ?? '') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
        },
      });
      const nodes: Text[] = [];
      while (walker.nextNode()) nodes.push(walker.currentNode as Text);
      nodes.forEach(applyText);

      document.querySelectorAll<HTMLElement>('input[placeholder], [title], [aria-label]').forEach((el) => {
        if (el.closest(SKIP)) return;
        if (el.hasAttribute('placeholder')) applyAttribute(el, 'placeholder');
        if (el.hasAttribute('title')) applyAttribute(el, 'title');
        // aria-labels are announced by screen readers, so they are translated too
        if (el.hasAttribute('aria-label')) applyAttribute(el, 'aria-label');
      });

      void flush();
    };

    const flush = async () => {
      if (stopped || inFlight || queued.size === 0) return;
      inFlight = true;
      const batch = [...queued].slice(0, BATCH);
      batch.forEach((s) => { queued.delete(s); attempted.add(s); });
      try {
        const res = await api<{ translations: Cache }>('/i18n/translate', {
          method: 'POST',
          body: { lang, strings: batch },
        });
        let changed = false;
        for (const [source, target] of Object.entries(res.translations || {})) {
          if (target && target !== source) { cache[source] = target; changed = true; }
        }
        if (changed) {
          writeCache(lang, cache);
          if (!stopped) scanAgain();
        }
      } catch {
        /* keep the English text rather than showing something invented */
      } finally {
        inFlight = false;
        if (!stopped && queued.size) setTimeout(() => void flush(), 200);
      }
    };

    const observer = new MutationObserver(() => {
      if (stopped) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { timer = null; scan(); }, 120);
    });

    const scanAgain = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { timer = null; scan(); }, 30);
    };

    const start = () => {
      scan();
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    };
    start();

    return () => {
      stopped = true;
      observer.disconnect();
      if (timer) clearTimeout(timer);
      originals.forEach((value, node) => {
        if (applied.get(node) === node.nodeValue) node.nodeValue = value;
      });
      attributeOriginals.forEach((store, el) => {
        Object.entries(store).forEach(([name, value]) => {
          if (el.getAttribute(name) === cache[value.trim()]) el.setAttribute(name, value);
        });
      });
    };
  }, [lang]);

  return null;
}
