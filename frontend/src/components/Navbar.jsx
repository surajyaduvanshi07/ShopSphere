import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { count } = useCart();
  const nav = useNavigate();

  return (
    <header className="navbar">
      <Link to="/" className="brand">ShopSphere</Link>
      <nav>
        {user?.role === 'admin' && <Link to="/admin">Admin</Link>}
        {user && <Link to="/orders">Orders</Link>}
        <Link to="/cart">Cart{count > 0 && <span className="badge">{count}</span>}</Link>
        {user ? (
          <>
            <Link to="/profile">{user.name || 'Account'}</Link>
            <button className="link" onClick={() => { logout(); nav('/'); }}>Logout</button>
          </>
        ) : (
          <Link to="/login">Login</Link>
        )}
      </nav>
    </header>
  );
}
