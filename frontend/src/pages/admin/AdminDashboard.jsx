import { useCallback, useEffect, useState } from 'react';
import api, { errMsg } from '../../api';

const TABS = ['Overview', 'Products', 'Categories', 'Orders', 'Customers'];
const STATUSES = ['placed', 'confirmed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled'];

function Overview() {
  const [s, setS] = useState(null);
  useEffect(() => { api.get('/admin/stats').then((r) => setS(r.data)); }, []);
  if (!s) return <p>Loading...</p>;
  const max = Math.max(1, ...s.daily.map((d) => d.revenue));
  return (
    <>
      <div className="stats">
        <div><span>Revenue</span><strong>₹{s.revenue}</strong></div>
        <div><span>Orders</span><strong>{s.orders}</strong></div>
        <div><span>Customers</span><strong>{s.customers}</strong></div>
        <div><span>Products</span><strong>{s.products}</strong></div>
      </div>
      <h3>Revenue, last 30 days</h3>
      {s.daily.length === 0 ? <p className="muted">No sales yet</p> : (
        <div className="bars">
          {s.daily.map((d) => (
            <div key={d.date} className="bar" title={`${d.date}: ₹${d.revenue} (${d.orders} orders)`}
              style={{ height: `${(d.revenue / max) * 100}%` }} />
          ))}
        </div>
      )}
      <h3>Low stock</h3>
      {s.lowStock.length === 0 ? <p className="muted">All good</p> : s.lowStock.map((p) => <p key={p.id}>{p.name}: {p.stock} left</p>)}
    </>
  );
}

function Products() {
  const empty = { name: '', price: '', mrp: '', stock: '', category: '', brand: '', image: '', description: '' };
  const [list, setList] = useState([]);
  const [cats, setCats] = useState([]);
  const [form, setForm] = useState(empty);
  const [editId, setEditId] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api.get('/admin/products').then((r) => setList(r.data));
    api.get('/categories').then((r) => setCats(r.data));
  }, []);
  useEffect(load, [load]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    const body = {
      name: form.name, description: form.description, brand: form.brand, category: form.category,
      price: Number(form.price), mrp: Number(form.mrp) || undefined, stock: Number(form.stock),
      images: form.image ? [form.image] : [],
    };
    try {
      if (editId) await api.put(`/admin/products/${editId}`, body);
      else await api.post('/admin/products', body);
      setForm(empty); setEditId(null); load();
    } catch (err) { setError(errMsg(err)); }
  };

  const edit = (p) => {
    setEditId(p.id);
    setForm({ name: p.name, price: p.price, mrp: p.mrp || '', stock: p.stock, category: p.category?.id || '', brand: p.brand || '', image: p.images?.[0] || '', description: p.description || '' });
  };

  return (
    <>
      <form className="admin-form" onSubmit={submit}>
        <input placeholder="Name" value={form.name} onChange={set('name')} required />
        <select value={form.category} onChange={set('category')} required>
          <option value="">Category</option>
          {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <input type="number" placeholder="Price" value={form.price} onChange={set('price')} required />
        <input type="number" placeholder="MRP" value={form.mrp} onChange={set('mrp')} />
        <input type="number" placeholder="Stock" value={form.stock} onChange={set('stock')} required />
        <input placeholder="Brand" value={form.brand} onChange={set('brand')} />
        <input placeholder="Image URL" value={form.image} onChange={set('image')} />
        <input placeholder="Description" value={form.description} onChange={set('description')} />
        <button className="primary">{editId ? 'Update' : 'Add product'}</button>
        {editId && <button type="button" onClick={() => { setEditId(null); setForm(empty); }}>Cancel</button>}
      </form>
      {error && <p className="error">{error}</p>}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Name</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id}>
                <td>{p.name}</td><td>{p.category?.name}</td><td>₹{p.price}</td><td>{p.stock}</td>
                <td>{p.isActive ? 'Active' : 'Inactive'}</td>
                <td>
                  <button className="link" onClick={() => edit(p)}>Edit</button>
                  {p.isActive && <button className="link" onClick={async () => { await api.delete(`/admin/products/${p.id}`); load(); }}>Deactivate</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Categories() {
  const [list, setList] = useState([]);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const load = useCallback(() => api.get('/categories').then((r) => setList(r.data)), []);
  useEffect(() => { load(); }, [load]);

  const add = async (e) => {
    e.preventDefault();
    try { await api.post('/admin/categories', { name }); setName(''); setError(''); load(); }
    catch (err) { setError(errMsg(err)); }
  };
  const del = async (id) => {
    try { await api.delete(`/admin/categories/${id}`); setError(''); load(); }
    catch (err) { setError(errMsg(err)); }
  };

  return (
    <>
      <form className="admin-form" onSubmit={add}>
        <input placeholder="New category" value={name} onChange={(e) => setName(e.target.value)} required />
        <button className="primary">Add</button>
      </form>
      {error && <p className="error">{error}</p>}
      {list.map((c) => <p key={c.id}>{c.name} <button className="link" onClick={() => del(c.id)}>Delete</button></p>)}
    </>
  );
}

function Orders() {
  const [list, setList] = useState([]);
  const [filter, setFilter] = useState('');
  const load = useCallback(() => api.get('/admin/orders', { params: filter ? { status: filter } : {} }).then((r) => setList(r.data)), [filter]);
  useEffect(() => { load(); }, [load]);

  const update = async (id, status) => { await api.put(`/admin/orders/${id}/status`, { status }); load(); };

  return (
    <>
      <select value={filter} onChange={(e) => setFilter(e.target.value)}>
        <option value="">All statuses</option>
        {STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
      </select>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Payment</th><th>Status</th></tr></thead>
          <tbody>
            {list.map((o) => (
              <tr key={o.id}>
                <td>#{o.id.slice(-8).toUpperCase()}</td>
                <td>{o.user?.name || o.user?.email || o.user?.phone}</td>
                <td>₹{o.totalAmount}</td>
                <td>{o.paymentMethod} / {o.paymentStatus}</td>
                <td>
                  <select value={o.status} onChange={(e) => update(o.id, e.target.value)}>
                    {STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Customers() {
  const [list, setList] = useState([]);
  const load = useCallback(() => api.get('/admin/customers').then((r) => setList(r.data)), []);
  useEffect(() => { load(); }, [load]);

  const toggle = async (c) => { await api.put(`/admin/customers/${c.id}/block`, { isBlocked: !c.isBlocked }); load(); };

  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Joined</th><th></th></tr></thead>
        <tbody>
          {list.map((c) => (
            <tr key={c.id}>
              <td>{c.name || '-'}</td><td>{c.email || '-'}</td><td>{c.phone || '-'}</td>
              <td>{new Date(c.createdAt).toLocaleDateString()}</td>
              <td><button className="link" onClick={() => toggle(c)}>{c.isBlocked ? 'Unblock' : 'Block'}</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function AdminDashboard() {
  const [tab, setTab] = useState('Overview');
  const View = { Overview, Products, Categories, Orders, Customers }[tab];
  return (
    <div>
      <h2>Admin dashboard</h2>
      <div className="tabs">
        {TABS.map((t) => <button key={t} className={t === tab ? 'active' : ''} onClick={() => setTab(t)}>{t}</button>)}
      </div>
      <View />
    </div>
  );
}
