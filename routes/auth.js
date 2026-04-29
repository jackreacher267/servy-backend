const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { query } = require('../db');
const router = express.Router();
function signToken(user) { return jwt.sign({ userId: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN }); }
function sanitize({ password_hash, ...safe }) { return safe; }
router.post('/register', async (req, res) => {
  try {
    const { email, password, name, role = 'customer', phone = '' } = req.body;
    if (!email || !password || !name) return res.status(400).json({ error: 'email, password, and name are required' });
    if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
    const existing = await query('SELECT id FROM users WHERE email = $1', [email.toLowerCase()]);
    if (existing.rows.length) return res.status(409).json({ error: 'An account with that email already exists' });
    const hash = await bcrypt.hash(password, 10);
    const result = await query('INSERT INTO users (email,password_hash,name,role,phone) VALUES ($1,$2,$3,$4,$5) RETURNING *', [email.toLowerCase(), hash, name, role, phone]);
    const user = result.rows[0];
    res.status(201).json({ token: signToken(user), user: sanitize(user) });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'email and password are required' });
    const result = await query('SELECT * FROM users WHERE email = $1', [email.toLowerCase()]);
    const user = result.rows[0];
    if (!user) return res.status(401).json({ error: 'No account found with that email' });
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) return res.status(401).json({ error: 'Incorrect password' });
    res.json({ token: signToken(user), user: sanitize(user) });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
router.post('/check-email', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'email is required' });
    const result = await query('SELECT id, role FROM users WHERE email = $1', [email.toLowerCase()]);
    const user = result.rows[0];
    res.json({ exists: !!user, role: user?.role || null });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'email is required' });
    const result = await query('SELECT id FROM users WHERE email = $1', [email.toLowerCase()]);
    if (!result.rows.length) return res.json({ message: 'If that email exists, a reset link has been sent' });
    const token = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 3600000).toISOString();
    await query('INSERT INTO password_resets (email,token,expires_at) VALUES ($1,$2,$3)', [email.toLowerCase(), token, expires]);
    res.json({ message: 'If that email exists, a reset link has been sent', debug_token: token });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
router.post('/reset-password', async (req, res) => {
  try {
    const { token, password } = req.body;
    if (!token || !password) return res.status(400).json({ error: 'token and password are required' });
    if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
    const result = await query('SELECT * FROM password_resets WHERE token = $1 AND used = FALSE AND expires_at > NOW()', [token]);
    const reset = result.rows[0];
    if (!reset) return res.status(400).json({ error: 'Reset link is invalid or has expired' });
    const hash = await bcrypt.hash(password, 10);
    await query('UPDATE users SET password_hash = $1 WHERE email = $2', [hash, reset.email]);
    await query('UPDATE password_resets SET used = TRUE WHERE id = $1', [reset.id]);
    res.json({ message: 'Password updated successfully' });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
module.exports = router;
