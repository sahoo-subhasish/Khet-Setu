const Review = require('../models/marketplace/Review');
const Order = require('../models/marketplace/Order');

// @desc    Create rating and written review for a delivered order
// @route   POST /api/reviews
// @access  Private (Buyer)
const createReview = async (req, res) => {
  try {
    const { orderId, rating, comment, freshness, packaging, deliverySpeed } = req.body;
    const buyerId = req.user._id;

    if (!orderId || !rating) {
      return res.status(400).json({ message: 'Order ID and star rating (1-5) are required' });
    }

    if (rating < 1 || rating > 5) {
      return res.status(400).json({ message: 'Rating must be between 1 and 5 stars' });
    }

    // Verify order exists and belongs to buyer
    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ message: 'Order not found' });
    }

    if (order.buyerId.toString() !== buyerId.toString()) {
      return res.status(403).json({ message: 'You are not authorized to review this order' });
    }

    // Verify order is delivered or completed
    const validStatuses = ['delivered', 'completed'];
    if (!validStatuses.includes(order.orderStatus)) {
      return res.status(400).json({ message: 'Reviews can only be submitted for delivered orders' });
    }

    const createdReviews = [];

    // Create review for each crop item in the order
    for (const item of order.items) {
      const existingReview = await Review.findOne({
        orderId: order._id,
        cropListingId: item.cropListingId,
        buyerId,
      });

      if (existingReview) {
        // Update existing review
        existingReview.rating = rating;
        existingReview.comment = comment || existingReview.comment;
        existingReview.qualityAspects = {
          freshness: freshness || 5,
          packaging: packaging || 5,
          deliverySpeed: deliverySpeed || 5,
        };
        await existingReview.save();
        createdReviews.push(existingReview);
      } else {
        // Create new review
        const review = await Review.create({
          orderId: order._id,
          cropListingId: item.cropListingId,
          buyerId,
          sellerId: item.sellerId,
          rating,
          comment: comment || '',
          qualityAspects: {
            freshness: freshness || 5,
            packaging: packaging || 5,
            deliverySpeed: deliverySpeed || 5,
          },
        });
        createdReviews.push(review);
      }
    }

    res.status(201).json({
      success: true,
      message: 'Thank you! Your rating and review have been submitted.',
      reviews: createdReviews,
    });
  } catch (error) {
    console.error('Error creating review:', error);
    res.status(500).json({ message: 'Failed to submit review', error: error.message });
  }
};

// @desc    Get review for a specific order
// @route   GET /api/reviews/order/:orderId
// @access  Private
const getOrderReview = async (req, res) => {
  try {
    const { orderId } = req.params;
    const reviews = await Review.find({ orderId });
    res.json({ success: true, reviews });
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch reviews', error: error.message });
  }
};

module.exports = {
  createReview,
  getOrderReview,
};
