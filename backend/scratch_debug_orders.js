const mongoose = require('mongoose');
require('dotenv').config();
const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/khet-setu';

async function testRealOrderPlacement() {
  await mongoose.connect(mongoUri);
  const Order = require('./models/marketplace/Order');
  const User = require('./models/roles/User');
  const CropListing = require('./models/marketplace/CropListing');
  const { createOrder } = require('./controllers/orderController');

  // Find real buyer in DB
  const buyer = await User.findOne({ role: { $in: ['individual_buyer', 'industrial_buyer', 'farmer'] } });
  console.log('Buyer found:', buyer?._id, buyer?.name, buyer?.phone, buyer?.role);

  // Find real crop listing in DB
  const crop = await CropListing.findOne({});
  console.log('Crop found:', crop?._id, crop?.cropName, crop?.pricePerUnit);

  if (!crop || !buyer) {
    console.error('Missing crop or buyer for test');
    await mongoose.disconnect();
    return;
  }

  const mockReq = {
    user: buyer,
    body: {
      items: [
        {
          cropListingId: crop._id.toString(),
          quantity: 2,
          unit: crop.unit || 'quintal',
          pricePerUnit: crop.pricePerUnit,
          cropName: crop.cropName,
          sellerId: crop.sellerId
        }
      ],
      deliveryAddress: { addressLine: 'Plot 404, Industrial Estate, Cuttack, Odisha' },
      paymentMethod: 'escrow_upi',
    }
  };

  let mockRes = {
    statusCode: 200,
    status: function(code) { this.statusCode = code; return this; },
    json: function(data) {
      console.log('✅ Response Code:', this.statusCode);
      console.log('✅ Response Data:', data);
    }
  };

  try {
    await createOrder(mockReq, mockRes, (err) => console.error('Next Error:', err));
  } catch (err) {
    console.error('Caught Exception:', err);
  }

  await mongoose.disconnect();
}

testRealOrderPlacement().catch(console.error);
