const router = require('express').Router();
const { query, tx, httpError } = require('../db');
const { ORDER_SQL } = require('../utils/sql');
const { protect } = require('../middleware/auth');

router.use(protect);

const FREE_SHIPPING_ABOVE = 999;
const SHIPPING_FEE = 49;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// POST /api/orders  { shippingAddress, paymentMethod }
router.post('/', async (req, res, next) => {
  try {
    const { shippingAddress, paymentMethod = 'COD' } = req.body;
    const required = ['fullName', 'phone', 'line1', 'city', 'state', 'pincode'];
    if (!shippingAddress || required.some((k) => !String(shippingAddress[k] || '').trim())) {
      throw httpError(400, 'Complete shipping address is required');
    }
    if (!['COD', 'ONLINE'].includes(paymentMethod)) throw httpError(400, 'Invalid payment method');

    const address = Object.fromEntries(
      ['fullName', 'phone', 'line1', 'line2', 'city', 'state', 'pincode'].map((k) => [k, String(shippingAddress[k] || '').trim()])
    );

    // Everything below is one transaction: stock, order, items and cart succeed or fail together
    const orderId = await tx(async (db) => {
      // FOR UPDATE locks these product rows, so two buyers cannot take the last item at once
      const { rows: lines } = await db.query(
        `SELECT ci.qty, p.id, p.name, p.price, p.stock, p.is_active, p.images[1] AS image
         FROM cart_items ci
         JOIN products p ON p.id = ci.product_id
         WHERE ci.user_id = $1
         ORDER BY p.id
         FOR UPDATE OF p`,
        [req.user.id]
      );
      if (lines.length === 0) throw httpError(400, 'Cart is empty');

      for (const l of lines) {
        if (!l.is_active) throw httpError(400, `${l.name} is no longer available`);
        if (l.stock < l.qty) throw httpError(400, `${l.name} has only ${l.stock} left`);
      }

      const itemsTotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
      const shippingFee = itemsTotal >= FREE_SHIPPING_ABOVE ? 0 : SHIPPING_FEE;

      const order = await db.query(
        `INSERT INTO orders (user_id, shipping_address, items_total, shipping_fee, total_amount, payment_method)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [req.user.id, JSON.stringify(address), itemsTotal, shippingFee, itemsTotal + shippingFee, paymentMethod]
      );
      const id = order.rows[0].id;

      for (const l of lines) {
        await db.query('UPDATE products SET stock = stock - $1 WHERE id = $2', [l.qty, l.id]);
        await db.query(
          'INSERT INTO order_items (order_id, product_id, name, image, price, qty) VALUES ($1, $2, $3, $4, $5, $6)',
          [id, l.id, l.name, l.image, l.price, l.qty]
        );
      }
      await db.query(`INSERT INTO order_tracking (order_id, status, note) VALUES ($1, 'placed', 'Order placed')`, [id]);
      await db.query('DELETE FROM cart_items WHERE user_id = $1', [req.user.id]);
      return id;
    });

    // ONLINE payments stay "pending" until a payment gateway webhook marks them paid (see README)
    const { rows } = await query(`${ORDER_SQL} WHERE o.id = $1`, [orderId]);
    res.status(201).json(rows[0]);
  } catch (e) {
    next(e);
  }
});

router.get('/mine', async (req, res, next) => {
  try {
    const { rows } = await query(`${ORDER_SQL} WHERE o.user_id = $1 ORDER BY o.created_at DESC`, [req.user.id]);
    res.json(rows);
  } catch (e) {
    next(e);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    if (!UUID.test(req.params.id)) return res.status(404).json({ message: 'Order not found' });
    const { rows } = await query(`${ORDER_SQL} WHERE o.id = $1 AND o.user_id = $2`, [req.params.id, req.user.id]);
    if (!rows[0]) return res.status(404).json({ message: 'Order not found' });
    res.json(rows[0]);
  } catch (e) {
    next(e);
  }
});

// Customer can cancel only before it ships
router.put('/:id/cancel', async (req, res, next) => {
  try {
    if (!UUID.test(req.params.id)) throw httpError(404, 'Order not found');

    await tx(async (db) => {
      const { rows } = await db.query('SELECT status FROM orders WHERE id = $1 AND user_id = $2 FOR UPDATE', [
        req.params.id,
        req.user.id,
      ]);
      if (!rows[0]) throw httpError(404, 'Order not found');
      if (!['placed', 'confirmed'].includes(rows[0].status)) throw httpError(400, 'Order can no longer be cancelled');

      await db.query(`UPDATE orders SET status = 'cancelled' WHERE id = $1`, [req.params.id]);
      await db.query(`INSERT INTO order_tracking (order_id, status, note) VALUES ($1, 'cancelled', 'Cancelled by customer')`, [req.params.id]);
      await db.query(
        `UPDATE products p SET stock = p.stock + i.qty
         FROM order_items i WHERE i.order_id = $1 AND i.product_id = p.id`,
        [req.params.id]
      );
    });

    const { rows } = await query(`${ORDER_SQL} WHERE o.id = $1`, [req.params.id]);
    res.json(rows[0]);
  } catch (e) {
    next(e);
  }
});

module.exports = router;
