const express = require('express');
const crypto = require('crypto');
const { query } = require('../db');
const requireAuth = require('../middleware/auth');
const router = express.Router();
function detectNetwork(num) {
  const n = num.replace(/\s/g,'');
  if(n.startsWith('4'))return'Visa';
  if(n.startsWith('5')||n.startsWith('2'))return'Mastercard';
  if(n.startsWith('34')||n.startsWith('37'))return'Amex';
  if(n.startsWith('6'))return'Discover';
  return'Card';
}
router.get('/', requireAuth, async (req, res) => {
  try {
    const result = await query('SELECT * FROM payment_methods WHERE user_id=$1 ORDER BY is_primary DESC, created_at ASC', [req.userId]);
    res.json(result.rows);
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
router.post('/', requireAuth, async (req, res) => {
  try {
    const { cardholder_name, number, exp, cvc, zip='' } = req.body;
    if (!cardholder_name||!number||!exp||!cvc) return res.status(400).json({ error: 'cardholder_name, number, exp, and cvc are required' });
    const digits = number.replace(/\s/g,'');
    if (digits.length<13||digits.length>19) return res.status(400).json({ error: 'Invalid card number' });
    const id = 'c'+crypto.randomBytes(6).toString('hex');
    const countRes = await query('SELECT COUNT(*) as n FROM payment_methods WHERE user_id=$1', [req.userId]);
    const is_primary = parseInt(countRes.rows[0].n) === 0;
    const result = await query('INSERT INTO payment_methods (id,user_id,cardholder_name,last_four,network,exp,zip,is_primary) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',
      [id, req.userId, cardholder_name, digits.slice(-4), detectNetwork(digits), exp, zip, is_primary]);
    res.status(201).json(result.rows[0]);
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
router.patch('/:id', requireAuth, async (req, res) => {
  try {
    const cRes = await query('SELECT * FROM payment_methods WHERE id=$1 AND user_id=$2', [req.params.id, req.userId]);
    if (!cRes.rows[0]) return res.status(404).json({ error: 'Card not found' });
    const { cardholder_name, exp, zip } = req.body;
    await query('UPDATE payment_methods SET cardholder_name=COALESCE($1,cardholder_name),exp=COALESCE($2,exp),zip=COALESCE($3,zip) WHERE id=$4',
      [cardholder_name??null, exp??null, zip??null, req.params.id]);
    const result = await query('SELECT * FROM payment_methods WHERE id=$1', [req.params.id]);
    res.json(result.rows[0]);
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
router.post('/:id/set-primary', requireAuth, async (req, res) => {
  try {
    const cRes = await query('SELECT * FROM payment_methods WHERE id=$1 AND user_id=$2', [req.params.id, req.userId]);
    if (!cRes.rows[0]) return res.status(404).json({ error: 'Card not found' });
    await query('UPDATE payment_methods SET is_primary=FALSE WHERE user_id=$1', [req.userId]);
    await query('UPDATE payment_methods SET is_primary=TRUE WHERE id=$1', [req.params.id]);
    res.json({ message: 'Primary card updated' });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const cRes = await query('SELECT * FROM payment_methods WHERE id=$1 AND user_id=$2', [req.params.id, req.userId]);
    const card = cRes.rows[0];
    if (!card) return res.status(404).json({ error: 'Card not found' });
    await query('DELETE FROM payment_methods WHERE id=$1', [req.params.id]);
    if (card.is_primary) {
      const next = await query('SELECT id FROM payment_methods WHERE user_id=$1 LIMIT 1', [req.userId]);
      if (next.rows[0]) await query('UPDATE payment_methods SET is_primary=TRUE WHERE id=$1', [next.rows[0].id]);
    }
    res.json({ message: 'Card removed' });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
module.exports = router;
