/**
 * A hand-maintained lexicon for search, not a translator.
 *
 * The problem it solves: a Kinyarwanda speaker types "amapoto" and the listing
 * says "PET bottles". Word-for-word matching cannot bridge that, and machine
 * translation of a two-word query is unreliable and slow. So the words that
 * matter commercially are written down once, per language, and mapped to a
 * concept that also knows which category and subtype it belongs to.
 *
 * Only forms a speaker of the language would recognise are listed. Where a
 * translation is uncertain it is left out rather than guessed: a missing form
 * costs one search, a wrong one costs trust.
 *
 * `broad: true` means the concept is the category itself, so a match may widen
 * to every listing in that category. An item concept (a bottle, a phone) never
 * widens: "amapoto" should find bottle listings, not everything made of glass.
 *
 * Add concepts as the catalogue grows. `categories` and `subtypes` must match
 * `categories.slug` and `listings.subtype` exactly, because they are used to
 * widen a match to the whole category.
 */
export const CONCEPTS = {
  plastic: {
    broad: true,
    label: 'Plastics',
    categories: ['plastics'],
    forms: {
      en: ['plastic', 'plastics', 'polymer'],
      rw: ['plastiki', 'ibikoresho bya plastiki'],
      fr: ['plastique'],
      sw: ['plastiki'],
      ar: ['بلاستيك'],
    },
  },
  bottle: {
    label: 'Bottles',
    categories: ['plastics', 'glass'],
    subtypes: ['PET'],
    forms: {
      en: ['bottle', 'bottles', 'pet bottle', 'pet bottles'],
      rw: ['icupa', 'amacupa', 'amapoto'],
      fr: ['bouteille', 'bouteilles'],
      sw: ['chupa'],
      ar: ['زجاجة', 'زجاجات'],
    },
  },
  pet: {
    label: 'PET',
    categories: ['plastics'],
    subtypes: ['PET'],
    forms: { en: ['pet', 'rpet'], rw: ['pet'], fr: ['pet'], sw: ['pet'], ar: ['بت'] },
  },
  hdpe: {
    label: 'HDPE',
    categories: ['plastics'],
    subtypes: ['HDPE'],
    forms: { en: ['hdpe', 'jerrycan', 'jerrycans', 'drum'], fr: ['bidon', 'bidons'], rw: ['ijerikani'], sw: ['jeri'] },
  },
  ldpe: {
    label: 'LDPE film',
    categories: ['plastics'],
    subtypes: ['LDPE'],
    forms: { en: ['ldpe', 'film', 'plastic film', 'shrink wrap'], fr: ['film plastique'], sw: ['filamu'] },
  },
  paper: {
    broad: true,
    label: 'Paper',
    categories: ['paper'],
    subtypes: ['Office paper'],
    forms: {
      en: ['paper', 'newspaper', 'office paper'],
      rw: ['impapuro', 'urupapuro'],
      fr: ['papier', 'journaux'],
      sw: ['karatasi'],
      ar: ['ورق'],
    },
  },
  cardboard: {
    label: 'Cardboard',
    categories: ['paper'],
    subtypes: ['Corrugated cardboard'],
    forms: {
      en: ['cardboard', 'carton', 'corrugated'],
      rw: ['ikarita', 'amakarito'],
      fr: ['carton'],
      sw: ['kadibodi', 'katoni'],
      ar: ['كرتون'],
    },
  },
  metal: {
    broad: true,
    label: 'Metals',
    categories: ['metals'],
    forms: {
      en: ['metal', 'metals', 'scrap'],
      rw: ['icyuma', 'ibyuma'],
      fr: ['métal', 'metaux', 'ferraille'],
      sw: ['chuma', 'metali'],
      ar: ['معدن', 'معادن'],
    },
  },
  aluminium: {
    label: 'Aluminium',
    categories: ['metals'],
    subtypes: ['Aluminium'],
    forms: {
      en: ['aluminium', 'aluminum', 'can', 'cans', 'tin', 'tins'],
      rw: ['aluminimu'],
      fr: ['aluminium', 'canette', 'canettes'],
      sw: ['alumini'],
      ar: ['ألمنيوم'],
    },
  },
  steel: {
    label: 'Steel and iron',
    categories: ['metals'],
    subtypes: ['Steel'],
    forms: {
      // "ibyuma" is the general word for metal, so it belongs to `metal` only;
      // putting it here too would narrow a metal search down to steel.
      en: ['steel', 'iron'],
      rw: ['icyuma cyuma'],
      fr: ['acier', 'fer'],
      sw: ['chuma'],
      ar: ['فولاذ', 'حديد'],
    },
  },
  copper: {
    label: 'Copper',
    categories: ['metals'],
    subtypes: ['Copper'],
    forms: { en: ['copper', 'brass', 'wire'], rw: ['umuringa'], fr: ['cuivre', 'laiton'], sw: ['shaba'], ar: ['نحاس'] },
  },
  glass: {
    broad: true,
    label: 'Glass',
    categories: ['glass'],
    forms: {
      en: ['glass', 'cullet'],
      rw: ['ikirahure', 'ibirahure'],
      fr: ['verre'],
      sw: ['kioo', 'glasi'],
      ar: ['زجاج'],
    },
  },
  textile: {
    broad: true,
    label: 'Textiles',
    categories: ['textiles', 'fashion-materials'],
    forms: {
      en: ['textile', 'textiles', 'fabric', 'cloth', 'offcuts'],
      rw: ['umwenda', 'ibitambaro'],
      fr: ['tissu', 'textile'],
      sw: ['kitambaa', 'nguo'],
      ar: ['قماش', 'نسيج'],
    },
  },
  clothes: {
    label: 'Clothing',
    categories: ['textiles', 'second-hand'],
    subtypes: ['Used clothing'],
    forms: {
      en: ['clothes', 'clothing', 'garment', 'garments', 'shirt', 'shirts', 'trousers'],
      rw: ['imyambaro', 'umwambaro'],
      fr: ['vêtements', 'habits'],
      sw: ['nguo', 'mitumba'],
      ar: ['ملابس'],
    },
  },
  shoes: {
    label: 'Shoes',
    categories: ['textiles', 'second-hand'],
    forms: { en: ['shoe', 'shoes', 'footwear', 'sneakers'], rw: ['inkweto'], fr: ['chaussures'], sw: ['viatu'], ar: ['أحذية'] },
  },
  denim: {
    label: 'Denim',
    categories: ['textiles', 'fashion-materials'],
    subtypes: ['Denim'],
    forms: { en: ['denim', 'jeans'], rw: ['denimu'], fr: ['jean', 'denim'], sw: ['jeans'], ar: ['دنيم', 'جينز'] },
  },
  cotton: {
    label: 'Cotton',
    categories: ['textiles'],
    subtypes: ['Cotton'],
    forms: { en: ['cotton', 'jersey'], rw: ['ipamba'], fr: ['coton'], sw: ['pamba'], ar: ['قطن'] },
  },
  electronics: {
    broad: true,
    label: 'Electronic waste',
    categories: ['e-waste'],
    forms: {
      en: ['electronics', 'electronic', 'e-waste', 'ewaste', 'cables'],
      rw: ['ibikoresho byikoranabuhanga', 'imyanda ya elegitoroniki'],
      fr: ['électronique', 'dechets electroniques'],
      sw: ['elektroniki'],
      ar: ['إلكترونيات'],
    },
  },
  phone: {
    label: 'Phones',
    categories: ['e-waste'],
    forms: { en: ['phone', 'phones', 'mobile', 'smartphone'], rw: ['telefoni', 'telefone'], fr: ['téléphone', 'portable'], sw: ['simu'], ar: ['هاتف'] },
  },
  computer: {
    label: 'Computers',
    categories: ['e-waste'],
    forms: { en: ['computer', 'computers', 'laptop', 'pc'], rw: ['mudasobwa'], fr: ['ordinateur'], sw: ['kompyuta'], ar: ['حاسوب'] },
  },
  circuit: {
    label: 'Circuit boards',
    categories: ['e-waste'],
    subtypes: ['Circuit boards'],
    forms: { en: ['circuit', 'circuits', 'pcb', 'board', 'boards'], fr: ['carte électronique'], ar: ['لوحة إلكترونية'] },
  },
  organic: {
    broad: true,
    label: 'Organic material',
    categories: ['organic'],
    forms: {
      en: ['organic', 'compost', 'food waste', 'agricultural', 'residues', 'manure'],
      rw: ['ibinyabuzima', 'ifumbire', 'imyanda yubuhinzi'],
      fr: ['organique', 'compost'],
      sw: ['kikaboni', 'mbolea'],
      ar: ['عضوي', 'سماد'],
    },
  },
  furniture: {
    broad: true,
    label: 'Furniture',
    categories: ['furniture'],
    forms: {
      en: ['furniture', 'table', 'tables', 'chair', 'chairs', 'desk', 'shelf'],
      rw: ['ibikoresho byo mu nzu', 'ameza', 'intebe'],
      fr: ['meubles', 'table', 'chaise'],
      sw: ['samani', 'meza', 'kiti'],
      ar: ['أثاث', 'طاولة', 'كرسي'],
    },
  },
  bag: {
    label: 'Bags',
    categories: ['accessories', 'household'],
    forms: { en: ['bag', 'bags', 'tote', 'backpack'], rw: ['umufuka', 'imifuka'], fr: ['sac', 'sacs'], sw: ['mfuko', 'mifuko'], ar: ['حقيبة', 'أكياس'] },
  },
  packaging: {
    broad: true,
    label: 'Packaging',
    categories: ['packaging'],
    forms: {
      en: ['packaging', 'box', 'boxes', 'crate'],
      rw: ['ibipfunyika', 'agasanduku'],
      fr: ['emballage'],
      sw: ['vifungashio'],
      ar: ['تغليف'],
    },
  },
  decor: {
    broad: true,
    label: 'Decor and craft',
    categories: ['decor'],
    forms: {
      en: ['decor', 'decoration', 'art', 'craft', 'handmade'],
      rw: ['imitako', 'ubukorikori'],
      fr: ['décoration', 'art'],
      sw: ['mapambo'],
      ar: ['ديكور', 'فن'],
    },
  },
  construction: {
    broad: true,
    label: 'Construction products',
    categories: ['construction'],
    forms: {
      en: ['construction', 'brick', 'bricks', 'tile', 'tiles', 'paving'],
      rw: ['ubwubatsi', 'amatafari'],
      fr: ['construction', 'briques'],
      sw: ['ujenzi', 'matofali'],
      ar: ['بناء', 'طوب'],
    },
  },
  fashion: {
    broad: true,
    label: 'Fashion',
    categories: ['second-hand', 'recycled-fashion', 'upcycled', 'accessories'],
    forms: { en: ['fashion', 'designer', 'collection'], rw: ['imyambaro', 'imode'], fr: ['mode', 'créateur'], sw: ['mitindo'], ar: ['أزياء'] },
  },
  secondhand: {
    broad: true,
    label: 'Second-hand',
    categories: ['second-hand'],
    forms: {
      en: ['second-hand', 'secondhand', 'used', 'pre-owned', 'vintage'],
      rw: ['byakoreshejwe', 'caguwe'],
      fr: ['occasion', 'seconde main'],
      sw: ['mitumba'],
      ar: ['مستعمل'],
    },
  },
  upcycled: {
    broad: true,
    label: 'Upcycled',
    categories: ['upcycled', 'recycled-fashion'],
    forms: { en: ['upcycled', 'upcycling', 'redesigned', 'reworked'], fr: ['surcyclage', 'upcyclé'], ar: ['معاد تصنيعه'] },
  },
  logistics: {
    broad: true,
    label: 'Logistics',
    categories: [],
    forms: {
      en: ['transport', 'truck', 'lorry', 'pickup', 'delivery', 'collection'],
      rw: ['gutwara', 'ikamyo'],
      fr: ['transport', 'camion', 'livraison'],
      sw: ['usafirishaji', 'lori'],
      ar: ['نقل', 'شاحنة'],
    },
  },
};

/** Words too common to carry meaning. Dropped before matching. */
export const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'of', 'for', 'with', 'in', 'on', 'at', 'to', 'from', 'by',
  'de', 'du', 'des', 'la', 'le', 'les', 'et', 'ou', 'pour', 'avec', 'dans',
  'ya', 'na', 'ku', 'mu', 'cyangwa',
  'wa', 'kwa', 'au', 'katika',
  'في', 'من', 'على', 'و',
]);
