const multer = require("multer"); // npm i multer
const cloudinary = require("../config/cloudinaryConfig");
const path = require("path");

const storage = multer.memoryStorage();
const upload = multer({ 
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext === '.jpg' || ext === '.jpeg' || ext === '.png' || ext === '.pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, PNG, PDF allowed'));
    }
  }
});

const uploadBufferToCloudinary = (buffer, folder) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder },
      (error, result) => {
        if (error) reject(error);
        else resolve(result);
      }
    );
    stream.end(buffer);
  });

const uploadToCloudinary = async (req, res, next) => {
  try {
    const folder = `property-management/${req.user.role}/${req.user._id}`;

    // multer.single(...)
    if (req.file) {
      const result = await uploadBufferToCloudinary(req.file.buffer, folder);
      req.fileUrl = { url: result.secure_url, public_id: result.public_id };
      return next();
    }

    // multer.fields(...)
    if (req.files && typeof req.files === "object") {
      req.fileUrls = {};
      const entries = Object.entries(req.files);

      for (const [fieldName, files] of entries) {
        const file = Array.isArray(files) ? files[0] : undefined;
        if (!file?.buffer) continue;

        const result = await uploadBufferToCloudinary(file.buffer, folder);
        req.fileUrls[fieldName] = { url: result.secure_url, public_id: result.public_id };
      }

      return next();
    }

    return next();
  } catch (error) {
    res.status(500).json({ success: false, message: "Upload failed" });
  }
};

module.exports = { upload, uploadToCloudinary };