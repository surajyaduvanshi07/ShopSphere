import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api, { errMsg } from '../api';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';

export default function ProductDetail() {
  const { id } = useParams();
  const [p, setP] = useState(null);
  const [msg, setMsg] = useState('');
  const { user } = useAuth();
  const { add } = useCart();
  const nav = useNavigate();

  useEffect(() => {
    api.get(`/products/${id}`).then((r) => setP(r.data)).catch(() => setP(false));
  }, [id]);

  if (p === null) return <p className="center">Loading...</p>;
  if (p === false) return <p className="center">Product not found</p>;

  const addToCart = async () => {
    if (!user) return nav('/login');
    try {
      await add(p.id, 1);
      setMsg('Added to cart');
    } catch (e) {
      setMsg(errMsg(e));
    }
  };

  return (
    <div className="detail">
      <img src={p.images?.[0]} alt={p.name} />
      <div>
        <h1>{p.name}</h1>
        <p className="muted">{p.brand} · {p.category?.name}</p>
        <p className="price big">₹{p.price} {p.mrp > p.price && <s>₹{p.mrp}</s>}</p>
        <p>{p.description}</p>
        <p className="muted">{p.stock > 0 ? `${p.stock} in stock` : 'Out of stock'}</p>
        <button className="primary" disabled={p.stock === 0} onClick={addToCart}>Add to cart</button>
        {msg && <p className="muted">{msg}</p>}
      </div>
    </div>
  );
}
