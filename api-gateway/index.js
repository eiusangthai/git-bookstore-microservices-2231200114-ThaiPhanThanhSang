import express from 'express';
import morgan from 'morgan';
import { createProxyMiddleware } from 'http-proxy-middleware';

const app = express();
app.use(morgan(process.env.LOG_LEVEL === 'debug' ? 'dev' : 'tiny'));

// Cấu hình các route cần proxy
const apiRoutes = {
  '/api/users': 'http://user-service:8001',
  '/api/products': 'http://product-service:8002',
  '/api/orders': 'http://order-service:8003',
  '/': 'http://frontend:3000' // frontend cuối cùng
};

// Duyệt qua từng route và gắn middleware
for (const [route, target] of Object.entries(apiRoutes)) {
  app.use(
    route,
    createProxyMiddleware({
      target,
      changeOrigin: true,       // đổi origin để phù hợp với host đích
      pathRewrite: path => path // giữ nguyên đường dẫn
    })
  );
}

const PORT = 8000;
app.listen(PORT, () => console.log(`API Gateway running on port ${PORT}`));
