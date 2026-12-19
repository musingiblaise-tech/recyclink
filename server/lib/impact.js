/**
 * Impact estimation.
 *
 * Factors are indicative mid-points from published recycling life-cycle ranges
 * (mixed municipal and industrial sources). They are estimates for reporting
 * and engagement, not audited carbon credits. Every generated record stores the
 * factor, the method and a verification flag so the UI can be explicit.
 */
export const CATEGORY_FACTORS = {
  plastics: { co2ePerKg: 1.8, label: 'Plastics (mixed PET/HDPE/PP)', source: 'Indicative recycling LCA range, 1.2–2.6 kg CO₂e/kg' },
  paper: { co2ePerKg: 0.9, label: 'Paper & cardboard', source: 'Indicative recycling LCA range, 0.6–1.4 kg CO₂e/kg' },
  metals: { co2ePerKg: 6.0, label: 'Metals (mixed)', source: 'Indicative range; aluminium is materially higher than steel' },
  glass: { co2ePerKg: 0.6, label: 'Glass', source: 'Indicative recycling LCA range, 0.3–0.9 kg CO₂e/kg' },
  textiles: { co2ePerKg: 2.5, label: 'Textiles & clothing', source: 'Indicative reuse/recycling LCA range, 1.5–4.0 kg CO₂e/kg' },
  'e-waste': { co2ePerKg: 3.0, label: 'Electronic waste', source: 'Indicative recovery range; highly dependent on component mix' },
  organic: { co2ePerKg: 0.25, label: 'Organic materials', source: 'Indicative composting range, 0.1–0.4 kg CO₂e/kg' },
  products: { co2ePerKg: 0, label: 'Recycled products', source: 'No factor applied without material composition data' },
};

export const METHODOLOGY_VERSION = 'sukura-impact-2026.1';

export function toKg(quantity, unit) {
  const q = Number(quantity || 0);
  if (unit === 'kg') return q;
  if (unit === 'tonne' || unit === 'tonnes' || unit === 't') return q * 1000;
  return null;
}

export function computeImpact(categorySlug, categoryName, quantity, unit) {
  const kg = toKg(quantity, unit);
  const key = CATEGORY_FACTORS[categorySlug]
    ? categorySlug
    : Object.keys(CATEGORY_FACTORS).find((k) => String(categoryName || '').toLowerCase().includes(k.replace('-', '')))
      || (String(categoryName || '').toLowerCase().includes('plastic') ? 'plastics' : null);
  const factor = key ? CATEGORY_FACTORS[key] : null;
  if (kg == null || !factor || !factor.co2ePerKg) {
    return {
      eligible: false,
      reason: kg == null
        ? `Quantity is recorded in ${unit || 'an unsupported unit'}. Impact is only calculated for weight-based quantities (kg or tonnes).`
        : 'No reviewed factor exists for this material category, so no figure is claimed.',
      co2eKg: null,
      landfillKg: kg,
      method: METHODOLOGY_VERSION,
    };
  }
  return {
    eligible: true,
    categoryKey: key,
    co2eKg: Math.round(kg * factor.co2ePerKg * 10) / 10,
    landfillKg: Math.round(kg * 10) / 10,
    factor: factor.co2ePerKg,
    factorLabel: factor.label,
    source: factor.source,
    method: METHODOLOGY_VERSION,
  };
}
