const router = require('express').Router();
const { query } = require('../db');

router.get('/', async (req, res, next) => {
  try {
    const { rows } = await query('SELECT id, name, image FROM categories ORDER BY name');
    res.json(rows);
  } catch (e) {
    next(e);
  }
});

module.exports = router;
