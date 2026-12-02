require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { pool } = require('./db');

const app = express();

app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 500 }));

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, database: 'up' });
  } catch {
    res.status(503).json({ ok: false, database: 'down' });
  }
});
app.use('/api/auth', require('./routes/auth'));
app.use('/api/products', require('./routes/products'));
app.use('/api/categories', require('./routes/categories'));
app.use('/api/cart', require('./routes/cart'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/admin', require('./routes/admin'));

app.use((req, res) => res.status(404).json({ message: 'Route not found' }));

// Turns common PostgreSQL errors into clear API responses
app.use((err, req, res, next) => {
  const pg = {
    '23505': [409, 'That value already exists'],
    '23503': [400, 'Related record is missing or still in use'],
    '23514': [400, 'A value is out of the allowed range'],
    '22P02': [400, 'Invalid value in request'],
    '22003': [400, 'Number is out of range'],
  }[err.code];
  if (pg) return res.status(pg[0]).json({ message: pg[1] });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON body' });

  if (!err.status) console.error(err);
  res.status(err.status || 500).json({ message: err.status ? err.message : 'Server error' });
});

// const PORT = process.env.PORT || 5000;
// pool
//   .query('SELECT 1')
//   .then(() => {
//     console.log('PostgreSQL connected');
//     app.listen(PORT, () => console.log(`API running on port ${PORT}`));
//   })
//   .catch((e) => {
//     console.error('Database connection failed:', e.message);
//     console.error('Check DATABASE_URL in backend/.env and run: npm run db:init');
//     process.exit(1);
//   });
const PORT = process.env.PORT || 5000;

if (require.main === module) {
  pool
    .query('SELECT 1')
    .then(() => {
      console.log('PostgreSQL connected');
      app.listen(PORT, () => console.log(`API running on port ${PORT}`));
    })
    .catch((e) => {
      console.error('Database connection failed:', e.message);
      process.exit(1);
    });
}

module.exports = app;
