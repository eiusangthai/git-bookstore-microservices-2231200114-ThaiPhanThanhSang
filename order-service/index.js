import express from 'express';
import axios from 'axios';
import db from './db.js';
import { connectToBroker, publishMessage } from './broker.js';

const app = express();
app.use(express.json());

// Kết nối RabbitMQ khi khởi động service
connectToBroker().catch(err => console.error('Broker init error', err));

// Create order
app.post('/', async (req, res) => {
  try {
    const { productId, quantity } = req.body;

    // 1️⃣ Validate input
    if (!productId || !Number.isInteger(quantity) || quantity <= 0) {
      return res.status(400).json({ error: 'Invalid productId or quantity' });
    }

    // 2️⃣ Gọi Product Service để xác minh sản phẩm
    const productServiceUrl = process.env.PRODUCT_SERVICE_URL || 'http://localhost:8002';
    let product;
    try {
      const response = await axios.get(`${productServiceUrl}/${productId}`, { timeout: 3000 });
      product = response.data;
    } catch (err) {
      console.error('Error verifying product:', err.message);
      return res.status(400).json({ error: 'Product not found or service unavailable' });
    }

    // 3️⃣ Tạo đơn hàng trong database
    const insert = await db.query(
      'INSERT INTO orders (product_id, quantity, status, created_at) VALUES ($1,$2,$3,NOW()) RETURNING *',
      [productId, quantity, 'PENDING']
    );
    const order = insert.rows[0];

    // 4️⃣ Publish event "order.created" tới RabbitMQ
    const eventPayload = {
      event: 'order.created',
      data: {
        orderId: order.id,
        product,
        quantity,
        status: order.status,
        createdAt: order.created_at
      }
    };
    await publishMessage('order.created', eventPayload);

    // 5️⃣ Trả về kết quả
    res.status(201).json({
      message: 'Order created successfully',
      order
    });
  } catch (err) {
    console.error('Create order error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// List orders
app.get('/', async (_req, res) => {
  try {
    const r = await db.query('SELECT * FROM orders ORDER BY id DESC');
    res.json(r.rows);
  } catch (err) {
    console.error('Fetch orders error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get order by id
app.get('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const r = await db.query('SELECT * FROM orders WHERE id = $1', [id]);
    if (r.rows.length === 0) return res.status(404).json({ error: 'Order not found' });
    res.json(r.rows[0]);
  } catch (err) {
    console.error('Get order error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

const PORT = 8003;
app.listen(PORT, () => console.log(`Order Service running on port ${PORT}`));
