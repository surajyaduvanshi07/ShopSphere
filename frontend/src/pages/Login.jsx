import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useAuth } from '../context/AuthContext.jsx';

export default function Login() {
  const [step, setStep] = useState('identify'); // identify -> otp
  const [identifier, setIdentifier] = useState('');
  const [otp, setOtp] = useState('');
  const [name, setName] = useState('');
  const [needName, setNeedName] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const { login } = useAuth();
  const nav = useNavigate();

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const sendOtp = async (e) => {
    e?.preventDefault();
    setError(''); setBusy(true);
    try {
      const { data } = await api.post('/auth/send-otp', { identifier });
      setInfo(data.message);
      setStep('otp');
      setCooldown(30);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const { data } = await api.post('/auth/verify-otp', { identifier, otp, name });
      login(data.token, data.user);
      nav(data.user.role === 'admin' ? '/admin' : '/');
    } catch (err) {
      setError(errMsg(err));
      setNeedName(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-box">
      <h2>Login or Sign up</h2>
      {step === 'identify' ? (
        <form onSubmit={sendOtp}>
          <label>Email or mobile number</label>
          <input
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="you@example.com or 9876543210"
            autoFocus
            required
          />
          <button className="primary" disabled={busy}>{busy ? 'Sending...' : 'Send OTP'}</button>
        </form>
      ) : (
        <form onSubmit={verify}>
          <p className="muted">{info}</p>
          <label>Enter 6 digit OTP</label>
          <input
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            required
          />
          <label>Your name (new users)</label>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Optional" />
          <button className="primary" disabled={busy || otp.length !== 6}>{busy ? 'Verifying...' : 'Verify and continue'}</button>
          <div className="row">
            <button type="button" className="link" disabled={cooldown > 0} onClick={sendOtp}>
              {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}
            </button>
            <button type="button" className="link" onClick={() => { setStep('identify'); setOtp(''); setError(''); }}>
              Change number/email
            </button>
          </div>
        </form>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
