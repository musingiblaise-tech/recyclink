import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, ImagePlus, Sparkles, Trash2, UploadCloud } from 'lucide-react';
import { api, ApiError, uploadFiles } from '../../lib/api';
import { useI18n, categoryLabel } from '../../lib/i18n';
import { useToast } from '../../lib/toast';
import { money, num, unitLabel } from '../../lib/format';
import { Breadcrumb, Field, Spinner } from '../../components/ui';
import { DemoTag } from '../../components/ui';

type Category = { id: number; slug: string; name: string; division: string; unit: string };

const STEPS = ['Type & category', 'Details & pricing', 'Photos & publish'];
const QUALITY = ['New / unused', 'Clean and sorted', 'Mixed but recoverable', 'Requires sorting', 'Requires cleaning', 'Processed', 'Ready for manufacturing', 'Reusable', 'Not yet verified'];
const CONDITIONS = ['Excellent', 'Good', 'Fair', 'Mixed', 'Unknown'];
const UNITS = ['kg', 'tonne', 'piece', 'litre', 'metre', 'bale'];

export default function Sell() {
  const { t } = useI18n();
  const { push } = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [categories, setCategories] = useState<Category[]>([]);
  const [provinces, setProvinces] = useState<Record<string, string[]>>({});
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const [drafting, setDrafting] = useState(false);

  const [form, setForm] = useState({
    kind: params.get('kind') === 'fashion' ? 'fashion' : params.get('kind') === 'product' ? 'product' : 'material',
    categoryId: '',
    subtype: '',
    title: '',
    description: '',
    quantity: '',
    unit: 'kg',
    condition: 'Good',
    quality: 'Clean and sorted',
    price: '',
    currency: 'RWF',
    priceType: 'negotiable',
    moq: '',
    province: 'Kigali City',
    district: 'Gasabo',
    city: 'Kigali',
    images: [] as string[],
    videoUrl: '',
    tags: [] as string[],
    size: '',
    composition: '',
    colour: '',
    status: 'active',
  });

  useEffect(() => {
    api<{ categories: Category[] }>('/categories').then((res) => setCategories(res.categories)).catch(() => {});
    api<{ provinces: Record<string, string[]> }>('/countries').then((res) => setProvinces(res.provinces)).catch(() => {});
  }, []);

  const visibleCategories = useMemo(
    () => categories.filter((c) => c.division === form.kind),
    [categories, form.kind]
  );

  const set = (key: keyof typeof form, value: unknown) => setForm((prev) => ({ ...prev, [key]: value }));
  const category = categories.find((c) => String(c.id) === String(form.categoryId));

  useEffect(() => {
    if (category && !form.unit) set('unit', category.unit);
  }, [category]);

  const validateStep = (index: number) => {
    const next: Record<string, string> = {};
    if (index === 0) {
      if (!form.categoryId) next.categoryId = 'Choose a category.';
      if (form.title.trim().length < 6) next.title = 'Use at least 6 characters.';
    }
    if (index === 1) {
      if (form.description.trim().length < 20) next.description = 'Describe the material in at least 20 characters.';
      if (form.kind !== 'fashion' && (!form.quantity || Number(form.quantity) <= 0)) next.quantity = 'Enter the available quantity.';
      if (form.priceType !== 'quote' && (form.price === '' || Number(form.price) < 0)) next.price = 'Enter a price, or choose "Request quotes".';
      if (form.moq && Number(form.moq) > Number(form.quantity || Infinity)) next.moq = 'Minimum order cannot exceed the available quantity.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const next = () => {
    if (!validateStep(step)) return;
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
    window.scrollTo({ top: 120, behavior: 'smooth' });
  };

  const back = () => setStep((s) => Math.max(0, s - 1));

  const draft = async () => {
    setDrafting(true);
    try {
      const res = await api<{ description: string; tags: string[]; note: string }>('/ai/describe', {
        method: 'POST',
        body: {
          kind: form.kind, title: form.title, category: category?.name, subtype: form.subtype,
          quantity: Number(form.quantity) || null, unit: form.unit, condition: form.condition,
          quality: form.quality, district: form.district, price: Number(form.price) || null, currency: form.currency,
        },
      });
      set('description', res.description);
      set('tags', res.tags);
      push(res.note, 'info');
    } catch (err: any) { push(err.message, 'error'); } finally { setDrafting(false); }
  };

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      const uploaded = await uploadFiles(Array.from(files).slice(0, 6));
      set('images', [...form.images, ...uploaded.filter((u) => u.type === 'image').map((u) => u.url)].slice(0, 6));
    } catch (err: any) { push(err.message, 'error'); } finally { setUploading(false); }
  };

  const publish = async () => {
    if (!validateStep(0) || !validateStep(1)) { setStep(0); return; }
    setBusy(true);
    setErrors({});
    try {
      const res = await api<{ listing: { publicId: string } }>('/listings', {
        method: 'POST',
        body: {
          ...form,
          categoryId: Number(form.categoryId),
          quantity: form.quantity === '' ? null : Number(form.quantity),
          price: form.price === '' ? null : Number(form.price),
          moq: form.moq === '' ? null : Number(form.moq),
          images: form.images,
        },
      });
      push('Listing published.', 'success');
      navigate(`/listings/${res.listing.publicId}`);
    } catch (err: any) {
      if (err instanceof ApiError) {
        setErrors(err.errors || {});
        if (err.errors?.title || err.errors?.categoryId) setStep(0);
        else if (err.errors) setStep(1);
        push(err.message, 'error');
      }
    } finally { setBusy(false); }
  };

  const districts = provinces[form.province] || [];

  return (
    <div className="bg-cream">
      <div className="border-b border-line bg-white">
        <div className="container-page py-5">
          <Breadcrumb items={[{ label: t('nav.home'), to: '/' }, { label: t('nav.marketplace'), to: '/marketplace' }, { label: t('market.createListing') }]} />
          <h1 className="mt-2 font-display text-[clamp(23px,2.4vw,29px)] font-extrabold tracking-[-0.025em]">Create a listing</h1>
          <p className="mt-1 text-[13px] text-muted">Publish material, a recycled product or a circular fashion piece. You can edit it afterwards.</p>
        </div>
      </div>

      <div className="container-page py-8">
        <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
          <div>
            <ol className="mb-6 flex items-center gap-2 text-[11.5px]">
              {STEPS.map((label, i) => (
                <li key={label} className="flex items-center gap-2">
                  <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[10.5px] font-bold ${i < step ? 'bg-brand-600 text-white' : i === step ? 'bg-forest-900 text-white' : 'bg-sand text-muted'}`}>
                    {i < step ? <Check size={12} /> : i + 1}
                  </span>
                  <span className={i === step ? 'font-semibold text-ink' : 'text-muted'}>{label}</span>
                  {i < STEPS.length - 1 && <span className="mx-1 hidden h-px w-6 bg-line sm:block" />}
                </li>
              ))}
            </ol>

            <div className="rounded-[8px] border border-line bg-white p-5 sm:p-6">
              {step === 0 && (
                <div className="space-y-5">
                  <fieldset>
                    <legend className="label">{t('common.category')}</legend>
                    <div className="grid gap-2 sm:grid-cols-3">
                      {[
                        ['material', 'Material', 'Raw or processed recyclable material'],
                        ['product', 'Recycled product', 'A finished product made from recovered material'],
                        ['fashion', 'Fashion piece', 'Garment, accessory or textile product'],
                      ].map(([value, label, note]) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => { set('kind', value); set('categoryId', ''); }}
                          className={`rounded-[6px] border p-3 text-start transition-colors ${form.kind === value ? 'border-brand-600 bg-brand-50' : 'border-line hover:border-line-2'}`}
                        >
                          <span className="block text-[12.5px] font-semibold text-ink">{label}</span>
                          <span className="mt-0.5 block text-[10.5px] leading-snug text-muted">{note}</span>
                        </button>
                      ))}
                    </div>
                  </fieldset>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label={t('common.category')} error={errors.categoryId} required>
                      <select value={form.categoryId} onChange={(e) => set('categoryId', e.target.value)} className="select" aria-invalid={!!errors.categoryId}>
                        <option value="">Select a category…</option>
                        {visibleCategories.map((c) => <option key={c.id} value={c.id}>{categoryLabel(c.slug, c.name, t)}</option>)}
                      </select>
                    </Field>
                    <Field label="Subtype / grade" hint="e.g. PET, HDPE, corrugated, denim">
                      <input value={form.subtype} onChange={(e) => set('subtype', e.target.value)} className="input" maxLength={80} />
                    </Field>
                  </div>

                  <Field label={t('common.title')} error={errors.title} required hint="Say what it is, the grade and the form: “Clean PET bottles, baled and strapped”.">
                    <input value={form.title} onChange={(e) => set('title', e.target.value)} className="input" maxLength={160} aria-invalid={!!errors.title} />
                  </Field>
                </div>
              )}

              {step === 1 && (
                <div className="space-y-5">
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field label={t('common.quantity')} error={errors.quantity} required={form.kind !== 'fashion'}>
                      <input type="number" min="0" step="any" value={form.quantity} onChange={(e) => set('quantity', e.target.value)} className="input" aria-invalid={!!errors.quantity} />
                    </Field>
                    <Field label={t('common.unit')} required>
                      <select value={form.unit} onChange={(e) => set('unit', e.target.value)} className="select">
                        {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                      </select>
                    </Field>
                    <Field label={t('common.condition')}>
                      <select value={form.condition} onChange={(e) => set('condition', e.target.value)} className="select">
                        {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
                      </select>
                    </Field>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label={t('common.quality')} hint="Buyers filter on this. Be accurate.">
                      <select value={form.quality} onChange={(e) => set('quality', e.target.value)} className="select">
                        {QUALITY.map((q) => <option key={q}>{q}</option>)}
                      </select>
                    </Field>
                    <Field label={t('common.minOrder')} hint={`In ${unitLabel(form.unit, 2)}`}>
                      <input type="number" min="0" step="any" value={form.moq} onChange={(e) => set('moq', e.target.value)} className="input" aria-invalid={!!errors.moq} />
                    </Field>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field label="Pricing" className="sm:col-span-1">
                      <select value={form.priceType} onChange={(e) => set('priceType', e.target.value)} className="select">
                        <option value="fixed">Fixed price</option>
                        <option value="negotiable">Negotiable</option>
                        <option value="quote">Request quotes</option>
                      </select>
                    </Field>
                    <Field label={`${t('common.price')} per ${unitLabel(form.unit, 1)}`} error={errors.price} required={form.priceType !== 'quote'}>
                      <input type="number" min="0" step="any" value={form.price} onChange={(e) => set('price', e.target.value)} className="input" disabled={form.priceType === 'quote'} aria-invalid={!!errors.price} />
                    </Field>
                    <Field label={t('common.currency')}>
                      <select value={form.currency} onChange={(e) => set('currency', e.target.value)} className="select">
                        {['RWF', 'USD', 'KES', 'UGX', 'TZS'].map((c) => <option key={c}>{c}</option>)}
                      </select>
                    </Field>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field label="Province">
                      <select value={form.province} onChange={(e) => { set('province', e.target.value); set('district', (provinces[e.target.value] || [])[0] || ''); }} className="select">
                        {Object.keys(provinces).map((p) => <option key={p}>{p}</option>)}
                      </select>
                    </Field>
                    <Field label="District">
                      <select value={form.district} onChange={(e) => set('district', e.target.value)} className="select">
                        {districts.map((d) => <option key={d}>{d}</option>)}
                      </select>
                    </Field>
                    <Field label="City / town">
                      <input value={form.city} onChange={(e) => set('city', e.target.value)} className="input" />
                    </Field>
                  </div>

                  {form.kind === 'fashion' && (
                    <div className="grid gap-4 sm:grid-cols-3">
                      <Field label="Size"><input value={form.size} onChange={(e) => set('size', e.target.value)} className="input" placeholder="M, 42, One size" /></Field>
                      <Field label="Composition"><input value={form.composition} onChange={(e) => set('composition', e.target.value)} className="input" placeholder="Denim, cotton lining" /></Field>
                      <Field label="Colour"><input value={form.colour} onChange={(e) => set('colour', e.target.value)} className="input" placeholder="Indigo" /></Field>
                    </div>
                  )}

                  <Field label={t('common.description')} error={errors.description} required>
                    <textarea value={form.description} onChange={(e) => set('description', e.target.value)} rows={7} className="textarea" aria-invalid={!!errors.description} />
                  </Field>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button type="button" onClick={draft} disabled={drafting} className="btn btn-outline btn-sm">
                      {drafting ? <Spinner size={13} /> : <Sparkles size={13} />} Draft with SUKURA AI
                    </button>
                    <p className="text-[10.5px] text-muted">Generated from your own details. Edit before publishing.</p>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-5">
                  <div>
                    <p className="label">Photographs</p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {form.images.map((img) => (
                        <div key={img} className="group relative overflow-hidden rounded-[6px] border border-line">
                          <img src={img} alt="" className="aspect-[4/3] w-full object-cover" />
                          <button type="button" onClick={() => set('images', form.images.filter((i) => i !== img))} className="absolute end-1 top-1 rounded bg-white/90 p-1 text-[#b3261e]" aria-label="Remove photo">
                            <Trash2 size={12} />
                          </button>
                        </div>
                      ))}
                      {form.images.length < 6 && (
                        <label className="flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-1 rounded-[6px] border border-dashed border-line-2 text-muted hover:border-brand-600 hover:text-brand-700">
                          {uploading ? <Spinner size={16} /> : <ImagePlus size={18} />}
                          <span className="text-[10.5px]">{uploading ? 'Uploading…' : 'Add photo'}</span>
                          <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => upload(e.target.files)} />
                        </label>
                      )}
                    </div>
                    <p className="hint">Up to 6 photos, JPG or PNG. Daylight and a plain background help buyers judge the material.</p>
                  </div>

                  <Field label="Video link" hint="Optional. A short clip of the material or product.">
                    <input value={form.videoUrl} onChange={(e) => set('videoUrl', e.target.value)} className="input" placeholder="https://" />
                  </Field>

                  <Field label="Publication">
                    <div className="flex flex-wrap gap-2">
                      {[['active', 'Publish now'], ['draft', 'Save as draft']].map(([value, label]) => (
                        <button key={value} type="button" onClick={() => set('status', value)} className={`rounded-[6px] border px-3 py-2 text-[12px] font-medium ${form.status === value ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-line text-ink-2'}`}>
                          {label}
                        </button>
                      ))}
                    </div>
                  </Field>

                  <div className="rounded-[6px] border border-line bg-cream p-3 text-[11.5px] leading-relaxed text-ink-2">
                    <p className="font-semibold text-ink">Before you publish</p>
                    <ul className="mt-1.5 space-y-1">
                      <li>· Only publish material you can actually supply.</li>
                      <li>· Do not claim a laboratory grade you have not verified.</li>
                      <li>· Electronic waste must go to an authorised handler.</li>
                    </ul>
                  </div>
                </div>
              )}

              <div className="mt-7 flex items-center justify-between border-t border-line pt-4">
                <button type="button" onClick={back} disabled={step === 0} className="btn btn-quiet btn-sm"><ArrowLeft size={14} className="flip-x" /> {t('actions.back')}</button>
                {step < 2 ? (
                  <button type="button" onClick={next} className="btn btn-primary btn-sm">{t('actions.next')} <ArrowRight size={14} className="flip-x" /></button>
                ) : (
                  <button type="button" onClick={publish} disabled={busy} className="btn btn-primary btn-sm">
                    {busy ? <><Spinner size={13} /> Publishing…</> : <><UploadCloud size={14} /> {form.status === 'draft' ? 'Save draft' : 'Publish listing'}</>}
                  </button>
                )}
              </div>
            </div>
          </div>

          <aside className="lg:sticky lg:top-[92px] lg:self-start">
            <p className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted">Live preview</p>
            <div className="overflow-hidden rounded-[10px] border border-line bg-white">
              <div className="aspect-[4/3] bg-sand">
                {form.images[0] ? <img src={form.images[0]} alt="" className="h-full w-full object-cover" /> : (
                  <div className="flex h-full flex-col items-center justify-center gap-1 text-muted">
                    <ImagePlus size={20} />
                    <span className="text-[10.5px]">Your first photo appears here</span>
                  </div>
                )}
              </div>
              <div className="p-3.5">
                <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-brand-700">{category?.name || 'Category'}</span>
                <h3 className="mt-1 line-clamp-2 text-[13.5px] font-semibold leading-snug">{form.title || 'Your listing title'}</h3>
                <p className="mt-1.5 text-[15px] font-semibold text-forest-900">
                  {form.priceType === 'quote' ? 'Request quotes' : form.price ? money(Number(form.price), form.currency) : 'Price'}
                  <span className="ms-1 text-[11px] font-normal text-muted">/ {unitLabel(form.unit, 1)}</span>
                </p>
                <p className="mt-1 text-[11px] text-muted">{form.district}{form.district ? ', ' : ''}{form.province}</p>
              </div>
            </div>
            <div className="mt-3 rounded-[6px] border border-line bg-white p-3">
              <p className="text-[11px] font-semibold text-ink">Listing checklist</p>
              {[
                [!!form.title, 'Clear title'],
                [!!form.categoryId, 'Category chosen'],
                [form.kind === 'fashion' || Number(form.quantity) > 0, 'Quantity and unit'],
                [form.priceType === 'quote' || !!form.price, 'Price or quote setting'],
                [form.description.length >= 20, 'Description written'],
                [form.images.length > 0, 'At least one photo'],
              ].map(([done, label]) => (
                <p key={String(label)} className={`mt-1.5 flex items-center gap-1.5 text-[11px] ${done ? 'text-ink-2' : 'text-muted'}`}>
                  <span className={`flex h-3.5 w-3.5 items-center justify-center rounded-full ${done ? 'bg-brand-100 text-brand-700' : 'border border-line'}`}>{done && <Check size={9} />}</span>
                  {label as string}
                </p>
              ))}
            </div>
            <div className="mt-3 flex items-start gap-2 rounded-[6px] border border-line bg-white p-3 text-[10.5px] leading-relaxed text-muted">
              <DemoTag className="mt-0.5" />
              <span>New listings are real records. They are not marked as samples.</span>
            </div>
            <Link to="/marketplace" className="mt-3 block text-[11.5px] text-brand-700 hover:underline">← Back to the marketplace</Link>
          </aside>
        </div>
      </div>
    </div>
  );
}
