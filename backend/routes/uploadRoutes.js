const express = require('express');
const router = express.Router();
const upload = require('../middleware/uploadMiddleware');
const { protect } = require('../middleware/authMiddleware');
const { uploadToCloudinary } = require('../config/cloudinary');

// @desc    Upload PDF or Image Document to Cloudinary
// @route   POST /api/upload/document
// @access  Private
router.post('/document', protect, upload.single('document'), async (req, res, next) => {
  try {
    if (!req.file) {
      res.status(400);
      throw new Error('Please select a PDF or Image file to upload');
    }

    // Upload memory buffer to Cloudinary
    const result = await uploadToCloudinary(req.file.buffer, req.file.originalname, 'khet-setu-documents');

    res.status(200).json({
      success: true,
      message: 'Document uploaded successfully',
      docUrl: result.secure_url,
      publicId: result.public_id,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
