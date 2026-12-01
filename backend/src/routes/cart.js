const router = require('express').Router();
const { query, toId, httpError } = require('../db');
const { protect } = require('../middleware/auth');

router.use(protect);

const loadCart = async (userId) => {
  const { rows } = await query(
    `SELECT ci.qty,
            json_build_object('id', p.id, 'name', p.name, 'price', p.price, 'images', p.images, 'stock', p.stock) AS product
     FROM cart_items ci
     JOIN products p ON p.id = ci.product_id AND p.is_active
     WHERE ci.user_id = $1
     ORDER BY ci.added_at, p.id`,
    [userId]
  );
  return { items: rows };
};

router.get('/', async (req, res, next) => {
  try {
    res.json(await loadCart(req.user.id));
  } catch (e) {
    next(e);
  }
});

// POST /api/cart  { productId, qty }  -> adds qty to the cart
router.post('/', async (req, res, next) => {
  try {
    const productId = toId(req.body.productId);
    const qty = req.body.qty === undefined ? 1 : Number(req.body.qty);
    if (!productId || !Number.isInteger(qty) || qty < 1) throw httpError(400, 'Invalid product or quantity');

    const p = await query('SELECT stock FROM products WHERE id = $1 AND is_active', [productId]);
    if (!p.rows[0]) throw httpError(404, 'Product not found');

    const cur = await query('SELECT qty FROM cart_items WHERE user_id = $1 AND product_id = $2', [req.user.id, productId]);
    const newQty = (cur.rows[0]?.qty || 0) + qty;
    if (newQty > p.rows[0].stock) throw httpError(400, `Only ${p.rows[0].stock} in stock`);

    await query(
      `INSERT INTO cart_items (user_id, product_id, qty) VALUES ($1, $2, $3)
       ON CONFLICT (user_id, product_id) DO UPDATE SET qty = EXCLUDED.qty`,
      [req.user.id, productId, newQty]
    );
    res.json(await loadCart(req.user.id));
  } catch (e) {
    next(e);
  }
});

// PUT /api/cart/:productId  { qty }  -> sets exact qty (0 removes)
router.put('/:productId', async (req, res, next) => {
  try {
    const productId = toId(req.params.productId);
    const qty = Number(req.body.qty);
    if (!productId || !Number.isInteger(qty)) throw httpError(400, 'Invalid product or quantity');

    if (qty <= 0) {
      await query('DELETE FROM cart_items WHERE user_id = $1 AND product_id = $2', [req.user.id, productId]);
    } else {
      const p = await query('SELECT stock FROM products WHERE id = $1 AND is_active', [productId]);
      if (!p.rows[0]) throw httpError(404, 'Product not found');
      if (qty > p.rows[0].stock) throw httpError(400, `Only ${p.rows[0].stock} in stock`);
      await query('UPDATE cart_items SET qty = $3 WHERE user_id = $1 AND product_id = $2', [req.user.id, productId, qty]);
    }
    res.json(await loadCart(req.user.id));
  } catch (e) {
    next(e);
  }
});

router.delete('/', async (req, res, next) => {
  try {
    await query('DELETE FROM cart_items WHERE user_id = $1', [req.user.id]);
    res.json({ message: 'Cart cleared' });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
