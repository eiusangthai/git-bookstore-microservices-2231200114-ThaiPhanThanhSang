import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from './db.js'; // mongoose model

const app = express();
app.use(express.json());

// Tạo JWT token
function signToken(user) {
  const payload = { id: user._id, username: user.username };
  return jwt.sign(payload, process.env.JWT_SECRET || 'devsecret', { expiresIn: '2h' });
}

// Middleware xác thực JWT
function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Missing token' });
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET || 'devsecret');
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

// 🧩 REGISTER
app.post('/register', async (req, res) => {
  try {
    const { username, password } = req.body;

    // 1️⃣ Kiểm tra đầu vào
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    // 2️⃣ Kiểm tra trùng username
    const existing = await User.findOne({ username });
    if (existing) {
      return res.status(400).json({ error: 'Username already exists' });
    }

    // 3️⃣ Hash mật khẩu
    const hashed = await bcrypt.hash(password, 10);

    // 4️⃣ Tạo user mới
    const user = new User({ username, password: hashed });
    await user.save();

    // 5️⃣ Trả token
    res.status(201).json({ message: 'User created', token: signToken(user) });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 🧩 LOGIN
app.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const user = await User.findOne({ username });
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });

    const ok = await bcrypt.compare(password, user.password);
    if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

    res.json({ token: signToken(user) });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// 🧩 Lấy thông tin người dùng hiện tại
app.get('/me', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    res.json(user);
  } catch (err) {
    console.error('Get /me error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

const PORT = 8001;
app.listen(PORT, () => console.log(`User Service running on port ${PORT}`));
