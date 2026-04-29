const express = require('express');
const db = require('../db');
const requireAuth = require('../middleware/auth');

const router = express.Router();

/* GET /api/likes */
router.get('/', requireAuth, (req, res) => {
  const rows = db.prepare(`SELECT p.* FROM likes l JOIN providers p ON l.provider_id = p.id WHERE l.user_id = ? ORDER BY l.created_at DESC`).all(req.userId);
  res.json(rows.map(p => ({ ...p, tags: JSON.parse(p.tags || '[]'), auto_replies: JSON.parse(p.auto_replies || '[]') })));
});

/* GET /api/likes/check/:providerId */
router.get('/check/:providerId', requireAuth, (req, res) => {
  const row = db.prepare('SELECT 1 FROM likes WHERE user_id = ? AND provider_id = ?').get(req.userId, req.params.providerId);
  res.json({ liked: !!row });
});

/* POST /api/likes/:providerId — save */
router.post('/:providerId', requireAuth, (req, res) => {
  const provider = db.prepare('SELECT id FROM providers WHERE id = ?').get(req.params.providerId);
  if (!provider) return res.status(404).json({ error: 'Provider not found' });
  db.prepare('INSERT OR IGNORE INTO likes (user_id, provider_id) VALUES (?, ?)').run(req.userId, req.params.providerId);
  res.json({ liked: true, provider_id: Number(req.params.providerId) });
});

/* DELETE /api/likes/:providerId — unsave */
router.delete('/:providerId', requireAuth, (req, res) => {
  db.prepare('DELETE FROM likes WHERE user_id = ? AND provider_id = ?').run(req.userId, req.params.providerId);
  res.json({ liked: false, provider_id: Number(req.params.providerId) });
});

module.exports = router;
