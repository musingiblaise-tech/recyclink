/**
 * OPTIONAL sample catalogue. Not run by `npm run reset`.
 *
 * Creates ten sample accounts plus the listings, businesses, reels, designers
 * and logistics providers they own. Every content row carries is_demo = 1 and
 * the accounts use @demo.sukura.rw so `DELETE /api/admin/demo-data` can remove
 * them. Run it only on an empty database, for screenshots or a demo:
 *
 *   npm run reset:demo
 *
 * Production databases should be built with `npm run reset` (reference data
 * only) and the first administrator created at /setup.
 */
import { db, run, get, all, nowIso } from './lib/db.js';
import { hashPassword } from './lib/auth.js';
import { computeImpact, METHODOLOGY_VERSION } from './lib/impact.js';
import { PATHWAYS, pathwaySources } from './lib/transform-catalog.js';

const PASSWORD = 'Sukura2026!';
const now = () => nowIso();
const daysAgo = (d, h = 0) => new Date(Date.now() - d * 864e5 - h * 3600e3).toISOString();
const day = (d) => new Date(Date.now() - d * 864e5).toISOString().slice(0, 10);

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

if (get('SELECT COUNT(*) n FROM users').n > 0 || get('SELECT COUNT(*) n FROM categories').n > 0) {
  console.log('The database is not empty. Run "npm run reset:demo" to rebuild the sample catalogue from scratch.');
  process.exit(0);
}

console.log('Seeding SUKURA demonstration data…');
const pw = hashPassword(PASSWORD);

/* ---------------------------------------------------------------- users */
const users = {};
const userSpecs = [
  ['admin', 'Aline Mukamana', 'admin@demo.sukura.rw', 'individual', 'admin', 'Kigali City', 'Nyarugenge', 'Platform administration'],
  ['collector', 'Jean-Bosco Niyonsaba', 'collector@demo.sukura.rw', 'collector', 'user', 'Kigali City', 'Gasabo', 'Independent collector working with households and small shops in Gasabo.'],
  ['buyer', 'Claudine Uwase', 'buyer@demo.sukura.rw', 'individual', 'user', 'Kigali City', 'Kicukiro', 'Procurement for a small packaging workshop.'],
  ['greencycle', 'Eric Habimana', 'owner@demo.sukura.rw', 'business', 'user', 'Kigali City', 'Gasabo', 'Managing director at GreenCycle Rwanda.'],
  ['nyamihanda', 'Sandrine Nyamihanda', 'designer@demo.sukura.rw', 'designer', 'user', 'Kigali City', 'Kicukiro', 'Designer working with reclaimed denim and mill surplus.'],
  ['ineza', 'Yves Rwigema', 'tailor@demo.sukura.rw', 'designer', 'user', 'Kigali City', 'Gasabo', 'Tailor and upcycling designer.'],
  ['terrafirm', 'Diane Ingabire', 'maker@demo.sukura.rw', 'business', 'user', 'Northern Province', 'Musanze', 'Operations at TerraFirm Composites.'],
  ['cargo', 'Patrick Nsengimana', 'dispatch@demo.sukura.rw', 'logistics', 'user', 'Kigali City', 'Nyarugenge', 'Dispatch at Kigali Cargo Link.'],
  ['amahoro', 'Grace Wanjiru', 'buyer.ke@demo.sukura.rw', 'business', 'user', 'Nairobi', 'Industrial Area', 'Fibre sourcing at Amahoro Fibres, Nairobi.'],
  ['umuganda', 'Clarisse Mukandayisenga', 'recovery@demo.sukura.rw', 'business', 'user', 'Southern Province', 'Huye', 'Textile recovery in Huye.'],
];
userSpecs.forEach(([key, name, email, accountType, role, province, district, bio], i) => {
  users[key] = insert('users', {
    public_id: `usr_${key}`, name, email, password_hash: pw, account_type: accountType, role,
    country: key === 'amahoro' ? 'KE' : 'RW', language: 'en', bio,
    avatar_color: ['#1a7f3c', '#6b4bd8', '#2563eb', '#a9502c', '#a9852c', '#d23b52'][i % 6],
    email_verified: 1, created_at: daysAgo(150 - i * 8), updated_at: now(),
  });
});

/* ------------------------------------------------------------ businesses */
const biz = {};
const bizSpecs = [
  ['greencycle', 'GreenCycle Rwanda', 'Plastic and fibre recovery for Kigali manufacturers', 'Plastics recycling',
   'We buy, sort and process post-consumer plastics and cardboard from collectors and businesses across Kigali. Material is baled or shredded at our Gasabo yard and supplied to manufacturers in Rwanda and the region.',
   'Kigali City', 'Gasabo', 'Kigali City', 2019, '11–50', 1, 'verified', '#123a2b', 'ed-cardboard.jpg'],
  ['nyamihanda', 'Nyamihanda Studio', 'Circular fashion from reclaimed denim and mill surplus', 'Circular fashion',
   'A small Kigali studio making limited runs from reclaimed denim, mill surplus and repaired textiles. Every piece is cut and finished in-house, and offcuts return to the next collection.',
   'Kigali City', 'Kicukiro', 'Kigali City', 2021, '2–10', 1, 'verified', '#6b4bd8', 'ed-warehouse.jpg'],
  ['terrafirm', 'TerraFirm Composites', 'Construction products from recovered plastic and glass', 'Recycled materials manufacturing',
   'We press recovered HDPE and glass aggregate into lumber profiles and paving blocks for outdoor construction. Based in Musanze, supplying builders across the Northern Province.',
   'Northern Province', 'Musanze', 'Northern Province', 2022, '11–50', 1, 'pending', '#a9502c', 'ed-truck.jpg'],
  ['cargo', 'Kigali Cargo Link', 'Collection and regional freight for recovered materials', 'Logistics',
   'Collection, consolidation and cross-border freight for recyclers. We run 3.5 t, 10 t and flatbed vehicles between Kigali, Musanze and the Kenyan border.',
   'Kigali City', 'Nyarugenge', 'Kigali City', 2018, '11–50', 1, 'verified', '#2563eb', 'ed-truck.jpg'],
  ['amahoro', 'Amahoro Fibres', 'Recovered fibre buyer in Nairobi', 'Paper recovery',
   'We buy baled recovered paper and board for conversion into packaging in Nairobi. Import documentation is handled by our clearing agent.',
   'Nairobi', 'Industrial Area', 'Nairobi', 2016, '51–200', 1, 'verified', '#a9852c', 'ed-cardboard.jpg'],
  ['umuganda', 'Umuganda Textiles', 'Graded second-hand clothing and textile recovery', 'Textile recovery',
   'Sorting and grading second-hand clothing for reuse, with fibre recovery for lower grades. Warehouse in Huye serving southern Rwanda.',
   'Southern Province', 'Huye', 'Southern Province', 2020, '2–10', 0, 'unverified', '#d23b52', 'ed-clothes.jpg'],
];
bizSpecs.forEach(([key, name, tagline, industry, description, city, district, province, year, employees, verified, status, color, cover], i) => {
  const owner = key === 'nyamihanda' ? users.nyamihanda : key === 'terrafirm' ? users.terrafirm
    : key === 'cargo' ? users.cargo : key === 'amahoro' ? users.amahoro : key === 'umuganda' ? users.umuganda : users.greencycle;
  biz[key] = insert('businesses', {
    public_id: `biz_${key}`, owner_id: owner, name, slug: key, tagline, description, industry,
    logo_color: color, cover_image: `/img/${cover}`, country: key === 'amahoro' ? 'KE' : 'RW',
    city, district, province, website: `https://${key}.example.rw`, phone: '+250 78 000 0000',
    email: `hello@${key}.rw`, founded_year: year, employees, verified, verification_status: status,
    is_demo: 1, created_at: daysAgo(140 - i * 6),
  });
  run('INSERT INTO business_members (business_id, user_id, role) VALUES (?, ?, ?)', biz[key], owner, 'owner');
  if (key === 'greencycle') run('INSERT INTO business_members (business_id, user_id, role) VALUES (?, ?, ?)', biz[key], users.admin, 'admin');
});

/* ------------------------------------------------------------ categories */
const cat = {};
const catSpecs = [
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
];
catSpecs.forEach(([slug, name, division, unit, sort]) => {
  cat[slug] = insert('categories', { slug, name, division, unit, sort, active: 1 });
});

/* -------------------------------------------------------------- listings */
const listings = {};
function listing(key, data) {
  listings[key] = insert('listings', {
    public_id: `lst_${key}`, seller_id: users.collector, kind: 'material', currency: 'RWF',
    country: 'RW', province: 'Kigali City', district: 'Gasabo', city: 'Kigali',
    status: 'active', is_demo: 1, created_at: daysAgo(10), updated_at: daysAgo(1),
    ...data,
  });
  (data.images || []).forEach((url, i) => run('INSERT INTO listing_images (listing_id, url, sort) VALUES (?, ?, ?)', listings[key], url, i));
}

listing('pet', {
  seller_id: users.collector, title: 'Clean PET bottles, baled and strapped', category_id: cat.plastics,
  subtype: 'PET', description: 'Baled PET bottles collected from hotels and households in Gasabo. Labels and caps removed, rinsed and dried before baling. Bales average 180 kg and are stored under cover.\n\nCollection from our Gasabo yard or delivery within Kigali can be arranged. Samples are available for inspection before purchase.',
  quantity: 1200, unit: 'kg', condition: 'Good', quality: 'Clean and sorted', price: 380, price_type: 'negotiable',
  moq: 100, images: ['/img/mat-pet.jpg'], tags: ['PET', 'baled', 'Kigali'], featured: 1, views: 186, created_at: daysAgo(9),
});
listing('hdpe', {
  seller_id: users.greencycle, business_id: biz.greencycle, title: 'HDPE jerrycans, washed and shredded', category_id: cat.plastics,
  subtype: 'HDPE', description: 'Post-industrial HDPE jerrycans, washed, de-labelled and shredded to 12 mm flake. Material is blue and white, mixed. Moisture below 1% at dispatch.\n\nSupplied in 500 kg bulk bags. Suitable for pipe, sheet and injection applications after re-pelletising.',
  quantity: 800, unit: 'kg', condition: 'Processed', quality: 'Ready for manufacturing', price: 520, price_type: 'fixed',
  moq: 200, images: ['/img/mat-hdpe.jpg'], tags: ['HDPE', 'flake', 'washed'], featured: 1, views: 240, created_at: daysAgo(7),
});
listing('film', {
  seller_id: users.terrafirm, business_id: biz.terrafirm, title: 'Mixed plastic film, post-industrial', category_id: cat.plastics,
  subtype: 'LDPE', description: 'Stretch and shrink film from a packaging converter in Musanze. Clean, dry and baled, with limited print. Suitable for agglomerating into film-grade recyclate.\n\nLoading by forklift at our yard. Transport to Kigali can be quoted separately.',
  quantity: 3.5, unit: 'tonne', condition: 'Good', quality: 'Requires sorting', price: 210, price_type: 'negotiable',
  moq: 1, province: 'Northern Province', district: 'Musanze', city: 'Musanze', images: ['/img/mat-hdpe.jpg'],
  tags: ['LDPE', 'film', 'industrial'], views: 92, created_at: daysAgo(16),
});
listing('cardboard', {
  seller_id: users.greencycle, business_id: biz.greencycle, title: 'Corrugated cardboard bales, export grade', category_id: cat.paper,
  subtype: 'Corrugated cardboard', description: 'Sorted corrugated board baled at our Gasabo yard. Contamination below 2%, moisture controlled, bales strapped to approximately 450 kg.\n\nThis grade has been supplied to converters in Kenya. Export documentation is arranged by the buyer; we provide weight tickets and photographs of each bale.',
  quantity: 6, unit: 'tonne', condition: 'Good', quality: 'Clean and sorted', price: 145, price_type: 'negotiable',
  moq: 1, images: ['/img/mat-cardboard.jpg'], tags: ['cardboard', 'bales', 'export'], featured: 1, views: 312, created_at: daysAgo(5),
});
listing('paper', {
  seller_id: users.collector, title: 'Office paper offcuts, dry and sorted', category_id: cat.paper,
  subtype: 'Office paper', description: 'White office paper offcuts from two printing shops in Nyarugenge. Free of carbon paper, plastic windows and food contamination. Bagged in 25 kg sacks.\n\nBest suited to small notebook production or moulded pulp.',
  quantity: 900, unit: 'kg', condition: 'Good', quality: 'Clean and sorted', price: 190, price_type: 'negotiable',
  moq: 50, district: 'Nyarugenge', images: ['/img/mat-paper.jpg'], tags: ['office paper', 'offcuts'], views: 74, created_at: daysAgo(21),
});
listing('alu', {
  seller_id: users.collector, title: 'Crushed aluminium cans, loose', category_id: cat.metals,
  subtype: 'Aluminium', description: 'Beverage cans collected from events and bars, crushed and bagged. Mixed alloy, minimal steel contamination. Stored dry under cover.\n\nWe can deliver within Kigali or load onto a buyer vehicle. Weight is confirmed on a public scale before payment.',
  quantity: 450, unit: 'kg', condition: 'Good', quality: 'Mixed but recoverable', price: 1850, price_type: 'negotiable',
  moq: 50, images: ['/img/mat-aluminium.jpg'], tags: ['aluminium', 'cans'], featured: 1, views: 268, created_at: daysAgo(12),
});
listing('steel', {
  seller_id: users.terrafirm, business_id: biz.terrafirm, title: 'Steel offcuts from fabrication', category_id: cat.metals,
  subtype: 'Steel', description: 'Mild steel offcuts from a metal workshop, sorted by thickness. Lengths between 30 cm and 1.2 m. Surface rust on some pieces, no paint or galvanising.\n\nSuitable for furniture frames and small fabrication. Weighed at dispatch.',
  quantity: 2, unit: 'tonne', condition: 'Fair', quality: 'Mixed but recoverable', price: 640, price_type: 'negotiable',
  moq: 0.5, province: 'Northern Province', district: 'Musanze', city: 'Musanze', images: ['/img/mat-steel.jpg'],
  tags: ['steel', 'offcuts'], views: 61, created_at: daysAgo(26),
});
listing('glass', {
  seller_id: users.greencycle, business_id: biz.greencycle, title: 'Green glass cullet, sorted and washed', category_id: cat.glass,
  subtype: 'Green glass', description: 'Green container glass, crushed to 20 mm and washed. Ceramics and stones removed by hand sorting. Supplied in 1 tonne bulk bags.\n\nSuitable for new container production or decorative cast glass. We can provide a sample of 5 kg on request.',
  quantity: 1.8, unit: 'tonne', condition: 'Processed', quality: 'Processed', price: 180, price_type: 'fixed',
  moq: 0.5, images: ['/img/mat-glass.jpg'], tags: ['glass', 'cullet', 'green'], views: 143, created_at: daysAgo(18),
});
listing('glass-mixed', {
  seller_id: users.collector, title: 'Mixed container glass, unsorted', category_id: cat.glass,
  subtype: 'Mixed glass', description: 'Mixed clear, green and brown container glass collected from restaurants. Not yet washed or colour-sorted. Contains some ceramics that will need removal.\n\nPriced for buyers who operate their own sorting line.',
  quantity: 4, unit: 'tonne', condition: 'Mixed', quality: 'Requires sorting', price: 120, price_type: 'negotiable',
  moq: 1, images: ['/img/mat-glass.jpg'], tags: ['glass', 'mixed'], views: 58, created_at: daysAgo(30),
});
listing('denim', {
  seller_id: users.nyamihanda, business_id: biz.nyamihanda, title: 'Denim offcuts from our Kigali workshop', category_id: cat.textiles,
  subtype: 'Denim', description: 'Indigo denim offcuts from our own cutting tables, sorted by shade. Sizes range from 15 cm squares to full leg panels. All pieces are clean and dry.\n\nSold by weight. A 5 kg sample box is available for designers who want to check the palette before ordering.',
  quantity: 240, unit: 'kg', condition: 'New', quality: 'Clean and sorted', price: 900, price_type: 'negotiable',
  moq: 10, images: ['/img/mat-denim.jpg'], tags: ['denim', 'offcuts', 'upcycling'], featured: 1, views: 401, created_at: daysAgo(6),
});
listing('shirts', {
  seller_id: users.umuganda, business_id: biz.umuganda, title: 'Graded second-hand cotton shirts', category_id: cat.textiles,
  subtype: 'Used clothing', description: 'Cotton shirts sorted into grade A (reusable, no visible damage) and grade B (minor repairs). Grade A only in this listing, 600 kg across mixed adult sizes.\n\nBaled in 45 kg bales. Photographs of a representative bale are available on request.',
  quantity: 600, unit: 'kg', condition: 'Good', quality: 'Reusable', price: 1200, price_type: 'negotiable',
  moq: 45, province: 'Southern Province', district: 'Huye', city: 'Huye', images: ['/img/mat-linen.jpg'],
  tags: ['second-hand', 'cotton', 'graded'], views: 219, created_at: daysAgo(14),
});
listing('jersey', {
  seller_id: users.nyamihanda, business_id: biz.nyamihanda, title: 'Cotton jersey offcuts, mixed colours', category_id: cat.textiles,
  subtype: 'Cotton', description: 'Soft cotton jersey offcuts from a knitwear run, mixed colours. Ideal for stuffing, patchwork or small accessories. Clean and dry, stored in bags.\n\nAvailable for collection in Kicukiro or delivery within Kigali.',
  quantity: 150, unit: 'kg', condition: 'New', quality: 'Clean and sorted', price: 750, price_type: 'negotiable',
  moq: 20, images: ['/img/mat-jacquard.jpg'], tags: ['jersey', 'cotton', 'offcuts'], views: 97, created_at: daysAgo(24),
});
listing('boards', {
  seller_id: users.collector, title: 'Decommissioned circuit boards', category_id: cat['e-waste'],
  subtype: 'Circuit boards', description: 'Circuit boards from decommissioned office equipment, stored dry in crates. Components are largely intact; batteries have been removed.\n\nSold only to buyers who can demonstrate authorised handling of electronic waste. Documentation of the transfer is required.',
  quantity: 85, unit: 'kg', condition: 'Fair', quality: 'Not yet verified', price: 3400, price_type: 'negotiable',
  moq: 10, images: ['/img/mat-ewaste.jpg'], tags: ['e-waste', 'circuit boards'], views: 132, created_at: daysAgo(33),
});
listing('laptops', {
  seller_id: users.greencycle, business_id: biz.greencycle, title: 'Laptop and desktop units for refurbishment', category_id: cat['e-waste'],
  subtype: 'Computers', description: 'Forty units from a corporate refresh, untested beyond power-on. Storage drives have been removed. Sold as a lot for refurbishment or parts recovery.\n\nBuyers must confirm data destruction and disposal practices.',
  quantity: 40, unit: 'piece', condition: 'Fair', quality: 'Requires sorting', price: 28000, price_type: 'negotiable',
  moq: 5, images: ['/img/mat-ewaste.jpg'], tags: ['computers', 'refurbishment'], views: 176, created_at: daysAgo(40),
});
listing('husk', {
  seller_id: users.collector, title: 'Coffee husk for composting', category_id: cat.organic,
  subtype: 'Agricultural residues', description: 'Dry coffee husk from a washing station in Nyaruguru, bagged and stored under cover. Suitable as a carbon source in compost or for direct soil application after composting.\n\nCollection from Huye, or delivery to Kigali by arrangement.',
  quantity: 5, unit: 'tonne', condition: 'Good', quality: 'Clean and sorted', price: 60, price_type: 'negotiable',
  moq: 1, province: 'Southern Province', district: 'Nyaruguru', city: 'Huye', images: ['/img/mat-organic.jpg'],
  tags: ['coffee husk', 'compost'], views: 84, created_at: daysAgo(28),
});
listing('market-waste', {
  seller_id: users.terrafirm, business_id: biz.terrafirm, title: 'Sorted market organic waste', category_id: cat.organic,
  subtype: 'Food-processing residues', description: 'Fruit and vegetable residues from a Musanze market, sorted to remove plastics and metals. Collected daily and delivered within 24 hours.\n\nBest suited to composting operations within 40 km of Musanze.',
  quantity: 2, unit: 'tonne', condition: 'Fair', quality: 'Requires cleaning', price: 45, price_type: 'negotiable',
  moq: 0.5, province: 'Northern Province', district: 'Musanze', city: 'Musanze', images: ['/img/mat-compost.jpg'],
  tags: ['organic', 'market', 'compost'], views: 46, created_at: daysAgo(35),
});
listing('lumber', {
  seller_id: users.terrafirm, business_id: biz.terrafirm, kind: 'product', title: 'Recycled plastic lumber, 2.4 m profile', category_id: cat.construction,
  description: 'Structural profile pressed from recovered HDPE, 2.4 m long, 100 × 50 mm. Does not rot and needs no treatment. Colour is a mixed grey-green from the feedstock.\n\nSold per length. Delivery across the Northern Province; Kigali delivery quoted separately.',
  quantity: 120, unit: 'piece', condition: 'New', quality: 'Ready for manufacturing', price: 12500, price_type: 'fixed',
  moq: 10, province: 'Northern Province', district: 'Musanze', city: 'Musanze', images: ['/img/prod-lumber.jpg'],
  tags: ['plastic lumber', 'construction'], views: 154, created_at: daysAgo(11),
});
listing('blocks', {
  seller_id: users.terrafirm, business_id: biz.terrafirm, kind: 'product', title: 'Paving blocks with recovered glass aggregate', category_id: cat.construction,
  description: 'Interlocking paving blocks with 30% recovered glass aggregate. 200 × 100 × 60 mm. Suitable for footpaths and light vehicle areas.\n\nMinimum order 100 blocks. Samples available at our Musanze yard.',
  quantity: 800, unit: 'piece', condition: 'New', quality: 'Ready for manufacturing', price: 950, price_type: 'fixed',
  moq: 100, province: 'Northern Province', district: 'Musanze', city: 'Musanze', images: ['/img/prod-blocks.jpg'],
  tags: ['paving', 'glass aggregate'], views: 121, created_at: daysAgo(19),
});
listing('compost', {
  seller_id: users.terrafirm, business_id: biz.terrafirm, kind: 'product', title: 'Compost blend, 25 kg bags', category_id: cat.organic,
  description: 'Mature compost blended from market residues and coffee husk, screened to 10 mm. Sold in 25 kg woven bags.\n\nAnalysis available on request. Not certified organic; intended for landscaping and nursery use.',
  quantity: 300, unit: 'piece', condition: 'New', quality: 'Processed', price: 6500, price_type: 'fixed',
  moq: 10, province: 'Northern Province', district: 'Musanze', city: 'Musanze', images: ['/img/prod-compost.jpg'],
  tags: ['compost', 'soil'], views: 88, created_at: daysAgo(23),
});

const fashionSpecs = [
  ['denim-tote', 'Reclaimed denim tote — indigo', 'accessories', 18000, 'One size', 'Denim, cotton lining',
   'A structured tote cut from reclaimed denim panels, lined with cotton offcuts and finished with reinforced handles. Each bag uses material from at least three pairs of jeans, so the wash varies slightly.\n\nMade in our Kicukiro studio. Handle drop 24 cm.',
   'fash-denim-tote.jpg', users.nyamihanda, biz.nyamihanda, 'New', 1],
  ['linen-shirt', 'Linen offcut shirt — natural', 'upcycled', 42000, 'M', 'Linen',
   'A relaxed shirt cut from surplus linen left over from a hotel contract. Natural undyed colour, shell buttons, single chest pocket.\n\nSmall run of 12 pieces. Cold wash, line dry.',
   'fash-linen-shirt.jpg', users.nyamihanda, biz.nyamihanda, 'New', 0],
  ['corduroy-jacket', 'Corduroy work jacket — sage', 'upcycled', 65000, 'M', 'Cotton corduroy',
   'Reworked from a damaged corduroy jacket: the body was re-cut, the lining replaced with recovered cotton and the cuffs rebuilt. Visible repair at the left elbow is intentional.\n\nOne of one.',
   'fash-corduroy-jacket.jpg', users.ineza, null, 'Good', 1],
  ['jacquard-dress', 'Jacquard evening dress — midnight', 'recycled-fashion', 120000, 'S', 'Recycled polyester jacquard',
   'A floor-length dress in a deadstock jacquard from a Kigali upholstery supplier. Fully lined, concealed zip, hand-finished hem.\n\nMade to order in 10 working days.',
   'fash-jacquard-dress.jpg', users.ineza, null, 'New', 1],
  ['satin-scarf', 'Satin scarf from surplus lining — gold', 'accessories', 15000, 'One size', 'Recycled polyester satin',
   'A long scarf cut from surplus lining fabric, hand-rolled hem. Light enough for evening wear, warm enough for cool mornings.\n\n70 × 180 cm.',
   'fash-satin-scarf.jpg', users.nyamihanda, biz.nyamihanda, 'New', 0],
  ['wool-coat', 'Wool blend coat, reworked — charcoal', 'upcycled', 95000, 'L', 'Wool blend',
   'A wool blend coat taken in at the waist, with a new lining and replaced buttons. Small patch on the inside hem. Cleaned and pressed before dispatch.\n\nOne of one.',
   'fash-wool-coat.jpg', users.ineza, null, 'Good', 0],
  ['hessian-bag', 'Hessian market bag, repaired', 'upcycled', 12000, 'One size', 'Hessian, cotton strap',
   'A coffee sack rebuilt into a market bag with a cotton strap and reinforced base. Stencil marks from the original sack are left visible.\n\nEach bag carries a different print.',
   'fash-hessian-bag.jpg', users.nyamihanda, biz.nyamihanda, 'New', 0],
  ['gingham-apron', 'Gingham apron from table linen', 'upcycled', 18000, 'One size', 'Cotton',
   'An apron cut from surplus restaurant table linen, with a double pocket and adjustable neck strap. Colour is a deep green check.\n\nMachine washable at 40 °C.',
   'fash-gingham-apron.jpg', users.ineza, null, 'New', 0],
  ['herringbone-blazer', 'Herringbone blazer, re-tailored', 'upcycled', 78000, 'M', 'Poly-wool herringbone',
   'A herringbone blazer re-cut to a shorter, boxier shape with new pockets and a replaced lining. Slight shine at the shoulders from its previous life.\n\nOne of one.',
   'fash-herringbone-blazer.jpg', users.ineza, null, 'Good', 0],
  ['terry-set', 'Terry towel set from mill surplus', 'accessories', 22000, 'One size', 'Cotton terry',
   'Two hand towels and a bath towel cut from mill surplus, hemmed in our studio. Colour is a soft blue; small shade variation between pieces.\n\nSet of three.',
   'fash-terry-set.jpg', users.nyamihanda, biz.nyamihanda, 'New', 0],
];
fashionSpecs.forEach(([key, title, category, price, size, composition, description, image, seller, business, condition, featured], i) => {
  listing(`f-${key}`, {
    seller_id: seller, business_id: business, kind: 'fashion', title, category_id: cat[category],
    description, quantity: 1, unit: 'piece', condition, quality: 'Reusable', price, price_type: 'fixed',
    size, composition, colour: title.split('—')[1]?.trim() || 'Natural', images: [`/img/${image}`],
    tags: ['circular fashion', category.replace('-', ' ')], featured, views: 120 + i * 17,
    created_at: daysAgo(3 + i * 2), district: 'Kicukiro', city: 'Kigali',
  });
});

/* ------------------------------------------------------------- designers */
const designers = {};
designers.nyamihanda = insert('designers', {
  public_id: 'dsg_nyamihanda', user_id: users.nyamihanda, business_id: biz.nyamihanda,
  brand: 'Nyamihanda Studio', slug: 'nyamihanda-studio',
  bio: 'Sandrine Nyamihanda cuts limited runs from reclaimed denim and mill surplus in Kicukiro. The studio keeps a material archive of every offcut it receives, and collections are built from what is already on the shelf rather than from new fabric orders.',
  location: 'Kicukiro, Kigali', city: 'Kigali', country: 'RW', cover_image: '/img/ed-warehouse.jpg',
  materials: 'Reclaimed denim, surplus linen, cotton offcuts, deadstock lining',
  services: ['Made-to-order garments', 'Small-batch production', 'Textile sourcing advice'],
  verified: 1, is_demo: 1, created_at: daysAgo(120),
});
designers.ineza = insert('designers', {
  public_id: 'dsg_ineza', user_id: users.ineza,
  brand: 'Ineza Atelier', slug: 'ineza-atelier',
  bio: 'Yves Rwigema re-tailors damaged and out-of-date garments into one-off pieces. The atelier works from a small shop in Gasabo and takes commissions for repair, resizing and re-cutting.',
  location: 'Gasabo, Kigali', city: 'Kigali', country: 'RW', cover_image: '/img/ed-rack.jpg',
  materials: 'Reworked tailoring, corduroy, wool blends, jacquard deadstock',
  services: ['Alterations', 'Re-tailoring', 'One-off commissions'],
  verified: 0, is_demo: 1, created_at: daysAgo(96),
});

const col1 = insert('collections', {
  public_id: 'col_kigali-reclaimed', designer_id: designers.nyamihanda, title: 'Kigali Reclaimed — Volume 01',
  slug: 'kigali-reclaimed-volume-01', season: '2026 · Dry season',
  description: 'Fourteen pieces cut from denim and mill surplus collected in Kigali between January and March. The palette follows the material: indigo, undyed linen, and the soft gold of surplus lining.',
  cover_image: '/img/ed-warehouse.jpg', published_at: daysAgo(20), status: 'published', created_at: daysAgo(20),
});
const col2 = insert('collections', {
  public_id: 'col_second-life', designer_id: designers.ineza, title: 'Second Life Tailoring',
  slug: 'second-life-tailoring', season: '2026 · Long rains',
  description: 'Five garments re-cut from pieces that had reached the end of their first life. Each item records what it was before, and what it became.',
  cover_image: '/img/ed-rack.jpg', published_at: daysAgo(12), status: 'published', created_at: daysAgo(12),
});
[['f-denim-tote', 0], ['f-linen-shirt', 1], ['f-satin-scarf', 2], ['f-hessian-bag', 3]].forEach(([k, sort]) => {
  run('INSERT INTO collection_items (collection_id, listing_id, sort) VALUES (?, ?, ?)', col1, listings[k], sort);
});
[['f-corduroy-jacket', 0], ['f-jacquard-dress', 1], ['f-wool-coat', 2], ['f-gingham-apron', 3], ['f-herringbone-blazer', 4]].forEach(([k, sort]) => {
  run('INSERT INTO collection_items (collection_id, listing_id, sort) VALUES (?, ?, ?)', col2, listings[k], sort);
});

/* ----------------------------------------------------------------- reels */
const reels = {};
const reelSpecs = [
  ['pet-run', users.collector, null, 'Inside a PET collection run in Gasabo', 'We collect from 14 hotels and two schools every Tuesday. This is what a morning looks like before the bales go to GreenCycle.',
   '/reels/reel-1.mp4', '/img/poster-reel-1.jpg', 'Collection', 'pet', ['#PET', '#Kigali', '#collection'], 842],
  ['glass-sort', users.greencycle, biz.greencycle, 'Sorting green glass cullet by hand', 'Ceramics are the fastest way to ruin a glass batch. Our team removes them before crushing.',
   '/reels/reel-2.mp4', '/img/poster-reel-2.jpg', 'Processing', 'glass', ['#glass', '#cullet', '#quality'], 613],
  ['grading', users.umuganda, biz.umuganda, 'How we grade second-hand clothing', 'Grade A, grade B, and fibre. Three piles, three different buyers, and nothing sent to landfill.',
   '/reels/reel-3.mp4', '/img/poster-reel-3.jpg', 'Education', 'shirts', ['#textiles', '#reuse', '#grading'], 1204],
  ['denim-story', users.nyamihanda, biz.nyamihanda, 'From denim offcuts to a finished tote', 'Three pairs of jeans, one bag. This is the cutting and stitching sequence behind our indigo tote.',
   '/reels/reel-4.mp4', '/img/poster-reel-4.jpg', 'Upcycling', 'f-denim-tote', ['#upcycling', '#denim', '#circularfashion'], 2210],
  ['baling', users.greencycle, biz.greencycle, 'Baling cardboard for export', 'Moisture and contamination decide the grade. Here is how we prepare a bale before it leaves the yard.',
   '/reels/reel-5.mp4', '/img/poster-reel-5.jpg', 'Processing', 'cardboard', ['#cardboard', '#baling', '#export'], 476],
  ['why', users.terrafirm, biz.terrafirm, 'Why we press glass into paving blocks', 'Recovered glass replaces sand in our blocks. The result is heavier, denser, and it keeps cullet out of the ground.',
   '/reels/reel-6.mp4', '/img/poster-reel-6.jpg', 'Business stories', 'blocks', ['#construction', '#glass', '#Rwanda'], 731],
];
reelSpecs.forEach(([key, creator, business, title, description, video, poster, category, listingKey, hashtags, views], i) => {
  reels[key] = insert('reels', {
    public_id: `reel_${key}`, creator_id: creator, business_id: business, title, description,
    video_url: video, poster, category, listing_id: listings[listingKey] || null,
    hashtags, status: 'published', views, is_demo: 1, created_at: daysAgo(2 + i * 3),
  });
});
all('SELECT id FROM reels').forEach((r, i) => {
  [users.buyer, users.admin, users.nyamihanda].slice(0, (i % 3) + 1).forEach((uid, j) => {
    run('INSERT OR IGNORE INTO reel_likes (reel_id, user_id, created_at) VALUES (?, ?, ?)', r.id, uid, daysAgo(j + 1));
  });
});
[[reels['denim-story'], users.buyer, 'The lining detail is lovely. Do you take commissions for larger totes?'],
 [reels['glass-sort'], users.terrafirm, 'We would take the sorted cullet for our block line. Sending a message.'],
 [reels['grading'], users.buyer, 'Useful to see the grade B pile. Most buyers never show it.']].forEach(([reel, uid, body], i) => {
  run('INSERT INTO reel_comments (reel_id, user_id, body, created_at) VALUES (?, ?, ?, ?)', reel, uid, body, daysAgo(2 + i));
});
run('INSERT INTO reel_saves (reel_id, user_id, created_at) VALUES (?, ?, ?)', reels['denim-story'], users.buyer, daysAgo(1));
run('INSERT INTO follows (follower_id, business_id, created_at) VALUES (?, ?, ?)', users.buyer, biz.nyamihanda, daysAgo(30));
run('INSERT INTO follows (follower_id, business_id, created_at) VALUES (?, ?, ?)', users.collector, biz.greencycle, daysAgo(60));

/* --------------------------------------------------- offers & transactions */
const offer1 = insert('offers', {
  public_id: 'ofr_pet-claudine', listing_id: listings.pet, buyer_id: users.buyer, seller_id: users.collector,
  quantity: 600, unit: 'kg', price: 340, currency: 'RWF',
  message: 'We can collect on Thursday if the bales are dry. Would you accept RWF 340 per kg for 600 kg?',
  status: 'pending', created_at: daysAgo(1), updated_at: daysAgo(1),
});
const offer2 = insert('offers', {
  public_id: 'ofr_cardboard-grace', listing_id: listings.cardboard, buyer_id: users.amahoro, seller_id: users.greencycle,
  quantity: 3, unit: 'tonne', price: 132, currency: 'RWF',
  message: 'We would consolidate this with another load at the border. Can you confirm moisture content?',
  status: 'pending', created_at: daysAgo(2), updated_at: daysAgo(2),
});

function transaction(key, { listing, buyer, seller, quantity, unit, price, status, created, note }) {
  const id = insert('transactions', {
    public_id: `trx_${key}`, listing_id: listing, buyer_id: buyer, seller_id: seller,
    quantity, unit, agreed_price: price, currency: 'RWF', status, note, created_at: created, updated_at: created,
  });
  run('INSERT INTO transaction_events (transaction_id, status, note, actor_id, created_at) VALUES (?, ?, ?, ?, ?)',
    id, 'agreement', 'Transaction created', buyer, created);
  if (status !== 'agreement') {
    run('INSERT INTO transaction_events (transaction_id, status, note, actor_id, created_at) VALUES (?, ?, ?, ?, ?)',
      id, status, 'Status updated', seller, daysAgo(3));
  }
  return id;
}

const txAlu = transaction('alu-complete', {
  listing: listings.alu, buyer: users.buyer, seller: users.collector, quantity: 200, unit: 'kg',
  price: 1850, status: 'completed', created: daysAgo(34), note: 'Collected from Gasabo yard.',
});
const txGlass = transaction('glass-complete', {
  listing: listings.glass, buyer: users.terrafirm, seller: users.greencycle, quantity: 1, unit: 'tonne',
  price: 180, status: 'completed', created: daysAgo(21), note: 'Delivered to Musanze.',
});
const txDenim = transaction('denim-transit', {
  listing: listings.denim, buyer: users.buyer, seller: users.nyamihanda, quantity: 40, unit: 'kg',
  price: 900, status: 'in_transit', created: daysAgo(5), note: 'Collected by Kigali Cargo Link.',
});
const txCardboard = transaction('cardboard-confirm', {
  listing: listings.cardboard, buyer: users.amahoro, seller: users.greencycle, quantity: 3, unit: 'tonne',
  price: 145, status: 'confirmed', created: daysAgo(3), note: 'Export load, awaiting collection.',
});
run("UPDATE listings SET status='sold', updated_at=? WHERE id=?", daysAgo(20), listings.alu);
run("UPDATE listings SET quantity = quantity - 1 WHERE id = ?", listings.glass);

/* ------------------------------------------------------------ impact */
function impactFor(txId, seller, businessId, categorySlug, categoryName, qty, unit, verified, days) {
  const calc = computeImpact(categorySlug, categoryName, qty, unit);
  insert('impact_records', {
    user_id: seller, business_id: businessId, transaction_id: txId, material_category: categorySlug,
    quantity: qty, unit, co2e_kg: calc.co2eKg, landfill_kg: calc.landfillKg, method: METHODOLOGY_VERSION,
    verified, period: daysAgo(days).slice(0, 7), created_at: daysAgo(days),
  });
}
impactFor(txAlu, users.collector, null, 'metals', 'Metals', 200, 'kg', 1, 20);
impactFor(txGlass, users.greencycle, biz.greencycle, 'glass', 'Glass', 1, 'tonne', 0, 18);

/* ------------------------------------------------- conversations & messages */
function conversation(key, listingId, subject, members, messages) {
  const id = insert('conversations', {
    public_id: `cnv_${key}`, listing_id: listingId, subject,
    created_at: daysAgo(4), updated_at: daysAgo(0.2),
  });
  members.forEach(([uid, read]) => {
    run('INSERT INTO conversation_members (conversation_id, user_id, last_read_at) VALUES (?, ?, ?)',
      id, uid, read ? daysAgo(0.2) : null);
  });
  messages.forEach(([sender, body, when]) => {
    run('INSERT INTO messages (conversation_id, sender_id, body, created_at) VALUES (?, ?, ?, ?)',
      id, sender, body, daysAgo(when));
  });
  return id;
}
conversation('pet', listings.pet, 'Clean PET bottles, baled and strapped',
  [[users.buyer, true], [users.collector, false]],
  [[users.buyer, 'Hello Jean-Bosco. Are the bales still available? We need 600 kg for a trial run.', 3],
   [users.collector, 'Yes, 1,200 kg is in the yard under cover. I can send photos of the bales today.', 2.8],
   [users.buyer, 'Please do. If the material is dry we can collect on Thursday and pay on weighbridge.', 2.5],
   [users.collector, 'Photos sent. The bales have been inside since Friday.', 0.5]]);
conversation('cardboard', listings.cardboard, 'Corrugated cardboard bales, export grade',
  [[users.amahoro, false], [users.greencycle, true]],
  [[users.amahoro, 'We are consolidating a load for Nairobi next week. Is the 6 tonne lot still available?', 2.2],
   [users.greencycle, 'It is. Moisture is around 9% and contamination under 2%.', 2],
   [users.amahoro, 'Good. We have submitted an offer at 132 per kg. Please confirm the loading address.', 1.4]]);

/* ----------------------------------------------------------- notifications */
[
  [users.collector, 'offer', 'New offer received', 'Claudine Uwase offered RWF 340/kg for 600 kg of Clean PET bottles.', '/offers'],
  [users.collector, 'message', 'New message from Claudine Uwase', 'Photos sent. The bales have been inside since Friday.', '/messages'],
  [users.collector, 'transaction', 'Transaction in transit', 'Denim offcuts: status updated to in transit.', '/transactions/trx_denim-transit'],
  [users.greencycle, 'offer', 'New offer received', 'Amahoro Fibres offered RWF 132/kg for 3 tonnes of cardboard.', '/offers'],
  [users.greencycle, 'verification', 'Verification approved', 'GreenCycle Rwanda is now verified.', '/business/greencycle'],
  [users.buyer, 'transaction', 'Transaction completed', 'Crushed aluminium cans: transaction completed.', '/transactions/trx_alu-complete'],
  [users.nyamihanda, 'message', 'New message from Claudine Uwase', 'Can you confirm the denim is pre-washed?', '/messages'],
  [users.admin, 'verification', 'New business verification request', 'TerraFirm Composites submitted documents for review.', '/admin/verifications'],
].forEach(([uid, type, title, body, link]) => {
  insert('notifications', { user_id: uid, type, title, body, link, read: 0, created_at: daysAgo(Math.random() * 5) });
});

/* -------------------------------------------------------- business records */
const inv = {};
const inventorySpecs = [
  ['PET flakes', 'plastics', 4200, 'kg', 'Processed', 800, 'Bay A', 310],
  ['HDPE flake', 'plastics', 1800, 'kg', 'Processed', 600, 'Bay A', 430],
  ['Cardboard bales', 'paper', 6000, 'kg', 'Clean and sorted', 1500, 'Bay B', 120],
  ['Green glass cullet', 'glass', 2400, 'kg', 'Processed', 1000, 'Bay C', 150],
  ['Aluminium cans', 'metals', 300, 'kg', 'Mixed but recoverable', 500, 'Bay C', 1600],
  ['E-waste (boards)', 'e-waste', 120, 'kg', 'Not yet verified', 50, 'Cage', 2800],
];
inventorySpecs.forEach(([name, category, quantity, unit, condition, reorder, location, cost], i) => {
  inv[name] = insert('inventory', {
    business_id: biz.greencycle, name, category_id: cat[category], quantity, unit, condition,
    reorder_level: reorder, location, cost_price: cost, updated_at: daysAgo(i), created_at: daysAgo(90),
  });
  run('INSERT INTO inventory_movements (inventory_id, type, quantity, note, actor_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    inv[name], 'in', quantity, 'Opening balance', users.greencycle, daysAgo(90));
});
run('INSERT INTO inventory_movements (inventory_id, type, quantity, note, actor_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  inv['Aluminium cans'], 'out', 200, 'Sold to Claudine Uwase', users.greencycle, daysAgo(20));
run('INSERT INTO inventory_movements (inventory_id, type, quantity, note, actor_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  inv['Green glass cullet'], 'out', 1000, 'Sold to TerraFirm Composites', users.greencycle, daysAgo(18));

const salesSpecs = [
  ['Claudine Uwase', 'Crushed aluminium cans', 200, 'kg', 1850, 'paid', 20],
  ['TerraFirm Composites', 'Green glass cullet', 1000, 'kg', 180, 'paid', 18],
  ['Kigali Packaging Ltd', 'PET flakes', 800, 'kg', 480, 'paid', 47],
  ['Nyarugenge Print House', 'Cardboard bales', 1500, 'kg', 140, 'paid', 62],
  ['Musanze Blocks', 'HDPE flake', 400, 'kg', 510, 'paid', 75],
  ['Claudine Uwase', 'PET flakes', 300, 'kg', 470, 'paid', 88],
];
salesSpecs.forEach(([buyer, item, qty, unit, price, status, d]) => {
  insert('sales', {
    business_id: biz.greencycle, buyer_name: buyer, item, quantity: qty, unit, unit_price: price,
    currency: 'RWF', status, sold_at: day(d), notes: null,
  });
});
const purchaseSpecs = [
  ['Jean-Bosco Niyonsaba', 'PET bottles, baled', 1200, 'kg', 310, 'received', 9],
  ['Umuganda Textiles', 'Cardboard, loose', 3000, 'kg', 95, 'received', 15],
  ['Musanze Market Co-op', 'Glass bottles', 2000, 'kg', 80, 'received', 24],
  ['Jean-Bosco Niyonsaba', 'Aluminium cans', 450, 'kg', 1600, 'received', 30],
  ['Kigali Offices Group', 'E-waste, mixed', 85, 'kg', 2800, 'pending', 4],
];
purchaseSpecs.forEach(([supplier, item, qty, unit, price, status, d]) => {
  insert('purchases', {
    business_id: biz.greencycle, supplier_name: supplier, item, quantity: qty, unit, unit_price: price,
    currency: 'RWF', status, purchased_at: day(d), notes: null,
  });
});
const expenseSpecs = [
  ['Transport', 'Collection run, Gasabo', 45000, 2], ['Labour', 'Sorting team, week 12', 180000, 5],
  ['Processing', 'Shredder blades', 120000, 11], ['Storage', 'Bay B rent', 90000, 16],
  ['Packaging', 'Baling wire', 32000, 19], ['Utilities', 'Electricity and water', 74000, 25],
  ['Transport', 'Delivery to Musanze', 60000, 33],
];
expenseSpecs.forEach(([category, description, amount, d]) => {
  insert('expenses', { business_id: biz.greencycle, category, description, amount, currency: 'RWF', incurred_on: day(d), created_at: daysAgo(d) });
});
[['Jean-Bosco Niyonsaba', '+250 78 111 2222', 'PET, aluminium', 'Gasabo', 4.6, 'Reliable, material is always dry.'],
 ['Umuganda Textiles', '+250 78 333 4444', 'Cardboard, textiles', 'Huye', 4.1, 'Good grading, transport takes a day.'],
 ['Musanze Market Co-op', '+250 78 555 6666', 'Glass, organic', 'Musanze', 3.8, 'Material needs more sorting than agreed.'],
 ['Kigali Offices Group', '+250 78 777 8888', 'E-waste', 'Nyarugenge', 4.4, 'Documentation is complete.']].forEach(([name, contact, material, location, rating, notes]) => {
  insert('suppliers', { business_id: biz.greencycle, name, contact, material, location, rating, notes, created_at: daysAgo(60) });
});

/* ------------------------------------------------------------- logistics */
const providers = {};
providers.cargo = insert('logistics_providers', {
  public_id: 'lsp_kigali-cargo', user_id: users.cargo, business_id: biz.cargo, name: 'Kigali Cargo Link',
  service_area: 'Kigali, Northern and Eastern Province; cross-border to Kenya and Uganda',
  vehicles: ['Pickup (1 t)', 'Truck (3.5 t)', 'Truck (10 t)', 'Flatbed'],
  phone: '+250 78 222 3344', email: 'dispatch@demo.sukura.rw', verified: 1, rating: 4.6, completed_jobs: 148,
  is_demo: 1, created_at: daysAgo(130),
});
providers.musanze = insert('logistics_providers', {
  public_id: 'lsp_musanze-freight', name: 'Musanze Freight', service_area: 'Northern Province',
  vehicles: ['Pickup (1 t)', 'Truck (3.5 t)'], phone: '+250 78 909 1122', verified: 0, rating: 4.1,
  completed_jobs: 23, is_demo: 1, created_at: daysAgo(70),
});
providers.east = insert('logistics_providers', {
  public_id: 'lsp_east-africa', name: 'East Africa Recovery Transport', service_area: 'Kenya, Uganda, Rwanda',
  vehicles: ['Truck (10 t)', 'Truck (20 t)'], phone: '+254 722 000 111', verified: 1, rating: 4.3,
  completed_jobs: 62, is_demo: 1, created_at: daysAgo(110),
});

const req1 = insert('collection_requests', {
  public_id: 'req_alu-kigali', requester_id: users.buyer, transaction_id: txAlu, provider_id: providers.cargo,
  material: 'Crushed aluminium cans', quantity: 200, unit: 'kg',
  pickup_location: 'Gasabo, Kigali', destination: 'Kicukiro, Kigali', preferred_date: day(2),
  vehicle_type: 'Pickup (1 t)', notes: 'Bags are ready at the gate; call on arrival.',
  contact: '+250 78 444 5555', status: 'provider_assigned', created_at: daysAgo(22), updated_at: daysAgo(21),
});
run('INSERT INTO transport_quotes (public_id, request_id, provider_id, amount, currency, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  'qte_alu-cargo', req1, providers.cargo, 25000, 'RWF', 'Pickup can be there before 10:00.', 'accepted', daysAgo(22));
run('INSERT INTO transport_quotes (public_id, request_id, provider_id, amount, currency, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  'qte_alu-musanze', req1, providers.musanze, 32000, 'RWF', 'Available the same afternoon.', 'declined', daysAgo(22));
run('INSERT INTO delivery_events (request_id, status, note, created_at) VALUES (?, ?, ?, ?)', req1, 'open', 'Request created', daysAgo(22));
run('INSERT INTO delivery_events (request_id, status, note, created_at) VALUES (?, ?, ?, ?)', req1, 'provider_assigned', 'Kigali Cargo Link assigned', daysAgo(21));

const req2 = insert('collection_requests', {
  public_id: 'req_cardboard-export', requester_id: users.greencycle, transaction_id: txCardboard,
  material: 'Corrugated cardboard bales', quantity: 3, unit: 'tonne',
  pickup_location: 'Gasabo, Kigali', destination: 'Nairobi, Kenya', preferred_date: day(6),
  vehicle_type: 'Truck (10 t)', notes: 'Consolidated load. Export documents prepared by buyer.',
  contact: '+250 78 000 0000', status: 'open', created_at: daysAgo(3), updated_at: daysAgo(3),
});
run('INSERT INTO transport_quotes (public_id, request_id, provider_id, amount, currency, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  'qte_cardboard-east', req2, providers.east, 780000, 'RWF', 'Includes border handling at Busia.', 'submitted', daysAgo(2));
run('INSERT INTO transport_quotes (public_id, request_id, provider_id, amount, currency, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  'qte_cardboard-cargo', req2, providers.cargo, 640000, 'RWF', 'Kigali to Nairobi via Busia, 10 t truck.', 'submitted', daysAgo(2));
run('INSERT INTO delivery_events (request_id, status, note, created_at) VALUES (?, ?, ?, ?)', req2, 'open', 'Request created', daysAgo(3));

/* -------------------------------------------------------- reviews & reports */
[
  [users.buyer, 'business', biz.greencycle, 5, 'Material matched the description and the weighbridge ticket was provided without asking.'],
  [users.terrafirm, 'business', biz.greencycle, 4, 'Good glass quality. Loading took longer than planned but the team kept us informed.'],
  [users.buyer, 'business', biz.nyamihanda, 5, 'The denim is exactly the shade shown in the photos. Packing was careful.'],
  [users.amahoro, 'business', biz.greencycle, 4, 'Bales were within the stated moisture range. Export paperwork was straightforward.'],
].forEach(([author, type, target, rating, body], i) => {
  insert('reviews', { author_id: author, target_type: type, target_id: target, rating, body, created_at: daysAgo(8 + i * 4) });
});

insert('reports', {
  reporter_id: users.buyer, target_type: 'listing', target_id: listings['glass-mixed'],
  reason: 'Inaccurate description', details: 'The listing says mixed glass, but the photo shows mostly green cullet from a different lot.',
  status: 'open', created_at: daysAgo(1),
});
insert('business_verifications', {
  business_id: biz.terrafirm, document_name: 'RDB registration certificate',
  document_ref: 'RDB/2022/004871', notes: 'Certificate and a utility bill for the Musanze yard attached.',
  status: 'pending', created_at: daysAgo(2),
});
run("UPDATE businesses SET verification_status = 'pending' WHERE id = ?", biz.terrafirm);

/* --------------------------------------------------------------- settings */
[
  ['demo_mode', true],
  ['announcement', {
    en: 'SUKURA is in pilot in Rwanda. Records marked "Sample" are demonstration data and can be removed by an administrator.',
    rw: 'SUKURA iri mu igerageza mu Rwanda. Inyandiko zanditse "Icyitegererezo" ni amakuru y\'igerageza.',
    fr: 'SUKURA est en phase pilote au Rwanda. Les enregistrements marqués « Exemple » sont des données de démonstration.',
    sw: 'SUKURA iko katika awamu ya majaribio nchini Rwanda. Rekodi zilizo na alama "Sampuli" ni data ya maonyesho.',
    ar: 'سوكورا في مرحلة تجريبية في رواندا. السجلات المميزة بـ"عينة" هي بيانات عرض.',
  }],
  ['support_email', 'support@sukura.rw'],
  ['verification_requires_document', true],
].forEach(([key, value]) => {
  run('INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, ?)', key, JSON.stringify(value), now());
});

/* ------------------------------------------------------------------ audit */
[
  [users.admin, 'business.verification_approve', 'business', String(biz.greencycle), { note: 'RDB certificate checked' }],
  [users.greencycle, 'listing.create', 'listing', String(listings.cardboard), null],
  [users.admin, 'listing.feature', 'listing', String(listings.pet), { featured: true }],
  [users.buyer, 'transaction.completed', 'transaction', String(txAlu), null],
].forEach(([actor, action, entity, entityId, meta], i) => {
  insert('audit_logs', { actor_id: actor, action, entity, entity_id: entityId, meta, ip: '127.0.0.1', created_at: daysAgo(i + 1) });
});


/* ------------------------------------------------------- transform academy */
const pathwayIds = {};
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
    reviewed_at: p.safety === 'professional-only' ? daysAgo(20) : null,
    created_at: daysAgo(30),
  });
  pathwayIds[p.slug] = id;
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

const planOrganiser = insert('transform_plans', {
  public_id: 'plan_organiser_demo',
  user_id: users.collector,
  pathway_id: pathwayIds['cardboard-desk-organiser'],
  level: 'beginner',
  status: 'active',
  completed_steps: [0, 1],
  started_at: daysAgo(6),
  updated_at: daysAgo(2),
});

insert('transform_plans', {
  public_id: 'plan_tote_demo',
  user_id: users.collector,
  pathway_id: pathwayIds['textile-tote-bag'],
  level: 'intermediate',
  status: 'completed',
  completed_steps: [0, 1, 2, 3, 4, 5],
  product_json: {
    name: 'Offcut tote bag',
    description: 'Lined tote sewn from curtain offcuts, 40 × 45 cm, box-and-cross strap joins.',
    cost: 2500,
    price: 12000,
    currency: 'RWF',
    condition: 'New',
  },
  started_at: daysAgo(40),
  updated_at: daysAgo(30),
});

console.log(`Seeded ${PATHWAYS.length} transformation pathways.`);

console.log(`Seeded ${all('SELECT id FROM users').length} users, ${all('SELECT id FROM listings').length} listings, ${all('SELECT id FROM reels').length} reels.`);
console.log(`Sample catalogue ready. Every account uses the password ${PASSWORD} and the @demo.sukura.rw domain.`);
