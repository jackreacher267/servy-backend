const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const requireAuth = require('../middleware/auth');

const router = express.Router();

function sanitize(user) {
  const { password_hash, ...safe } = user;
  return safe;
}

/* GET /api/users/me */
router.get('/me', requireAuth, (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(sanitize(user));
});

/* PATCH /api/users/me */
router.patch('/me', requireAuth, (req, res) => {
  const { name, phone, addr, city, region, country } = req.body;
  db.prepare(`
    UPDATE users SET
      name    = COALESCE(?, name),
      phone   = COALESCE(?, phone),
      addr    = COALESCE(?, addr),
      city    = COALESCE(?, city),
      region  = COALESCE(?, region),
      country = COALESCE(?, country)
    WHERE id = ?
  `).run(name ?? null, phone ?? null, addr ?? null, city ?? null, region ?? null, country ?? null, req.userId);

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId);
  res.json(sanitize(updated));
});

/* PATCH /api/users/me/email */
router.patch('/me/email', requireAuth, async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'email and current password are required' });

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId);
  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) return res.status(401).json({ error: 'Incorrect password' });

  const conflict = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(email.toLowerCase(), req.userId);
  if (conflict) return res.status(409).json({ error: 'That email is already in use' });

  db.prepare('UPDATE users SET email = ? WHERE id = ?').run(email.toLowerCase(), req.userId);
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId);
  res.json(sanitize(updated));
});

/* PATCH /api/users/me/password */
router.patch('/me/password', requireAuth, async (req, res) => {
  const { current_password, new_password } = req.body;
  if (!current_password || !new_password) return res.status(400).json({ error: 'current_password and new_password are required' });
  if (new_password.length < 6) return res.status(400).json({ error: 'New password must be at least 6 characters' });

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId);
  const valid = await bcrypt.compare(current_password, user.password_hash);
  if (!valid) return res.status(401).json({ error: 'Current password is incorrect' });

  const hash = await bcrypt.hash(new_password, 10);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, req.userId);
  res.json({ message: 'Password updated' });
});

module.exports = router;
