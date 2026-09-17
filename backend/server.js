const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const path = require('path');
require('dotenv').config();

const connectDB = require('./config/db');
const errorHandler = require('./middleware/errorHandler');

// Initialize DB Connection
connectDB();

const app = express();

// Global Middleware
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: true, credentials: true })); // Allow credentials/cookies
app.use(cookieParser()); // Parse HTTP-Only Cookies
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// Root API Status Endpoint
app.get('/', (req, res) => {
  res.json({
    message: 'KhetSetu Backend REST API Server is Active 🚀',
    status: 'OK',
    version: '1.0.0',
  });
});

// API Routes
app.use('/api/health', require('./routes/healthRoutes'));
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/profile', require('./routes/profileRoutes'));
app.use('/api/crops', require('./routes/cropRoutes'));
app.use('/api/orders', require('./routes/orderRoutes'));
app.use('/api/cart', require('./routes/cartRoutes'));
app.use('/api/upload', require('./routes/uploadRoutes'));
app.use('/api/reviews', require('./routes/reviewRoutes'));
app.use('/api/forecast', require('./routes/forecastRoutes').router);
app.use('/api/quality-check', require('./routes/qualityCheckRoutes'));
app.use('/api/inventory', require('./routes/inventoryRoutes'));
app.use('/api/transporter', require('./routes/transporterRoutes'));
app.use('/api/routing', require('./routes/routingRoutes'));

// Catch-all for non-API GET requests on backend port (helps direct users to React port 5173)
app.get('*', (req, res, next) => {
  if (req.originalUrl.startsWith('/api')) {
    return next();
  }
  res.send(`
    <div style="font-family: system-ui, sans-serif; text-align: center; padding: 60px 20px; background: #f8fafc; min-height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center;">
      <h2 style="color: #2e7d32; margin-bottom: 8px; font-size: 28px;">🌱 KhetSetu Backend API Server (Port 5000)</h2>
      <p style="color: #475569; font-size: 16px; margin-bottom: 24px;">You opened the backend server port. To view the user interface and login page, open the React App:</p>
      <a href="http://localhost:5173${req.originalUrl}" style="display: inline-block; padding: 14px 28px; background: #2e7d32; color: white; border-radius: 12px; text-decoration: none; font-weight: bold; font-size: 16px; box-shadow: 0 4px 12px rgba(46,125,50,0.3);">
        Go to React Login Page (Port 5173) 🚀
      </a>
    </div>
  `);
});

// Centralized Error Handling
app.use(errorHandler);

const http = require('http');
const server = http.createServer(app);

// Initialize Socket.io Server for Real-Time Transporter & Order Alerts
const { initSocketServer } = require('./utils/socketServer');
initSocketServer(server);

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(`🚀 KhetSetu Backend Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
  console.log(`⚡ Socket.io Real-Time Notifications: Active`);
  console.log(`🍪 HTTP-Only Cookie Auth: Active`);
  console.log(`📄 Document Upload API:   http://localhost:${PORT}/api/upload/document`);
  console.log(`🏥 Health Check API:     http://localhost:${PORT}/api/health`);
});

// Trigger nodemon live reload for updated transporter & order controllers

