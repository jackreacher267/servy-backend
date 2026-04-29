const express = require('express');
const { query } = require('../db');
const requireAuth = require('../middleware/auth');
const router = express.Router();
router.get('/', requireAuth, async (req, res) => {
  try {
    const result = await query(`SELECT p.id as provider_id,p.name as provider_name,p.emoji,p.color,p.initials,MAX(m.created_at) as last_at,(SELECT content FROM messages WHERE from_user_id=$1 AND to_provider_id=p.id ORDER BY created_at DESC LIMIT 1) as last_message,(SELECT is_from_provider FROM messages WHERE from_user_id=$1 AND to_provider_id=p.id ORDER BY created_at DESC LIMIT 1) as last_is_from_provider FROM messages m JOIN providers p ON m.to_provider_id=p.id WHERE m.from_user_id=$1 GROUP BY p.id,p.name,p.emoji,p.color,p.initials ORDER BY last_at DESC`, [req.userId]);
    res.json(result.rows);
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
router.get('/:providerId', requireAuth, async (req, res) => {
  try {
    const result = await query('SELECT * FROM messages WHERE from_user_id=$1 AND to_provider_id=$2 ORDER BY created_at ASC', [req.userId, req.params.providerId]);
    res.json(result.rows);
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
router.post('/:providerId', requireAuth, async (req, res) => {
  try {
    const { content } = req.body;
    if (!content?.trim()) return res.status(400).json({ error: 'content is required' });
    const pRes = await query('SELECT id FROM providers WHERE id=$1', [req.params.providerId]);
    if (!pRes.rows[0]) return res.status(404).json({ error: 'Provider not found' });
    const result = await query('INSERT INTO messages (from_user_id,to_provider_id,content,is_from_provider) VALUES ($1,$2,$3,FALSE) RETURNING *', [req.userId, req.params.providerId, content.trim()]);
    res.status(201).json(result.rows[0]);
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
router.post('/:providerId/reply', requireAuth, async (req, res) => {
  try {
    const { content, to_user_id } = req.body;
    if (!content||!to_user_id) return res.status(400).json({ error: 'content and to_user_id are required' });
    const pRes = await query('SELECT * FROM providers WHERE id=$1 AND user_id=$2', [req.params.providerId, req.userId]);
    if (!pRes.rows[0]) return res.status(403).json({ error: 'Forbidden' });
    const result = await query('INSERT INTO messages (from_user_id,to_provider_id,content,is_from_provider) VALUES ($1,$2,$3,TRUE) RETURNING *', [to_user_id, req.params.providerId, content.trim()]);
    res.status(201).json(result.rows[0]);
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
module.exports = router;
