const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'servy.db'));

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    phone TEXT DEFAULT '',
    role TEXT NOT NULL DEFAULT 'customer',
    addr TEXT DEFAULT '',
    city TEXT DEFAULT '',
    region TEXT DEFAULT '',
    country TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS providers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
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
    tags TEXT DEFAULT '[]',
    auto_replies TEXT DEFAULT '[]',
    is_active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider_id INTEGER NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    time_slot TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    price REAL NOT NULL,
    service_fee REAL NOT NULL,
    total REAL NOT NULL,
    notes TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    from_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    to_provider_id INTEGER NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    is_from_provider INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS likes (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider_id INTEGER NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
    created_at TEXT DEFAULT (datetime('now')),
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
    is_primary INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_id INTEGER REFERENCES bookings(id) ON DELETE SET NULL,
    customer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider_id INTEGER NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
    stars INTEGER NOT NULL CHECK(stars BETWEEN 1 AND 5),
    text TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS password_resets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL,
    token TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used INTEGER DEFAULT 0
  );
`);

/* Seed providers if empty */
const providerCount = db.prepare('SELECT COUNT(*) as n FROM providers').get().n;
if (providerCount === 0) {
  const insert = db.prepare(`
    INSERT INTO providers (name, role_title, location, rating, review_count, years_exp, price, price_unit, category, emoji, color, initials, description, tags, auto_replies)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const seed = db.transaction(() => {
    insert.run('Sarah Peterson', 'Home Cleaner', 'Squamish, BC', 4.9, 128, 6, 45, 'hr', 'Cleaning', '🧹', '#C8F135', 'SP',
      'Reliable, eco-friendly deep cleaning for homes & offices. I use non-toxic products and pay close attention to every detail so you come home to a spotless space.',
      JSON.stringify(['Deep clean','Move-in/out','Eco products','Pet-friendly']),
      JSON.stringify(['When are you available?','Do you bring your own supplies?',"What's your cancellation policy?"]));

    insert.run('Marcus Kim', 'Electrician', 'Vancouver, BC', 4.8, 94, 8, 95, 'hr', 'Electrical', '⚡', '#FFE066', 'MK',
      'Licensed electrician specialising in residential and commercial work. Panel upgrades, EV charger installs, pot lights, and full rewires done right the first time.',
      JSON.stringify(['Panel upgrades','EV chargers','Pot lights','Rewiring']),
      JSON.stringify(['Are you licensed and insured?','Do you give free quotes?','How soon can you start?']));

    insert.run('Amelia Lau', 'Landscaper', 'Squamish, BC', 5.0, 212, 10, 70, 'hr', 'Landscaping', '🌿', '#B5EAD7', 'AL',
      'Full-service landscaping for residential properties. Garden design, lawn care, irrigation systems, and seasonal cleanups. Your yard will be the envy of the neighbourhood.',
      JSON.stringify(['Garden design','Lawn care','Irrigation','Seasonal cleanup']),
      JSON.stringify(['Do you do one-time cleanups?','Can you design a new garden?','Do you supply materials?']));

    insert.run('Tyler Brooks', 'Carpenter', 'Pemberton, BC', 4.7, 67, 4, 75, 'hr', 'Carpentry', '🪵', '#FFD6E0', 'TB',
      'Skilled carpenter for custom decks, fences, framing, and furniture builds. Quality craftsmanship with attention to detail on every project, big or small.',
      JSON.stringify(['Decks','Fencing','Framing','Custom builds']),
      JSON.stringify(['Do you build custom decks?','Can you match existing wood?','Do you provide materials?']));

    insert.run('Priya Nair', 'Roofer', 'Squamish, BC', 4.9, 155, 7, 85, 'hr', 'Roofing', '🏠', '#D4AAFF', 'PN',
      'Certified roofing contractor handling repairs, replacements, and inspections. Asphalt shingles, metal roofing, and flat roofs. Licensed, insured, and built to last.',
      JSON.stringify(['Repairs','Replacements','Inspections','Metal roofing']),
      JSON.stringify(['Do you do free inspections?','How long does a replacement take?','Are you insured?']));

    insert.run('Dan Okafor', 'Plumber', 'Squamish, BC', 4.6, 41, 5, 90, 'hr', 'Plumbing', '🔧', '#FFDBA4', 'DO',
      'Licensed plumber for all residential and commercial needs. Leak repairs, fixture installs, hot water tanks, drain cleaning, and full bathroom rough-ins.',
      JSON.stringify(['Leak repairs','Fixture installs','Hot water tanks','Drain cleaning']),
      JSON.stringify(['Do you do emergency calls?','Are you licensed?','Do you give free quotes?']));
  });

  seed();
}

module.exports = db;
