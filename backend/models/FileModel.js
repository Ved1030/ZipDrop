const mongoose = require("mongoose");

const encryptedFileSchema = new mongoose.Schema({
  enc_file_name: {
    type: String,
    required: true
  },
  enc_file_url: {
    type: String,
    required: true
  },
  file_size: {
    type: Number,
    required: true
  },
  mime_type: {
    type: String,
    required: true
  },
  encryption_version: {
    type: Number,
    default: 1
  }
}, { _id: false });

const fileSchema = new mongoose.Schema({
  file_id: {
    type: String,
    required: true,
    unique: true
  },
  files: [encryptedFileSchema],
  file_name: {
    type: String
  },
  file_url: {
    type: String
  },
  file_size: {
    type: Number
  },
  is_encrypted: {
    type: Boolean,
    default: true
  },
  encryption_version: {
    type: Number,
    default: 1
  },
  download_count: {
    type: Number,
    default: 0
  },
  expiry_time: {
    type: Date,
    required: true
  },
  created_at: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model("File", fileSchema);