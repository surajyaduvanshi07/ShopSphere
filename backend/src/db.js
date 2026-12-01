const { Pool, types } = require('pg');

// pg returns NUMERIC (1700) and BIGINT (20) as strings by default. Convert them to numbers.
types.setTypeParser(1700, (v) => parseFloat(v));
types.setTypeParser(20, (v) => parseInt(v, 10));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : undefined,
});

const query = (text, params) => pool.query(text, params);

// Runs fn(client) inside one transaction. Any thrown error rolls everything back.
async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

// Throw this to stop a request with a specific status and message.
const httpError = (status, message) => Object.assign(new Error(message), { status });

// Returns a positive integer or null, so a bad id in a URL becomes a clean 404/400.
const toId = (v) => (/^\d+$/.test(String(v)) && Number(v) > 0 && Number(v) < 2147483647 ? Number(v) : null);

module.exports = { pool, query, tx, httpError, toId };
