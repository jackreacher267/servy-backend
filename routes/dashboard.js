const express = require('express');
const { query } = require('../db');
const requireAuth = require('../middleware/auth');
const router = express.Router();
router.get('/', requireAuth, async (req, res) => {
  try {
    const pRes = await query('SELECT * FROM providers WHERE user_id=$1', [req.userId]);
    const provider = pRes.rows[0];
    if (!provider) return res.status(404).json({ error: 'No provider profile found' });
    const bRes = await query('SELECT b.*,u.name as customer_name,u.email as customer_email FROM bookings b JOIN users u ON b.customer_id=u.id WHERE b.provider_id=$1 ORDER BY b.created_at DESC', [provider.id]);
    const allBookings = bRes.rows;
    const completed = allBookings.filter(b=>b.status==='completed');
    const totalRevenue = completed.reduce((s,b)=>s+(b.price||0),0);
    const totalFees = completed.reduce((s,b)=>s+(b.service_fee||0),0);
    const now = new Date();
    const monthlyRevenue = Array.from({length:6},(_,i)=>{
      const d = new Date(now.getFullYear(),now.getMonth()-(5-i),1);
      const label = d.toLocaleString('default',{month:'short'});
      const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
      const revenue = completed.filter(b=>b.created_at&&new Date(b.created_at).toISOString().startsWith(key)).reduce((s,b)=>s+(b.price||0),0);
      return { label, revenue };
    });
    const rRes = await query('SELECT r.*,u.name as customer_name FROM reviews r JOIN users u ON r.customer_id=u.id WHERE r.provider_id=$1 ORDER BY r.created_at DESC LIMIT 10', [provider.id]);
    res.json({
      provider,
      stats: { total_revenue:+totalRevenue.toFixed(2), net_revenue:+(totalRevenue-totalFees).toFixed(2), total_fees:+totalFees.toFixed(2), completed_bookings:completed.length, pending_bookings:allBookings.filter(b=>b.status==='pending').length, active_bookings:allBookings.filter(b=>b.status==='accepted').length, avg_rating:provider.rating, total_reviews:provider.review_count },
      monthly_revenue: monthlyRevenue,
      bookings: allBookings,
      recent_reviews: rRes.rows
    });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Server error' }); }
});
module.exports = router;
