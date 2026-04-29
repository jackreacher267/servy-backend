const express = require('express');
const { query } = require('../db');
const requireAuth = require('../middleware/auth');
const router = express.Router();
router.get('/check/:providerId', requireAuth, async (req, res) => {
  try {
    const result = await query('SELECT 1 FROM likes WHERE user_id=$1 AND provider_id=$2', [req.userId, req.params.providerId]);
    res.json({ liked: !!result.rows[0] });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
router.get('/', requireAuth, async (req, res) => {
  try {
    const result = await query('SELECT p.* FROM likes l JOIN providers p ON l.provider_id=p.id WHERE l.user_id=$1 ORDER BY l.created_at DESC', [req.userId]);
    res.json(result.rows);
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
router.post('/:providerId', requireAuth, async (req, res) => {
  try {
    const pRes = await query('SELECT id FROM providers WHERE id=$1', [req.params.providerId]);
    if (!pRes.rows[0]) return res.status(404).json({ error: 'Provider not found' });
    await query('INSERT INTO likes (user_id,provider_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.userId, req.params.providerId]);
    res.json({ liked: true, provider_id: Number(req.params.providerId) });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
router.delete('/:providerId', requireAuth, async (req, res) => {
  try {
    await query('DELETE FROM likes WHERE user_id=$1 AND provider_id=$2', [req.userId, req.params.providerId]);
    res.json({ liked: false, provider_id: Number(req.params.providerId) });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
module.exports = router;
