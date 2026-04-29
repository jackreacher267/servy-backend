const express = require('express');
const { query } = require('../db');
const requireAuth = require('../middleware/auth');
const router = express.Router();
router.get('/categories', (req, res) => {
  res.json(['All','Cleaning','Window Cleaning','Carpentry','Electrical','Plumbing','Concrete','Masonry','Landscaping','Roofing','Flooring','Painting','Drywall','Handyman','Moving','HVAC','Welding','Insulation','Tiling','Fencing','Deck Building','Siding','Gutter Cleaning','Pressure Washing','Snow Removal','Junk Removal','Tree Removal','Demolition','Pool Maintenance','Pest Control','Appliance Repair','Locksmith','Auto Detailing','Auto Repair']);
});
router.get('/', async (req, res) => {
  try {
    const { cat, q, limit = 50, offset = 0 } = req.query;
    let sql = 'SELECT * FROM providers WHERE is_active = TRUE';
    const params = [];
    let i = 1;
    if (cat && cat !== 'All') { sql += ` AND category = $${i++}`; params.push(cat); }
    if (q) { sql += ` AND (name ILIKE $${i} OR role_title ILIKE $${i} OR category ILIKE $${i} OR location ILIKE $${i})`; params.push(`%${q}%`); i++; }
    sql += ` ORDER BY rating DESC LIMIT $${i++} OFFSET $${i++}`;
    params.push(Number(limit), Number(offset));
    const result = await query(sql, params);
    res.json(result.rows);
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
router.get('/:id', async (req, res) => {
  try {
    const result = await query('SELECT * FROM providers WHERE id = $1', [req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ error: 'Provider not found' });
    res.json(result.rows[0]);
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
router.post('/', requireAuth, async (req, res) => {
  try {
    const { name, role_title, location, price, price_unit='hr', category, emoji='🔧', color='#C8F135', initials='', description='', tags=[], auto_replies=[], years_exp=0 } = req.body;
    if (!name||!role_title||!location||!price||!category) return res.status(400).json({ error: 'name, role_title, location, price, and category are required' });
    const result = await query(`INSERT INTO providers (user_id,name,role_title,location,price,price_unit,category,emoji,color,initials,description,tags,auto_replies,years_exp) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
      [req.userId,name,role_title,location,price,price_unit,category,emoji,color,initials,description,JSON.stringify(tags),JSON.stringify(auto_replies),years_exp]);
    await query('UPDATE users SET role = $1 WHERE id = $2', ['provider', req.userId]);
    res.status(201).json(result.rows[0]);
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
router.patch('/:id', requireAuth, async (req, res) => {
  try {
    const pRes = await query('SELECT * FROM providers WHERE id = $1', [req.params.id]);
    const p = pRes.rows[0];
    if (!p) return res.status(404).json({ error: 'Provider not found' });
    if (p.user_id !== req.userId) return res.status(403).json({ error: 'Forbidden' });
    const { name, role_title, location, price, price_unit, category, emoji, color, description, tags, auto_replies, years_exp } = req.body;
    await query(`UPDATE providers SET name=COALESCE($1,name),role_title=COALESCE($2,role_title),location=COALESCE($3,location),price=COALESCE($4,price),price_unit=COALESCE($5,price_unit),category=COALESCE($6,category),emoji=COALESCE($7,emoji),color=COALESCE($8,color),description=COALESCE($9,description),tags=COALESCE($10,tags),auto_replies=COALESCE($11,auto_replies),years_exp=COALESCE($12,years_exp) WHERE id=$13`,
      [name??null,role_title??null,location??null,price??null,price_unit??null,category??null,emoji??null,color??null,description??null,tags?JSON.stringify(tags):null,auto_replies?JSON.stringify(auto_replies):null,years_exp??null,req.params.id]);
    const result = await query('SELECT * FROM providers WHERE id = $1', [req.params.id]);
    res.json(result.rows[0]);
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
module.exports = router;
