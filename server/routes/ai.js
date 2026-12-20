import { Router } from 'express';
import { all, get, run, nowIso } from '../lib/db.js';
import { currentUser, requireAuth } from '../lib/auth.js';
import { str, num, int, json } from '../lib/util.js';
import { computeImpact } from '../lib/impact.js';
import {
  ASSISTANT_SYSTEM, askModel, chatCompletion, classifyImage, llmConfigured, llmLabel, providerChain, visionProvider,
} from '../lib/llm.js';

const router = Router();

const VISION_MODEL = 'sukura-colour-texture-v1';
const translateProvider = () => process.env.TRANSLATE_PROVIDER || 'mymemory';
const LANG_NAMES = { rw: 'Kinyarwanda', fr: 'French', sw: 'Swahili', ar: 'Modern Standard Arabic', en: 'English' };
const SUBTYPES = {
  plastics: ['PET', 'HDPE', 'LDPE', 'PP', 'PVC', 'PS', 'Mixed plastics'],
  paper: ['Cardboard', 'Corrugated cardboard', 'Office paper', 'Newspaper', 'Mixed paper'],
  metals: ['Aluminium', 'Steel', 'Iron', 'Copper', 'Brass', 'Mixed metals'],
  glass: ['Clear glass', 'Green glass', 'Brown glass', 'Mixed glass'],
  textiles: ['Used clothing', 'Textile offcuts', 'Cotton', 'Polyester', 'Denim', 'Mixed textiles'],
  'e-waste': ['Computers', 'Phones', 'Cables', 'Circuit boards', 'Components'],
  organic: ['Agricultural residues', 'Food-processing residues', 'Compostable waste'],
};

const CHECKS = {
  plastics: ['Look for the resin code (1–7) printed on the item.', 'Check whether the item floats in water (polyolefins do, PET sinks).', 'Note whether the material is rigid, film or foam.'],
  paper: ['Check for plastic lamination or wax coating.', 'Confirm the fibre is dry and free of food contamination.', 'Separate corrugated board from mixed office paper.'],
  metals: ['Test with a magnet: steel and iron are magnetic, aluminium is not.', 'Check for coatings, paint or mixed alloys.', 'Weigh a sample to confirm the density.'],
  glass: ['Confirm the colour sorting (clear, green, brown).', 'Check for ceramics or Pyrex, which contaminate glass batches.', 'Confirm the material is container glass, not window glass.'],
  textiles: ['Check the fibre label or burn test for composition.', 'Separate reusable garments from fibre-only offcuts.', 'Note zips, buttons and trims that need removal.'],
  'e-waste': ['Confirm the item is complete and not physically damaged.', 'Check for removable batteries and data-bearing storage.', 'Only authorised handlers should process hazardous components.'],
  organic: ['Confirm the material is free of plastics and metals.', 'Check moisture content and odour.', 'Confirm it is suitable for composting or animal feed.'],
};

const KEYWORDS = {
  plastics: ['plastic', 'pet', 'hdpe', 'bottle', 'polymer', 'flakes', 'pellet'],
  paper: ['paper', 'cardboard', 'carton', 'kraft', 'newsprint'],
  metals: ['metal', 'aluminium', 'aluminum', 'steel', 'copper', 'brass', 'can', 'scrap'],
  glass: ['glass', 'bottle', 'cullet', 'jar'],
  textiles: ['textile', 'fabric', 'cloth', 'clothing', 'denim', 'cotton', 'garment', 'offcut'],
  'e-waste': ['electronic', 'ewaste', 'e-waste', 'computer', 'phone', 'cable', 'circuit', 'battery'],
  organic: ['organic', 'compost', 'food', 'agricultural', 'biomass', 'residue'],
};

function colourName(h, s, b) {
  if (s < 0.12) return b > 0.75 ? 'white / light grey' : b < 0.3 ? 'black / dark grey' : 'grey';
  if (h < 20 || h >= 340) return 'red';
  if (h < 45) return 'orange / brown';
  if (h < 70) return 'yellow';
  if (h < 165) return 'green';
  if (h < 200) return 'cyan';
  if (h < 260) return 'blue';
  if (h < 320) return 'purple';
  return 'pink';
}

function scoreCategories(f) {
  const { saturation: s, brightness: b, hue: h, edge: e, transparency: t, variance: v } = f;
  const scores = {};
  const reasons = {};
  const add = (key, amount, reason) => {
    scores[key] = (scores[key] || 0) + amount;
    (reasons[key] = reasons[key] || []).push(reason);
  };

  if (t > 0.16) add('glass', 0.3, `Transparent or reflective regions cover about ${Math.round(t * 100)}% of the image.`);
  if (t > 0.1) add('plastics', 0.16, 'Some transparent or glossy areas suggest moulded packaging.');
  if (h >= 20 && h <= 52 && s < 0.5) add('paper', 0.26, 'Warm brown/tan tones are typical of kraft fibre and cardboard.');
  if (e > 0.34) add('paper', 0.12, 'High edge density is consistent with fibrous, folded or torn surfaces.');
  if (s < 0.2) add('metals', 0.22, 'Very low colour saturation suggests an unpainted metal surface.');
  if (s < 0.2 && b > 0.35 && b < 0.9) add('metals', 0.08, 'Brightness is consistent with a reflective metallic surface.');
  if (v > 0.22) add('textiles', 0.18, 'Several distinct hues appear together, common in mixed fabrics.');
  if (e > 0.42) add('textiles', 0.14, 'Fine, dense edges suggest a woven or knitted texture.');
  if (b < 0.38 && e > 0.4) add('e-waste', 0.24, 'Dark, high-detail regions are consistent with boards and components.');
  if (h >= 70 && h <= 175 && b < 0.5) add('e-waste', 0.1, 'Dark green tones can indicate circuit board substrate.');
  if (h >= 20 && h <= 125 && b < 0.55) add('organic', 0.18, 'Earthy tones with low brightness match soil, compost or plant residue.');
  if (e > 0.4 && s < 0.45) add('organic', 0.08, 'Irregular texture is consistent with loose organic material.');
  if (h >= 165 && h <= 260) add('plastics', 0.14, 'Blue/cyan tones are common in PET and HDPE packaging.');
  if (b > 0.55 && s > 0.25) add('plastics', 0.08, 'Bright, saturated colours are common in plastic packaging.');
  if (s > 0.35) add('glass', 0.05, 'Saturated colour can indicate coloured container glass.');

  return Object.entries(scores)
    .sort((a, b2) => b2[1] - a[1])
    .map(([key, score]) => {
      const confidence = Math.min(0.82, Math.max(0.18, score));
      return { key, score, confidence, reasons: reasons[key] };
    });
}

function subtypeGuess(key, f) {
  if (key === 'plastics') {
    if (f.transparency > 0.16 && f.hue >= 160 && f.hue <= 260) return 'PET';
    if (f.saturation < 0.2) return 'HDPE';
    return 'Mixed plastics';
  }
  if (key === 'paper') return f.edge > 0.45 ? 'Corrugated cardboard' : 'Mixed paper';
  if (key === 'metals') return f.brightness > 0.6 ? 'Aluminium' : 'Mixed metals';
  if (key === 'glass') {
    if (f.hue >= 60 && f.hue < 170) return 'Green glass';
    if (f.hue < 45) return 'Brown glass';
    return 'Clear glass';
  }
  if (key === 'textiles') return f.variance > 0.3 ? 'Mixed textiles' : 'Cotton';
  if (key === 'e-waste') return 'Circuit boards';
  if (key === 'organic') return 'Compostable waste';
  return null;
}

router.get('/status', (_req, res) => {
  res.json({
    providers: {
      vision: visionProvider()
        ? { id: visionProvider().model, label: 'Photograph classification by a vision model', external: true, configured: true }
        : { id: VISION_MODEL, label: 'On-device colour and texture analysis', external: false, configured: true },
      languageModel: {
        id: llmLabel(),
        configured: llmConfigured(),
        chain: providerChain().map((p) => `${p.name}:${p.model}`),
        note: llmConfigured()
          ? `Answers come from ${llmLabel()}, grounded in the signed-in user's own records.`
          : 'No external language model is configured. The assistant answers from your account data with deterministic rules.',
      },
      translation: { id: translateProvider(), configured: true, note: 'MyMemory public translation API with a material glossary fallback.' },
    },
    limitations: [
      visionProvider()
        ? 'Material identification is a vision model\'s estimate from one photograph. It is not a laboratory test and not a certified grade.'
        : 'Material identification reads colour and texture on your device. It is not a laboratory test or a certified grade.',
      llmConfigured()
        ? 'The assistant answers with a language model whose only context is the records you are allowed to see. It is told to say when the records are insufficient.'
        : 'The assistant uses your account records and a rules engine. It does not invent market prices or statistics.',
      'Machine translation can miss technical nuance. Always review quantities, grades and specifications.',
    ],
  });
});

router.post('/identify', async (req, res) => {
  const user = currentUser(req);
  const f = req.body.features || {};
  const features = {
    saturation: Math.min(1, Math.max(0, num(f.saturation, 0.3))),
    brightness: Math.min(1, Math.max(0, num(f.brightness, 0.5))),
    hue: ((num(f.hue, 30) % 360) + 360) % 360,
    edge: Math.min(1, Math.max(0, num(f.edge, 0.3))),
    transparency: Math.min(1, Math.max(0, num(f.transparency, 0))),
    variance: Math.min(1, Math.max(0, num(f.variance, 0.2))),
    colors: Array.isArray(f.colors) ? f.colors.slice(0, 5) : [],
  };
  const notes = str(req.body.notes, 500).toLowerCase();
  const scored = scoreCategories(features);

  Object.entries(KEYWORDS).forEach(([key, words]) => {
    if (words.some((w) => notes.includes(w))) {
      const entry = scored.find((s2) => s2.key === key);
      if (entry) {
        entry.score += 0.25;
        entry.confidence = Math.min(0.9, entry.confidence + 0.15);
        entry.reasons.push('Your note mentions a term associated with this material.');
      } else {
        scored.push({ key, score: 0.25, confidence: 0.4, reasons: ['Your note mentions a term associated with this material.'] });
      }
    }
  });

  const top = scored.sort((a, b) => b.score - a.score).slice(0, 3);
  const categories = all("SELECT id, slug, name FROM categories WHERE division = 'material'");
  const bySlug = Object.fromEntries(categories.map((c) => [c.slug, c]));

  const heuristic = top.map((entry) => ({
    categorySlug: entry.key,
    categoryName: bySlug[entry.key]?.name || entry.key,
    subtype: subtypeGuess(entry.key, features),
    subtypes: SUBTYPES[entry.key] || [],
    confidence: Math.round(entry.confidence * 100),
    reasons: entry.reasons.slice(0, 3),
    checks: CHECKS[entry.key] || [],
  }));

  // A vision model reads the photograph itself; the pixel heuristic stays as a
  // second opinion and as the fallback when no model is configured.
  const image = typeof req.body.image === 'string' && req.body.image.startsWith('data:image/') ? req.body.image : '';
  let modelResult = null;
  let modelError = null;
  if (image && visionProvider()) {
    if (image.length > 3_500_000) {
      modelError = 'The photograph was too large to send to the model.';
    } else {
      try { modelResult = await classifyImage(image, notes); }
      catch (err) { modelError = err.message; console.error('[ai] vision failed:', err.message); }
    }
  }

  const knownSlug = modelResult && bySlug[modelResult.category] ? modelResult.category : null;
  const candidates = knownSlug
    ? [{
        categorySlug: knownSlug,
        categoryName: bySlug[knownSlug].name,
        subtype: modelResult.subtype || subtypeGuess(knownSlug, features),
        subtypes: SUBTYPES[knownSlug] || [],
        confidence: Math.min(99, Math.max(5, Math.round(num(modelResult.confidence, 60)))),
        reasons: [modelResult.evidence, modelResult.condition && `Condition seen: ${modelResult.condition}.`].filter(Boolean),
        checks: [modelResult.verification, ...(CHECKS[knownSlug] || [])].filter(Boolean).slice(0, 3),
      }, ...heuristic.filter((c) => c.categorySlug !== knownSlug)].slice(0, 3)
    : heuristic;

  const result = {
    method: modelResult ? 'vision-model' : 'heuristic-vision',
    model: modelResult ? visionProvider().model : VISION_MODEL,
    modelNote: modelResult
      ? 'The photograph was classified by a vision model and cross-checked against colour and texture.'
      : modelError
        ? `The vision model did not answer (${modelError}); this result comes from colour and texture only.`
        : 'Classified from colour, texture and your note. No vision model is configured.',
    candidates,
    features: { ...features, dominantColour: colourName(features.hue, features.saturation, features.brightness) },
    confidenceNote: candidates[0]
      ? `The strongest match is ${candidates[0].categoryName} at ${candidates[0].confidence}% confidence. Treat this as a starting point, not a verified grade.`
      : 'The image did not contain enough distinguishing information. Add a clearer photo in daylight.',
    limitations: [
      'A photograph cannot confirm polymer type, alloy or contamination.',
      'Confirm the classification before publishing a listing.',
      'No laboratory result or certified grade is produced by this tool.',
    ],
  };

  run('INSERT INTO ai_requests (user_id, kind, input_summary, output_json, provider, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    user?.id || null, 'identify', `${features.dominantColour}, sat ${features.saturation.toFixed(2)}`,
    JSON.stringify({ candidates }), VISION_MODEL, nowIso());
  res.json(result);
});

router.post('/describe', requireAuth, (req, res) => {
  const kind = ['material', 'product', 'fashion'].includes(req.body.kind) ? req.body.kind : 'material';
  const title = str(req.body.title, 160);
  const category = str(req.body.category, 80);
  const subtype = str(req.body.subtype, 80);
  const quantity = num(req.body.quantity);
  const unit = str(req.body.unit, 20) || 'kg';
  const condition = str(req.body.condition, 60);
  const quality = str(req.body.quality, 60);
  const district = str(req.body.district, 80);
  const price = num(req.body.price);
  const currency = str(req.body.currency, 3) || 'RWF';

  const lines = [];
  lines.push(`${title || (kind === 'material' ? 'Recovered material' : 'Recycled product')}${subtype ? ` — ${subtype}` : ''}.`);
  if (kind === 'material') {
    lines.push(`Available quantity: ${quantity ? `${quantity} ${unit}` : 'to be confirmed'}${condition ? `, in ${condition.toLowerCase()} condition` : ''}.`);
    if (quality) lines.push(`Quality classification: ${quality}.`);
    lines.push('Suitable for buyers who can arrange collection or delivery; inspection before purchase is welcome.');
    if (district) lines.push(`Located in ${district}, Rwanda.`);
  } else {
    lines.push(`${kind === 'fashion' ? 'Made from recovered or surplus textile materials' : 'Produced from recovered materials'}, finished by hand in small batches.`);
    if (condition) lines.push(`Condition: ${condition}.`);
    lines.push('Each piece is checked before dispatch; small variations are part of the material story.');
    if (district) lines.push(`Made in ${district}, Rwanda.`);
  }
  if (price) lines.push(`Price: ${currency} ${price.toLocaleString()}${kind === 'material' ? ` per ${unit}` : ''}.`);
  lines.push('Message the seller to confirm specifications, samples and collection.');

  const tags = [category, subtype, condition, quality, district].filter(Boolean).map((t) => String(t).toLowerCase());
  const description = lines.join('\n\n');
  run('INSERT INTO ai_requests (user_id, kind, input_summary, output_json, provider, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    currentUser(req).id, 'describe', title, JSON.stringify({ description }), 'sukura-template', nowIso());
  res.json({
    description,
    tags: [...new Set(tags)].slice(0, 8),
    provider: 'sukura-template',
    note: 'Drafted from the details you entered. Edit anything that is not accurate before publishing.',
  });
});

router.post('/price-insight', requireAuth, (req, res) => {
  const categorySlug = str(req.body.categorySlug, 60);
  const subtype = str(req.body.subtype, 80).toLowerCase();
  const unit = str(req.body.unit, 20) || 'kg';
  const category = get('SELECT * FROM categories WHERE slug = ?', categorySlug);
  if (!category) return res.status(400).json({ error: 'Choose a material category first.' });

  const listingRows = all(
    `SELECT l.price, l.currency, l.quantity FROM listings l
     WHERE l.status='active' AND l.category_id = ? AND l.unit = ? AND l.price IS NOT NULL
     ${subtype ? 'AND lower(l.subtype) = ?' : ''}`, category.id, unit, ...(subtype ? [subtype] : [])
  );
  const txRows = all(
    `SELECT t.agreed_price AS price, t.currency, t.quantity FROM transactions t JOIN listings l ON l.id = t.listing_id
     WHERE t.status = 'completed' AND l.category_id = ? AND t.unit = ? ${subtype ? 'AND lower(l.subtype) = ?' : ''}`,
    category.id, unit, ...(subtype ? [subtype] : [])
  );
  const stat = (rows) => {
    if (!rows.length) return null;
    const values = rows.map((r) => Number(r.price)).filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
    if (!values.length) return null;
    return {
      count: values.length,
      min: values[0],
      max: values[values.length - 1],
      median: values[Math.floor(values.length / 2)],
      average: Math.round(values.reduce((s, n) => s + n, 0) / values.length),
    };
  };
  const asking = stat(listingRows);
  const completed = stat(txRows);
  const enough = (asking?.count || 0) + (completed?.count || 0) >= 3;

  run('INSERT INTO ai_requests (user_id, kind, input_summary, output_json, provider, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    currentUser(req).id, 'price', `${category.name}/${subtype || 'any'}/${unit}`,
    JSON.stringify({ asking, completed }), 'sukura-market-data', nowIso());

  res.json({
    category: category.name,
    subtype: subtype || null,
    unit,
    asking,
    completed,
    enough,
    statement: !enough
      ? `There are not enough recorded ${category.name.toLowerCase()} transactions in ${unit} to support a price estimate yet. Do not treat any figure as a market price.`
      : `Based on ${asking?.count || 0} active asking prices and ${completed?.count || 0} completed transactions recorded on SUKURA.`,
    caveats: [
      'Asking prices are what sellers hope to receive, not what buyers paid.',
      'Completed transactions are only those recorded on SUKURA and may not represent the wider market.',
      'Grade, moisture, contamination and transport distance change value substantially.',
    ],
    sources: ['SUKURA active listings', 'SUKURA completed transactions'],
  });
});

const OPPORTUNITIES = {
  textiles: [
    { product: 'Reusable tote and market bags', input: 'Denim and cotton offcuts', steps: ['Sort by fibre and colour', 'Wash and dry', 'Cut panels', 'Stitch and reinforce handles'], buyers: 'Retailers, market traders, corporate gifting', note: 'Offcuts below 30 cm are best used for patchwork or small accessories.' },
    { product: 'Patchwork accessories', input: 'Mixed textile offcuts', steps: ['Colour-match the palette', 'Stabilise with interfacing', 'Cut and assemble panels'], buyers: 'Boutiques, online sellers', note: 'Consistent sizing matters more than perfect colour matching.' },
  ],
  plastics: [
    { product: 'Recycled plastic lumber', input: 'Mixed HDPE and PP flakes', steps: ['Wash and dry flakes', 'Agglomerate', 'Extrude or press into profiles'], buyers: 'Construction suppliers, outdoor furniture makers', note: 'Requires industrial equipment and consistent feedstock.' },
    { product: 'Sheet and packaging inserts', input: 'Clean PET or PP sheet', steps: ['Sort by polymer', 'Shred', 'Thermoform or press'], buyers: 'Packaging converters', note: 'Food-contact applications require certified clean feedstock.' },
  ],
  paper: [
    { product: 'Moulded packaging trays', input: 'Recovered paper pulp', steps: ['Soak and pulp', 'Mould', 'Dry and trim'], buyers: 'Food packers, e-commerce sellers', note: 'Avoid heavily inked or laminated paper for food-contact products.' },
    { product: 'Notebooks and stationery', input: 'Office paper offcuts', steps: ['Sort blank sides', 'Trim to size', 'Bind'], buyers: 'Schools, offices, gift shops', note: 'Low capital route for small workshops.' },
  ],
  glass: [
    { product: 'Decorative vessels and candles', input: 'Clean container glass', steps: ['Remove labels and caps', 'Cut and polish', 'Fill and finish'], buyers: 'Homeware retailers, hospitality', note: 'Cutting glass requires proper safety equipment and training.' },
  ],
  metals: [
    { product: 'Fabricated furniture frames', input: 'Steel offcuts', steps: ['Sort by alloy', 'Cut and weld', 'Treat and finish'], buyers: 'Furniture workshops, contractors', note: 'Verify alloy before structural use.' },
  ],
  'e-waste': [
    { product: 'Refurbished devices and parts', input: 'Complete, testable equipment', steps: ['Test and wipe data', 'Refurbish', 'Grade and warranty'], buyers: 'Repair shops, schools', note: 'Data destruction and hazardous component handling are regulated.' },
  ],
  organic: [
    { product: 'Compost and soil amendments', input: 'Food and agricultural residues', steps: ['Sort contaminants', 'Build windrows', 'Turn and monitor', 'Screen'], buyers: 'Farms, nurseries, landscapers', note: 'Test for contaminants and maturity before sale.' },
  ],
};

router.get('/opportunities', (req, res) => {
  const slug = str(req.query.category, 60);
  res.json({
    opportunities: slug ? OPPORTUNITIES[slug] || [] : OPPORTUNITIES,
    disclaimer: 'These are general processing routes, not feasibility studies. Capital, skills, permits and offtake must be validated before investing.',
    provider: 'sukura-knowledge-base',
  });
});

function citationsFor(user, businessId) {
  const citations = [];
  if (businessId) {
    const member = get('SELECT * FROM business_members WHERE business_id = ? AND user_id = ?', businessId, user.id);
    if (member) citations.push({ label: 'Business dashboard', link: `/business/${businessId}` });
  }
  citations.push({ label: 'Marketplace listings', link: '/marketplace' });
  return citations;
}

router.post('/assistant', requireAuth, async (req, res) => {
  const user = currentUser(req);
  const question = str(req.body.question, 600);
  const businessId = int(req.body.businessId) || null;
  if (!question) return res.status(400).json({ error: 'Ask a question first.' });
  const q = question.toLowerCase();
  const citations = citationsFor(user, businessId);
  const sections = [];
  let data = null;

  const isMember = businessId
    ? !!get('SELECT 1 AS x FROM business_members WHERE business_id = ? AND user_id = ?', businessId, user.id)
    : false;

  // A question can ask for two things at once ("which listings get interest, and
  // what should I restock"). Every matching intent contributes a section, so the
  // answer covers the whole question instead of the first keyword it meets.
  const collect = (rows) => {
    if (!rows) return;
    data = Array.isArray(data) ? data.concat(rows) : rows;
  };
  const cite = (label, link) => {
    if (!citations.some((c) => c.label === label)) citations.unshift({ label, link });
  };

  if (isMember && /(low|running out|reorder|restock|stock)/.test(q)) {
    const items = all('SELECT name, quantity, unit, reorder_level FROM inventory WHERE business_id = ? AND quantity <= reorder_level', businessId);
    collect(items);
    sections.push(items.length
      ? `${items.length} inventory item${items.length > 1 ? 's are' : ' is'} at or below the reorder level:\n\n${items.map((i) => `• ${i.name}: ${i.quantity} ${i.unit} (reorder at ${i.reorder_level})`).join('\n')}\n\nRecord incoming material or raise a purchase when you are ready.`
      : 'No inventory item is at its reorder level right now. Reorder levels are set per item in Inventory.');
    cite('Inventory', `/business/${businessId}/inventory`);
  }

  if (isMember && /(best|top|performing|views|selling|interest|popular|enquir)/.test(q)) {
    const listings = all('SELECT title, views, status FROM listings WHERE business_id = ? ORDER BY views DESC LIMIT 5', businessId);
    collect(listings);
    sections.push(listings.length
      ? `Your most-viewed listings:\n\n${listings.map((l, i) => `${i + 1}. ${l.title} — ${l.views} views (${l.status})`).join('\n')}\n\nViews are recorded when a listing page opens. Listings with recent photos and a stated quality grade usually get more enquiries.`
      : 'You have no listings yet, so there is no performance data to compare.');
    cite('Listings', `/business/${businessId}/listings`);
  }

  if (isMember && /(not selling|no interest|slow|improve|better)/.test(q)) {
    const listings = all('SELECT title, views, status FROM listings WHERE business_id = ? ORDER BY views ASC LIMIT 3', businessId);
    collect(listings);
    sections.push(listings.length
      ? `These listings have the fewest views: ${listings.map((l) => `${l.title} (${l.views})`).join(', ')}.\n\nCheck three things: the first photo in daylight, a stated quantity and grade, and a price or a clear "request quotes" setting. If the material is mixed, say so — buyers filter on quality.`
      : 'There are no listings to review yet. Create your first listing to start collecting performance data.');
    cite('Listings', `/business/${businessId}/listings`);
  }

  if (/(price|pricing|worth|value|how much)/.test(q)) {
    const word = q.replace(/[^a-z ]/g, '').split(' ').find((w) => w.length > 4) || 'plastic';
    const category = get("SELECT * FROM categories WHERE division='material' AND (lower(name) LIKE ? OR slug LIKE ?) LIMIT 1",
      `%${word}%`, `%${word}%`);
    if (category) {
      const rows = all("SELECT price FROM listings WHERE status='active' AND category_id = ? AND price IS NOT NULL", category.id);
      collect(rows);
      sections.push(rows.length >= 3
        ? `There are ${rows.length} active asking prices in ${category.name} on SUKURA. Asking prices are not transaction prices. Use the price insight tool on a listing to see the median and the number of completed transactions behind it.`
        : `Only ${rows.length} active asking price${rows.length === 1 ? '' : 's'} exist for ${category.name}. That is not enough to describe a market price. Record more listings or completed transactions first.`);
      cite('Price insight', '/ai?tab=price');
    } else {
      sections.push('Tell me the material category and I will check what SUKURA actually records. I will not quote a price that is not backed by records.');
    }
  }

  if (/(supplier|source|find material|buy)/.test(q)) {
    const word = q.split(' ').find((w) => w.length > 4) || 'plastic';
    const category = get('SELECT * FROM categories WHERE lower(name) LIKE ? LIMIT 1', `%${word}%`);
    const rows = category
      ? all("SELECT COUNT(*) n, COUNT(DISTINCT seller_id) suppliers FROM listings WHERE status='active' AND category_id = ?", category.id)
      : null;
    collect(rows);
    sections.push(rows && rows.n
      ? `${rows.n} active listings from ${rows.suppliers} suppliers are recorded in ${category.name}. Open the marketplace with that category selected and filter by province and quality.`
      : 'I could not match that request to an active category. Browse the marketplace categories, or ask with the material name (for example "PET", "cardboard" or "denim offcuts").');
    cite('Marketplace', '/marketplace');
  }

  if (/(description|write a|write my|photo)/.test(q)) {
    sections.push('Use the listing composer: enter the material, quantity, unit, condition and quality, then choose "Draft with SUKURA AI". It writes a description from your own details, which you can edit. Photos taken in daylight against a plain background give buyers the clearest signal.');
    cite('Create a listing', '/sell');
  }

  if (/(verify|verification|badge)/.test(q)) {
    sections.push('Business verification is a manual review. Submit the document name and reference in Business → Verification. An administrator reviews it; only then does the badge appear. SUKURA does not award verification automatically.');
    cite('Verification', businessId ? `/business/${businessId}/verification` : '/help#verification');
  }

  if (/(impact|carbon|co2|environment)/.test(q)) {
    const totals = get('SELECT COALESCE(SUM(quantity),0) qty, COALESCE(SUM(co2e_kg),0) co2 FROM impact_records WHERE user_id = ?', user.id);
    collect(totals);
    sections.push(`Your account has ${Math.round(totals.qty)} kg recorded from completed transactions, with an estimated ${Math.round(totals.co2 * 10) / 10} kg CO₂e avoided. These are estimates from recorded weight and category factors, and they are not audited credits. Open Impact to see the methodology and which records are verified.`);
    cite('Your impact', '/impact');
  }

  if (!sections.length) {
    sections.push('I can work with your own records: inventory levels, listing performance, offers, pricing evidence, suppliers and impact. Try asking "which inventory is running low", "which listings get the fewest views", or "what do we actually record for cardboard prices".');
  }

  let answer = sections.join('\n\n');

  let provider = 'sukura-rules';
  let note = 'Answered from your authorised records with a deterministic rules engine. No external model is configured on this deployment.';

  if (llmConfigured()) {
    try {
      const grounding = JSON.stringify({ draft: answer, records: data, sources: citations }).slice(0, 4000);
      // The interface language decides the reply language. Without this the model
      // drifts into the language of the records it happens to be reading.
      const replyLang = LANG_NAMES[req.body.lang] ? req.body.lang : (user.language || 'en');
      const system = `${ASSISTANT_SYSTEM} The reader's interface is in ${LANG_NAMES[replyLang]}; write the whole answer in ${LANG_NAMES[replyLang]}.`;
      const reply = await askModel(question, grounding, system);
      if (reply?.answer) {
        answer = reply.answer;
        provider = reply.provider;
        note = `Answered by ${reply.provider} using your authorised records as its only context.`;
      }
    } catch (err) {
      note = `The configured model did not answer (${err.message}), so this reply comes from the local rules engine.`;
    }
  }

  run('INSERT INTO ai_requests (user_id, kind, input_summary, output_json, provider, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    user.id, 'assistant', question.slice(0, 200), JSON.stringify({ answer }), provider, nowIso());

  res.json({ answer, citations, data, provider, note });
});

const GLOSSARY = {
  'pet bottles': { rw: 'amacupa ya PET', fr: 'bouteilles en PET', sw: 'chupa za PET', ar: 'زجاجات PET' },
  cardboard: { rw: 'ikarito', fr: 'carton', sw: 'kadibodi', ar: 'كرتون' },
  aluminium: { rw: 'aluminiyumu', fr: 'aluminium', sw: 'alumini', ar: 'ألومنيوم' },
  glass: { rw: 'ibirahuri', fr: 'verre', sw: 'kioo', ar: 'زجاج' },
  textiles: { rw: 'imyenda', fr: 'textiles', sw: 'nywele za nguo', ar: 'منسوجات' },
  compost: { rw: 'ifumbire', fr: 'compost', sw: 'mboji', ar: 'سماد عضوي' },
  recycling: { rw: 'gusubiza mu bikoresho', fr: 'recyclage', sw: 'urejelezaji', ar: 'إعادة التدوير' },
  'recovered material': { rw: 'ibikoresho byasubiwemo', fr: 'matière récupérée', sw: 'nyenzo zilizorejeshwa', ar: 'مواد مستعادة' },
};

router.post('/translate', async (req, res) => {
  const text = str(req.body.text, 4000);
  const from = ['en', 'rw', 'fr', 'sw', 'ar'].includes(req.body.from) ? req.body.from : 'en';
  const to = ['en', 'rw', 'fr', 'sw', 'ar'].includes(req.body.to) ? req.body.to : 'fr';
  if (!text) return res.status(400).json({ error: 'Enter text to translate.' });
  if (from === to) return res.json({ translation: text, provider: 'none', note: 'Source and target language are the same.' });

  // The model first: it handles Kinyarwanda, which MyMemory has no pair for, and
  // it answers in about 400 ms where MyMemory takes over a second.
  if (llmConfigured()) {
    const messages = [
      {
        role: 'system',
        content: [
          `You translate text for SUKURA, a circular-economy marketplace in Rwanda, from ${LANG_NAMES[from] || from} into ${LANG_NAMES[to] || to}.`,
          'Translate meaning, not words. Keep numbers, units, prices, grades, product names and place names unchanged.',
          'Use the vocabulary a trader would use. Return only the translation, with no commentary or quotes.',
        ].join(' '),
      },
      { role: 'user', content: text },
    ];
    for (const provider of providerChain()) {
      try {
        const translated = await chatCompletion(provider, messages, { maxTokens: 1200, temperature: 0 });
        if (translated && translated.trim()) {
          return res.json({
            translation: translated.trim(),
            provider: provider.name,
            note: 'Machine translation by a language model. Review technical terms, grades and numbers before publishing.',
          });
        }
      } catch (err) {
        console.error(`[ai] translation via ${provider.name} failed: ${err.message}`);
      }
    }
  }

  if (translateProvider() === 'mymemory' && to !== 'rw' && from !== 'rw') {
    try {
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.slice(0, 450))}&langpair=${from}|${to}`;
      const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
      const data = await r.json();
      const translated = data?.responseData?.translatedText;
      if (translated && data.responseStatus === 200) {
        return res.json({
          translation: translated,
          provider: 'mymemory',
          note: 'Machine translation from the MyMemory public API. Review technical terms and numbers before publishing.',
        });
      }
    } catch {
      // fall through to glossary
    }
  }

  let output = text;
  Object.entries(GLOSSARY).forEach(([en, map]) => {
    if (map[to]) output = output.replace(new RegExp(en, 'gi'), map[to]);
  });
  const changed = output !== text;
  res.json({
    translation: output,
    provider: 'glossary',
    note: changed
      ? 'Only glossary terms could be translated. Sentence-level Kinyarwanda translation is not available from the configured provider.'
      : 'No machine translation is available for this pair on the configured provider. The text is shown unchanged rather than invented.',
  });
});

router.get('/history', requireAuth, (req, res) => {
  const rows = all('SELECT id, kind, input_summary, provider, created_at FROM ai_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 20', currentUser(req).id);
  res.json({ history: rows });
});

export default router;
