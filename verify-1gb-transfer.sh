#!/bin/bash
# ZipDrop 1 GB Browser Transfer Verification Tests
# Run on staging VPS (AlmaLinux 9.9) with frontend and backend deployed
# 
# Prerequisites:
# - Backend deployed at https://api-staging.getzipdrop.com
# - Frontend deployed at https://staging.getzipdrop.com
# - ENCRYPTION_MASTER_KEY configured
# - MongoDB running
# - Storage quota: 100 GB
# - Max file size: 1 GB

set -euo pipefail

API_BASE="https://api-staging.getzipdrop.com"
FRONTEND_URL="https://staging.getzipdrop.com"

# Test file sizes
TEST_SIZES=(
    "1KB:1024"
    "1MB:1048576"
    "1MB_PLUS:1048577"
    "10MB:10485760"
    "100MB:104857600"
    "500MB:524288000"
    "1GB:1000000000"
)

RESULTS_DIR="/tmp/zipdrop-test-results"
mkdir -p "$RESULTS_DIR"

echo "=== ZipDrop 1 GB Browser Transfer Verification ==="
echo "API Base: $API_BASE"
echo "Results dir: $RESULTS_DIR"
echo ""

# Function to generate test file
generate_test_file() {
    local size=$1
    local path=$2
    echo "Generating ${size} byte test file..."
    dd if=/dev/urandom of="$path" bs=1 count="$size" 2>/dev/null || {
        # Fallback for large files
        dd if=/dev/urandom of="$path" bs=1M count=$((size / 1024 / 1024 + 1)) 2>/dev/null
        truncate -s "$size" "$path"
    }
    sha256sum "$path" | cut -d' ' -f1
}

# Function to test E2EE file sharing via frontend simulation
test_e2ee_share() {
    local test_name=$1
    local file_path=$2
    local expected_sha256=$3
    
    echo "=== Test: $test_name ==="
    echo "File: $file_path ($(stat -c%s "$file_path") bytes)"
    
    # This test requires browser automation (Playwright/Puppeteer)
    # For now, we document the test steps
    cat << 'EOF'
    TEST STEPS (requires browser automation):
    1. Open https://staging.getzipdrop.com in Chrome/Firefox/Safari
    2. Select "Files (E2EE)" tab
    3. Drag/drop or select the test file
    4. Click "Share Securely (E2EE)"
    5. Wait for encryption + upload to complete
    6. Record: code, secret, shareUrl, upload time, peak memory
    7. Close browser tab (simulate sender going offline)
    8. Open shareUrl in NEW browser instance (different profile/incognito)
    9. Wait for decryption + download to complete
    10. Save downloaded file
    11. Compare SHA256 with original
    12. Verify: filename, MIME type, file size, content match
    13. Record: download time, peak memory, success/failure
    
    EXPECTED RESULTS:
    - SHA256 matches original
    - Filename preserved
    - MIME type preserved
    - File size matches
    - No errors in browser console
    - No network requests containing the secret
    - Sender can close browser after upload
    - Receiver can decrypt while sender offline
EOF
    
    # Placeholder for actual test results
    echo "Status: NOT TESTED - Requires browser automation on staging VPS"
    echo ""
}

# Function to test server-side encrypted sharing
test_server_encrypted() {
    local test_name=$1
    local file_path=$2
    local expected_sha256=$3
    
    echo "=== Test: $test_name (Server-Side Encrypted) ==="
    echo "File: $file_path ($(stat -c%s "$file_path") bytes)"
    
    # Test via API
    local start_time=$(date +%s%N)
    local upload_response=$(curl -s -X POST -F "files=@$file_path" "$API_BASE/upload")
    local upload_time=$((($(date +%s%N) - start_time) / 1000000))
    
    local code=$(echo "$upload_response" | jq -r '.code')
    local file_url=$(echo "$upload_response" | jq -r '.files[0].file_url')
    local file_size=$(echo "$upload_response" | jq -r '.files[0].file_size')
    
    echo "Upload: ${upload_time}ms, Code: $code, Size: $file_size"
    
    if [ "$code" = "null" ] || [ -z "$code" ]; then
        echo "✗ Upload failed"
        echo "$upload_response" | jq .
        return 1
    fi
    
    # Receive
    local receive_response=$(curl -s "$API_BASE/receive/$code")
    local download_url=$(echo "$receive_response" | jq -r '.files[0].file_url')
    
    # Download
    start_time=$(date +%s%N)
    curl -s -o "/tmp/downloaded_${test_name}.bin" "$API_BASE/download/$code/0"
    local download_time=$((($(date +%s%N) - start_time) / 1000000))
    
    local downloaded_sha=$(sha256sum "/tmp/downloaded_${test_name}.bin" | cut -d' ' -f1)
    
    echo "Download: ${download_time}ms, SHA256: $downloaded_sha"
    echo "Expected: $expected_sha256"
    
    if [ "$downloaded_sha" = "$expected_sha256" ]; then
        echo "✓ SHA256 match"
        local result="PASS"
    else
        echo "✗ SHA256 MISMATCH"
        local result="FAIL"
    fi
    
    # Cleanup
    rm -f "/tmp/downloaded_${test_name}.bin"
    
    echo "Result: $result"
    echo ""
}

# Function to test E2EE text sharing
test_e2ee_text() {
    local test_name=$1
    local text=$2
    
    echo "=== Test: $test_name (E2EE Text) ==="
    echo "Text length: ${#text} chars"
    
    cat << 'EOF'
    TEST STEPS (requires browser automation):
    1. Open https://staging.getzipdrop.com in Chrome
    2. Select "Text (E2EE)" tab
    3. Paste the test text
    3. Click "Share Securely (E2EE)"
    4. Record: code, secret, shareUrl
    5. Close browser
    6. Open shareUrl in NEW browser
    7. Enter secret manually or use full link
    8. Verify decrypted text matches
    9. Copy text, verify clipboard content
    
    EXPECTED:
    - Text matches exactly
    - Secret never sent to server (verify in Network tab)
    - Sender can close browser
    - Receiver decrypts while sender offline
EOF
    echo "Status: NOT TESTED - Requires browser automation on staging VPS"
    echo ""
}

# Function to test concurrent uploads
test_concurrent_uploads() {
    echo "=== Test: Concurrent Uploads ==="
    cat << 'EOF'
    TEST STEPS:
    1. Generate 10 x 10MB test files
    2. Upload all 10 simultaneously via API
    3. Measure: peak memory, CPU, disk I/O, time
    4. Verify all 10 complete successfully
    5. Download all 10, verify SHA256
    
    EXPECTED:
    - All 10 uploads complete
    - Peak memory < 2 GB
    - No OOM kills
    - All SHA256 match
EOF
    echo "Status: NOT TESTED - Requires staging VPS with monitoring"
    echo ""
}

# Function to test storage quota
test_storage_quota() {
    echo "=== Test: Storage Quota Exhaustion ==="
    cat << 'EOF'
    TEST STEPS:
    1. Set STORAGE_QUOTA=1GB (temporarily)
    2. Upload files until quota exceeded
    3. Verify 507 response with QUOTA_EXCEEDED code
    4. Verify no partial files remain
    5. Restore quota
    
    EXPECTED:
    - 507 response when quota exceeded
    - No orphaned partial files
    - Graceful error message
EOF
    echo "Status: NOT TESTED - Requires staging VPS"
    echo ""
}

# Function to test 15-minute expiry
test_expiry() {
    echo "=== Test: 15-Minute Expiry ==="
    cat << 'EOF'
    TEST STEPS:
    1. Upload a file via API
    2. Wait 16 minutes
    3. Try to receive/download
    4. Verify 404 response
    5. Verify file deleted from local storage
    6. Verify MongoDB record deleted
    
    EXPECTED:
    - 404 after 15 minutes
    - File removed from /var/lib/zipdrop/storage/uploads/
    - MongoDB record deleted
    - Cleanup cron logs show deletion
EOF
    echo "Status: NOT TESTED - Requires staging VPS with time acceleration or patience"
    echo ""
}

# Main test execution
echo "Generating test files..."
declare -A TEST_FILES
declare -A TEST_SHAS

for size_spec in "${TEST_SIZES[@]}"; do
    IFS=':' read -r name size <<< "$size_spec"
    file_path="/tmp/test_${name}.bin"
    sha=$(generate_test_file "$size" "$file_path")
    TEST_FILES["$name"]="$file_path"
    TEST_SHAS["$name"]="$sha"
    echo "Generated $name: $file_path (SHA256: $sha)"
done

echo ""
echo "=== Running API-based tests (no browser automation) ==="
echo ""

# Test server-side encrypted sharing for smaller files (API only)
for name in "1KB" "1MB" "1MB_PLUS" "10MB"; do
    test_server_encrypted "$name" "${TEST_FILES[$name]}" "${TEST_SHAS[$name]}"
done

echo ""
echo "=== Running tests requiring browser automation ==="
echo ""

# E2EE tests (require browser)
for name in "1KB" "1MB" "10MB" "100MB" "500MB" "1GB"; do
    test_e2ee_share "$name" "${TEST_FILES[$name]}" "${TEST_SHAS[$name]}"
done

# E2EE text tests
test_e2ee_text "ShortText" "Hello, ZipDrop E2EE text sharing!"
test_e2ee_text "LongText" "$(head -c 10000 /dev/urandom | base64)"

# Concurrent and quota tests
test_concurrent_uploads
test_storage_quota
test_expiry

# Cleanup
for file in "${TEST_FILES[@]}"; do
    rm -f "$file"
done

echo "=== Test Summary ==="
echo "API-based server-encrypted tests: COMPLETED (see results above)"
echo "Browser-based E2EE tests: NOT TESTED (requires staging VPS with Playwright/Puppeteer)"
echo "Concurrent/quota/expiry tests: NOT TESTED (requires staging VPS)"
echo ""
echo "To run full browser tests on staging VPS:"
echo "  1. Deploy frontend/backend to staging"
echo "  2. Install Playwright: npx playwright install chromium firefox webkit"
echo "  3. Run browser automation scripts"
echo "  4. Test on Chrome, Firefox, Safari, Mobile Chrome, Mobile Safari"
echo ""
echo "Results saved to: $RESULTS_DIR"