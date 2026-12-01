import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import api from '../api';
import { useAuth } from './AuthContext';

const CartContext = createContext(null);
export const useCart = () => useContext(CartContext);

export function CartProvider({ children }) {
  const { user } = useAuth();
  const [cart, setCart] = useState({ items: [] });

  const refresh = useCallback(async () => {
    if (!user) return setCart({ items: [] });
    const { data } = await api.get('/cart');
    setCart(data);
  }, [user]);

  useEffect(() => {
    refresh().catch(() => {});
  }, [refresh]);

  const add = async (productId, qty = 1) => setCart((await api.post('/cart', { productId, qty })).data);
  const setQty = async (productId, qty) => setCart((await api.put(`/cart/${productId}`, { qty })).data);

  const items = cart.items.filter((i) => i.product);
  const count = items.reduce((s, i) => s + i.qty, 0);
  const subtotal = items.reduce((s, i) => s + i.qty * i.product.price, 0);

  return (
    <CartContext.Provider value={{ items, count, subtotal, add, setQty, refresh }}>{children}</CartContext.Provider>
  );
}
