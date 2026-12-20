import { json } from './util.js';

export const LISTING_SELECT = `
  SELECT l.*, c.name AS category_name, c.slug AS category_slug,
         u.name AS seller_name, u.public_id AS seller_public_id, u.avatar_color AS seller_color,
         b.name AS business_name, b.slug AS business_slug, b.verified AS business_verified,
         b.logo_color AS business_color, b.country AS business_country
  FROM listings l
  JOIN categories c ON c.id = l.category_id
  JOIN users u ON u.id = l.seller_id
  LEFT JOIN businesses b ON b.id = l.business_id`;

export function mapListing(row) {
  if (!row) return null;
  return {
    id: row.id,
    publicId: row.public_id,
    kind: row.kind,
    title: row.title,
    description: row.description,
    category: { id: row.category_id, name: row.category_name, slug: row.category_slug },
    subtype: row.subtype,
    quantity: row.quantity,
    unit: row.unit,
    condition: row.condition,
    quality: row.quality,
    price: row.price,
    currency: row.currency,
    priceType: row.price_type,
    moq: row.moq,
    location: {
      country: row.country,
      province: row.province,
      district: row.district,
      city: row.city,
    },
    images: json(row.images, []),
    videoUrl: row.video_url,
    tags: json(row.tags, []),
    size: row.size,
    colour: row.colour,
    composition: row.composition,
    status: row.status,
    featured: !!row.featured,
    views: row.views,
    isDemo: !!row.is_demo,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    seller: {
      id: row.seller_id,
      publicId: row.seller_public_id,
      name: row.seller_name,
      avatarColor: row.seller_color,
      business: row.business_id
        ? {
            id: row.business_id,
            name: row.business_name,
            slug: row.business_slug,
            verified: !!row.business_verified,
            logoColor: row.business_color,
          }
        : null,
    },
  };
}

export function mapBusiness(row) {
  if (!row) return null;
  return {
    id: row.id,
    publicId: row.public_id,
    ownerId: row.owner_id,
    name: row.name,
    slug: row.slug,
    tagline: row.tagline,
    description: row.description,
    industry: row.industry,
    logoColor: row.logo_color,
    coverImage: row.cover_image,
    country: row.country,
    city: row.city,
    district: row.district,
    province: row.province,
    website: row.website,
    phone: row.phone,
    email: row.email,
    foundedYear: row.founded_year,
    employees: row.employees,
    verified: !!row.verified,
    verificationStatus: row.verification_status,
    status: row.status,
    isDemo: !!row.is_demo,
    createdAt: row.created_at,
    listings: row.listing_count ?? undefined,
    followers: row.follower_count ?? undefined,
  };
}

export function mapUserBrief(row) {
  if (!row) return null;
  return {
    id: row.id,
    publicId: row.public_id,
    name: row.name,
    accountType: row.account_type,
    avatarColor: row.avatar_color,
    country: row.country,
  };
}

export function mapReel(row) {
  if (!row) return null;
  return {
    id: row.id,
    publicId: row.public_id,
    title: row.title,
    description: row.description,
    videoUrl: row.video_url,
    poster: row.poster,
    category: row.category,
    hashtags: json(row.hashtags, []),
    status: row.status,
    views: row.views,
    isDemo: !!row.is_demo,
    createdAt: row.created_at,
    likes: row.like_count ?? 0,
    comments: row.comment_count ?? 0,
    liked: !!row.liked,
    saved: !!row.saved,
    creator: {
      id: row.creator_id,
      name: row.creator_name,
      publicId: row.creator_public_id,
      avatarColor: row.creator_color,
      business: row.business_name
        ? {
            id: row.business_id,
            name: row.business_name,
            slug: row.business_slug,
            verified: !!row.business_verified,
          }
        : null,
    },
    listing: row.listing_id
      ? {
          id: row.listing_id,
          publicId: row.listing_public_id,
          title: row.listing_title,
          price: row.listing_price,
          currency: row.listing_currency,
          image: json(row.listing_images, [])[0] || null,
        }
      : null,
  };
}
