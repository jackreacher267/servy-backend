require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { init } = require('./db');

const app = express();
app.use(cors());
app.use(express.json());

app.use('/api/auth',      require('./routes/auth'));
app.use('/api/users',     require('./routes/users'));
app.use('/api/providers', require('./routes/providers'));
app.use('/api/bookings',  require('./routes/bookings'));
app.use('/api/messages',  require('./routes/messages'));
app.use('/api/likes',     require('./routes/likes'));
app.use('/api/cards',     require('./routes/cards'));
app.use('/api/reviews',   require('./routes/reviews'));
app.use('/api/dashboard', require('./routes/dashboard'));

app.get('/api/health', (_, res) => res.json({ status: 'ok', ts: new Date().toISOString() }));
app.use((req, res) => res.status(404).json({ error: `Route not found: ${req.method} ${req.path}` }));
app.use((err, req, res, next) => { console.error(err); res.status(500).json({ error: 'Internal server error' }); });

const PORT = process.env.PORT || 3001;
init().then(() => {
  app.listen(PORT, () => console.log(`Servy API running on port ${PORT}`));
}).catch(err => { console.error('DB init failed:', err); process.exit(1); });
