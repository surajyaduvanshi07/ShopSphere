const router = require('express').Router();
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { query, tx } = require('../db');
const { USER_SQL } = require('../utils/sql');
const { protect } = require('../middleware/auth');
const { generateOtp, hashOtp, isEmail, normalizePhone, sendOtp } = require('../utils/otp');

const otpLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 5,
  message: { message: 'Too many OTP requests. Try again later.' },
});

const signToken = (user) =>
  jwt.sign({ id: user.id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });

// Works out whether the identifier is an email or a phone number
function resolveIdentifier(raw) {
  const value = String(raw || '').trim();
  if (isEmail(value)) return { channel: 'email', identifier: value.toLowerCase() };
  const phone = normalizePhone(value);
  if (phone) return { channel: 'phone', identifier: phone };
  return null;
}

// POST /api/auth/send-otp   { identifier: "user@mail.com" | "9876543210" }
router.post('/send-otp', otpLimiter, async (req, res, next) => {
  try {
    const resolved = resolveIdentifier(req.body.identifier);
    if (!resolved) return res.status(400).json({ message: 'Enter a valid email or 10 digit phone number' });

    const { channel, identifier } = resolved;
    const code = generateOtp();
    const minutes = Number(process.env.OTP_EXPIRY_MINUTES) || 5;

    // Remove this person's old codes and any expired ones, then store the new hashed code
    await query('DELETE FROM otps WHERE identifier = $1 OR expires_at < now()', [identifier]);
    await query(
      `INSERT INTO otps (identifier, channel, code_hash, expires_at)
       VALUES ($1, $2, $3, now() + make_interval(mins => $4))`,
      [identifier, channel, hashOtp(identifier, code), minutes]
    );

    await sendOtp(channel, identifier, code);
    res.json({ message: `OTP sent to your ${channel}`, channel, identifier, expiresInMinutes: minutes });
  } catch (e) {
    next(e);
  }
});

// POST /api/auth/verify-otp   { identifier, otp, name? }
router.post('/verify-otp', async (req, res, next) => {
  try {
    const resolved = resolveIdentifier(req.body.identifier);
    const otp = String(req.body.otp || '').trim();
    if (!resolved || !/^\d{6}$/.test(otp)) return res.status(400).json({ message: 'Invalid request' });

    const { channel, identifier } = resolved;
    const maxAttempts = Number(process.env.OTP_MAX_ATTEMPTS) || 5;

    const result = await tx(async (db) => {
      // Lock the row so two parallel requests cannot both use the same OTP
      const { rows } = await db.query(
        'SELECT * FROM otps WHERE identifier = $1 AND expires_at > now() ORDER BY id DESC LIMIT 1 FOR UPDATE',
        [identifier]
      );
      const record = rows[0];
      if (!record) return { status: 400, message: 'OTP expired. Request a new one.' };

      if (record.attempts >= maxAttempts) {
        await db.query('DELETE FROM otps WHERE id = $1', [record.id]);
        return { status: 429, message: 'Too many wrong attempts. Request a new OTP.' };
      }
      if (record.code_hash !== hashOtp(identifier, otp)) {
        await db.query('UPDATE otps SET attempts = attempts + 1 WHERE id = $1', [record.id]);
        return { status: 400, message: 'Incorrect OTP' };
      }
      await db.query('DELETE FROM otps WHERE id = $1', [record.id]);

      const col = channel === 'email' ? 'email' : 'phone';
      let found = await db.query(`SELECT id, is_blocked FROM users WHERE ${col} = $1`, [identifier]);
      let isNewUser = false;

      if (found.rows.length === 0) {
        isNewUser = true;
        const admins = (process.env.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
        const role = channel === 'email' && admins.includes(identifier) ? 'admin' : 'customer';
        found = await db.query(
          `INSERT INTO users (name, ${col}, role) VALUES ($1, $2, $3) RETURNING id, is_blocked`,
          [String(req.body.name || '').trim().slice(0, 100), identifier, role]
        );
      }
      if (found.rows[0].is_blocked) return { status: 403, message: 'Account is blocked' };
      return { userId: found.rows[0].id, isNewUser };
    });

    if (result.status) return res.status(result.status).json({ message: result.message });

    const { rows } = await query(`${USER_SQL} WHERE u.id = $1`, [result.userId]);
    res.json({ token: signToken(rows[0]), user: rows[0], isNewUser: result.isNewUser });
  } catch (e) {
    next(e);
  }
});

// GET /api/auth/me
router.get('/me', protect, (req, res) => res.json({ user: req.user }));

// PUT /api/auth/profile   { name, addresses }
router.put('/profile', protect, async (req, res, next) => {
  try {
    const { name, addresses } = req.body;
    await tx(async (db) => {
      if (typeof name === 'string') await db.query('UPDATE users SET name = $1 WHERE id = $2', [name.trim().slice(0, 100), req.user.id]);
      if (Array.isArray(addresses)) {
        await db.query('DELETE FROM addresses WHERE user_id = $1', [req.user.id]);
        for (const a of addresses.slice(0, 10)) {
          await db.query(
            `INSERT INTO addresses (user_id, full_name, phone, line1, line2, city, state, pincode)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [req.user.id, a.fullName, a.phone, a.line1, a.line2, a.city, a.state, a.pincode]
          );
        }
      }
    });
    const { rows } = await query(`${USER_SQL} WHERE u.id = $1`, [req.user.id]);
    res.json({ user: rows[0] });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
