const express = require('express');
const db = require('../db');
const requireAuth = require('../middleware/auth');

const router = express.Router();

/* GET /api/reviews/provider/:providerId */
router.get('/provider/:providerId', (req, res) => {
  const { limit = 20, offset = 0 } = req.query;
  const reviews = db.prepare(`
    SELECT r.*, u.name as customer_name FROM reviews r JOIN users u ON r.customer_id = u.id
    WHERE r.provider_id = ? ORDER BY r.created_at DESC LIMIT ? OFFSET ?
  `).all(req.params.providerId, Number(limit), Number(offset));

  const stats = db.prepare('SELECT AVG(stars) as avg_rating, COUNT(*) as total FROM reviews WHERE provider_id = ?').get(req.params.providerId);
  res.json({ reviews, avg_rating: stats.avg_rating ? +stats.avg_rating.toFixed(2) : 0, total: stats.total });
});

/* POST /api/reviews */
router.post('/', requireAuth, (req, res) => {
  const { provider_id, booking_id, stars, text = '' } = req.body;
  if (!provider_id || !stars) return res.status(400).json({ error: 'provider_id and stars are required' });
  if (stars < 1 || stars > 5) return res.status(400).json({ error: 'stars must be between 1 and 5' });

  if (booking_id) {
    const booking = db.prepare("SELECT * FROM bookings WHERE id = ? AND customer_id = ? AND status = 'completed'").get(booking_id, req.userId);
    if (!booking) return res.status(400).json({ error: 'Booking not found or not completed' });
    if (db.prepare('SELECT id FROM reviews WHERE booking_id = ?').get(booking_id)) return res.status(409).json({ error: 'Already reviewed this booking' });
  }

  const result = db.prepare('INSERT INTO reviews (booking_id, customer_id, provider_id, stars, text) VALUES (?, ?, ?, ?, ?)')
    .run(booking_id || null, req.userId, provider_id, stars, text);

  const { avg, cnt } = db.prepare('SELECT AVG(stars) as avg, COUNT(*) as cnt FROM reviews WHERE provider_id = ?').get(provider_id);
  db.prepare('UPDATE providers SET rating = ?, review_count = ? WHERE id = ?').run(+(avg).toFixed(1), cnt, provider_id);

  res.status(201).json(db.prepare('SELECT r.*, u.name as customer_name FROM reviews r JOIN users u ON r.customer_id = u.id WHERE r.id = ?').get(result.lastInsertRowid));
});

/* DELETE /api/reviews/:id */
router.delete('/:id', requireAuth, (req, res) => {
  const review = db.prepare('SELECT * FROM reviews WHERE id = ? AND customer_id = ?').get(req.params.id, req.userId);
  if (!review) return res.status(404).json({ error: 'Review not found' });
  db.prepare('DELETE FROM reviews WHERE id = ?').run(req.params.id);
  const { avg, cnt } = db.prepare('SELECT AVG(stars) as avg, COUNT(*) as cnt FROM reviews WHERE provider_id = ?').get(review.provider_id);
  db.prepare('UPDATE providers SET rating = ?, review_count = ? WHERE id = ?').run(avg ? +(avg).toFixed(1) : 0, cnt, review.provider_id);
  res.json({ message: 'Review deleted' });
});

module.exports = router;
