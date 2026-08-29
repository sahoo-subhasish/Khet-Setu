const cloudinary = require('cloudinary').v2;

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME || 'demo',
  api_key: process.env.CLOUDINARY_API_KEY || '1234567890',
  api_secret: process.env.CLOUDINARY_API_SECRET || 'secret',
});

/**
 * Uploads a file buffer (PDF/Image) to Cloudinary via stream
 * @param {Buffer} buffer - File buffer from Multer memoryStorage
 * @param {String} filename - Original filename
 * @param {String} folder - Cloudinary folder destination
 */
const uploadToCloudinary = (buffer, filename, folder = 'khet-setu-docs') => {
  return new Promise((resolve, reject) => {
    // If Cloudinary keys are default placeholders, fallback gracefully to mock/local URL for trial
    if (process.env.CLOUDINARY_CLOUD_NAME === 'your_cloud_name' || !process.env.CLOUDINARY_CLOUD_NAME) {
      const mockUrl = `/uploads/mock_${Date.now()}_${filename.replace(/\s+/g, '_')}`;
      console.log(`ℹ️ Cloudinary keys not configured in .env. Returning mock URL: ${mockUrl}`);
      return resolve({
        secure_url: mockUrl,
        public_id: `mock_${Date.now()}`,
        format: filename.split('.').pop(),
      });
    }

    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: folder,
        resource_type: 'auto', // Auto-detects PDFs, images, and raw files
        public_id: `${Date.now()}_${filename.split('.')[0].replace(/[^a-zA-Z0-9]/g, '_')}`,
      },
      (error, result) => {
        if (error) {
          console.error('Cloudinary upload error:', error);
          return reject(error);
        }
        resolve(result);
      }
    );

    uploadStream.end(buffer);
  });
};

module.exports = { cloudinary, uploadToCloudinary };
