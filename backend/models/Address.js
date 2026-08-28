const mongoose = require('mongoose');

const addressSchema = new mongoose.Schema(
  {
    addressLine: { type: String, trim: true },
    village: { type: String, trim: true },
    taluka: { type: String, trim: true },
    district: { type: String, trim: true },
    state: { type: String, trim: true },
    pincode: { type: String, trim: true },
    location: {
      type: {
        type: String,
        enum: ['Point'],
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
      },
    },
  },
  { _id: false }
);

// Sanitizer hook: If coordinates are not a valid 2-element numeric array [long, lat], remove location to prevent 2dsphere index errors
addressSchema.pre('validate', function (next) {
  if (this.location) {
    const coords = this.location.coordinates;
    if (
      !Array.isArray(coords) ||
      coords.length !== 2 ||
      typeof coords[0] !== 'number' ||
      typeof coords[1] !== 'number' ||
      isNaN(coords[0]) ||
      isNaN(coords[1])
    ) {
      this.location = undefined;
    } else if (!this.location.type) {
      this.location.type = 'Point';
    }
  }
  next();
});

module.exports = addressSchema;
