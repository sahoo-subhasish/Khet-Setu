const mongoose = require('mongoose');
const dns = require('dns');

// Fix for Windows/ISP DNS SRV resolution issues with MongoDB Atlas
try {
  dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1', '1.0.0.1']);
} catch (e) {
  console.warn('Could not set custom DNS servers:', e.message);
}

// Enable standard Mongoose buffering so queries wait for connection instead of throwing bufferCommands error
mongoose.set('bufferCommands', true);

// Set up connection event listeners for auto-reconnect notice
mongoose.connection.on('disconnected', () => {
  console.warn('⚠️ MongoDB Disconnected. Re-attempting connection...');
});
mongoose.connection.on('reconnected', () => {
  console.log('✅ MongoDB Reconnected successfully.');
});

const connectDB = async () => {
  try {
    const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/khet-setu';
    const conn = await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 8000,
    });
    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.warn(`⚠️ MongoDB Connection Notice: ${error.message}. Server running with resilient fallback mode.`);
  }
};

module.exports = connectDB;
