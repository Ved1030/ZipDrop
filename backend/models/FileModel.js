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
  },
  aad_version: {
    type: Number,
    default: 1
  },
  metadata_format: {
    type: String
  },
  e2ee: {
    type: Boolean,
    default: false
  },
  streaming: {
    type: Boolean,
    default: false
  },
  chunk_count: {
    type: Number
  },
  storage_key_hash: {
    type: String
  }
}, { _id: false });

const fileSchema = new mongoose.Schema({
  file_id: {
    type: String,
    required: true,
    unique: true
  },
  internal_id: {
    type: String
  },
  files: [encryptedFileSchema],
  file_name: {
    type: String
  },
  file_url: {
    type: String
  },
  enc_file_url: {
    type: String
  },
  file_size: {
    type: Number
  },
  is_encrypted: {
    type: Boolean,
    default: true
  },
  aad_version: {
    type: Number,
    default: 1
  },
  metadata_format: {
    type: String
  },
  e2ee: {
    type: Boolean,
    default: false
  },
  streaming: {
    type: Boolean,
    default: false
  },
  storage_key_hash: {
    type: String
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
  },
  cleanup_retry_at: {
    type: Date
  },
  cleanup_last_error: {
    type: String
  }
});

// Index for expiry cleanup queries
fileSchema.index({ expiry_time: 1 });
// Index for cleanup retry queries
fileSchema.index({ cleanup_retry_at: 1 });

module.exports = mongoose.model("File", fileSchema);