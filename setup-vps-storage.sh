#!/bin/bash
# ZipDrop VPS Storage Setup Script for AlmaLinux 9.9
# Run as root on the BigRock VPS

set -euo pipefail

echo "=== ZipDrop VPS Storage Setup (AlmaLinux 9.9) ==="

# Configuration
STORAGE_ROOT="/var/lib/zipdrop/storage"
SERVICE_USER="zipdrop"
SERVICE_GROUP="zipdrop"

# Install required packages
echo "Installing required packages..."
dnf update -y
dnf install -y nginx certbot python3-certbot-nginx firewalld fail2ban

# Create service user
if ! id "$SERVICE_USER" &>/dev/null; then
    echo "Creating service user: $SERVICE_USER"
    useradd -r -s /sbin/nologin -d /var/lib/zipdrop -c "ZipDrop service user" "$SERVICE_USER"
else
    echo "Service user $SERVICE_USER already exists"
fi

# Create storage directory structure
echo "Creating storage directories..."
mkdir -p "$STORAGE_ROOT/uploads"
mkdir -p "$STORAGE_ROOT/partial"
mkdir -p "$STORAGE_ROOT/metadata"

# Set ownership
chown -R "$SERVICE_USER:$SERVICE_GROUP" "$STORAGE_ROOT"

# Set restrictive permissions
chmod 700 "$STORAGE_ROOT"
chmod 700 "$STORAGE_ROOT/uploads"
chmod 700 "$STORAGE_ROOT/partial"
chmod 700 "$STORAGE_ROOT/metadata"

# Set SELinux context (if SELinux is enabled)
if command -v semanage &>/dev/null && getenforce | grep -q "Enforcing"; then
    echo "Setting SELinux contexts..."
    semanage fcontext -a -t container_file_t "$STORAGE_ROOT(/.*)?"
    restorecon -Rv "$STORAGE_ROOT"
fi

# Create Let's Encrypt webroot
mkdir -p /var/www/letsencrypt

# Configure Nginx
echo "Configuring Nginx..."
cp nginx-zipdrop.conf /etc/nginx/conf.d/zipdrop.conf
nginx -t

# Configure firewall
echo "Configuring firewall..."
systemctl enable --now firewalld
firewall-cmd --permanent --add-service=http
firewall-cmd --permanent --add-service=https
firewall-cmd --reload

# Configure Fail2Ban
echo "Configuring Fail2Ban..."
cat > /etc/fail2ban/jail.d/zipdrop.conf << 'EOF'
[zipdrop-api]
enabled = true
filter = zipdrop-api
action = iptables-multiport[name=zipdrop-api, port="http,https", protocol=tcp]
logpath = /var/log/nginx/access.log
maxretry = 10
findtime = 60
bantime = 900

[nginx-http-auth]
enabled = true
filter = nginx-http-auth
action = iptables-multiport[name=nginx-http-auth, port="http,https", protocol=tcp]
logpath = /var/log/nginx/error.log
maxretry = 3
EOF

cat > /etc/fail2ban/filter.d/zipdrop-api.conf << 'EOF'
[Definition]
failregex = ^<HOST> -.*"(POST|GET) /api/(upload|download|receive).* HTTP.*" 429
ignoreregex =
EOF

systemctl enable --now fail2ban

# Configure SELinux boolean for nginx network connect
if command -v setsebool &>/dev/null; then
    setsebool -P httpd_can_network_connect 1
fi

# Verify disk space
echo "=== Disk Space Verification ==="
df -h /var/lib/zipdrop
df -h /opt/zipdrop-data

# Check available space for 100 GB quota + 20 GB minimum free
AVAILABLE=$(df --output=avail /var/lib/zipdrop | tail -1)
AVAILABLE_GB=$((AVAILABLE / 1024 / 1024))
if [ "$AVAILABLE_GB" -lt 120 ]; then
    echo "WARNING: Only ${AVAILABLE_GB}GB available. Recommended: 120GB+ for 100GB quota + 20GB minimum free"
else
    echo "OK: ${AVAILABLE_GB}GB available for storage"
fi

# Create environment file template
cat > /etc/zipdrop/backend.env.template << 'EOF'
# ZipDrop Backend Environment Configuration
# Copy to /etc/zipdrop/backend.env and fill in values

# Server
NODE_ENV=production
PORT=5000

# MongoDB
MONGO_URI=mongodb://localhost:27017/zipdrop

# Encryption (DO NOT CHANGE EXISTING KEY)
ENCRYPTION_MASTER_KEY=<your-existing-base64-encoded-32-byte-key>

# Local Storage
STORAGE_ROOT=/var/lib/zipdrop/storage
MAX_FILE_SIZE=1000000000
STORAGE_QUOTA=100000000000
UPLOAD_TIMEOUT=3600000
DOWNLOAD_TIMEOUT=3600000
MAX_CONCURRENT_UPLOADS=3
MAX_CONCURRENT_DOWNLOADS=5
MAX_CONCURRENT_PROCESSING_JOBS=2
CLEANUP_INTERVAL=30000
PARTIAL_UPLOAD_MAX_AGE=3600000
MIN_FREE_DISK_BYTES=20000000000

# Legacy Supabase (for migration period only)
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your-service-role-key
SUPABASE_BUCKET=zipdrop-files

# Frontend URL
NEXT_PUBLIC_API_URL=https://api.getzipdrop.com
EOF

echo "=== Setup Complete ==="
echo "Storage root: $STORAGE_ROOT"
echo "Service user: $SERVICE_USER"
echo ""
echo "Next steps:"
echo "1. Copy /etc/zipdrop/backend.env.template to /etc/zipdrop/backend.env"
echo "2. Fill in your actual values (especially ENCRYPTION_MASTER_KEY)"
echo "3. Deploy Docker Compose: docker compose -f /path/to/compose.yaml up -d"
echo "4. Configure SSL with Let's Encrypt: certbot --nginx -d api.getzipdrop.com"
echo "5. Verify Nginx config: nginx -t && systemctl reload nginx"