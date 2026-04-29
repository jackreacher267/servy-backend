const express = require('express');
const { query } = require('../db');
const requireAuth = require('../middleware/auth');
const router = express.Router();
router.get('/availability/:providerId', async (req, res) => {
  try {
    const { date } = req.query;
    if (!date) return res.status(400).json({ error: 'date query param required' });
    const result = await query("SELECT time_slot FROM bookings WHERE provider_id=$1 AND date=$2 AND status!='declined'", [req.params.providerId, date]);
    const taken = result.rows.map(r => r.time_slot);
    const allSlots = ['9:00 AM','10:00 AM','11:00 AM','1:00 PM','2:00 PM','3:00 PM','4:00 PM'];
    res.json({ date, slots: allSlots.map(s => ({ time: s, available: !taken.includes(s) })) });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
router.get('/', requireAuth, async (req, res) => {
  try {
    const { status } = req.query;
    const userRes = await query('SELECT role FROM users WHERE id = $1', [req.userId]);
    const role = userRes.rows[0]?.role;
    let sql, params;
    if (role === 'provider') {
      const pRes = await query('SELECT id FROM providers WHERE user_id = $1', [req.userId]);
      if (!pRes.rows[0]) return res.json([]);
      sql = `SELECT b.*,u.name as customer_name,u.email as customer_email,p.name as provider_name,p.role_title,p.emoji,p.color,p.initials FROM bookings b JOIN users u ON b.customer_id=u.id JOIN providers p ON b.provider_id=p.id WHERE b.provider_id=$1`;
      params = [pRes.rows[0].id];
    } else {
      sql = `SELECT b.*,p.name as provider_name,p.role_title,p.emoji,p.color,p.initials,p.category,u.name as customer_name FROM bookings b JOIN providers p ON b.provider_id=p.id JOIN users u ON b.customer_id=u.id WHERE b.customer_id=$1`;
      params = [req.userId];
    }
    if (status) { sql += ' AND b.status=$2'; params.push(status); }
    sql += ' ORDER BY b.created_at DESC';
    const result = await query(sql, params);
    res.json(result.rows);
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
router.post('/', requireAuth, async (req, res) => {
  try {
    const { provider_id, date, time_slot, notes='' } = req.body;
    if (!provider_id||!date||!time_slot) return res.status(400).json({ error: 'provider_id, date, and time_slot are required' });
    const pRes = await query('SELECT * FROM providers WHERE id=$1', [provider_id]);
    const provider = pRes.rows[0];
    if (!provider) return res.status(404).json({ error: 'Provider not found' });
    const conflict = await query("SELECT id FROM bookings WHERE provider_id=$1 AND date=$2 AND time_slot=$3 AND status!='declined'", [provider_id, date, time_slot]);
    if (conflict.rows.length) return res.status(409).json({ error: 'That time slot is already booked' });
    const fee = +(provider.price * 0.08).toFixed(2);
    const total = +(provider.price + fee).toFixed(2);
    const result = await query('INSERT INTO bookings (customer_id,provider_id,date,time_slot,price,service_fee,total,notes) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',
      [req.userId, provider_id, date, time_slot, provider.price, fee, total, notes]);
    const bRes = await query(`SELECT b.*,p.name as provider_name,p.role_title,p.emoji,p.color,p.initials FROM bookings b JOIN providers p ON b.provider_id=p.id WHERE b.id=$1`, [result.rows[0].id]);
    res.status(201).json(bRes.rows[0]);
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const result = await query(`SELECT b.*,p.name as provider_name,p.role_title,p.emoji,p.color,p.initials,u.name as customer_name,u.email as customer_email FROM bookings b JOIN providers p ON b.provider_id=p.id JOIN users u ON b.customer_id=u.id WHERE b.id=$1`, [req.params.id]);
    const booking = result.rows[0];
    if (!booking) return res.status(404).json({ error: 'Booking not found' });
    const pRes = await query('SELECT user_id FROM providers WHERE id=$1', [booking.provider_id]);
    if (booking.customer_id !== req.userId && pRes.rows[0]?.user_id !== req.userId) return res.status(403).json({ error: 'Forbidden' });
    res.json(booking);
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
router.patch('/:id/status', requireAuth, async (req, res) => {
  try {
    const { status } = req.body;
    const allowed = ['accepted','declined','completed','cancelled'];
    if (!allowed.includes(status)) return res.status(400).json({ error: `status must be one of: ${allowed.join(', ')}` });
    const bRes = await query('SELECT * FROM bookings WHERE id=$1', [req.params.id]);
    const booking = bRes.rows[0];
    if (!booking) return res.status(404).json({ error: 'Booking not found' });
    const pRes = await query('SELECT user_id FROM providers WHERE id=$1', [booking.provider_id]);
    if (status==='cancelled' && booking.customer_id!==req.userId) return res.status(403).json({ error: 'Only the customer can cancel' });
    if (['accepted','declined','completed'].includes(status) && pRes.rows[0]?.user_id!==req.userId) return res.status(403).json({ error: 'Only the provider can update this status' });
    await query('UPDATE bookings SET status=$1 WHERE id=$2', [status, req.params.id]);
    res.json({ ...booking, status });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
module.exports = router;
