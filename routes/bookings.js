const express = require('express');
const db = require('../db');
const requireAuth = require('../middleware/auth');

const router = express.Router();

/* GET /api/bookings */
router.get('/', requireAuth, (req, res) => {
  const { status } = req.query;
  const user = db.prepare('SELECT role FROM users WHERE id = ?').get(req.userId);
  let sql, params;

  if (user.role === 'provider') {
    const provider = db.prepare('SELECT id FROM providers WHERE user_id = ?').get(req.userId);
    if (!provider) return res.json([]);
    sql = `SELECT b.*, u.name as customer_name, u.email as customer_email, p.name as provider_name, p.role_title, p.emoji, p.color, p.initials
           FROM bookings b JOIN users u ON b.customer_id = u.id JOIN providers p ON b.provider_id = p.id
           WHERE b.provider_id = ?`;
    params = [provider.id];
  } else {
    sql = `SELECT b.*, p.name as provider_name, p.role_title, p.emoji, p.color, p.initials, p.category, u.name as customer_name
           FROM bookings b JOIN providers p ON b.provider_id = p.id JOIN users u ON b.customer_id = u.id
           WHERE b.customer_id = ?`;
    params = [req.userId];
  }

  if (status) { sql += ' AND b.status = ?'; params.push(status); }
  sql += ' ORDER BY b.created_at DESC';
  res.json(db.prepare(sql).all(...params));
});

/* POST /api/bookings */
router.post('/', requireAuth, (req, res) => {
  const { provider_id, date, time_slot, notes = '' } = req.body;
  if (!provider_id || !date || !time_slot) return res.status(400).json({ error: 'provider_id, date, and time_slot are required' });

  const provider = db.prepare('SELECT * FROM providers WHERE id = ?').get(provider_id);
  if (!provider) return res.status(404).json({ error: 'Provider not found' });

  const conflict = db.prepare("SELECT id FROM bookings WHERE provider_id = ? AND date = ? AND time_slot = ? AND status != 'declined'").get(provider_id, date, time_slot);
  if (conflict) return res.status(409).json({ error: 'That time slot is already booked' });

  const fee = +(provider.price * 0.08).toFixed(2);
  const total = +(provider.price + fee).toFixed(2);

  const result = db.prepare('INSERT INTO bookings (customer_id, provider_id, date, time_slot, price, service_fee, total, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(req.userId, provider_id, date, time_slot, provider.price, fee, total, notes);

  res.status(201).json(db.prepare(`
    SELECT b.*, p.name as provider_name, p.role_title, p.emoji, p.color, p.initials
    FROM bookings b JOIN providers p ON b.provider_id = p.id WHERE b.id = ?
  `).get(result.lastInsertRowid));
});

/* GET /api/bookings/availability/:providerId */
router.get('/availability/:providerId', (req, res) => {
  const { date } = req.query;
  if (!date) return res.status(400).json({ error: 'date query param required' });
  const taken = db.prepare("SELECT time_slot FROM bookings WHERE provider_id = ? AND date = ? AND status != 'declined'")
    .all(req.params.providerId, date).map(r => r.time_slot);
  const allSlots = ['9:00 AM','10:00 AM','11:00 AM','1:00 PM','2:00 PM','3:00 PM','4:00 PM'];
  res.json({ date, slots: allSlots.map(s => ({ time: s, available: !taken.includes(s) })) });
});

/* GET /api/bookings/:id */
router.get('/:id', requireAuth, (req, res) => {
  const booking = db.prepare(`
    SELECT b.*, p.name as provider_name, p.role_title, p.emoji, p.color, p.initials, u.name as customer_name, u.email as customer_email
    FROM bookings b JOIN providers p ON b.provider_id = p.id JOIN users u ON b.customer_id = u.id WHERE b.id = ?
  `).get(req.params.id);
  if (!booking) return res.status(404).json({ error: 'Booking not found' });

  const provider = db.prepare('SELECT user_id FROM providers WHERE id = ?').get(booking.provider_id);
  if (booking.customer_id !== req.userId && provider?.user_id !== req.userId) return res.status(403).json({ error: 'Forbidden' });
  res.json(booking);
});

/* PATCH /api/bookings/:id/status */
router.patch('/:id/status', requireAuth, (req, res) => {
  const { status } = req.body;
  const allowed = ['accepted','declined','completed','cancelled'];
  if (!allowed.includes(status)) return res.status(400).json({ error: `status must be one of: ${allowed.join(', ')}` });

  const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(req.params.id);
  if (!booking) return res.status(404).json({ error: 'Booking not found' });

  const provider = db.prepare('SELECT user_id FROM providers WHERE id = ?').get(booking.provider_id);
  if (status === 'cancelled' && booking.customer_id !== req.userId) return res.status(403).json({ error: 'Only the customer can cancel' });
  if (['accepted','declined','completed'].includes(status) && provider?.user_id !== req.userId) return res.status(403).json({ error: 'Only the provider can update this status' });

  db.prepare('UPDATE bookings SET status = ? WHERE id = ?').run(status, req.params.id);
  res.json({ ...booking, status });
});

module.exports = router;
