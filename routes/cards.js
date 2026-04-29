const express = require('express');
const crypto = require('crypto');
const db = require('../db');
const requireAuth = require('../middleware/auth');

const router = express.Router();

function detectNetwork(num) {
  const n = num.replace(/\s/g, '');
  if (n.startsWith('4')) return 'Visa';
  if (n.startsWith('5') || n.startsWith('2')) return 'Mastercard';
  if (n.startsWith('34') || n.startsWith('37')) return 'Amex';
  if (n.startsWith('6')) return 'Discover';
  return 'Card';
}

/* GET /api/cards */
router.get('/', requireAuth, (req, res) => {
  const cards = db.prepare('SELECT * FROM payment_methods WHERE user_id = ? ORDER BY is_primary DESC, created_at ASC').all(req.userId);
  res.json(cards.map(c => ({ ...c, is_primary: !!c.is_primary })));
});

/* POST /api/cards */
router.post('/', requireAuth, (req, res) => {
  const { cardholder_name, number, exp, cvc, zip = '' } = req.body;
  if (!cardholder_name || !number || !exp || !cvc) return res.status(400).json({ error: 'cardholder_name, number, exp, and cvc are required' });

  const digits = number.replace(/\s/g, '');
  if (digits.length < 13 || digits.length > 19) return res.status(400).json({ error: 'Invalid card number' });

  const id = 'c' + crypto.randomBytes(6).toString('hex');
  const existing = db.prepare('SELECT COUNT(*) as n FROM payment_methods WHERE user_id = ?').get(req.userId).n;
  const is_primary = existing === 0 ? 1 : 0;

  db.prepare('INSERT INTO payment_methods (id, user_id, cardholder_name, last_four, network, exp, zip, is_primary) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id, req.userId, cardholder_name, digits.slice(-4), detectNetwork(digits), exp, zip, is_primary);

  const card = db.prepare('SELECT * FROM payment_methods WHERE id = ?').get(id);
  res.status(201).json({ ...card, is_primary: !!card.is_primary });
});

/* PATCH /api/cards/:id */
router.patch('/:id', requireAuth, (req, res) => {
  const card = db.prepare('SELECT * FROM payment_methods WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
  if (!card) return res.status(404).json({ error: 'Card not found' });

  const { cardholder_name, exp, zip } = req.body;
  db.prepare('UPDATE payment_methods SET cardholder_name = COALESCE(?, cardholder_name), exp = COALESCE(?, exp), zip = COALESCE(?, zip) WHERE id = ?')
    .run(cardholder_name ?? null, exp ?? null, zip ?? null, req.params.id);

  const updated = db.prepare('SELECT * FROM payment_methods WHERE id = ?').get(req.params.id);
  res.json({ ...updated, is_primary: !!updated.is_primary });
});

/* POST /api/cards/:id/set-primary */
router.post('/:id/set-primary', requireAuth, (req, res) => {
  const card = db.prepare('SELECT * FROM payment_methods WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
  if (!card) return res.status(404).json({ error: 'Card not found' });
  db.prepare('UPDATE payment_methods SET is_primary = 0 WHERE user_id = ?').run(req.userId);
  db.prepare('UPDATE payment_methods SET is_primary = 1 WHERE id = ?').run(req.params.id);
  res.json({ message: 'Primary card updated' });
});

/* DELETE /api/cards/:id */
router.delete('/:id', requireAuth, (req, res) => {
  const card = db.prepare('SELECT * FROM payment_methods WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
  if (!card) return res.status(404).json({ error: 'Card not found' });
  db.prepare('DELETE FROM payment_methods WHERE id = ?').run(req.params.id);
  if (card.is_primary) {
    const next = db.prepare('SELECT id FROM payment_methods WHERE user_id = ? LIMIT 1').get(req.userId);
    if (next) db.prepare('UPDATE payment_methods SET is_primary = 1 WHERE id = ?').run(next.id);
  }
  res.json({ message: 'Card removed' });
});

module.exports = router;
