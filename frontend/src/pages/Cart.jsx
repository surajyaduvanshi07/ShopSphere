import { Link, useNavigate } from 'react-router-dom';
import { useCart } from '../context/CartContext.jsx';

export default function Cart() {
  const { items, subtotal, setQty } = useCart();
  const nav = useNavigate();

  if (items.length === 0) return <p className="center">Your cart is empty. <Link to="/">Shop now</Link></p>;

  return (
    <div>
      <h2>Your cart</h2>
      {items.map(({ product: p, qty }) => (
        <div className="cart-row" key={p.id}>
          <img src={p.images?.[0]} alt={p.name} />
          <div className="grow">
            <Link to={`/product/${p.id}`}>{p.name}</Link>
            <p className="price">₹{p.price}</p>
          </div>
          <div className="qty">
            <button onClick={() => setQty(p.id, qty - 1)}>-</button>
            <span>{qty}</span>
            <button onClick={() => setQty(p.id, qty + 1).catch(() => {})} disabled={qty >= p.stock}>+</button>
          </div>
          <strong>₹{p.price * qty}</strong>
        </div>
      ))}
      <div className="summary">
        <p>Subtotal: <strong>₹{subtotal}</strong></p>
        <button className="primary" onClick={() => nav('/checkout')}>Proceed to checkout</button>
      </div>
    </div>
  );
}
