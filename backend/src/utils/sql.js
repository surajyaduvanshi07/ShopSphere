// Shared SELECT fragments. Column aliases match the JSON the React app expects.

exports.USER_SQL = `
  SELECT u.id, u.name, u.email, u.phone, u.role,
         u.is_blocked AS "isBlocked", u.created_at AS "createdAt",
         COALESCE((
           SELECT json_agg(json_build_object(
             'id', a.id, 'fullName', a.full_name, 'phone', a.phone, 'line1', a.line1,
             'line2', a.line2, 'city', a.city, 'state', a.state, 'pincode', a.pincode
           ) ORDER BY a.id)
           FROM addresses a WHERE a.user_id = u.id
         ), '[]'::json) AS addresses
  FROM users u`;

exports.PRODUCT_SQL = `
  SELECT p.id, p.name, p.description, p.price, p.mrp, p.brand, p.images, p.stock, p.rating,
         p.num_reviews AS "numReviews", p.is_active AS "isActive", p.created_at AS "createdAt",
         json_build_object('id', c.id, 'name', c.name) AS category
  FROM products p
  JOIN categories c ON c.id = p.category_id`;

exports.ORDER_SQL = `
  SELECT o.id, o.status, o.payment_method AS "paymentMethod", o.payment_status AS "paymentStatus",
         o.items_total AS "itemsTotal", o.shipping_fee AS "shippingFee", o.total_amount AS "totalAmount",
         o.shipping_address AS "shippingAddress", o.created_at AS "createdAt",
         json_build_object('id', u.id, 'name', u.name, 'email', u.email, 'phone', u.phone) AS "user",
         COALESCE((
           SELECT json_agg(json_build_object(
             'productId', i.product_id, 'name', i.name, 'image', i.image, 'price', i.price, 'qty', i.qty
           ) ORDER BY i.id)
           FROM order_items i WHERE i.order_id = o.id
         ), '[]'::json) AS items,
         COALESCE((
           SELECT json_agg(json_build_object('status', t.status, 'note', t.note, 'at', t.at) ORDER BY t.id)
           FROM order_tracking t WHERE t.order_id = o.id
         ), '[]'::json) AS tracking
  FROM orders o
  JOIN users u ON u.id = o.user_id`;
