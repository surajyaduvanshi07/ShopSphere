const router = require('express').Router();
const { query, tx, toId, httpError } = require('../db');
const { PRODUCT_SQL, ORDER_SQL } = require('../utils/sql');
const { protect, adminOnly } = require('../middleware/auth');

router.use(protect, adminOnly);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ORDER_STATUSES = ['placed', 'confirmed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled'];

// ---------- Dashboard analytics ----------
router.get('/stats', async (req, res, next) => {
  try {
    const [customers, products, orders, revenue, daily, lowStock, byStatus] = await Promise.all([
      query(`SELECT count(*) AS n FROM users WHERE role = 'customer'`),
      query('SELECT count(*) AS n FROM products WHERE is_active'),
      query('SELECT count(*) AS n FROM orders'),
      query(`SELECT COALESCE(SUM(total_amount), 0) AS total FROM orders WHERE status <> 'cancelled'`),
      query(
        `SELECT to_char(created_at, 'YYYY-MM-DD') AS date, SUM(total_amount) AS revenue, count(*) AS orders
         FROM orders
         WHERE created_at >= now() - interval '30 days' AND status <> 'cancelled'
         GROUP BY 1 ORDER BY 1`
      ),
      query('SELECT id, name, stock FROM products WHERE is_active AND stock <= 5 ORDER BY stock, id LIMIT 20'),
      query('SELECT status, count(*) AS count FROM orders GROUP BY status'),
    ]);

    res.json({
      customers: customers.rows[0].n,
      products: products.rows[0].n,
      orders: orders.rows[0].n,
      revenue: revenue.rows[0].total,
      daily: daily.rows,
      lowStock: lowStock.rows,
      byStatus: byStatus.rows,
    });
  } catch (e) {
    next(e);
  }
});

// ---------- Categories ----------
router.post('/categories', async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    if (!name) throw httpError(400, 'Category name is required');
    const { rows } = await query('INSERT INTO categories (name, image) VALUES ($1, $2) RETURNING id, name, image', [name, req.body.image || null]);
    res.status(201).json(rows[0]);
  } catch (e) {
    next(e);
  }
});
router.put('/categories/:id', async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    const name = String(req.body.name || '').trim();
    if (!id || !name) throw httpError(400, 'Valid id and name are required');
    const { rows } = await query('UPDATE categories SET name = $1, image = COALESCE($2, image) WHERE id = $3 RETURNING id, name, image', [name, req.body.image || null, id]);
    if (!rows[0]) throw httpError(404, 'Category not found');
    res.json(rows[0]);
  } catch (e) {
    next(e);
  }
});
router.delete('/categories/:id', async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    if (!id) throw httpError(404, 'Category not found');
    const used = await query('SELECT 1 FROM products WHERE category_id = $1 LIMIT 1', [id]);
    if (used.rows.length) throw httpError(400, 'Category has products. Move or delete them first.');
    await query('DELETE FROM categories WHERE id = $1', [id]);
    res.json({ message: 'Deleted' });
  } catch (e) {
    next(e);
  }
});

// ---------- Products ----------
// Maps request field -> column. Only these can be written, so nothing else can be injected.
const PRODUCT_FIELDS = {
  name: 'name', description: 'description', brand: 'brand', price: 'price', mrp: 'mrp',
  stock: 'stock', category: 'category_id', images: 'images', isActive: 'is_active',
};

router.get('/products', async (req, res, next) => {
  try {
    const { rows } = await query(`${PRODUCT_SQL} ORDER BY p.created_at DESC, p.id DESC`);
    res.json(rows);
  } catch (e) {
    next(e);
  }
});
router.post('/products', async (req, res, next) => {
  try {
    const b = req.body;
    const category = toId(b.category);
    if (!String(b.name || '').trim() || !category || !(Number(b.price) >= 0)) {
      throw httpError(400, 'Name, category and a valid price are required');
    }
    const { rows } = await query(
      `INSERT INTO products (name, description, price, mrp, category_id, brand, images, stock)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [b.name.trim(), b.description || '', Number(b.price), b.mrp ? Number(b.mrp) : null, category, b.brand || null,
        Array.isArray(b.images) ? b.images : [], Number.isInteger(Number(b.stock)) ? Number(b.stock) : 0]
    );
    const out = await query(`${PRODUCT_SQL} WHERE p.id = $1`, [rows[0].id]);
    res.status(201).json(out.rows[0]);
  } catch (e) {
    next(e);
  }
});
router.put('/products/:id', async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    if (!id) throw httpError(404, 'Product not found');

    const sets = [];
    const params = [];
    for (const [field, column] of Object.entries(PRODUCT_FIELDS)) {
      if (req.body[field] === undefined) continue;
      let value = req.body[field];
      if (field === 'category') value = toId(value);
      if (['price', 'mrp'].includes(field)) value = value === '' || value === null ? null : Number(value);
      if (field === 'stock') value = Number(value);
      params.push(value);
      sets.push(`${column} = $${params.length}`);
    }
    if (sets.length === 0) throw httpError(400, 'Nothing to update');

    params.push(id);
    const r = await query(`UPDATE products SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING id`, params);
    if (!r.rows[0]) throw httpError(404, 'Product not found');
    const out = await query(`${PRODUCT_SQL} WHERE p.id = $1`, [id]);
    res.json(out.rows[0]);
  } catch (e) {
    next(e);
  }
});
router.delete('/products/:id', async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    if (!id) throw httpError(404, 'Product not found');
    // Soft delete so old orders keep working
    await query('UPDATE products SET is_active = FALSE WHERE id = $1', [id]);
    res.json({ message: 'Product deactivated' });
  } catch (e) {
    next(e);
  }
});
router.put('/products/:id/stock', async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    const stock = Number(req.body.stock);
    if (!id || !Number.isInteger(stock) || stock < 0) throw httpError(400, 'Invalid stock');
    const { rows } = await query('UPDATE products SET stock = $1 WHERE id = $2 RETURNING id', [stock, id]);
    if (!rows[0]) throw httpError(404, 'Product not found');
    const out = await query(`${PRODUCT_SQL} WHERE p.id = $1`, [id]);
    res.json(out.rows[0]);
  } catch (e) {
    next(e);
  }
});

// ---------- Customers ----------
const CUSTOMER_COLS = `id, name, email, phone, is_blocked AS "isBlocked", created_at AS "createdAt"`;

router.get('/customers', async (req, res, next) => {
  try {
    const { rows } = await query(`SELECT ${CUSTOMER_COLS} FROM users WHERE role = 'customer' ORDER BY created_at DESC`);
    res.json(rows);
  } catch (e) {
    next(e);
  }
});
router.put('/customers/:id/block', async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    if (!id) throw httpError(404, 'Customer not found');
    const { rows } = await query(
      `UPDATE users SET is_blocked = $1 WHERE id = $2 AND role = 'customer' RETURNING ${CUSTOMER_COLS}`,
      [!!req.body.isBlocked, id]
    );
    if (!rows[0]) throw httpError(404, 'Customer not found');
    res.json(rows[0]);
  } catch (e) {
    next(e);
  }
});

// ---------- Orders ----------
router.get('/orders', async (req, res, next) => {
  try {
    const params = [];
    let where = '';
    if (req.query.status) {
      params.push(req.query.status);
      where = 'WHERE o.status = $1';
    }
    const { rows } = await query(`${ORDER_SQL} ${where} ORDER BY o.created_at DESC`, params);
    res.json(rows);
  } catch (e) {
    next(e);
  }
});
router.put('/orders/:id/status', async (req, res, next) => {
  try {
    const { status, note, paymentStatus } = req.body;
    if (!UUID.test(req.params.id)) throw httpError(404, 'Order not found');
    if (status && !ORDER_STATUSES.includes(status)) throw httpError(400, 'Invalid status');
    if (paymentStatus && !['pending', 'paid', 'failed', 'refunded'].includes(paymentStatus)) throw httpError(400, 'Invalid payment status');

    await tx(async (db) => {
      const { rows } = await db.query('SELECT status, payment_method FROM orders WHERE id = $1 FOR UPDATE', [req.params.id]);
      const order = rows[0];
      if (!order) throw httpError(404, 'Order not found');
      if (status && order.status === 'cancelled' && status !== 'cancelled') {
        throw httpError(400, 'A cancelled order cannot be reopened');
      }

      if (status && status !== order.status) {
        if (status === 'cancelled') {
          await db.query(
            `UPDATE products p SET stock = p.stock + i.qty
             FROM order_items i WHERE i.order_id = $1 AND i.product_id = p.id`,
            [req.params.id]
          );
        }
        await db.query('UPDATE orders SET status = $1 WHERE id = $2', [status, req.params.id]);
        await db.query('INSERT INTO order_tracking (order_id, status, note) VALUES ($1, $2, $3)', [req.params.id, status, note || '']);
        if (status === 'delivered' && order.payment_method === 'COD') {
          await db.query(`UPDATE orders SET payment_status = 'paid' WHERE id = $1`, [req.params.id]);
        }
      }
      if (paymentStatus) await db.query('UPDATE orders SET payment_status = $1 WHERE id = $2', [paymentStatus, req.params.id]);
    });

    const { rows } = await query(`${ORDER_SQL} WHERE o.id = $1`, [req.params.id]);
    res.json(rows[0]);
  } catch (e) {
    next(e);
  }
});

module.exports = router;
