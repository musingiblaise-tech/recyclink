import { Router } from 'express';
import { all, get, run, nowIso } from '../lib/db.js';
import { currentUser, requireAuth } from '../lib/auth.js';
import { str, num, int, json, uid } from '../lib/util.js';
import { classifyImageWith, askModel, llmConfigured, visionProvider } from '../lib/llm.js';
import { mediaFor, thumbFor } from '../lib/transform-media.js';

const router = Router();

const DIFFICULTY_ORDER = { beginner: 0, intermediate: 1, advanced: 2 };
const SAFETY_ORDER = { household: 0, workshop: 1, 'professional-only': 2 };

const TRANSFORM_SYSTEM = [
  'You read a photograph for a waste-to-value service in Rwanda.',
  'Answer with JSON only, no prose and no code fences:',
  '{"category":"plastics|paper|metals|glass|textiles|e-waste|organic|wood|unknown",',
  '"subtype":"short specific name","confidence":0-100,',
  '"condition":"clean, mixed, damaged, contaminated or unclear, one short phrase",',
  '"reuse":"reusable|repairable|recyclable|needs assessment",',
  '"evidence":"what in the photograph supports this, one sentence",',
  '"verification":"the single check a human should make first"}',
  'Never guess a polymer code, alloy or fibre content from a photograph.',
].join(' ');

function pathwayRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    materialSlug: row.material_slug,
    materialName: row.material_name,
    product: row.product,
    summary: row.summary,
    difficulty: row.difficulty,
    safety: row.safety,
    minutes: row.minutes,
    skills: json(row.skills, []),
    tools: json(row.tools, []),
    materials: json(row.materials, []),
    steps: json(row.steps, []),
    qualityChecks: json(row.quality_checks, []),
    mistakes: json(row.mistakes, []),
    buyers: json(row.buyers, []),
    safetyNotes: json(row.safety_notes, []),
    status: row.status,
    reviewedBy: row.reviewed_by,
    reviewedAt: row.reviewed_at,
    createdAt: row.created_at,
  };
}

function sourcesFor(pathwayId) {
  return all('SELECT label, url, publisher, kind, claim FROM transform_sources WHERE pathway_id = ? ORDER BY kind, id', pathwayId);
}

// How much of this material is already traded on the marketplace. Used to show
// that a pathway leads to a real buyer, not just a nice object.
function marketSignal(materialSlug) {
  const row = get(
    `SELECT COUNT(*) n, COALESCE(SUM(l.quantity), 0) qty
     FROM listings l JOIN categories c ON c.id = l.category_id
     WHERE c.slug = ? AND l.status = 'active' AND l.kind = 'material'`,
    materialSlug
  );
  const demand = get(
    `SELECT COUNT(*) n FROM listings l JOIN categories c ON c.id = l.category_id
     WHERE c.slug = ? AND l.status = 'active' AND l.kind = 'product'`,
    materialSlug
  );
  return { supplyListings: row.n, supplyQuantity: Math.round(row.qty || 0), productListings: demand.n };
}

function planProgress(plan, pathway) {
  const done = json(plan.completed_steps, []);
  const total = (pathway?.steps || []).length || 0;
  return { completed: done.length, total, percent: total ? Math.round((done.length / total) * 100) : 0 };
}

/* --------------------------------------------------------------- catalogue */

router.get('/transform/pathways', (req, res) => {
  const where = ["status = 'published'"];
  const params = [];
  if (req.query.material) { where.push('material_slug = ?'); params.push(str(req.query.material, 40)); }
  if (req.query.difficulty) { where.push('difficulty = ?'); params.push(str(req.query.difficulty, 20)); }
  if (req.query.safety) { where.push('safety = ?'); params.push(str(req.query.safety, 20)); }
  if (req.query.q) {
    where.push('(title LIKE ? OR product LIKE ? OR summary LIKE ?)');
    const like = `%${str(req.query.q, 80)}%`;
    params.push(like, like, like);
  }
  const rows = all(`SELECT * FROM transform_pathways WHERE ${where.join(' AND ')} ORDER BY material_slug, difficulty, title`, ...params);
  const materials = all("SELECT material_slug AS slug, material_name AS name, COUNT(*) n FROM transform_pathways WHERE status='published' GROUP BY material_slug ORDER BY n DESC");
  res.json({
    pathways: rows.map((row) => ({ ...pathwayRow(row), media: thumbFor(row.slug) })),
    materials,
  });
});

router.get('/transform/pathways/:slug', (req, res) => {
  const row = get('SELECT * FROM transform_pathways WHERE slug = ?', req.params.slug);
  if (!row || (row.status !== 'published' && currentUser(req)?.role !== 'admin')) {
    return res.status(404).json({ error: 'This project does not exist.' });
  }
  const pathway = pathwayRow(row);
  const related = all(
    `SELECT l.public_id, l.title, l.price, l.currency, l.unit, l.quantity, l.district, l.images
     FROM listings l JOIN categories c ON c.id = l.category_id
     WHERE c.slug = ? AND l.status = 'active' AND l.kind = 'material'
     ORDER BY l.featured DESC, l.created_at DESC LIMIT 4`,
    pathway.materialSlug
  );
  res.json({
    pathway,
    media: mediaFor(row.slug),
    sources: sourcesFor(row.id),
    market: marketSignal(pathway.materialSlug),
    relatedListings: related.map((l) => ({
      publicId: l.public_id, title: l.title, price: l.price, currency: l.currency,
      unit: l.unit, quantity: l.quantity, district: l.district, image: json(l.images, [])[0] || null,
    })),
  });
});

router.get('/transform/stats', (_req, res) => {
  res.json({
    pathways: get("SELECT COUNT(*) n FROM transform_pathways WHERE status='published'").n,
    materials: get("SELECT COUNT(DISTINCT material_slug) n FROM transform_pathways WHERE status='published'").n,
    scans: get('SELECT COUNT(*) n FROM transform_scans').n,
    plans: get('SELECT COUNT(*) n FROM transform_plans').n,
    completed: get("SELECT COUNT(*) n FROM transform_plans WHERE status='completed'").n,
  });
});

/* ------------------------------------------------------------------ scanning */

router.post('/transform/scan', async (req, res) => {
  const user = currentUser(req);
  const image = typeof req.body.image === 'string' && req.body.image.startsWith('data:image/') ? req.body.image : '';
  const notes = str(req.body.notes, 500);
  if (!image) return res.status(400).json({ error: 'Send a photograph of the material.' });
  if (image.length > 3_500_000) return res.status(413).json({ error: 'That photograph is too large. Try a smaller one.' });

  let result = null;
  let error = null;
  if (visionProvider()) {
    try { result = await classifyImageWith(TRANSFORM_SYSTEM, image, notes); }
    catch (err) { error = err.message; console.error('[transform] vision failed:', err.message); }
  }

  const known = ['plastics', 'paper', 'metals', 'glass', 'textiles', 'e-waste', 'organic', 'wood'];
  const slug = result && known.includes(result.category) ? result.category : null;
  const material = slug ? get("SELECT name FROM categories WHERE slug = ? AND division = 'material'", slug) : null;

  const pathways = slug
    ? all("SELECT * FROM transform_pathways WHERE material_slug = ? AND status = 'published'", slug).map(pathwayRow)
    : [];
  pathways.sort((a, b) => (SAFETY_ORDER[a.safety] - SAFETY_ORDER[b.safety]) || (DIFFICULTY_ORDER[a.difficulty] - DIFFICULTY_ORDER[b.difficulty]) || (a.minutes - b.minutes));

  const publicId = uid('scan');
  run(
    `INSERT INTO transform_scans (public_id, user_id, material_slug, material_name, subtype, confidence, condition, method, model, notes, candidates_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    publicId, user?.id || null, slug, material?.name || null,
    result?.subtype ? str(result.subtype, 120) : null,
    result ? Math.min(99, Math.max(1, Math.round(num(result.confidence, 50)))) : null,
    result?.condition ? str(result.condition, 120) : null,
    result ? 'vision-model' : 'none',
    result ? visionProvider()?.model || null : null,
    notes || null,
    JSON.stringify({ result, pathways: pathways.map((p) => p.slug) }),
    nowIso()
  );

  res.json({
    scan: {
      publicId,
      method: result ? 'vision-model' : 'unavailable',
      model: result ? visionProvider()?.model : null,
      materialSlug: slug,
      materialName: material?.name || null,
      subtype: result?.subtype || null,
      confidence: result ? Math.min(99, Math.max(1, Math.round(num(result.confidence, 50)))) : null,
      condition: result?.condition || null,
      reuse: result?.reuse || null,
      evidence: result?.evidence || null,
      verification: result?.verification || null,
      note: result
        ? 'Read by a vision model. A photograph cannot confirm polymer type, alloy or fibre content.'
        : error
          ? `The vision model did not answer (${error}). Try again, or choose the material yourself below.`
          : 'No vision model is configured. Choose the material yourself below.',
    },
    pathways,
    market: slug ? marketSignal(slug) : null,
    materials: all("SELECT DISTINCT material_slug AS slug, material_name AS name FROM transform_pathways WHERE status='published' ORDER BY name"),
  });
});

router.get('/transform/scans/:publicId', (req, res) => {
  const row = get('SELECT * FROM transform_scans WHERE public_id = ?', req.params.publicId);
  if (!row) return res.status(404).json({ error: 'Scan not found.' });
  res.json({
    scan: {
      publicId: row.public_id,
      materialSlug: row.material_slug,
      materialName: row.material_name,
      subtype: row.subtype,
      confidence: row.confidence,
      condition: row.condition,
      method: row.method,
      model: row.model,
      notes: row.notes,
      createdAt: row.created_at,
    },
    pathways: row.material_slug
      ? all("SELECT * FROM transform_pathways WHERE material_slug = ? AND status='published'", row.material_slug).map(pathwayRow)
      : [],
  });
});

/* -------------------------------------------------------------------- plans */

function loadPlan(req, res, next) {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: 'Sign in to open a project you started.' });
  const plan = get('SELECT * FROM transform_plans WHERE public_id = ?', req.params.publicId);
  if (!plan) return res.status(404).json({ error: 'Project not found.' });
  if (plan.user_id !== user.id && user.role !== 'admin') return res.status(403).json({ error: 'This project belongs to another account.' });
  req.plan = plan;
  next();
}


/* Tutorial search. Results are unverified search results, never endorsements, so the
   client labels them and nothing here claims SUKURA has watched the video. Cached for
   six hours to stay inside the daily quota. */
const tutorialCache = new Map();
const TUTORIAL_TTL = 6 * 60 * 60_000;


/* Curated tutorial videos. An administrator watches the video and attaches it, which is
   the only way a video may appear as reviewed rather than as a search result. */
router.get('/transform/pathways/:slug/videos', (req, res) => {
  const pathway = get('SELECT id FROM transform_pathways WHERE slug = ?', str(req.params.slug, 80));
  if (!pathway) return res.status(404).json({ error: 'That project does not exist.' });
  const videos = all(
    'SELECT id, video_id AS videoId, title, channel, note FROM pathway_videos WHERE pathway_id = ? ORDER BY position, id',
    pathway.id
  );
  res.json({ videos, curated: videos.length > 0 });
});

router.post('/transform/pathways/:slug/videos', requireAuth, (req, res) => {
  const user = currentUser(req);
  if (!user || user.role !== 'admin') return res.status(403).json({ error: 'Administrators only.' });
  const pathway = get('SELECT id FROM transform_pathways WHERE slug = ?', str(req.params.slug, 80));
  if (!pathway) return res.status(404).json({ error: 'That project does not exist.' });
  const videoId = str(req.body.videoId, 24);
  if (!/^[A-Za-z0-9_-]{6,24}$/.test(videoId)) return res.status(400).json({ error: 'That video id is not valid.' });
  const title = str(req.body.title, 200);
  if (!title) return res.status(400).json({ error: 'A title is required.' });
  const channel = str(req.body.channel, 120) || null;
  const note = str(req.body.note, 400) || null;
  const next = get('SELECT COALESCE(MAX(position), -1) + 1 AS p FROM pathway_videos WHERE pathway_id = ?', pathway.id).p;
  run(
    'INSERT INTO pathway_videos (pathway_id, video_id, title, channel, note, position, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    pathway.id, videoId, title, channel, note, next, nowIso()
  );
  res.status(201).json({ ok: true });
});

router.delete('/transform/pathways/:slug/videos/:id', requireAuth, (req, res) => {
  const user = currentUser(req);
  if (!user || user.role !== 'admin') return res.status(403).json({ error: 'Administrators only.' });
  run('DELETE FROM pathway_videos WHERE id = ?', Number(req.params.id));
  res.json({ ok: true });
});

router.get('/transform/tutorials', async (req, res) => {
  const key = process.env.YOUTUBE_API_KEY;
  const q = str(req.query.q, 160);
  if (!q) return res.status(400).json({ error: 'A search phrase is required.' });
  if (!key) return res.json({ videos: [], reason: 'Tutorial search is not configured.' });

  const cached = tutorialCache.get(q);
  if (cached && cached.at > Date.now() - TUTORIAL_TTL) return res.json({ videos: cached.videos, cached: true });

  try {
    const url = new URL('https://www.googleapis.com/youtube/v3/search');
    url.searchParams.set('part', 'snippet');
    url.searchParams.set('type', 'video');
    url.searchParams.set('maxResults', '3');
    url.searchParams.set('safeSearch', 'strict');
    url.searchParams.set('relevanceLanguage', 'en');
    url.searchParams.set('q', q);
    url.searchParams.set('key', key);
    const upstream = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!upstream.ok) {
      const detail = await upstream.text();
      console.error(`[tutorials] youtube ${upstream.status}: ${detail.slice(0, 160)}`);
      return res.json({ videos: [], reason: 'Tutorial search is unavailable right now.' });
    }
    const payload = await upstream.json();
    const videos = (payload.items || []).map((item) => ({
      videoId: item.id?.videoId,
      title: item.snippet?.title,
      channel: item.snippet?.channelTitle,
      publishedAt: item.snippet?.publishedAt,
      thumbnail: item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url,
    })).filter((v) => v.videoId);
    tutorialCache.set(q, { at: Date.now(), videos });
    res.json({ videos });
  } catch (err) {
    console.error(`[tutorials] ${err.message}`);
    res.json({ videos: [], reason: 'Tutorial search is unavailable right now.' });
  }
});

router.post('/transform/plans', requireAuth, (req, res) => {
  const user = currentUser(req);
  const slug = str(req.body.pathwaySlug, 80);
  const level = ['beginner', 'intermediate', 'advanced'].includes(req.body.level) ? req.body.level : 'beginner';
  const pathway = get('SELECT * FROM transform_pathways WHERE slug = ?', slug);
  if (!pathway) return res.status(404).json({ error: 'That project does not exist.' });

  const existing = get("SELECT * FROM transform_plans WHERE user_id = ? AND pathway_id = ? AND status != 'archived'", user.id, pathway.id);
  if (existing) {
    run('UPDATE transform_plans SET level = ?, updated_at = ? WHERE id = ?', level, nowIso(), existing.id);
    return res.json({ plan: { publicId: existing.public_id, level, resumed: true } });
  }

  const scan = req.body.scanPublicId ? get('SELECT id FROM transform_scans WHERE public_id = ?', str(req.body.scanPublicId, 40)) : null;
  const publicId = uid('plan');
  run(
    `INSERT INTO transform_plans (public_id, user_id, pathway_id, scan_id, level, status, completed_steps, started_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'active', '[]', ?, ?)`,
    publicId, user.id, pathway.id, scan?.id || null, level, nowIso(), nowIso()
  );
  res.status(201).json({ plan: { publicId, level, resumed: false } });
});

router.get('/transform/plans', requireAuth, (req, res) => {
  const user = currentUser(req);
  const rows = all(
    `SELECT p.*, w.slug, w.title, w.product, w.material_name, w.difficulty, w.safety, w.steps, w.minutes
     FROM transform_plans p JOIN transform_pathways w ON w.id = p.pathway_id
     WHERE p.user_id = ? ORDER BY p.updated_at DESC`,
    user.id
  );
  res.json({
    plans: rows.map((row) => {
      const pathway = { steps: json(row.steps, []) };
      return {
        publicId: row.public_id,
        level: row.level,
        status: row.status,
        startedAt: row.started_at,
        updatedAt: row.updated_at,
        product: json(row.product_json, null),
        pathway: {
          slug: row.slug, title: row.title, product: row.product, materialName: row.material_name,
          difficulty: row.difficulty, safety: row.safety, minutes: row.minutes,
        },
        progress: planProgress(row, pathway),
      };
    }),
  });
});

router.get('/transform/plans/:publicId', loadPlan, (req, res) => {
  const pathway = get('SELECT * FROM transform_pathways WHERE id = ?', req.plan.pathway_id);
  const mapped = pathwayRow(pathway);
  res.json({
    plan: {
      publicId: req.plan.public_id,
      level: req.plan.level,
      status: req.plan.status,
      completedSteps: json(req.plan.completed_steps, []),
      product: json(req.plan.product_json, null),
      startedAt: req.plan.started_at,
      updatedAt: req.plan.updated_at,
      progress: planProgress(req.plan, mapped),
    },
    pathway: mapped,
    sources: sourcesFor(pathway.id),
    market: marketSignal(mapped.materialSlug),
  });
});

router.patch('/transform/plans/:publicId', requireAuth, loadPlan, (req, res) => {
  const plan = req.plan;
  const steps = json(plan.completed_steps, []);
  const level = ['beginner', 'intermediate', 'advanced'].includes(req.body.level) ? req.body.level : plan.level;
  let completed = steps;
  if (Array.isArray(req.body.completedSteps)) {
    completed = [...new Set(req.body.completedSteps.map((n) => int(n, 0)).filter((n) => n >= 0 && n < 60))].sort((a, b) => a - b);
  }
  const pathway = get('SELECT * FROM transform_pathways WHERE id = ?', plan.pathway_id);
  const total = json(pathway.steps, []).length;
  const status = req.body.status === 'archived'
    ? 'archived'
    : completed.length >= total && total > 0
      ? 'completed'
      : 'active';
  run('UPDATE transform_plans SET level = ?, completed_steps = ?, status = ?, updated_at = ? WHERE id = ?',
    level, JSON.stringify(completed), status, nowIso(), plan.id);
  res.json({ plan: { publicId: plan.public_id, level, completedSteps: completed, status, progress: planProgress({ completed_steps: JSON.stringify(completed) }, { steps: json(pathway.steps, []) }) } });
});

router.post('/transform/plans/:publicId/ask', requireAuth, loadPlan, async (req, res) => {
  const question = str(req.body.question, 500);
  if (!question) return res.status(400).json({ error: 'Type a question about this project.' });
  const plan = req.plan;
  const pathway = pathwayRow(get('SELECT * FROM transform_pathways WHERE id = ?', plan.pathway_id));
  const sources = sourcesFor(plan.pathway_id);
  const stepIndex = req.body.stepIndex != null ? int(req.body.stepIndex, -1) : -1;
  const step = stepIndex >= 0 ? pathway.steps[stepIndex] : null;

  const grounding = [
    `Project: ${pathway.title}`,
    `Material: ${pathway.materialName}`,
    `Product: ${pathway.product}`,
    `Difficulty: ${pathway.difficulty}; safety class: ${pathway.safety}`,
    `Tools: ${pathway.tools.join('; ')}`,
    `Materials: ${pathway.materials.join('; ')}`,
    `Steps: ${pathway.steps.map((s, i) => `${i + 1}. ${s.title} — ${s.body}`).join(' ')}`,
    step ? `The learner is on step ${stepIndex + 1}: ${step.title}.` : '',
    `Safety notes: ${pathway.safetyNotes.join(' ')}`,
    `Sources: ${sources.map((s) => `${s.publisher}${s.url ? ` (${s.url})` : ''}: ${s.claim}`).join(' ')}`,
  ].filter(Boolean).join('\n');

  const system = [
    'You are the SUKURA transformation tutor for a circular-economy platform in Rwanda.',
    'Answer only from the project notes supplied. Do not invent materials, prices, timings or sources.',
    'Teach, do not summarise. Lead with the answer, then give the procedure as a numbered list, one action per step.',
    'Name the tool and the material in every step that needs one, and carry over the quantities, drying times and',
    'quality checks the notes state. Say what a step looks like when it is done correctly, and what to do when it',
    'goes wrong, when the notes cover it. Close with the safety note that applies to the steps you gave.',
    'If the notes do not cover part of the question, say which part and stop there rather than guessing.',
    'Never give instructions for heat, chemicals, machinery or hazardous material unless the notes do.',
    'For anything marked professional-only, explain the risk and refer to a qualified workshop.',
    'Reply in the language of the question. Use up to 300 words when the question asks how to do something;',
    'shorter answers are fine for a single fact.',
  ].join(' ');

  if (llmConfigured()) {
    try {
      const reply = await askModel(question, grounding, system, { maxTokens: 800 });
      if (reply?.answer) return res.json({ answer: reply.answer, provider: reply.provider, sources });
    } catch (err) {
      console.error('[transform] tutor failed:', err.message);
    }
  }

  const lower = question.toLowerCase();
  const wantsSteps = /how|step|start|first|next|procedure|make|do i/i.test(lower);
  const hit = pathway.steps.find((s) => lower.split(/\s+/).some((w) => w.length > 4 && s.title.toLowerCase().includes(w)))
    || (step ? { title: step.title, body: step.body } : pathway.steps[0]);
  const ordered = pathway.steps.map((s, i) => `${i + 1}. ${s.title} — ${s.body}`).join('\n');
  const answer = wantsSteps
    ? `From the project notes, ${pathway.title.toLowerCase()} runs in ${pathway.steps.length} steps:\n\n${ordered}\n\nSafety: ${pathway.safetyNotes[0] || 'follow the notes for this pathway.'}`
    : `From the project notes: ${hit.title}. ${hit.body} ${pathway.safetyNotes[0] || ''}`;
  res.json({
    answer: answer.trim(),
    provider: 'sukura-notes',
    note: 'No language model answered, so this reply is quoted from the project notes rather than generated.',
    sources,
  });
});

router.post('/transform/plans/:publicId/product', requireAuth, loadPlan, (req, res) => {
  const name = str(req.body.name, 120);
  if (!name) return res.status(400).json({ error: 'Give the finished product a name.' });
  const product = {
    name,
    description: str(req.body.description, 1200),
    cost: num(req.body.cost, 0) || null,
    price: num(req.body.price, 0) || null,
    currency: ['RWF', 'USD', 'EUR', 'KES', 'TZS', 'UGX'].includes(req.body.currency) ? req.body.currency : 'RWF',
    condition: str(req.body.condition, 60) || 'New',
    image: typeof req.body.image === 'string' && req.body.image.startsWith('data:image/') ? req.body.image.slice(0, 400000) : null,
    recordedAt: nowIso(),
  };
  run('UPDATE transform_plans SET product_json = ?, updated_at = ? WHERE id = ?', JSON.stringify(product), nowIso(), req.plan.id);
  res.json({ product });
});

export default router;
