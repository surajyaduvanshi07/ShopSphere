// Adds sample categories and products. Usage:
//   npm run seed            -> only if the catalog is empty
//   npm run seed -- --reset -> wipes products, categories, carts AND orders first (development only)
require('dotenv').config();
const { pool, tx } = require('./db');

const CATEGORIES = ['Electronics', 'Fashion', 'Home & Kitchen', 'Books'];

const PRODUCTS = [
  ['Wireless Earbuds', 'Electronics', 1499, 2999, 'SoundX', 40, 4.3, 'earbuds', 'Bluetooth 5.3 earbuds with 24 hour battery.'],
  ['Smart Watch', 'Electronics', 2999, 5999, 'FitPro', 25, 4.1, 'watch', 'AMOLED display, heart rate and sleep tracking.'],
  ['Cotton T-Shirt', 'Fashion', 499, 999, 'UrbanWear', 100, 4.0, 'tshirt', '100 percent cotton, regular fit.'],
  ['Running Shoes', 'Fashion', 1999, 3499, 'StrideUp', 60, 4.4, 'shoes', 'Lightweight and breathable running shoes.'],
  ['Non-stick Cookware Set', 'Home & Kitchen', 1799, 2999, 'ChefMate', 30, 4.2, 'cookware', '3 piece induction friendly set.'],
  ['JavaScript Handbook', 'Books', 399, 599, 'DevPress', 80, 4.6, 'jsbook', 'Modern JavaScript from basics to advanced.'],
];

(async () => {
  try {
    const reset = process.argv.includes('--reset');
    await tx(async (db) => {
      const existing = await db.query('SELECT count(*) AS n FROM products');
      if (existing.rows[0].n > 0 && !reset) {
        console.log('Products already exist. Use "npm run seed -- --reset" to start over.');
        return;
      }
      if (reset) await db.query('TRUNCATE order_tracking, order_items, orders, cart_items, products, categories RESTART IDENTITY CASCADE');

      const ids = {};
      for (const name of CATEGORIES) {
        const r = await db.query('INSERT INTO categories (name) VALUES ($1) ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id', [name]);
        ids[name] = r.rows[0].id;
      }
      for (const [name, cat, price, mrp, brand, stock, rating, seed, description] of PRODUCTS) {
        await db.query(
          `INSERT INTO products (name, description, price, mrp, category_id, brand, images, stock, rating)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [name, description, price, mrp, ids[cat], brand, [`https://picsum.photos/seed/${seed}/600/600`], stock, rating]
        );
      }
      console.log(`Seeded ${CATEGORIES.length} categories and ${PRODUCTS.length} products`);
    });
  } catch (e) {
    console.error('Seed failed:', e.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
