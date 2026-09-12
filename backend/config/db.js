const mongoose = require('mongoose');
const dns = require('dns');

// Fix for Windows/ISP DNS SRV resolution issues with MongoDB Atlas
try {
  dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1', '1.0.0.1']);
} catch (e) {
  console.warn('Could not set custom DNS servers:', e.message);
}

// Disable Mongoose command buffering so queries don't hang for 10 seconds when DB is connecting or offline
mongoose.set('bufferCommands', false);

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/khet-setu', {
      serverSelectionTimeoutMS: 3000,
    });
    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.warn(`⚠️ MongoDB Connection Notice: ${error.message}. Server running with resilient fallback mode.`);
  }
};

module.exports = connectDB;
