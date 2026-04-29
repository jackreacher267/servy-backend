const express = require('express');
const bcrypt = require('bcryptjs');
const { query } = require('../db');
const requireAuth = require('../middleware/auth');
const router = express.Router();
function sanitize({ password_hash, ...safe }) { return safe; }
router.get('/me', requireAuth, async (req, res) => {
  try {
    const result = await query('SELECT * FROM users WHERE id = $1', [req.userId]);
    if (!result.rows[0]) return res.status(404).json({ error: 'User not found' });
    res.json(sanitize(result.rows[0]));
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
router.patch('/me', requireAuth, async (req, res) => {
  try {
    const { name, phone, addr, city, region, country } = req.body;
    await query(`UPDATE users SET name=COALESCE($1,name),phone=COALESCE($2,phone),addr=COALESCE($3,addr),city=COALESCE($4,city),region=COALESCE($5,region),country=COALESCE($6,country) WHERE id=$7`,
      [name??null, phone??null, addr??null, city??null, region??null, country??null, req.userId]);
    const result = await query('SELECT * FROM users WHERE id = $1', [req.userId]);
    res.json(sanitize(result.rows[0]));
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
router.patch('/me/email', requireAuth, async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'email and current password are required' });
    const userRes = await query('SELECT * FROM users WHERE id = $1', [req.userId]);
    const user = userRes.rows[0];
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) return res.status(401).json({ error: 'Incorrect password' });
    const conflict = await query('SELECT id FROM users WHERE email = $1 AND id != $2', [email.toLowerCase(), req.userId]);
    if (conflict.rows.length) return res.status(409).json({ error: 'That email is already in use' });
    await query('UPDATE users SET email = $1 WHERE id = $2', [email.toLowerCase(), req.userId]);
    const result = await query('SELECT * FROM users WHERE id = $1', [req.userId]);
    res.json(sanitize(result.rows[0]));
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
router.patch('/me/password', requireAuth, async (req, res) => {
  try {
    const { current_password, new_password } = req.body;
    if (!current_password || !new_password) return res.status(400).json({ error: 'current_password and new_password are required' });
    if (new_password.length < 6) return res.status(400).json({ error: 'New password must be at least 6 characters' });
    const userRes = await query('SELECT * FROM users WHERE id = $1', [req.userId]);
    const valid = await bcrypt.compare(current_password, userRes.rows[0].password_hash);
    if (!valid) return res.status(401).json({ error: 'Current password is incorrect' });
    const hash = await bcrypt.hash(new_password, 10);
    await query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, req.userId]);
    res.json({ message: 'Password updated' });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
module.exports = router;
