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

// Serve Trial HTML Pages & Static Files
app.use('/trial', express.static(path.join(__dirname, 'trial')));
app.get('/home', (req, res) => res.sendFile(path.join(__dirname, 'trial', 'home.html')));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'trial', 'login.html')));
app.get('/signup', (req, res) => res.sendFile(path.join(__dirname, 'trial', 'signup.html')));
app.get('/profile-builder', (req, res) => res.sendFile(path.join(__dirname, 'trial', 'profile-builder.html')));
app.get('/error', (req, res) => res.sendFile(path.join(__dirname, 'trial', 'error.html')));
app.get('/server-error', (req, res) => res.sendFile(path.join(__dirname, 'trial', 'error.html')));
app.get('/', (req, res) => res.redirect('/home'));

// API Routes
app.use('/api/health', require('./routes/healthRoutes'));
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/profile', require('./routes/profileRoutes'));
app.use('/api/upload', require('./routes/uploadRoutes'));

// Centralized Error Handling
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`🚀 Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
  console.log(`🍪 HTTP-Only Cookie Auth: Active`);
  console.log(`🌐 Trial Home:            http://localhost:${PORT}/home`);
  console.log(`🔑 Trial Login:           http://localhost:${PORT}/login`);
  console.log(`📝 Trial Signup:          http://localhost:${PORT}/signup`);
  console.log(`🌱 Trial Profile Builder: http://localhost:${PORT}/profile-builder`);
  console.log(`📄 Document Upload API:   http://localhost:${PORT}/api/upload/document`);
});
