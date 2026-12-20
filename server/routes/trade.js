import { Router } from 'express';
import { all, get, run, nowIso, tx } from '../lib/db.js';
import { currentUser, requireAuth } from '../lib/auth.js';
import { uid, str, num, int, audit, notify, paginate, json } from '../lib/util.js';
import { computeImpact, METHODOLOGY_VERSION } from '../lib/impact.js';
import { paymentFor, paymentEvents, mapPayment, config as paymentConfig } from '../lib/payments.js';

const router = Router();

const TX_FLOW = {
  agreement: ['confirmed', 'cancelled', 'disputed'],
  confirmed: ['collection_requested', 'cancelled', 'disputed'],
  collection_requested: ['collection_scheduled', 'cancelled', 'disputed'],
  collection_scheduled: ['collected', 'cancelled', 'disputed'],
  collected: ['in_transit', 'delivered', 'disputed'],
  in_transit: ['delivered', 'disputed'],
  delivered: ['completed', 'disputed'],
  completed: [],
  cancelled: [],
  disputed: ['completed', 'cancelled'],
};

const OFFER_SELECT = `
  SELECT o.*, l.title AS listing_title, l.public_id AS listing_public_id, l.images AS listing_images,
         l.unit AS listing_unit, l.quantity AS listing_quantity, l.category_id,
         c.slug AS category_slug, c.name AS category_name,
         bu.name AS buyer_name, bu.public_id AS buyer_public_id,
         se.name AS seller_name, se.public_id AS seller_public_id
  FROM offers o JOIN listings l ON l.id = o.listing_id JOIN categories c ON c.id = l.category_id
  JOIN users bu ON bu.id = o.buyer_id JOIN users se ON se.id = o.seller_id`;

function mapOffer(row) {
  if (!row) return null;
  return {
    id: row.id,
    publicId: row.public_id,
    listing: {
      id: row.listing_id,
      publicId: row.listing_public_id,
      title: row.listing_title,
      image: json(row.listing_images, [])[0] || null,
      unit: row.listing_unit,
      quantity: row.listing_quantity,
      category: { slug: row.category_slug, name: row.category_name },
    },
    quantity: row.quantity,
    unit: row.unit,
    price: row.price,
    currency: row.currency,
    message: row.message,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    buyer: { name: row.buyer_name, publicId: row.buyer_public_id },
    seller: { name: row.seller_name, publicId: row.seller_public_id },
  };
}

function ensureConversation(userId, otherId, listingId, subject, firstMessage) {
  let convo = get(
    `SELECT c.* FROM conversations c
     JOIN conversation_members m1 ON m1.conversation_id = c.id AND m1.user_id = ?
     JOIN conversation_members m2 ON m2.conversation_id = c.id AND m2.user_id = ?
     WHERE ${listingId ? 'c.listing_id = ?' : 'c.listing_id IS NULL'}
     LIMIT 1`,
    userId, otherId, ...(listingId ? [listingId] : [])
  );
  const now = nowIso();
  if (!convo) {
    const id = Number(run(
      'INSERT INTO conversations (public_id, listing_id, subject, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      uid('cnv_'), listingId || null, subject || null, now, now
    ).lastInsertRowid);
    run('INSERT INTO conversation_members (conversation_id, user_id, last_read_at) VALUES (?, ?, ?)', id, userId, now);
    run('INSERT INTO conversation_members (conversation_id, user_id, last_read_at) VALUES (?, ?, ?)', id, otherId, null);
    convo = get('SELECT * FROM conversations WHERE id = ?', id);
  }
  if (firstMessage) {
    run('INSERT INTO messages (conversation_id, sender_id, body, created_at) VALUES (?, ?, ?, ?)',
      convo.id, userId, firstMessage, now);
    run('UPDATE conversations SET updated_at = ? WHERE id = ?', now, convo.id);
    run('UPDATE conversation_members SET last_read_at = ? WHERE conversation_id = ? AND user_id = ?', now, convo.id, userId);
  }
  return convo;
}

router.post('/offers', requireAuth, (req, res) => {
  const user = currentUser(req);
  const listing = get(
    `SELECT l.*, c.name AS category_name FROM listings l JOIN categories c ON c.id = l.category_id WHERE l.public_id = ?`,
    str(req.body.listingId, 60)
  );
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });
  if (listing.seller_id === user.id) return res.status(400).json({ error: 'You cannot make an offer on your own listing.' });
  if (listing.status !== 'active') return res.status(400).json({ error: 'This listing is not accepting offers.' });

  const quantity = num(req.body.quantity, listing.quantity);
  const price = num(req.body.price);
  if (quantity == null || quantity <= 0) return res.status(400).json({ error: 'Enter a valid quantity.', field: 'quantity' });
  if (price == null || price < 0) return res.status(400).json({ error: 'Enter a valid price.', field: 'price' });
  if (listing.moq && quantity < listing.moq) {
    return res.status(400).json({ error: `This seller asks for a minimum of ${listing.moq} ${listing.unit}.`, field: 'quantity' });
  }

  const now = nowIso();
  const id = Number(run(
    `INSERT INTO offers (public_id, listing_id, buyer_id, seller_id, quantity, unit, price, currency, message, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
    uid('ofr_'), listing.id, user.id, listing.seller_id, quantity, listing.unit,
    price, listing.currency, str(req.body.message, 1500), now, now
  ).lastInsertRowid);

  const convo = ensureConversation(
    user.id, listing.seller_id, listing.id, listing.title,
    `Offer submitted: ${quantity} ${listing.unit} at ${listing.currency} ${price.toLocaleString()} per ${listing.unit}.${req.body.message ? `\n\n${str(req.body.message, 1000)}` : ''}`
  );
  notify(listing.seller_id, 'offer', 'New offer received',
    `${user.name} offered ${listing.currency} ${price.toLocaleString()} for ${quantity} ${listing.unit} of ${listing.title}.`,
    `/offers`);
  audit(user.id, 'offer.create', 'offer', id, { listing: listing.id }, req.ip);
  res.status(201).json({ offer: mapOffer(get(`${OFFER_SELECT} WHERE o.id = ?`, id)), conversation: convo.public_id });
});

router.get('/offers', requireAuth, (req, res) => {
  const user = currentUser(req);
  const box = req.query.box === 'sent' ? 'sent' : 'received';
  const rows = all(
    `${OFFER_SELECT} WHERE ${box === 'sent' ? 'o.buyer_id' : 'o.seller_id'} = ? ORDER BY o.created_at DESC`,
    user.id
  );
  res.json({ offers: rows.map(mapOffer), box });
});

router.post('/offers/:publicId/respond', requireAuth, (req, res) => {
  const user = currentUser(req);
  const offer = get(`${OFFER_SELECT} WHERE o.public_id = ?`, req.params.publicId);
  if (!offer) return res.status(404).json({ error: 'Offer not found.' });
  const action = str(req.body.action, 20);
  const isSeller = offer.seller_id === user.id;
  const isBuyer = offer.buyer_id === user.id;
  if (!isSeller && !isBuyer) return res.status(403).json({ error: 'This offer is not yours.' });
  if (offer.status !== 'pending' && offer.status !== 'countered') {
    return res.status(400).json({ error: 'This offer has already been settled.' });
  }

  const now = nowIso();
  if (action === 'accept' && isSeller) {
    tx(() => {
      run("UPDATE offers SET status = 'accepted', updated_at = ? WHERE id = ?", now, offer.id);
      run("UPDATE offers SET status = 'rejected', updated_at = ? WHERE listing_id = ? AND id != ? AND status = 'pending'", now, offer.listing_id, offer.id);
      const txId = Number(run(
        `INSERT INTO transactions (public_id, listing_id, buyer_id, seller_id, quantity, unit, agreed_price, currency, status, note, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'agreement', ?, ?, ?)`,
        uid('trx_'), offer.listing_id, offer.buyer_id, offer.seller_id, offer.quantity, offer.unit,
        offer.price, offer.currency, 'Created from an accepted offer.', now, now
      ).lastInsertRowid);
      run('INSERT INTO transaction_events (transaction_id, status, note, actor_id, created_at) VALUES (?, ?, ?, ?, ?)',
        txId, 'agreement', 'Offer accepted by seller', user.id, now);
      notify(offer.buyer_id, 'offer', 'Your offer was accepted',
        `${user.name} accepted your offer for ${offer.listing_title}. Confirm the transaction to continue.`,
        `/transactions/${get('SELECT public_id FROM transactions WHERE id = ?', txId).public_id}`);
    });
    return res.json({ ok: true, offer: mapOffer(get(`${OFFER_SELECT} WHERE o.id = ?`, offer.id)) });
  }
  if (action === 'reject' && isSeller) {
    run("UPDATE offers SET status = 'rejected', updated_at = ? WHERE id = ?", now, offer.id);
    notify(offer.buyer_id, 'offer', 'Offer declined', `Your offer for ${offer.listing_title} was declined.`, `/offers`);
    return res.json({ ok: true });
  }
  if (action === 'counter' && isSeller) {
    const price = num(req.body.price);
    if (price == null || price < 0) return res.status(400).json({ error: 'Enter a counter price.', field: 'price' });
    run("UPDATE offers SET status = 'countered', price = ?, message = ?, updated_at = ? WHERE id = ?",
      price, str(req.body.message, 1500) || offer.message, now, offer.id);
    notify(offer.buyer_id, 'offer', 'Counter-offer received',
      `${user.name} proposed ${offer.currency} ${price.toLocaleString()}. Review it in your offers.`, '/offers');
    return res.json({ ok: true, offer: mapOffer(get(`${OFFER_SELECT} WHERE o.id = ?`, offer.id)) });
  }
  if (action === 'withdraw' && isBuyer) {
    run("UPDATE offers SET status = 'withdrawn', updated_at = ? WHERE id = ?", now, offer.id);
    notify(offer.seller_id, 'offer', 'Offer withdrawn', `${user.name} withdrew an offer on ${offer.listing_title}.`, '/offers');
    return res.json({ ok: true });
  }
  return res.status(400).json({ error: 'That action is not available for this offer.' });
});

const TX_SELECT = `
  SELECT t.*, l.title AS listing_title, l.public_id AS listing_public_id, l.images AS listing_images,
         l.category_id, c.slug AS category_slug, c.name AS category_name,
         bu.name AS buyer_name, bu.public_id AS buyer_public_id,
         se.name AS seller_name, se.public_id AS seller_public_id,
         b.name AS seller_business, b.id AS seller_business_id
  FROM transactions t JOIN listings l ON l.id = t.listing_id JOIN categories c ON c.id = l.category_id
  JOIN users bu ON bu.id = t.buyer_id JOIN users se ON se.id = t.seller_id
  LEFT JOIN businesses b ON b.id = l.business_id`;

function mapTransaction(row, events = []) {
  if (!row) return null;
  return {
    id: row.id,
    publicId: row.public_id,
    listing: {
      id: row.listing_id, publicId: row.listing_public_id, title: row.listing_title,
      image: json(row.listing_images, [])[0] || null,
      category: { slug: row.category_slug, name: row.category_name },
    },
    quantity: row.quantity,
    unit: row.unit,
    agreedPrice: row.agreed_price,
    currency: row.currency,
    status: row.status,
    note: row.note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    buyer: { name: row.buyer_name, publicId: row.buyer_public_id },
    seller: { name: row.seller_name, publicId: row.seller_public_id, business: row.seller_business },
    events,
    nextStatuses: TX_FLOW[row.status] || [],
  };
}

router.post('/transactions', requireAuth, (req, res) => {
  const user = currentUser(req);
  const listing = get(
    `SELECT l.*, c.name AS category_name FROM listings l JOIN categories c ON c.id = l.category_id WHERE l.public_id = ?`,
    str(req.body.listingId, 60)
  );
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });
  if (listing.seller_id === user.id) return res.status(400).json({ error: 'You cannot buy your own listing.' });
  const quantity = num(req.body.quantity, listing.quantity);
  if (!quantity || quantity <= 0) return res.status(400).json({ error: 'Enter a quantity.', field: 'quantity' });
  const price = listing.price_type === 'quote' ? num(req.body.price) : listing.price;
  if (price == null) return res.status(400).json({ error: 'This listing requests quotes. Submit an offer instead.', field: 'price' });
  const now = nowIso();
  const id = Number(run(
    `INSERT INTO transactions (public_id, listing_id, buyer_id, seller_id, quantity, unit, agreed_price, currency, status, note, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'agreement', ?, ?, ?)`,
    uid('trx_'), listing.id, user.id, listing.seller_id, quantity, listing.unit, price, listing.currency,
    str(req.body.note, 800), now, now
  ).lastInsertRowid);
  run('INSERT INTO transaction_events (transaction_id, status, note, actor_id, created_at) VALUES (?, ?, ?, ?, ?)',
    id, 'agreement', 'Purchase requested at the listed price', user.id, now);
  notify(listing.seller_id, 'transaction', 'New purchase request',
    `${user.name} requested ${quantity} ${listing.unit} of ${listing.title}.`, `/transactions/${get('SELECT public_id FROM transactions WHERE id = ?', id).public_id}`);
  res.status(201).json({ transaction: mapTransaction(get(`${TX_SELECT} WHERE t.id = ?`, id)) });
});

router.get('/transactions', requireAuth, (req, res) => {
  const user = currentUser(req);
  const rows = all(
    `${TX_SELECT} WHERE t.buyer_id = ? OR t.seller_id = ? ORDER BY t.updated_at DESC`,
    user.id, user.id
  );
  res.json({ transactions: rows.map((r) => mapTransaction(r)) });
});

// The other party in a transaction, plus the business they trade as (if any),
// so a review lands on the profile buyers actually look at.
function counterpartyOf(row, meId) {
  const otherId = row.buyer_id === meId ? row.seller_id : row.buyer_id;
  const other = get('SELECT id, name, public_id FROM users WHERE id = ?', otherId);
  if (!other) return null;
  const business = get(
    `SELECT b.id, b.name, b.slug FROM businesses b
     JOIN business_members m ON m.business_id = b.id
     WHERE m.user_id = ? ORDER BY b.verified DESC, b.id LIMIT 1`, otherId
  ) || get('SELECT id, name, slug FROM businesses WHERE owner_id = ? LIMIT 1', otherId);
  return {
    userId: other.id,
    name: other.name,
    publicId: other.public_id,
    businessId: business ? business.id : null,
    businessName: business ? business.name : null,
    businessSlug: business ? business.slug : null,
  };
}

router.post('/transactions/:publicId/review', requireAuth, (req, res) => {
  const user = currentUser(req);
  const row = get(`${TX_SELECT} WHERE t.public_id = ?`, req.params.publicId);
  if (!row) return res.status(404).json({ error: 'Transaction not found.' });
  if (row.buyer_id !== user.id && row.seller_id !== user.id) {
    return res.status(403).json({ error: 'Only the two parties can review this transaction.' });
  }
  if (row.status !== 'completed') {
    return res.status(409).json({ error: 'Reviews open once the transaction is completed.' });
  }
  if (get('SELECT id FROM reviews WHERE transaction_id = ? AND author_id = ?', row.id, user.id)) {
    return res.status(409).json({ error: 'You have already reviewed this transaction.' });
  }
  const rating = int(req.body.rating, 0);
  if (rating < 1 || rating > 5) return res.status(400).json({ error: 'Choose a rating from 1 to 5.', field: 'rating' });
  const other = counterpartyOf(row, user.id);
  if (!other) return res.status(409).json({ error: 'The other party no longer has an account.' });
  const targetType = other.businessId ? 'business' : 'user';
  const targetId = other.businessId || other.userId;
  const body = str(req.body.body, 1500);
  const id = Number(run(
    'INSERT INTO reviews (author_id, target_type, target_id, transaction_id, rating, body, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    user.id, targetType, targetId, row.id, rating, body, nowIso()
  ).lastInsertRowid);
  notify(row.buyer_id === user.id ? row.seller_id : row.buyer_id, 'review', 'You received a review',
    `${user.name} rated the transaction ${rating}/5.`, '/dashboard');
  audit(user.id, 'review.create', 'review', id, { transaction: row.id, rating }, req.ip);
  res.status(201).json({ review: { id, rating, body, createdAt: nowIso() } });
});

router.get('/transactions/:publicId', requireAuth, (req, res) => {
  const user = currentUser(req);
  const row = get(`${TX_SELECT} WHERE t.public_id = ?`, req.params.publicId);
  if (!row) return res.status(404).json({ error: 'Transaction not found.' });
  if (row.buyer_id !== user.id && row.seller_id !== user.id && user.role !== 'admin') {
    return res.status(403).json({ error: 'You do not have access to this transaction.' });
  }
  const events = all('SELECT * FROM transaction_events WHERE transaction_id = ? ORDER BY created_at', row.id);
  const requests = all('SELECT * FROM collection_requests WHERE transaction_id = ?', row.id);
  const impact = all('SELECT * FROM impact_records WHERE transaction_id = ?', row.id);
  const review = get('SELECT * FROM reviews WHERE transaction_id = ? AND author_id = ?', row.id, user.id);
  const payment = paymentFor(row.id);
  res.json({
    transaction: mapTransaction(row, events),
    collectionRequests: requests,
    impact,
    counterparty: counterpartyOf(row, user.id),
    review: review ? { rating: review.rating, body: review.body, createdAt: review.created_at } : null,
    canReview: row.status === 'completed' && !review,
    payment: payment ? mapPayment(payment, paymentEvents(payment.id)) : null,
    paymentConfig: paymentConfig(),
    viewerRole: row.buyer_id === user.id ? 'buyer' : row.seller_id === user.id ? 'seller' : 'admin',
  });
});

router.patch('/transactions/:publicId/status', requireAuth, (req, res) => {
  const user = currentUser(req);
  const row = get(`${TX_SELECT} WHERE t.public_id = ?`, req.params.publicId);
  if (!row) return res.status(404).json({ error: 'Transaction not found.' });
  const isParty = row.buyer_id === user.id || row.seller_id === user.id;
  if (!isParty && user.role !== 'admin') return res.status(403).json({ error: 'You do not have access to this transaction.' });
  const next = str(req.body.status, 30);
  if (!(TX_FLOW[row.status] || []).includes(next)) {
    return res.status(400).json({ error: `A transaction in "${row.status}" cannot move to "${next}".` });
  }
  const now = nowIso();
  tx(() => {
    run('UPDATE transactions SET status = ?, updated_at = ? WHERE id = ?', next, now, row.id);
    run('INSERT INTO transaction_events (transaction_id, status, note, actor_id, created_at) VALUES (?, ?, ?, ?, ?)',
      row.id, next, str(req.body.note, 500), user.id, now);

    if (next === 'completed') {
      const impact = computeImpact(row.category_slug, row.category_name, row.quantity, row.unit);
      const sellerBusiness = get('SELECT business_id AS id FROM listings WHERE id = ?', row.listing_id);
      run(
        `INSERT INTO impact_records (user_id, business_id, transaction_id, material_category, quantity, unit, co2e_kg, landfill_kg, method, verified, period, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
        row.seller_id, sellerBusiness?.id || null, row.id, row.category_slug, row.quantity, row.unit,
        impact.co2eKg, impact.landfillKg, impact.method, now.slice(0, 7), now
      );
      const listing = get('SELECT quantity, unit FROM listings WHERE id = ?', row.listing_id);
      if (listing && row.unit === listing.unit && row.quantity >= listing.quantity) {
        run("UPDATE listings SET status = 'sold', updated_at = ? WHERE id = ?", now, row.listing_id);
      }
    }
    notify(row.buyer_id === user.id ? row.seller_id : row.buyer_id, 'transaction',
      `Transaction ${next.replace(/_/g, ' ')}`,
      `${row.listing_title}: status updated to ${next.replace(/_/g, ' ')}.`,
      `/transactions/${row.public_id}`);
    audit(user.id, `transaction.${next}`, 'transaction', row.id, null, req.ip);
  });
  const events = all('SELECT * FROM transaction_events WHERE transaction_id = ? ORDER BY created_at', row.id);
  res.json({ transaction: mapTransaction(get(`${TX_SELECT} WHERE t.id = ?`, row.id), events) });
});

router.get('/conversations', requireAuth, (req, res) => {
  const user = currentUser(req);
  const rows = all(
    `SELECT c.*, l.title AS listing_title, l.images AS listing_images, l.public_id AS listing_public_id,
       (SELECT body FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
       (SELECT created_at FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_at,
       (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id AND m.created_at > COALESCE(mem.last_read_at, '') AND m.sender_id != ?) AS unread,
       (SELECT u.name FROM conversation_members m2 JOIN users u ON u.id = m2.user_id WHERE m2.conversation_id = c.id AND m2.user_id != ? LIMIT 1) AS other_name,
       (SELECT u.public_id FROM conversation_members m2 JOIN users u ON u.id = m2.user_id WHERE m2.conversation_id = c.id AND m2.user_id != ? LIMIT 1) AS other_public_id
     FROM conversations c
     JOIN conversation_members mem ON mem.conversation_id = c.id AND mem.user_id = ?
     LEFT JOIN listings l ON l.id = c.listing_id
     ORDER BY COALESCE(last_at, c.updated_at) DESC`,
    user.id, user.id, user.id, user.id
  );
  res.json({
    conversations: rows.map((c) => ({
      id: c.id, publicId: c.public_id, subject: c.subject, unread: c.unread,
      lastMessage: c.last_message, lastAt: c.last_at || c.updated_at,
      other: { name: c.other_name, publicId: c.other_public_id },
      listing: c.listing_id ? { title: c.listing_title, publicId: c.listing_public_id, image: json(c.listing_images, [])[0] } : null,
    })),
  });
});

router.post('/conversations', requireAuth, (req, res) => {
  const user = currentUser(req);
  let otherId = null;
  const listing = req.body.listingId ? get('SELECT * FROM listings WHERE public_id = ?', str(req.body.listingId, 60)) : null;
  if (listing) otherId = listing.seller_id;
  else if (req.body.userId) otherId = int(req.body.userId);
  if (!otherId) return res.status(400).json({ error: 'Choose who you want to message.' });
  if (otherId === user.id) return res.status(400).json({ error: 'You cannot message yourself.' });
  if (!get('SELECT id FROM users WHERE id = ?', otherId)) return res.status(404).json({ error: 'That account no longer exists.' });
  const convo = ensureConversation(
    user.id, otherId, listing?.id || null,
    listing?.title || str(req.body.subject, 120) || 'Conversation',
    str(req.body.body, 3000) || null
  );
  res.status(201).json({ conversation: { publicId: convo.public_id } });
});

router.get('/conversations/:publicId', requireAuth, (req, res) => {
  const user = currentUser(req);
  const convo = get('SELECT * FROM conversations WHERE public_id = ?', req.params.publicId);
  if (!convo) return res.status(404).json({ error: 'Conversation not found.' });
  const member = get('SELECT * FROM conversation_members WHERE conversation_id = ? AND user_id = ?', convo.id, user.id);
  if (!member) return res.status(403).json({ error: 'You are not part of this conversation.' });
  const messages = all(
    `SELECT m.*, u.name AS sender_name, u.public_id AS sender_public_id, u.avatar_color AS sender_color
     FROM messages m JOIN users u ON u.id = m.sender_id WHERE m.conversation_id = ? ORDER BY m.created_at`, convo.id
  );
  run('UPDATE conversation_members SET last_read_at = ? WHERE conversation_id = ? AND user_id = ?', nowIso(), convo.id, user.id);
  const other = get(
    `SELECT u.id, u.name, u.public_id, u.avatar_color, u.account_type FROM conversation_members m
     JOIN users u ON u.id = m.user_id WHERE m.conversation_id = ? AND m.user_id != ? LIMIT 1`, convo.id, user.id
  );
  const listing = convo.listing_id ? get('SELECT public_id, title, price, currency, images FROM listings WHERE id = ?', convo.listing_id) : null;
  res.json({
    conversation: {
      publicId: convo.public_id,
      subject: convo.subject,
      other: other ? { id: other.id, name: other.name, publicId: other.public_id, avatarColor: other.avatar_color } : null,
      listing: listing ? { publicId: listing.public_id, title: listing.title, price: listing.price, currency: listing.currency, image: json(listing.images, [])[0] } : null,
      messages: messages.map((m) => ({
        id: m.id, body: m.body, createdAt: m.created_at, senderId: m.sender_id,
        sender: { name: m.sender_name, publicId: m.sender_public_id, avatarColor: m.sender_color },
      })),
    },
  });
});

router.post('/conversations/:publicId/messages', requireAuth, (req, res) => {
  const user = currentUser(req);
  const body = str(req.body.body, 4000);
  if (!body) return res.status(400).json({ error: 'Write a message first.' });
  const convo = get('SELECT * FROM conversations WHERE public_id = ?', req.params.publicId);
  if (!convo) return res.status(404).json({ error: 'Conversation not found.' });
  if (!get('SELECT 1 AS x FROM conversation_members WHERE conversation_id = ? AND user_id = ?', convo.id, user.id)) {
    return res.status(403).json({ error: 'You are not part of this conversation.' });
  }
  const now = nowIso();
  const id = Number(run('INSERT INTO messages (conversation_id, sender_id, body, created_at) VALUES (?, ?, ?, ?)',
    convo.id, user.id, body, now).lastInsertRowid);
  run('UPDATE conversations SET updated_at = ? WHERE id = ?', now, convo.id);
  run('UPDATE conversation_members SET last_read_at = ? WHERE conversation_id = ? AND user_id = ?', now, convo.id, user.id);
  const other = get('SELECT user_id FROM conversation_members WHERE conversation_id = ? AND user_id != ?', convo.id, user.id);
  if (other) {
    notify(other.user_id, 'message', `New message from ${user.name}`, body.slice(0, 140), `/messages/${convo.public_id}`);
  }
  res.status(201).json({ message: { id, body, createdAt: now, sender: { name: user.name } } });
});

router.get('/notifications', requireAuth, (req, res) => {
  const user = currentUser(req);
  const rows = all('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50', user.id);
  res.json({
    notifications: rows.map((n) => ({
      id: n.id, type: n.type, title: n.title, body: n.body, link: n.link, read: !!n.read, createdAt: n.created_at,
    })),
    unread: get('SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND read = 0', user.id).n,
  });
});

router.post('/notifications/read', requireAuth, (req, res) => {
  const user = currentUser(req);
  if (req.body.id) run('UPDATE notifications SET read = 1 WHERE id = ? AND user_id = ?', int(req.body.id), user.id);
  else run('UPDATE notifications SET read = 1 WHERE user_id = ?', user.id);
  res.json({ ok: true });
});

router.post('/reviews', requireAuth, (req, res) => {
  const user = currentUser(req);
  const rating = Math.min(5, Math.max(1, int(req.body.rating, 5)));
  const targetType = ['business', 'designer', 'seller', 'logistics'].includes(req.body.targetType) ? req.body.targetType : 'seller';
  const targetId = int(req.body.targetId);
  if (!targetId) return res.status(400).json({ error: 'Choose what you are reviewing.' });
  const id = Number(run(
    'INSERT INTO reviews (author_id, target_type, target_id, rating, body, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    user.id, targetType, targetId, rating, str(req.body.body, 1500), nowIso()
  ).lastInsertRowid);
  res.status(201).json({ review: { id, rating, body: str(req.body.body, 1500) } });
});

router.get('/reviews', (req, res) => {
  const targetType = str(req.query.targetType, 20);
  const targetId = int(req.query.targetId);
  const rows = all(
    `SELECT r.*, u.name AS author_name FROM reviews r JOIN users u ON u.id = r.author_id
     WHERE r.target_type = ? AND r.target_id = ? ORDER BY r.created_at DESC`,
    targetType, targetId
  );
  const avg = rows.length ? rows.reduce((s, r) => s + r.rating, 0) / rows.length : null;
  res.json({ reviews: rows.map((r) => ({ id: r.id, rating: r.rating, body: r.body, author: r.author_name, createdAt: r.created_at })), average: avg, count: rows.length });
});

router.post('/reports', requireAuth, (req, res) => {
  const user = currentUser(req);
  const targetType = ['listing', 'reel', 'comment', 'business', 'user'].includes(req.body.targetType) ? req.body.targetType : 'listing';
  const reason = str(req.body.reason, 80);
  if (!reason) return res.status(400).json({ error: 'Choose a reason for the report.' });
  const id = Number(run(
    'INSERT INTO reports (reporter_id, target_type, target_id, reason, details, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    user.id, targetType, int(req.body.targetId), reason, str(req.body.details, 1000), 'open', nowIso()
  ).lastInsertRowid);
  audit(user.id, 'report.create', targetType, req.body.targetId, { reason }, req.ip);
  res.status(201).json({ report: { id }, message: 'Thank you. Our moderation team will review this.' });
});

export default router;
