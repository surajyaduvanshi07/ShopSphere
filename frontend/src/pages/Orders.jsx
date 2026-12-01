import { useEffect, useState } from 'react';
import api, { errMsg } from '../api';

const STEPS = ['placed', 'confirmed', 'shipped', 'out_for_delivery', 'delivered'];
const label = (s) => s.replace(/_/g, ' ');

export default function Orders() {
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState('');

  const load = () => api.get('/orders/mine').then((r) => setOrders(r.data));
  useEffect(() => { load(); }, []);

  const cancel = async (id) => {
    if (!window.confirm('Cancel this order?')) return;
    try {
      await api.put(`/orders/${id}/cancel`);
      load();
    } catch (e) {
      setError(errMsg(e));
    }
  };

  if (!orders) return <p className="center">Loading...</p>;
  if (orders.length === 0) return <p className="center">No orders yet</p>;

  return (
    <div>
      <h2>My orders</h2>
      {error && <p className="error">{error}</p>}
      {orders.map((o) => {
        const idx = STEPS.indexOf(o.status);
        return (
          <div className="order" key={o.id}>
            <div className="row">
              <strong>#{o.id.slice(-8).toUpperCase()}</strong>
              <span>{new Date(o.createdAt).toLocaleDateString()}</span>
              <span className={`tag ${o.status}`}>{label(o.status)}</span>
              <strong>₹{o.totalAmount}</strong>
            </div>
            {o.items.map((i, k) => <p key={k} className="muted">{i.name} × {i.qty}</p>)}
            <p className="muted">{o.paymentMethod} · payment {o.paymentStatus}</p>

            {o.status !== 'cancelled' && (
              <ol className="track">
                {STEPS.map((s, k) => <li key={s} className={k <= idx ? 'done' : ''}>{label(s)}</li>)}
              </ol>
            )}
            {['placed', 'confirmed'].includes(o.status) && (
              <button className="link" onClick={() => cancel(o.id)}>Cancel order</button>
            )}
          </div>
        );
      })}
    </div>
  );
}
