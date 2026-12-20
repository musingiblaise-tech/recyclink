// Platform reference data: the categories, transformation pathways and settings
// a working installation needs before any user has created anything. It holds no
// accounts, listings or transactions, so it is safe to run on every boot.
import { get, run, nowIso } from './db.js';
import { PATHWAYS, pathwaySources } from './transform-catalog.js';

const CATEGORIES = [
  ['plastics', 'Plastics', 'material', 'kg', 1],
  ['paper', 'Paper & Cardboard', 'material', 'kg', 2],
  ['metals', 'Metals', 'material', 'kg', 3],
  ['glass', 'Glass', 'material', 'kg', 4],
  ['textiles', 'Textiles & Clothing', 'material', 'kg', 5],
  ['e-waste', 'Electronic Waste', 'material', 'kg', 6],
  ['organic', 'Organic Materials', 'material', 'kg', 7],
  ['furniture', 'Furniture', 'product', 'piece', 10],
  ['decor', 'Decor & Art', 'product', 'piece', 11],
  ['household', 'Household Products', 'product', 'piece', 12],
  ['packaging', 'Packaging', 'product', 'piece', 13],
  ['construction', 'Construction Products', 'product', 'piece', 14],
  ['second-hand', 'Second-hand Fashion', 'fashion', 'piece', 20],
  ['recycled-fashion', 'Recycled Fashion', 'fashion', 'piece', 21],
  ['upcycled', 'Upcycled Fashion', 'fashion', 'piece', 22],
  ['fashion-materials', 'Sustainable Materials', 'fashion', 'kg', 23],
  ['fashion-production', 'Fashion Production', 'fashion', 'piece', 24],
  ['accessories', 'Accessories', 'fashion', 'piece', 25],
];

const SETTINGS = [
  ['demo_mode', false],
  ['announcement', {
    en: 'SUKURA is in pilot in Rwanda. Marketplace figures come from real accounts and completed transactions.',
    rw: 'SUKURA iri mu igerageza mu Rwanda. Imibare y\'isoko ikomoka ku bakoresha nyabo n\'ubucuruzi bwarangiye.',
    fr: 'SUKURA est en phase pilote au Rwanda. Les chiffres du marché proviennent de comptes réels et de transactions terminées.',
    sw: 'SUKURA iko katika awamu ya majaribio nchini Rwanda. Takwimu za soko zinatoka kwa akaunti halisi na miamala iliyokamilika.',
    ar: 'سوكورا في مرحلة تجريبية في رواندا. أرقام السوق تأتي من حسابات حقيقية ومعاملات مكتملة.',
  }],
  ['support_email', 'support@sukura.rw'],
  ['verification_requires_document', true],
];

export function ensureReferenceData() {
  const now = nowIso();
  const categories = {};

  CATEGORIES.forEach(([slug, name, division, unit, sort]) => {
    const existing = get('SELECT id FROM categories WHERE slug = ?', slug);
    categories[slug] = existing
      ? existing.id
      : Number(run(
        'INSERT INTO categories (slug, name, division, unit, sort, active) VALUES (?, ?, ?, ?, ?, 1)',
        slug, name, division, unit, sort
      ).lastInsertRowid);
  });

  const pathways = {};
  PATHWAYS.forEach((p) => {
    const existing = get('SELECT id FROM transform_pathways WHERE slug = ?', p.slug);
    const id = existing ? existing.id : Number(run(
      `INSERT INTO transform_pathways
        (slug, title, material_slug, material_name, product, summary, difficulty, safety, minutes,
         skills, tools, materials, steps, quality_checks, mistakes, buyers, safety_notes,
         status, reviewed_by, reviewed_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?, ?)`,
      p.slug, p.title, p.materialSlug, p.materialName, p.product, p.summary, p.difficulty, p.safety,
      p.minutes, JSON.stringify(p.skills), JSON.stringify(p.tools), JSON.stringify(p.materials),
      JSON.stringify(p.steps), JSON.stringify(p.qualityChecks), JSON.stringify(p.mistakes),
      JSON.stringify(p.buyers), JSON.stringify(p.safetyNotes),
      p.safety === 'professional-only' ? 'SUKURA editorial' : null,
      p.safety === 'professional-only' ? now : null,
      now
    ).lastInsertRowid);
    pathways[p.slug] = id;
    if (!existing) {
      pathwaySources(p).forEach((src) => {
        run(
          'INSERT INTO transform_sources (pathway_id, label, url, publisher, kind, claim) VALUES (?, ?, ?, ?, ?, ?)',
          id, src.label, src.url || null, src.publisher, src.kind, src.claim
        );
      });
    }
  });

  SETTINGS.forEach(([key, value]) => {
    if (!get('SELECT key FROM system_settings WHERE key = ?', key)) {
      run('INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, ?)', key, JSON.stringify(value), now);
    }
  });

  return { categories, pathways };
}
