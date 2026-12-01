import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';

const FREE_ABOVE = 999;
const FEE = 49;

export default function Checkout() {
  const { user } = useAuth();
  const { items, subtotal, refresh } = useCart();
  const saved = user?.addresses?.[0] || {};
  const [addr, setAddr] = useState({
    fullName: saved.fullName || user?.name || '',
    phone: saved.phone || user?.phone || '',
    line1: saved.line1 || '',
    line2: saved.line2 || '',
    city: saved.city || '',
    state: saved.state || '',
    pincode: saved.pincode || '',
  });
  const [method, setMethod] = useState('COD');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const nav = useNavigate();

  const shipping = subtotal >= FREE_ABOVE ? 0 : FEE;
  const set = (k) => (e) => setAddr((a) => ({ ...a, [k]: e.target.value }));

  const place = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      await api.post('/orders', { shippingAddress: addr, paymentMethod: method });
      await refresh();
      nav('/orders');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  if (items.length === 0) return <p className="center">Your cart is empty.</p>;

  return (
    <form className="checkout" onSubmit={place}>
      <section>
        <h2>Delivery address</h2>
        <input placeholder="Full name" value={addr.fullName} onChange={set('fullName')} required />
        <input placeholder="Phone" value={addr.phone} onChange={set('phone')} required />
        <input placeholder="Address line 1" value={addr.line1} onChange={set('line1')} required />
        <input placeholder="Address line 2" value={addr.line2} onChange={set('line2')} />
        <input placeholder="City" value={addr.city} onChange={set('city')} required />
        <input placeholder="State" value={addr.state} onChange={set('state')} required />
        <input placeholder="Pincode" value={addr.pincode} onChange={set('pincode')} required />

        <h2>Payment</h2>
        <label className="radio"><input type="radio" checked={method === 'COD'} onChange={() => setMethod('COD')} /> Cash on delivery</label>
        <label className="radio"><input type="radio" checked={method === 'ONLINE'} onChange={() => setMethod('ONLINE')} /> Online payment (gateway not connected yet)</label>
      </section>

      <aside className="summary">
        <h2>Order summary</h2>
        {items.map(({ product: p, qty }) => (
          <p key={p.id}>{p.name} × {qty} <span className="right">₹{p.price * qty}</span></p>
        ))}
        <hr />
        <p>Items <span className="right">₹{subtotal}</span></p>
        <p>Shipping <span className="right">{shipping === 0 ? 'Free' : `₹${shipping}`}</span></p>
        <p><strong>Total <span className="right">₹{subtotal + shipping}</span></strong></p>
        {error && <p className="error">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? 'Placing...' : 'Place order'}</button>
      </aside>
    </form>
  );
}
