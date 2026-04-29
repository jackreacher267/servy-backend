const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

const query = (text, params) => pool.query(text, params);

async function init() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      phone TEXT DEFAULT '',
      role TEXT NOT NULL DEFAULT 'customer',
      addr TEXT DEFAULT '',
      city TEXT DEFAULT '',
      region TEXT DEFAULT '',
      country TEXT DEFAULT '',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS providers (
      id SERIAL PRIMARY KEY,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      role_title TEXT NOT NULL,
      location TEXT NOT NULL,
      rating REAL DEFAULT 0,
      review_count INTEGER DEFAULT 0,
      years_exp INTEGER DEFAULT 0,
      price REAL NOT NULL,
      price_unit TEXT DEFAULT 'hr',
      category TEXT NOT NULL,
      emoji TEXT DEFAULT '🔧',
      color TEXT DEFAULT '#C8F135',
      initials TEXT DEFAULT '',
      description TEXT DEFAULT '',
      tags JSONB DEFAULT '[]',
      auto_replies JSONB DEFAULT '[]',
      is_active BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS bookings (
      id SERIAL PRIMARY KEY,
      customer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      provider_id INTEGER NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      time_slot TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      price REAL NOT NULL,
      service_fee REAL NOT NULL,
      total REAL NOT NULL,
      notes TEXT DEFAULT '',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS messages (
      id SERIAL PRIMARY KEY,
      from_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      to_provider_id INTEGER NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      is_from_provider BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS likes (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      provider_id INTEGER NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      PRIMARY KEY (user_id, provider_id)
    );
    CREATE TABLE IF NOT EXISTS payment_methods (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      cardholder_name TEXT NOT NULL,
      last_four TEXT NOT NULL,
      network TEXT NOT NULL,
      exp TEXT NOT NULL,
      zip TEXT DEFAULT '',
      is_primary BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS reviews (
      id SERIAL PRIMARY KEY,
      booking_id INTEGER REFERENCES bookings(id) ON DELETE SET NULL,
      customer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      provider_id INTEGER NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
      stars INTEGER NOT NULL CHECK(stars BETWEEN 1 AND 5),
      text TEXT DEFAULT '',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS password_resets (
      id SERIAL PRIMARY KEY,
      email TEXT NOT NULL,
      token TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      used BOOLEAN DEFAULT FALSE
    );
  `);

  const { rows } = await pool.query('SELECT COUNT(*) as n FROM providers');
  if (parseInt(rows[0].n) === 0) {
    const ins = `INSERT INTO providers (name,role_title,location,rating,review_count,years_exp,price,price_unit,category,emoji,color,initials,description,tags,auto_replies) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`;
    await pool.query(ins, ['Sarah Peterson','Home Cleaner','Squamish, BC',4.9,128,6,45,'hr','Cleaning','🧹','#C8F135','SP','Reliable, eco-friendly deep cleaning for homes & offices. I use non-toxic products and pay close attention to every detail so you come home to a spotless space.',JSON.stringify(['Deep clean','Move-in/out','Eco products','Pet-friendly']),JSON.stringify(["When are you available?","Do you bring your own supplies?","What's your cancellation policy?"])]);
    await pool.query(ins, ['Marcus Kim','Electrician','Vancouver, BC',4.8,94,8,95,'hr','Electrical','⚡','#FFE066','MK','Licensed electrician specialising in residential and commercial work. Panel upgrades, EV charger installs, pot lights, and full rewires done right the first time.',JSON.stringify(['Panel upgrades','EV chargers','Pot lights','Rewiring']),JSON.stringify(['Are you licensed and insured?','Do you give free quotes?','How soon can you start?'])]);
    await pool.query(ins, ['Amelia Lau','Landscaper','Squamish, BC',5.0,212,10,70,'hr','Landscaping','🌿','#B5EAD7','AL','Full-service landscaping for residential properties. Garden design, lawn care, irrigation systems, and seasonal cleanups. Your yard will be the envy of the neighbourhood.',JSON.stringify(['Garden design','Lawn care','Irrigation','Seasonal cleanup']),JSON.stringify(['Do you do one-time cleanups?','Can you design a new garden?','Do you supply materials?'])]);
    await pool.query(ins, ['Tyler Brooks','Carpenter','Pemberton, BC',4.7,67,4,75,'hr','Carpentry','🪵','#FFD6E0','TB','Skilled carpenter for custom decks, fences, framing, and furniture builds. Quality craftsmanship with attention to detail on every project, big or small.',JSON.stringify(['Decks','Fencing','Framing','Custom builds']),JSON.stringify(['Do you build custom decks?','Can you match existing wood?','Do you provide materials?'])]);
    await pool.query(ins, ['Priya Nair','Roofer','Squamish, BC',4.9,155,7,85,'hr','Roofing','🏠','#D4AAFF','PN','Certified roofing contractor handling repairs, replacements, and inspections. Asphalt shingles, metal roofing, and flat roofs. Licensed, insured, and built to last.',JSON.stringify(['Repairs','Replacements','Inspections','Metal roofing']),JSON.stringify(['Do you do free inspections?','How long does a replacement take?','Are you insured?'])]);
    await pool.query(ins, ['Dan Okafor','Plumber','Squamish, BC',4.6,41,5,90,'hr','Plumbing','🔧','#FFDBA4','DO','Licensed plumber for all residential and commercial needs. Leak repairs, fixture installs, hot water tanks, drain cleaning, and full bathroom rough-ins.',JSON.stringify(['Leak repairs','Fixture installs','Hot water tanks','Drain cleaning']),JSON.stringify(['Do you do emergency calls?','Are you licensed?','Do you give free quotes?'])]);
    console.log('Database seeded.');
  }
}

module.exports = { query, init };
