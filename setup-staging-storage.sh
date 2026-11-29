#!/bin/bash
# ZipDrop Staging Storage Setup Script
# Run as root on the BigRock VPS (AlmaLinux 9.9)
# Creates isolated staging storage alongside production

set -euo pipefail

echo "=== ZipDrop Staging Storage Setup (AlmaLinux 9.9) ==="

# Configuration
STORAGE_ROOT="/var/lib/zipdrop/storage-staging"
REMBG_DIR="/opt/zipdrop-data-staging/rembg"
SERVICE_USER="zipdrop-staging"
SERVICE_GROUP="zipdrop-staging"

# Create staging service user
if ! id "$SERVICE_USER" &>/dev/null; then
    echo "Creating staging service user: $SERVICE_USER"
    useradd -r -s /sbin/nologin -d /var/lib/zipdrop-staging -c "ZipDrop staging service user" "$SERVICE_USER"
else
    echo "Staging service user $SERVICE_USER already exists"
fi

# Create storage directory structure
echo "Creating staging storage directories..."
mkdir -p "$STORAGE_ROOT/uploads"
mkdir -p "$STORAGE_ROOT/partial"
mkdir -p "$STORAGE_ROOT/metadata"
mkdir -p "$REMBG_DIR"

# Set ownership
chown -R "$SERVICE_USER:$SERVICE_GROUP" "$STORAGE_ROOT"
chown -R "$SERVICE_USER:$SERVICE_GROUP" "$REMBG_DIR"

# Set restrictive permissions
chmod 700 "$STORAGE_ROOT"
chmod 700 "$STORAGE_ROOT/uploads"
chmod 700 "$STORAGE_ROOT/partial"
chmod 700 "$STORAGE_ROOT/metadata"
chmod 700 "$REMBG_DIR"

# Set SELinux context (if SELinux is enabled)
if command -v semanage &>/dev/null && getenforce | grep -q "Enforcing"; then
    echo "Setting SELinux contexts..."
    semanage fcontext -a -t container_file_t "$STORAGE_ROOT(/.*)?"
    restorecon -Rv "$STORAGE_ROOT"
fi

# Verify disk space
echo "=== Disk Space Verification ==="
df -h /var/lib/zipdrop
df -h /opt/zipdrop-data

# Check available space for 10 GB staging quota
AVAILABLE=$(df --output=avail /var/lib/zipdrop | tail -1)
AVAILABLE_GB=$((AVAILABLE / 1024 / 1024))
if [ "$AVAILABLE_GB" -lt 30 ]; then
    echo "WARNING: Only ${AVAILABLE_GB}GB available. Recommended: 30GB+ for staging (10GB quota + 5GB minimum free)"
else
    echo "OK: ${AVAILABLE_GB}GB available for staging storage"
fi

# Create environment file template
cat > /etc/zipdrop/backend.staging.env.template << 'EOF'
# ZipDrop Staging Backend Environment Configuration
# Copy to /etc/zipdrop/backend.staging.env and fill in values

# Server
NODE_ENV=staging
PORT=5000

# MongoDB (separate staging database)
MONGO_URI=mongodb://localhost:27017/zipdrop_staging

# Encryption (USE A DIFFERENT KEY FOR STAGING - DO NOT USE PRODUCTION KEY)
ENCRYPTION_MASTER_KEY=<generate-new-base64-encoded-32-byte-key-for-staging>

# Local Storage (separate staging storage)
STORAGE_ROOT=/var/lib/zipdrop/storage-staging
MAX_FILE_SIZE=1000000000
STORAGE_QUOTA=10000000000
UPLOAD_TIMEOUT=3600000
DOWNLOAD_TIMEOUT=3600000
MAX_CONCURRENT_UPLOADS=1
MAX_CONCURRENT_DOWNLOADS=2
MAX_CONCURRENT_PROCESSING_JOBS=1
CLEANUP_INTERVAL=30000
PARTIAL_UPLOAD_MAX_AGE=3600000
MIN_FREE_DISK_BYTES=5000000000

# Legacy Supabase (for migration period only)
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your-service-role-key
SUPABASE_BUCKET=zipdrop-files

# Frontend URL (staging frontend URL)
NEXT_PUBLIC_API_URL=https://staging-api.getzipdrop.com
EOF

echo "=== Staging Setup Complete ==="
echo "Storage root: $STORAGE_ROOT"
echo "Service user: $SERVICE_USER"
echo ""
echo "Next steps:"
echo "1. Generate staging encryption key: node -e \"console.log(require('crypto').randomBytes(32).toString('base64'))\""
echo "2. Copy /etc/zipdrop/backend.staging.env.template to /etc/zipdrop/backend.staging.env"
echo "3. Fill in your actual values (especially ENCRYPTION_MASTER_KEY - USE A DIFFERENT KEY)"
echo "4. Deploy staging: docker compose -f compose.staging.yaml up -d --build"
echo "5. Verify staging health: curl http://127.0.0.1:5001/health"
echo ""
echo "IMPORTANT: Staging uses separate storage (/var/lib/zipdrop/storage-staging),"
echo "separate MongoDB database (zipdrop_staging), and a DIFFERENT encryption key."
echo "Staging is completely isolated from production."