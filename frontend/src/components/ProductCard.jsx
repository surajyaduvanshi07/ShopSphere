import { Link } from 'react-router-dom';

export default function ProductCard({ p }) {
  const off = p.mrp && p.mrp > p.price ? Math.round(((p.mrp - p.price) / p.mrp) * 100) : 0;
  return (
    <Link to={`/product/${p.id}`} className="card">
      <img src={p.images?.[0]} alt={p.name} loading="lazy" />
      <h3>{p.name}</h3>
      <p className="price">
        ₹{p.price} {off > 0 && <><s>₹{p.mrp}</s> <span className="off">{off}% off</span></>}
      </p>
      {p.stock === 0 && <p className="muted">Out of stock</p>}
    </Link>
  );
}
