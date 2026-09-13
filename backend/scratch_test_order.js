const mongoose = require('mongoose');
require('dotenv').config();
const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/khet-setu';

async function testOrder() {
  await mongoose.connect(mongoUri);
  require('./models/roles/User');
  require('./models/roles/Hub');
  require('./models/roles/Farmer');
  require('./models/roles/Fpo');
  require('./models/marketplace/CropListing');

  const Order = require('./models/marketplace/Order');
  const User = require('./models/roles/User');
  const { createOrder } = require('./controllers/orderController');

  const buyer = await User.findOne({}) || {
    _id: new mongoose.Types.ObjectId(),
    name: 'Test Buyer',
    phone: '9999999999',
    role: 'individual_buyer'
  };

  const mockReq = {
    user: buyer,
    body: {
      items: [
        {
          cropListingId: new mongoose.Types.ObjectId(),
          cropName: 'Fresh Tomatoes',
          quantity: 10,
          unit: 'quintal',
          pricePerUnit: 1500,
          cropSubtotal: 15000,
          sellerId: new mongoose.Types.ObjectId()
        }
      ],
      deliveryLocation: { addressLine: '123 Main St', city: 'Bhubaneswar', state: 'Odisha', pincode: '751001' },
      paymentMethod: 'escrow_upi',
      totalAmount: 15000
    }
  };

  let mockRes = {
    statusCode: 200,
    status: function(code) { this.statusCode = code; return this; },
    json: function(data) {
      console.log('✅ Response Code:', this.statusCode);
      console.log('✅ Success:', data.success);
      console.log('✅ Saved Order ID:', data.order?.orderId || data.order?._id);
    }
  };

  try {
    await createOrder(mockReq, mockRes, (err) => console.error('Next Error:', err));
  } catch (err) {
    console.error('Caught Exception:', err);
  }

  await mongoose.disconnect();
}

testOrder().catch(console.error);
