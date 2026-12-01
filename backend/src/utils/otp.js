const crypto = require('crypto');
const nodemailer = require('nodemailer');

exports.generateOtp = () => String(crypto.randomInt(100000, 1000000));

exports.hashOtp = (identifier, code) =>
  crypto
    .createHmac('sha256', process.env.JWT_SECRET)
    .update(`${identifier}:${code}`)
    .digest('hex');

exports.isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

// Accepts 10 digit Indian numbers or +country format. Returns normalized value or null.
exports.normalizePhone = (v) => {
  const cleaned = String(v).replace(/[\s-]/g, '');
  if (/^\d{10}$/.test(cleaned)) return `+91${cleaned}`;
  if (/^\+\d{11,14}$/.test(cleaned)) return cleaned;
  return null;
};

async function sendEmail(to, code) {
  if (!process.env.SMTP_HOST) {
    console.log(`[DEV OTP] email ${to} -> ${code}`);
    return;
  }
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  await transporter.sendMail({
    from: process.env.MAIL_FROM,
    to,
    subject: 'Your ShopSphere login code',
    text: `Your ShopSphere OTP is ${code}. It is valid for ${process.env.OTP_EXPIRY_MINUTES || 5} minutes. Do not share it with anyone.`,
  });
}

async function sendSms(to, code) {
  if (!process.env.TWILIO_ACCOUNT_SID) {
    console.log(`[DEV OTP] phone ${to} -> ${code}`);
    return;
  }
  const twilio = require('twilio')(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
  await twilio.messages.create({
    from: process.env.TWILIO_PHONE,
    to,
    body: `Your ShopSphere OTP is ${code}. Valid for ${process.env.OTP_EXPIRY_MINUTES || 5} minutes.`,
  });
}

exports.sendOtp = (channel, identifier, code) =>
  channel === 'email' ? sendEmail(identifier, code) : sendSms(identifier, code);
