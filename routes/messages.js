const express = require('express');
const db = require('../db');
const requireAuth = require('../middleware/auth');

const router = express.Router();

/* GET /api/messages — list conversation threads */
router.get('/', requireAuth, (req, res) => {
  const threads = db.prepare(`
    SELECT p.id as provider_id, p.name as provider_name, p.emoji, p.color, p.initials,
           MAX(m.created_at) as last_at,
           (SELECT content FROM messages WHERE from_user_id = ? AND to_provider_id = p.id ORDER BY created_at DESC LIMIT 1) as last_message,
           (SELECT is_from_provider FROM messages WHERE from_user_id = ? AND to_provider_id = p.id ORDER BY created_at DESC LIMIT 1) as last_is_from_provider
    FROM messages m
    JOIN providers p ON m.to_provider_id = p.id
    WHERE m.from_user_id = ?
    GROUP BY p.id
    ORDER BY last_at DESC
  `).all(req.userId, req.userId, req.userId);
  res.json(threads);
});

/* GET /api/messages/:providerId — get messages in a thread */
router.get('/:providerId', requireAuth, (req, res) => {
  res.json(db.prepare('SELECT * FROM messages WHERE from_user_id = ? AND to_provider_id = ? ORDER BY created_at ASC').all(req.userId, req.params.providerId));
});

/* POST /api/messages/:providerId — send a message */
router.post('/:providerId', requireAuth, (req, res) => {
  const { content } = req.body;
  if (!content?.trim()) return res.status(400).json({ error: 'content is required' });

  const provider = db.prepare('SELECT id FROM providers WHERE id = ?').get(req.params.providerId);
  if (!provider) return res.status(404).json({ error: 'Provider not found' });

  const result = db.prepare('INSERT INTO messages (from_user_id, to_provider_id, content, is_from_provider) VALUES (?, ?, ?, 0)')
    .run(req.userId, req.params.providerId, content.trim());
  res.status(201).json(db.prepare('SELECT * FROM messages WHERE id = ?').get(result.lastInsertRowid));
});

/* POST /api/messages/:providerId/reply — provider replies to customer */
router.post('/:providerId/reply', requireAuth, (req, res) => {
  const { content, to_user_id } = req.body;
  if (!content || !to_user_id) return res.status(400).json({ error: 'content and to_user_id are required' });

  const provider = db.prepare('SELECT * FROM providers WHERE id = ? AND user_id = ?').get(req.params.providerId, req.userId);
  if (!provider) return res.status(403).json({ error: 'Forbidden' });

  const result = db.prepare('INSERT INTO messages (from_user_id, to_provider_id, content, is_from_provider) VALUES (?, ?, ?, 1)')
    .run(to_user_id, req.params.providerId, content.trim());
  res.status(201).json(db.prepare('SELECT * FROM messages WHERE id = ?').get(result.lastInsertRowid));
});

module.exports = router;
