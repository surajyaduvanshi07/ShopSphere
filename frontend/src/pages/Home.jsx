import { useEffect, useState } from 'react';
import api from '../api';
import ProductCard from '../components/ProductCard.jsx';

export default function Home() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [pages, setPages] = useState(1);
  const [f, setF] = useState({ search: '', category: '', minPrice: '', maxPrice: '', sort: 'newest', page: 1 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/categories').then((r) => setCategories(r.data));
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== ''));
    api
      .get('/products', { params })
      .then((r) => { setProducts(r.data.items); setPages(r.data.pages); })
      .finally(() => setLoading(false));
  }, [f]);

  const set = (k, v) => setF((s) => ({ ...s, [k]: v, page: k === 'page' ? v : 1 }));

  return (
    <>
      <div className="filters">
        <input placeholder="Search products" value={f.search} onChange={(e) => set('search', e.target.value)} />
        <select value={f.category} onChange={(e) => set('category', e.target.value)}>
          <option value="">All categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <input type="number" placeholder="Min ₹" value={f.minPrice} onChange={(e) => set('minPrice', e.target.value)} />
        <input type="number" placeholder="Max ₹" value={f.maxPrice} onChange={(e) => set('maxPrice', e.target.value)} />
        <select value={f.sort} onChange={(e) => set('sort', e.target.value)}>
          <option value="newest">Newest</option>
          <option value="price_asc">Price: low to high</option>
          <option value="price_desc">Price: high to low</option>
          <option value="rating">Top rated</option>
        </select>
      </div>

      {loading ? <p className="center">Loading...</p> : products.length === 0 ? (
        <p className="center">No products found</p>
      ) : (
        <div className="grid">{products.map((p) => <ProductCard key={p.id} p={p} />)}</div>
      )}

      {pages > 1 && (
        <div className="pager">
          <button disabled={f.page <= 1} onClick={() => set('page', f.page - 1)}>Prev</button>
          <span>Page {f.page} of {pages}</span>
          <button disabled={f.page >= pages} onClick={() => set('page', f.page + 1)}>Next</button>
        </div>
      )}
    </>
  );
}
