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
    if (Array.isArray(coords) && coords.length === 2) {
      const lng = Number(coords[0]);
      const lat = Number(coords[1]);

      if (!isNaN(lng) && !isNaN(lat) && lng >= -180 && lng <= 180 && lat >= -90 && lat <= 90) {
        this.location.coordinates = [lng, lat];
        this.location.type = 'Point';
      } else {
        this.location = undefined;
      }
    } else {
      this.location = undefined;
    }
  }
  next();
});

module.exports = addressSchema;
