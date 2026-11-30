# ZipDrop Nginx Configuration for 1 GB Streaming Uploads
# Place this in /etc/nginx/sites-available/zipdrop (or your site config)

# ============================================================
# UPLOAD ENDPOINT - Exact 1 GB multipart streaming support
# ============================================================
location /api/upload {
    # Allow exactly 1 GB request body (1,000,000,000 bytes)
    # 1g = 1073741824 bytes (provides ~73 MB headroom for multipart overhead)
    client_max_body_size 1g;

    # Critical: Disable proxy buffering so large files stream directly to backend
    # without Nginx creating temporary files in /var/lib/nginx/body
    proxy_request_buffering off;
    proxy_buffering off;

    # Timeouts for 1 GB transfer (adjust based on network)
    client_body_timeout 3600s;    # Allow up to 1 hour for client to send body
    proxy_send_timeout 3600s;     # Allow up to 1 hour to send to backend
    proxy_read_timeout 3600s;     # Allow up to 1 hour to read from backend

    # Pass through to backend (running on port 5000)
    proxy_pass http://127.0.0.1:5000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;

    # Preserve multipart boundary for streaming
    proxy_set_header Content-Type $content_type;

    # Disable any request body size limit on this specific location
    # (already set by client_max_body_size 1g above)
}

# ============================================================
# E2EE CHUNKED UPLOAD ENDPOINTS - Already support large files
# ============================================================
location /api/upload-session {
    client_max_body_size 10m;   # Small JSON payload
    proxy_pass http://127.0.0.1:5000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}

location /api/upload-chunk/ {
    client_max_body_size 5m;    # Individual chunks (max 4MB + overhead)
    proxy_request_buffering off;
    proxy_buffering off;
    proxy_pass http://127.0.0.1:5000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}

location /api/upload-finalize/ {
    client_max_body_size 10m;
    proxy_pass http://127.0.0.1:5000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}

# ============================================================
# DOWNLOAD ENDPOINTS - Stream large files without buffering
# ============================================================
location /api/download/ {
    proxy_buffering off;
    proxy_cache off;
    proxy_pass http://127.0.0.1:5000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    
    # Allow long-lived download connections
    proxy_read_timeout 3600s;
    proxy_send_timeout 3600s;
}

location /api/download-zip/ {
    proxy_buffering off;
    proxy_cache off;
    proxy_pass http://127.0.0.1:5000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 3600s;
    proxy_send_timeout 3600s;
}

location /api/download-e2ee/ {
    proxy_buffering off;
    proxy_cache off;
    proxy_pass http://127.0.0.1:5000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 3600s;
    proxy_send_timeout 3600s;
}

# ============================================================
# ALL OTHER API ROUTES - Standard limits retained
# ============================================================
location /api/ {
    client_max_body_size 10m;   # Default for JSON/small payloads
    proxy_pass http://127.0.0.1:5000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 60s;
    proxy_send_timeout 60s;
}

# ============================================================
# FRONTEND - Static assets and Next.js
# ============================================================
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 60s;
    proxy_send_timeout 60s;
}

# ============================================================
# KEY POINTS
# ============================================================
# 1. Only /api/upload gets client_max_body_size 1g
# 2. proxy_request_buffering off + proxy_buffering off prevents Nginx temp files
# 3. All other routes retain standard 10m limit (security)
# 4. Timeouts extended only where needed (upload/download)
# 5. E2EE chunked protocol works unchanged (already streams chunks)
# 6. Backend streaming upload handler reserves worst-case quota upfront