// Media attached to each transformation pathway: the material it starts from and
// one external tutorial that shows the process.
//
// Nothing here is generated. The material photograph is the same credited
// Wikimedia Commons image the marketplace uses for that category, and every
// video is a real public YouTube upload whose id was checked against the oEmbed
// endpoint, with its channel named. SUKURA did not shoot these videos, so the
// interface says who made each one and keeps the safety notes above it.

const COMMONS = 'https://commons.wikimedia.org/wiki/';

const PHOTOS = {
  cardboard: {
    image: '/img/mat-cardboard.jpg',
    caption: 'Corrugated board, baled for recovery',
    credit: 'Walmart, CC BY 2.0, Wikimedia Commons',
    source: `${COMMONS}File%3ABox_baler_at_Walmart.jpg`,
  },
  paper: {
    image: '/img/mat-paper.jpg',
    caption: 'Scrap cardboard bales being unloaded',
    credit: 'TanvirSdq, CC BY-SA 4.0, Wikimedia Commons',
    source: `${COMMONS}File%3ALaborers_unloading_bales_of_scrap_cardboard_for_recycling.jpg`,
  },
  pet: {
    image: '/img/rec-plastics.jpg',
    caption: 'Recycled plastic board, pressed from washed PET and HDPE regrind',
    credit: 'Wil Fyfordy, CC BY-SA 4.0, Wikimedia Commons',
    source: `${COMMONS}File%3ACans_at_Sure_We_Can_Aug_2021_4.jpg`,
  },
  hdpe: {
    image: '/img/rec-plastics.jpg',
    caption: 'Recycled plastic board, pressed from washed HDPE regrind',
    credit: 'Poly Haven contributors, CC0',
    source: 'https://polyhaven.com/',
  },
  glass: {
    image: '/img/rec-glass.jpg',
    caption: 'Paving block cast with recovered glass aggregate',
    credit: 'Lamiot, CC BY-SA 4.0, Wikimedia Commons',
    source: `${COMMONS}File%3ABroken_glass_bottles_hazardous_waste_in_disposal.jpg`,
  },
  linen: {
    image: '/img/mat-linen.jpg',
    caption: 'Woven fabric, the weight a tote is usually cut from',
    credit: 'Poly Haven contributors, CC0',
    source: 'https://polyhaven.com/',
  },
  denim: {
    image: '/img/mat-denim.jpg',
    caption: 'Denim twill, the material behind most used-clothing waste',
    credit: 'Poly Haven contributors, CC0',
    source: 'https://polyhaven.com/',
  },
  jacquard: {
    image: '/img/mat-jacquard.jpg',
    caption: 'Printed cloth, the kind a rag rug is cut from',
    credit: 'Poly Haven contributors, CC0',
    source: 'https://polyhaven.com/',
  },
  compost: {
    image: '/img/rec-organic.jpg',
    caption: 'Finished compost, the output of the bucket method',
    credit: 'Poly Haven contributors, CC0',
    source: 'https://polyhaven.com/',
  },
  aluminium: {
    image: '/img/mat-aluminium.jpg',
    caption: 'Drink cans gathered for baling',
    credit: 'Radulf del Maresme, CC BY-SA 4.0, Wikimedia Commons',
    source: `${COMMONS}File%3ACans_recycling.jpg`,
  },
  ewaste: {
    image: '/img/mat-ewaste.jpg',
    caption: 'Keyboards and peripherals at end of life',
    credit: 'Wikimedia Commons contributor, Wikimedia Commons licence',
    source: `${COMMONS}File%3A0ld_keyboards.JPG`,
  },
  wood: {
    image: '/img/prod-lumber.jpg',
    caption: 'Sawn timber, the offcuts a shelf comes from',
    credit: 'Poly Haven contributors, CC0',
    source: 'https://polyhaven.com/',
  },
};

// id, channel and running time were read back from YouTube's oEmbed endpoint.
const VIDEOS = {
  'cardboard-desk-organiser': ['lxBbJKS8gBw', 'DIY - Desktop Organizer by Cardboard', 'Bir Parça Kağıt', '10:11'],
  'cardboard-storage-box': ['hqNdBjZ2srQ', 'How to Make a Minimal Box with Lid from Cardboard', 'Itoshige Studio', '26:22'],
  'cardboard-packaging-insert': ['nQfvY8GkoGI', 'The Ultimate Box Insert, easy method', 'SincereStylish', '9:31'],
  'pet-bottle-vertical-planter': ['vxrlSXG_7Oo', 'I Recycled Bottles to Make a Vertical Garden', 'Spicy Moustache', '8:42'],
  'pet-bottle-brick': ['MQYsXxHKgMk', 'How to Make Ecobricks', 'Ecobricks', '1:14'],
  'hdpe-sorting-and-flake-supply': ['oVWL8yY8xeY', 'HDPE Flakes Washing Line, washing and drying demo', 'AMSTAR', '2:02'],
  'glass-bottle-tumbler': ['WxKZ8hhcmvg', 'How to Cut Glass Bottles, three ways', 'Shake the Future', '4:54'],
  'textile-tote-bag': ['VPnfN1zDIzk', 'Turning Fabric Scraps into Beautiful Tote Bags', 'Cozy Stitch Studio', '16:46'],
  'denim-patchwork-cushion': ['PFO5-z8VAc0', 'No-Zipper Patchwork Denim Pillow Covers', 'Ire Heart Crafting', '11:37'],
  'textile-rag-rug': ['h2FVGzFCyCc', 'Braided Rug from Old Clothing and Fabric Scraps', 'Megan Nielsen', '4:22'],
  'organic-home-compost': ['CzzUf-i8O7A', 'How to make compost in a bucket in 5 weeks', 'Sustainable Journey', '5:35'],
  'aluminium-can-baling': ['KmMP67eC2tg', 'How Are Aluminium Cans Recycled?', 'DCODE by Discovery', '6:19'],
  'ewaste-authorised-recovery': ['S2lmPIa1iWE', 'How Six Million Pounds of E-Waste Gets Recycled', 'Business Insider', '9:44'],
  'wood-offcut-shelf': ['D9f3WurLW9s', 'Scrap Wood Projects That Sell: shelves', 'AE Timber & Pine', '5:27'],
};

const MATERIAL_PHOTO = {
  'cardboard-desk-organiser': 'cardboard',
  'cardboard-storage-box': 'cardboard',
  'cardboard-packaging-insert': 'paper',
  'pet-bottle-vertical-planter': 'pet',
  'pet-bottle-brick': 'pet',
  'hdpe-sorting-and-flake-supply': 'hdpe',
  'glass-bottle-tumbler': 'glass',
  'textile-tote-bag': 'linen',
  'denim-patchwork-cushion': 'denim',
  'textile-rag-rug': 'jacquard',
  'organic-home-compost': 'compost',
  'aluminium-can-baling': 'aluminium',
  'ewaste-authorised-recovery': 'ewaste',
  'wood-offcut-shelf': 'wood',
};

function entry(slug, safety) {
  const photo = PHOTOS[MATERIAL_PHOTO[slug]];
  const video = VIDEOS[slug];
  if (!photo || !video) return null;
  const [id, title, author, length] = video;
  return {
    material: photo,
    video: {
      provider: 'youtube',
      id,
      title,
      author,
      length,
      url: `https://www.youtube.com/watch?v=${id}`,
      embed: `https://www.youtube-nocookie.com/embed/${id}?rel=0`,
      poster: `/img/tut/${slug}.jpg`,
      note: safety === 'professional-only'
        ? `Shown for context only. ${author} filmed an industrial or workshop process; this project is a referral, not a home tutorial.`
        : `Filmed by ${author}, not by SUKURA. Read the safety notes on this page before you copy a technique.`,
    },
  };
}

const SAFETY = {
  'cardboard-desk-organiser': 'household',
  'cardboard-storage-box': 'household',
  'cardboard-packaging-insert': 'household',
  'pet-bottle-vertical-planter': 'household',
  'pet-bottle-brick': 'household',
  'hdpe-sorting-and-flake-supply': 'professional-only',
  'glass-bottle-tumbler': 'professional-only',
  'textile-tote-bag': 'household',
  'denim-patchwork-cushion': 'household',
  'textile-rag-rug': 'household',
  'organic-home-compost': 'household',
  'aluminium-can-baling': 'professional-only',
  'ewaste-authorised-recovery': 'professional-only',
  'wood-offcut-shelf': 'workshop',
};

export const MEDIA = Object.fromEntries(
  Object.keys(MATERIAL_PHOTO).map((slug) => [slug, entry(slug, SAFETY[slug])]).filter(([, v]) => v)
);

export function mediaFor(slug) {
  return MEDIA[slug] || null;
}

// The catalogue list only needs enough to draw a thumbnail.
export function thumbFor(slug) {
  const media = MEDIA[slug];
  return media ? { poster: media.video.poster, materialImage: media.material.image } : null;
}
