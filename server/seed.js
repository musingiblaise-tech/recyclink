/**
 * Reference data only.
 *
 * Categories, platform settings and the sourced transformation catalogue. No
 * accounts, no listings, no businesses: every account in SUKURA is created by
 * the person or organisation that owns it. The first administrator is created
 * at /setup, which is only offered while the user table is empty.
 *
 * `npm run reset` runs this. `npm run reset:demo` (server/seed-demo.js) is the
 * opt-in sample catalogue for screenshots and review.
 */
import { run, get, nowIso } from './lib/db.js';
import { PATHWAYS, pathwaySources } from './lib/transform-catalog.js';

const now = nowIso();
const day = (d) => new Date(Date.now() - d * 864e5).toISOString();

function insert(table, obj) {
  const keys = Object.keys(obj);
  const sql = `INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`;
  const values = keys.map((k) => {
    const v = obj[k];
    if (typeof v === 'boolean') return v ? 1 : 0;
    if (v && typeof v === 'object') return JSON.stringify(v);
    return v ?? null;
  });
  return Number(run(sql, ...values).lastInsertRowid);
}

if (get('SELECT COUNT(*) n FROM categories').n > 0) {
  console.log('Reference data is already present. Run "npm run reset" to rebuild it.');
  process.exit(0);
}

console.log('Seeding SUKURA reference data (no accounts)…');

/* ------------------------------------------------------------ categories */
[
  ['plastics', 'Plastics', 'material', 'kg', 1], ['paper', 'Paper & Cardboard', 'material', 'kg', 2],
  ['metals', 'Metals', 'material', 'kg', 3], ['glass', 'Glass', 'material', 'kg', 4],
  ['textiles', 'Textiles & Clothing', 'material', 'kg', 5], ['e-waste', 'Electronic Waste', 'material', 'kg', 6],
  ['organic', 'Organic Materials', 'material', 'kg', 7],
  ['furniture', 'Furniture', 'product', 'piece', 10], ['decor', 'Decor & Art', 'product', 'piece', 11],
  ['household', 'Household Products', 'product', 'piece', 12], ['packaging', 'Packaging', 'product', 'piece', 13],
  ['construction', 'Construction Products', 'product', 'piece', 14],
  ['second-hand', 'Second-hand Fashion', 'fashion', 'piece', 20], ['recycled-fashion', 'Recycled Fashion', 'fashion', 'piece', 21],
  ['upcycled', 'Upcycled Fashion', 'fashion', 'piece', 22], ['fashion-materials', 'Sustainable Materials', 'fashion', 'kg', 23],
  ['fashion-production', 'Fashion Production', 'fashion', 'piece', 24], ['accessories', 'Accessories', 'fashion', 'piece', 25],
].forEach(([slug, name, division, unit, sort]) => {
  insert('categories', { slug, name, division, unit, sort, active: 1 });
});

/* --------------------------------------------------------------- settings */
const settings = {
  demo_mode: false,
  announcement: {
    en: 'SUKURA is in pilot in Rwanda. Every account and listing here was created by its owner.',
    rw: 'SUKURA iri mu igerageza mu Rwanda. Konti na byose byanditswe hano byaremwe n\'aba bitunze.',
    fr: 'SUKURA est en phase pilote au Rwanda. Chaque compte et chaque annonce ici ont été créés par leur propriétaire.',
    sw: 'SUKURA iko katika awamu ya majaribio nchini Rwanda. Kila akaunti na tangazo hapa limeundwa na mmiliki wake.',
    ar: 'سوكورا في مرحلة تجريبية في رواندا. كل حساب وإعلان هنا أنشأه صاحبه.',
  },
  support_email: 'support@sukura.rw',
  verification_requires_document: true,
};
Object.entries(settings).forEach(([key, value]) => {
  run('INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, ?)', key, JSON.stringify(value), now);
});

/* ------------------------------------------------------- transform academy */
PATHWAYS.forEach((p) => {
  const id = insert('transform_pathways', {
    slug: p.slug,
    title: p.title,
    material_slug: p.materialSlug,
    material_name: p.materialName,
    product: p.product,
    summary: p.summary,
    difficulty: p.difficulty,
    safety: p.safety,
    minutes: p.minutes,
    skills: p.skills,
    tools: p.tools,
    materials: p.materials,
    steps: p.steps,
    quality_checks: p.qualityChecks,
    mistakes: p.mistakes,
    buyers: p.buyers,
    safety_notes: p.safetyNotes,
    status: 'published',
    reviewed_by: p.safety === 'professional-only' ? 'SUKURA editorial' : null,
    reviewed_at: p.safety === 'professional-only' ? day(20) : null,
    created_at: day(30),
  });
  pathwaySources(p).forEach((src) => {
    insert('transform_sources', {
      pathway_id: id,
      label: src.label,
      url: src.url || null,
      publisher: src.publisher,
      kind: src.kind,
      claim: src.claim,
    });
  });
});

console.log(`Seeded ${PATHWAYS.length} transformation pathways and platform settings.`);
console.log('No accounts, listings or businesses were created.');
console.log('Open /setup to create the first administrator.');
