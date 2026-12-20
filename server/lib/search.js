import { all, get, run } from './db.js';
import { CONCEPTS, STOPWORDS } from './search-lexicon.js';

/**
 * Search that survives a language change.
 *
 * Matching happens in three layers, cheapest first:
 *   1. the lexicon maps a word to a concept, and a concept to every surface form
 *      it has in the five languages plus its category and subtype;
 *   2. whatever the lexicon did not recognise is matched literally;
 *   3. if nothing at all is found, the query is machine-translated once and the
 *      search is repeated, and the response says that it was.
 *
 * The lexicon is the honest part: it only claims to know words it was given.
 */

const MARKS = /\p{M}+/gu;
const PUNCT = /[^\p{L}\p{N}]+/gu;

export function normalize(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(MARKS, '')
    .toLowerCase()
    .replace(PUNCT, ' ')
    .trim();
}

export const tokenize = (text) => normalize(text).split(' ').filter(Boolean);

// Every form, normalized, mapped to the concept it belongs to. Longer forms are
// tried first so "pet bottles" is not swallowed by "pet".
const FORMS = [];
for (const [key, concept] of Object.entries(CONCEPTS)) {
  for (const list of Object.values(concept.forms || {})) {
    for (const raw of list) {
      const form = normalize(raw);
      if (form) FORMS.push({ form, key, words: form.split(' ') });
    }
  }
}
FORMS.sort((a, b) => b.words.length - a.words.length || b.form.length - a.form.length);

let categoryCache = { at: 0, bySlug: new Map() };
function categoryNames() {
  if (Date.now() - categoryCache.at > 60_000) {
    const rows = all('SELECT slug, name FROM categories');
    categoryCache = { at: Date.now(), bySlug: new Map(rows.map((r) => [r.slug, r.name])) };
  }
  return categoryCache.bySlug;
}

/**
 * Finds the concepts a query mentions and the words left over.
 * Returns matched concepts in query order, with the text that triggered them.
 */
export function detect(query) {
  const phrase = ` ${normalize(query)} `;
  const tokens = tokenize(query);
  const consumed = new Array(tokens.length).fill(false);
  const found = new Map();

  for (const entry of FORMS) {
    const needle = ` ${entry.form} `;
    let from = 0;
    for (;;) {
      const at = phrase.indexOf(needle, from);
      if (at === -1) break;
      from = at + needle.length - 1;
      // Mark the tokens this form covers so they are not matched twice.
      const startWord = phrase.slice(0, at).trim().split(' ').filter(Boolean).length;
      for (let i = startWord; i < startWord + entry.words.length; i += 1) {
        if (tokens[i] !== undefined) consumed[i] = true;
      }
      if (!found.has(entry.key)) found.set(entry.key, { key: entry.key, matched: entry.form });
    }
  }

  const concepts = [...found.values()].map(({ key, matched }) => {
    const concept = CONCEPTS[key];
    const names = categoryNames();
    return {
      key,
      label: concept.label,
      matched,
      broad: !!concept.broad,
      categories: concept.categories || [],
      subtypes: concept.subtypes || [],
      forms: [...new Set(Object.values(concept.forms || {}).flat().map(normalize).filter(Boolean))],
      categoryNames: (concept.categories || []).map((slug) => names.get(slug)).filter(Boolean),
    };
  });

  const leftover = tokens.filter((token, i) => !consumed[i] && !STOPWORDS.has(token) && token.length > 1);
  return { concepts, leftover };
}

/**
 * Turns a query into groups of alternative strings. Every group must match, and
 * any alternative inside a group may. That is "amapoto" OR "bottle" OR "PET",
 * AND "moisture" when the buyer also typed that word.
 */
export function expand(query) {
  const { concepts, leftover } = detect(query);
  const groups = concepts.map((concept) => ({
    kind: 'concept',
    key: concept.key,
    label: concept.label,
    matched: concept.matched,
    broad: concept.broad,
    alternatives: [...new Set([
      ...concept.forms,
      ...concept.subtypes.map(normalize),
      ...(concept.broad ? concept.categoryNames.map(normalize) : []),
    ])],
  }));
  for (const word of leftover) groups.push({ kind: 'literal', alternatives: [word] });
  return { groups, concepts, leftover };
}

/**
 * The normalised text a listing is matched against: every searchable field, with
 * punctuation and accents flattened and single spaces around it, so a query can
 * ask for " desk " and not hit "desktop".
 */
export function searchTextFor(listing) {
  const parts = [
    listing.title, listing.description, listing.subtype, listing.tags,
    listing.size, listing.colour, listing.composition,
  ];
  return ` ${normalize(parts.filter(Boolean).join(' '))} `;
}

/** Fills search_text for rows written before the column existed, and repairs it. */
export function ensureSearchIndex() {
  const rows = all('SELECT id, title, description, subtype, tags, size, colour, composition, search_text FROM listings');
  let updated = 0;
  for (const row of rows) {
    const text = searchTextFor(row);
    if (row.search_text !== text) {
      run('UPDATE listings SET search_text = ? WHERE id = ?', text, row.id);
      updated += 1;
    }
  }
  return updated;
}

/** The text a listing is matched against, identical in every query. */
export const LISTING_TEXT = (alias = 'l') =>
  `(coalesce(${alias}.search_text, '') || ' ' || lower(coalesce(c.name, '')) || ' ')`;

/** Builds the SQL fragment and parameters for a query. */
export function listingWhere(query, alias = 'l') {
  const { groups } = expand(query);
  if (!groups.length) return { sql: null, params: [], groups: [] };
  const blob = LISTING_TEXT(alias);
  const clauses = [];
  const params = [];
  for (const group of groups) {
    clauses.push(`(${group.alternatives.map(() => `${blob} LIKE ?`).join(' OR ')})`);
    // Padded on both sides: the stored text has spaces around it, so this matches
    // whole words and phrases only.
    params.push(...group.alternatives.map((form) => `% ${form} %`));
  }
  return { sql: `(${clauses.join(' AND ')})`, params, groups };
}

/** Relevance for a listing row, given the groups that matched it. */
export function scoreListing(row, groups) {
  const title = normalize(row.title);
  const subtype = normalize(row.subtype || '');
  const tags = normalize(row.tags || '');
  const category = normalize(row.category_name || '');
  const description = normalize(row.description || '');

  let score = 0;
  for (const group of groups) {
    let best = 0;
    for (const form of group.alternatives) {
      if (title.includes(form)) best = Math.max(best, 6);
      else if (subtype.includes(form)) best = Math.max(best, 4);
      // A word that names a category should rank that category above an item that
      // merely mentions it, so "plastiki" leads with plastics, not a plastic bench.
      else if (category.includes(form)) best = Math.max(best, group.broad ? 7 : 4);
      else if (tags.includes(form)) best = Math.max(best, 3);
      else if (description.includes(form)) best = Math.max(best, 1.5);
    }
    // A concept match is worth more than a stray word match.
    score += group.kind === 'concept' ? best * 1.5 : best;
  }
  if (row.verified) score += 2;
  if (row.featured) score += 1;
  const ageDays = (Date.now() - new Date(row.created_at).getTime()) / 86_400_000;
  score += Math.max(0, 1.5 - ageDays / 30);
  return score;
}

/** Suggestions for a query that found nothing: nearest lexicon words. */
export function suggest(query, limit = 3) {
  const words = tokenize(query).filter((w) => w.length > 2 && !STOPWORDS.has(w));
  if (!words.length) return [];
  const seen = new Set();
  const scored = [];
  for (const entry of FORMS) {
    if (entry.words.length !== 1) continue;
    for (const word of words) {
      const distance = editDistance(word, entry.form);
      if (distance <= Math.max(1, Math.floor(word.length / 4)) && !seen.has(entry.key)) {
        seen.add(entry.key);
        scored.push({ term: entry.form, label: CONCEPTS[entry.key].label, distance });
      }
    }
  }
  return scored.sort((a, b) => a.distance - b.distance).slice(0, limit);
}

function editDistance(a, b) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 3) return 99;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length];
}

/**
 * One machine translation attempt, used only when the lexicon and literal
 * matching both found nothing. Failure is silent: the caller reports "no
 * results" rather than inventing a query.
 */
export async function translateQuery(query, from = 'rw') {
  if ((process.env.TRANSLATE_PROVIDER || 'mymemory') !== 'mymemory') return null;
  if (from === 'en' || from === 'rw') return null; // the public API refuses rw pairs
  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(query.slice(0, 200))}&langpair=${from}|en`;
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    const data = await res.json();
    const text = data?.responseData?.translatedText;
    if (!text || data.responseStatus !== 200) return null;
    if (normalize(text) === normalize(query)) return null;
    return text;
  } catch {
    return null;
  }
}

/**
 * Concepts whose words start with what has been typed so far. Type-ahead needs
 * this: "ama" is not a word, but it is the beginning of "amapoto".
 */
export function prefixConcepts(query, limit = 3) {
  const term = normalize(query);
  if (term.length < 2) return [];
  const found = new Map();
  for (const entry of FORMS) {
    if (!entry.form.startsWith(term)) continue;
    if (found.has(entry.key)) continue;
    const concept = CONCEPTS[entry.key];
    const names = categoryNames();
    found.set(entry.key, {
      key: entry.key,
      label: concept.label,
      matched: entry.form,
      broad: !!concept.broad,
      categories: concept.categories || [],
      subtypes: concept.subtypes || [],
      forms: [...new Set(Object.values(concept.forms || {}).flat().map(normalize).filter(Boolean))],
      categoryNames: (concept.categories || []).map((slug) => names.get(slug)).filter(Boolean),
    });
    if (found.size >= limit) break;
  }
  return [...found.values()];
}

/** Which language a query is most likely written in, from the lexicon. */
export function guessLanguage(query) {
  const phrase = ` ${normalize(query)} `;
  const hits = {};
  for (const [key, concept] of Object.entries(CONCEPTS)) {
    for (const [lang, list] of Object.entries(concept.forms || {})) {
      for (const raw of list) {
        const form = normalize(raw);
        if (form && phrase.includes(` ${form} `)) hits[lang] = (hits[lang] || 0) + 1;
      }
    }
  }
  const best = Object.entries(hits).sort((a, b) => b[1] - a[1])[0];
  return best ? best[0] : null;
}

/** One OR clause over several columns, with the parameters in the same order. */
function matchClause(columns, likes) {
  const clauses = columns.map((col) => `(${likes.map(() => `${col} LIKE ?`).join(' OR ')})`);
  return { sql: `(${clauses.join(' OR ')})`, params: columns.flatMap(() => likes) };
}

const ENTITIES = {
  businesses: {
    table: 'businesses',
    columns: ['lower(name)', 'lower(industry)', 'lower(description)', 'lower(tagline)'],
    where: "status = 'active'",
  },
  designers: {
    table: 'designers',
    columns: ['lower(brand)', 'lower(bio)', 'lower(materials)', 'lower(services)'],
  },
  reels: {
    table: 'reels r',
    select: 'SELECT r.*, u.name AS creator_name FROM reels r JOIN users u ON u.id = r.creator_id',
    columns: ['lower(r.title)', 'lower(r.description)', 'lower(r.hashtags)'],
    where: "r.status = 'published'",
  },
  collections: {
    table: 'collections c',
    select: 'SELECT c.*, d.brand FROM collections c JOIN designers d ON d.id = c.designer_id',
    columns: ['lower(c.title)', 'lower(c.description)'],
    where: "c.status = 'published'",
  },
  logistics: {
    table: 'logistics_providers',
    columns: ['lower(name)', 'lower(service_area)', 'lower(vehicles)'],
  },
  pathways: {
    table: 'transform_pathways',
    columns: ['lower(title)', 'lower(material_name)', 'lower(product)', 'lower(summary)'],
  },
};

function entityQuery(key, likes, limit) {
  const spec = ENTITIES[key];
  const match = matchClause(spec.columns, likes);
  const where = spec.where ? `${spec.where} AND ${match.sql}` : match.sql;
  return all(`${spec.select || `SELECT * FROM ${spec.table}`} WHERE ${where} LIMIT ${limit}`, ...match.params);
}

function entityCount(key, likes) {
  const spec = ENTITIES[key];
  const match = matchClause(spec.columns, likes);
  const where = spec.where ? `${spec.where} AND ${match.sql}` : match.sql;
  return get(`SELECT COUNT(*) n FROM ${spec.table} WHERE ${where}`, ...match.params).n;
}

/** Cross-entity search. Each group is capped; counts are real, not padded. */
export function searchOthers(query, { limit = 5 } = {}) {
  const { groups } = expand(query);
  const likes = [...new Set(groups.flatMap((g) => g.alternatives))].map((a) => `%${a}%`);
  if (!likes.length) return emptyGroups();
  return {
    businesses: entityQuery('businesses', likes, limit),
    designers: entityQuery('designers', likes, limit),
    reels: entityQuery('reels', likes, limit),
    collections: entityQuery('collections', likes, limit),
    logistics: entityQuery('logistics', likes, limit),
    pathways: entityQuery('pathways', likes, limit),
  };
}

/** Total counts for each group, without the display cap. */
export function countOthers(query) {
  const { groups } = expand(query);
  const likes = [...new Set(groups.flatMap((g) => g.alternatives))].map((a) => `%${a}%`);
  if (!likes.length) return emptyGroups();
  return {
    businesses: entityCount('businesses', likes),
    designers: entityCount('designers', likes),
    reels: entityCount('reels', likes),
    collections: entityCount('collections', likes),
    logistics: entityCount('logistics', likes),
    pathways: entityCount('pathways', likes),
  };
}

function emptyGroups() {
  return { businesses: [], designers: [], reels: [], collections: [], logistics: [], pathways: [] };
}
