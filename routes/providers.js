const express = require('express');
const db = require('../db');
const requireAuth = require('../middleware/auth');

const router = express.Router();

function parse(p) {
  return { ...p, tags: JSON.parse(p.tags || '[]'), auto_replies: JSON.parse(p.auto_replies || '[]'), is_active: !!p.is_active };
}

/* GET /api/providers */
router.get('/', (req, res) => {
  const { cat, q, limit = 50, offset = 0 } = req.query;
  let sql = 'SELECT * FROM providers WHERE is_active = 1';
  const params = [];

  if (cat && cat !== 'All') { sql += ' AND category = ?'; params.push(cat); }
  if (q) {
    sql += ' AND (name LIKE ? OR role_title LIKE ? OR category LIKE ? OR location LIKE ?)';
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  sql += ' ORDER BY rating DESC LIMIT ? OFFSET ?';
  params.push(Number(limit), Number(offset));

  res.json(db.prepare(sql).all(...params).map(parse));
});

/* GET /api/providers/categories */
router.get('/categories', (req, res) => {
  res.json(['All','Cleaning','Window Cleaning','Carpentry','Electrical','Plumbing','Concrete','Masonry','Landscaping','Roofing','Flooring','Painting','Drywall','Handyman','Moving','HVAC','Welding','Insulation','Tiling','Fencing','Deck Building','Siding','Gutter Cleaning','Pressure Washing','Snow Removal','Junk Removal','Tree Removal','Demolition','Pool Maintenance','Pest Control','Appliance Repair','Locksmith','Auto Detailing','Auto Repair']);
});

/* GET /api/providers/:id */
router.get('/:id', (req, res) => {
  const p = db.prepare('SELECT * FROM providers WHERE id = ?').get(req.params.id);
  if (!p) return res.status(404).json({ error: 'Provider not found' });
  res.json(parse(p));
});

/* POST /api/providers */
router.post('/', requireAuth, (req, res) => {
  const { name, role_title, location, price, price_unit = 'hr', category, emoji = '🔧', color = '#C8F135', initials = '', description = '', tags = [], auto_replies = [], years_exp = 0 } = req.body;
  if (!name || !role_title || !location || !price || !category) {
    return res.status(400).json({ error: 'name, role_title, location, price, and category are required' });
  }
  const result = db.prepare(`
    INSERT INTO providers (user_id, name, role_title, location, price, price_unit, category, emoji, color, initials, description, tags, auto_replies, years_exp)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(req.userId, name, role_title, location, price, price_unit, category, emoji, color, initials, description, JSON.stringify(tags), JSON.stringify(auto_replies), years_exp);

  db.prepare('UPDATE users SET role = ? WHERE id = ?').run('provider', req.userId);
  res.status(201).json(parse(db.prepare('SELECT * FROM providers WHERE id = ?').get(result.lastInsertRowid)));
});

/* PATCH /api/providers/:id */
router.patch('/:id', requireAuth, (req, res) => {
  const p = db.prepare('SELECT * FROM providers WHERE id = ?').get(req.params.id);
  if (!p) return res.status(404).json({ error: 'Provider not found' });
  if (p.user_id !== req.userId) return res.status(403).json({ error: 'Forbidden' });

  const { name, role_title, location, price, price_unit, category, emoji, color, description, tags, auto_replies, years_exp } = req.body;
  db.prepare(`
    UPDATE providers SET
      name = COALESCE(?, name), role_title = COALESCE(?, role_title), location = COALESCE(?, location),
      price = COALESCE(?, price), price_unit = COALESCE(?, price_unit), category = COALESCE(?, category),
      emoji = COALESCE(?, emoji), color = COALESCE(?, color), description = COALESCE(?, description),
      tags = COALESCE(?, tags), auto_replies = COALESCE(?, auto_replies), years_exp = COALESCE(?, years_exp)
    WHERE id = ?
  `).run(name??null, role_title??null, location??null, price??null, price_unit??null, category??null,
         emoji??null, color??null, description??null,
         tags ? JSON.stringify(tags) : null, auto_replies ? JSON.stringify(auto_replies) : null,
         years_exp??null, req.params.id);

  res.json(parse(db.prepare('SELECT * FROM providers WHERE id = ?').get(req.params.id)));
});

module.exports = router;
