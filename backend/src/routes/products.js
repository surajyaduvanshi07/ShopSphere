const router = require('express').Router();
const { query, toId } = require('../db');
const { PRODUCT_SQL } = require('../utils/sql');

const SORTS = {
  price_asc: 'p.price ASC, p.id',
  price_desc: 'p.price DESC, p.id',
  rating: 'p.rating DESC, p.id',
  newest: 'p.created_at DESC, p.id DESC',
};

// GET /api/products?search=&category=&minPrice=&maxPrice=&sort=&page=&limit=
router.get('/', async (req, res, next) => {
  try {
    const { search, category, minPrice, maxPrice, sort, page = 1, limit = 12 } = req.query;
    const where = ['p.is_active = TRUE'];
    const params = [];
    const add = (sql, value) => {
      params.push(value);
      where.push(sql.replace('?', `$${params.length}`));
    };

    if (search) {
      // Escape LIKE wildcards so a search for "50%" is treated as plain text
      const term = `%${String(search).trim().replace(/[\\%_]/g, '\\$&')}%`;
      params.push(term);
      const n = params.length;
      where.push(`(p.name ILIKE $${n} OR p.brand ILIKE $${n} OR p.description ILIKE $${n})`);
    }
    if (category) {
      const id = toId(category);
      if (!id) return res.json({ items: [], total: 0, page: 1, pages: 0 });
      add('p.category_id = ?', id);
    }
    if (minPrice !== undefined && minPrice !== '' && !Number.isNaN(Number(minPrice))) add('p.price >= ?', Number(minPrice));
    if (maxPrice !== undefined && maxPrice !== '' && !Number.isNaN(Number(maxPrice))) add('p.price <= ?', Number(maxPrice));

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 12));
    const whereSql = where.join(' AND ');

    const [items, count] = await Promise.all([
      query(
        `${PRODUCT_SQL} WHERE ${whereSql} ORDER BY ${SORTS[sort] || SORTS.newest} LIMIT ${limitNum} OFFSET ${(pageNum - 1) * limitNum}`,
        params
      ),
      query(`SELECT count(*) AS total FROM products p WHERE ${whereSql}`, params),
    ]);

    const total = count.rows[0].total;
    res.json({ items: items.rows, total, page: pageNum, pages: Math.ceil(total / limitNum) });
  } catch (e) {
    next(e);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    if (!id) return res.status(404).json({ message: 'Product not found' });
    const { rows } = await query(`${PRODUCT_SQL} WHERE p.id = $1 AND p.is_active`, [id]);
    if (!rows[0]) return res.status(404).json({ message: 'Product not found' });
    res.json(rows[0]);
  } catch (e) {
    next(e);
  }
});

module.exports = router;
