const express = require('express');
const { query } = require('../db');
const requireAuth = require('../middleware/auth');
const router = express.Router();
router.get('/provider/:providerId', async (req, res) => {
  try {
    const { limit=20, offset=0 } = req.query;
    const reviews = await query('SELECT r.*,u.name as customer_name FROM reviews r JOIN users u ON r.customer_id=u.id WHERE r.provider_id=$1 ORDER BY r.created_at DESC LIMIT $2 OFFSET $3', [req.params.providerId, Number(limit), Number(offset)]);
    const stats = await query('SELECT AVG(stars) as avg_rating, COUNT(*) as total FROM reviews WHERE provider_id=$1', [req.params.providerId]);
    const s = stats.rows[0];
    res.json({ reviews: reviews.rows, avg_rating: s.avg_rating ? +parseFloat(s.avg_rating).toFixed(2) : 0, total: parseInt(s.total) });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
router.post('/', requireAuth, async (req, res) => {
  try {
    const { provider_id, booking_id, stars, text='' } = req.body;
    if (!provider_id||!stars) return res.status(400).json({ error: 'provider_id and stars are required' });
    if (stars<1||stars>5) return res.status(400).json({ error: 'stars must be between 1 and 5' });
    if (booking_id) {
      const bRes = await query("SELECT * FROM bookings WHERE id=$1 AND customer_id=$2 AND status='completed'", [booking_id, req.userId]);
      if (!bRes.rows[0]) return res.status(400).json({ error: 'Booking not found or not completed' });
      const already = await query('SELECT id FROM reviews WHERE booking_id=$1', [booking_id]);
      if (already.rows[0]) return res.status(409).json({ error: 'Already reviewed this booking' });
    }
    const result = await query('INSERT INTO reviews (booking_id,customer_id,provider_id,stars,text) VALUES ($1,$2,$3,$4,$5) RETURNING *', [booking_id||null, req.userId, provider_id, stars, text]);
    const stats = await query('SELECT AVG(stars) as avg, COUNT(*) as cnt FROM reviews WHERE provider_id=$1', [provider_id]);
    const s = stats.rows[0];
    await query('UPDATE providers SET rating=$1,review_count=$2 WHERE id=$3', [+parseFloat(s.avg).toFixed(1), parseInt(s.cnt), provider_id]);
    const review = await query('SELECT r.*,u.name as customer_name FROM reviews r JOIN users u ON r.customer_id=u.id WHERE r.id=$1', [result.rows[0].id]);
    res.status(201).json(review.rows[0]);
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const rRes = await query('SELECT * FROM reviews WHERE id=$1 AND customer_id=$2', [req.params.id, req.userId]);
    const review = rRes.rows[0];
    if (!review) return res.status(404).json({ error: 'Review not found' });
    await query('DELETE FROM reviews WHERE id=$1', [req.params.id]);
    const stats = await query('SELECT AVG(stars) as avg, COUNT(*) as cnt FROM reviews WHERE provider_id=$1', [review.provider_id]);
    const s = stats.rows[0];
    await query('UPDATE providers SET rating=$1,review_count=$2 WHERE id=$3', [s.avg ? +parseFloat(s.avg).toFixed(1) : 0, parseInt(s.cnt), review.provider_id]);
    res.json({ message: 'Review deleted' });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
module.exports = router;
