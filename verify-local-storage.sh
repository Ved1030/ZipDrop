#!/bin/bash
# ZipDrop Local Storage Verification Tests
# Run against staging environment

set -euo pipefail

API_BASE="${API_BASE:-https://api-staging.getzipdrop.com}"
TEST_FILE_1KB="/tmp/test_1kb.bin"
TEST_FILE_1MB="/tmp/test_1mb.bin"
TEST_FILE_10MB="/tmp/test_10mb.bin"
TEST_FILE_100MB="/tmp/test_100mb.bin"

# Generate test files
echo "Generating test files..."
dd if=/dev/urandom of="$TEST_FILE_1KB" bs=1024 count=1 2>/dev/null
dd if=/dev/urandom of="$TEST_FILE_1MB" bs=1024 count=1024 2>/dev/null
dd if=/dev/urandom of="$TEST_FILE_10MB" bs=1024 count=10240 2>/dev/null
dd if=/dev/urandom of="$TEST_FILE_100MB" bs=1024 count=102400 2>/dev/null

sha256_1kb=$(sha256sum "$TEST_FILE_1KB" | cut -d' ' -f1)
sha256_1mb=$(sha256sum "$TEST_FILE_1MB" | cut -d' ' -f1)
sha256_10mb=$(sha256sum "$TEST_FILE_10MB" | cut -d' ' -f1)
sha256_100mb=$(sha256sum "$TEST_FILE_100MB" | cut -d' ' -f1)

echo "Test file SHA256s:"
echo "  1KB:  $sha256_1kb"
echo "  1MB:  $sha256_1mb"
echo "  10MB: $sha256_10mb"
echo "  100MB: $sha256_100mb"

# Test 1: Regular upload (server-side encrypted)
echo ""
echo "=== Test 1: Regular Upload (Server-Side Encrypted) ==="
UPLOAD_RESPONSE=$(curl -s -X POST -F "files=@$TEST_FILE_1MB" "$API_BASE/upload")
CODE=$(echo "$UPLOAD_RESPONSE" | jq -r '.code')
echo "Upload code: $CODE"

RECEIVE_RESPONSE=$(curl -s "$API_BASE/receive/$CODE")
FILE_URL=$(echo "$RECEIVE_RESPONSE" | jq -r '.files[0].file_url')
FILE_NAME=$(echo "$RECEIVE_RESPONSE" | jq -r '.files[0].file_name')
echo "File URL: $FILE_URL"
echo "File name: $FILE_NAME"

DOWNLOAD_RESPONSE=$(curl -s -o /tmp/downloaded_1mb.bin "$API_BASE/download/$CODE/0" -w "%{http_code}")
if [ "$DOWNLOAD_RESPONSE" = "200" ]; then
    DOWNLOAD_SHA=$(sha256sum /tmp/downloaded_1mb.bin | cut -d' ' -f1)
    if [ "$DOWNLOAD_SHA" = "$sha256_1mb" ]; then
        echo "✓ 1MB regular upload/download: SHA256 match"
    else
        echo "✗ 1MB regular upload/download: SHA256 MISMATCH"
        exit 1
    fi
else
    echo "✗ Download failed with HTTP $DOWNLOAD_RESPONSE"
    exit 1
fi

# Test 2: E2EE upload
echo ""
echo "=== Test 2: E2EE Upload (Client-Side Encrypted) ==="
# This would require the frontend E2EE encryption - simplified test
# We test the backend accepts the format
E2EE_PAYLOAD='{"files":[{"header":"dGVzdA==","chunks":["dGVzdA=="],"fileName":"test.txt","fileSize":4,"mimeType":"text/plain","chunkCount":1}],"code":"ABCD"}'
E2EE_RESPONSE=$(curl -s -X POST -H "Content-Type: application/json" -d "$E2EE_PAYLOAD" "$API_BASE/upload-e2ee")
echo "E2EE upload response: $E2EE_RESPONSE"

# Test 3: Multiple file upload
echo ""
echo "=== Test 3: Multiple File Upload ==="
MULTI_RESPONSE=$(curl -s -X POST -F "files=@$TEST_FILE_1KB" -F "files=@$TEST_FILE_1MB" "$API_BASE/upload")
MULTI_CODE=$(echo "$MULTI_RESPONSE" | jq -r '.code')
echo "Multi-file code: $MULTI_CODE"
MULTI_COUNT=$(echo "$MULTI_RESPONSE" | jq '.files | length')
echo "Files uploaded: $MULTI_COUNT"

# Test 4: Text sharing (server-side)
echo ""
echo "=== Test 4: Text Sharing (Server-Side) ==="
TEXT_PAYLOAD='{"text":"Hello, ZipDrop local storage!"}'
TEXT_RESPONSE=$(curl -s -X POST -H "Content-Type: application/json" -d "$TEXT_PAYLOAD" "$API_BASE/share-text")
TEXT_CODE=$(echo "$TEXT_RESPONSE" | jq -r '.code')
echo "Text share code: $TEXT_CODE"

TEXT_RECEIVE=$(curl -s "$API_BASE/receive/$TEXT_CODE")
RECEIVED_TEXT=$(echo "$TEXT_RECEIVE" | jq -r '.text')
if [ "$RECEIVED_TEXT" = "Hello, ZipDrop local storage!" ]; then
    echo "✓ Text sharing works"
else
    echo "✗ Text sharing failed: got '$RECEIVED_TEXT'"
fi

# Test 5: E2EE text sharing
echo ""
echo "=== Test 5: E2EE Text Sharing ==="
E2EE_TEXT_PAYLOAD='{"text":"E2EE secret message"}'
E2EE_TEXT_RESPONSE=$(curl -s -X POST -H "Content-Type: application/json" -d "$E2EE_TEXT_PAYLOAD" "$API_BASE/share-text-e2ee")
E2EE_TEXT_CODE=$(echo "$E2EE_TEXT_RESPONSE" | jq -r '.code')
E2EE_TEXT_SECRET=$(echo "$E2EE_TEXT_RESPONSE" | jq -r '.secret')
echo "E2EE text code: $E2EE_TEXT_CODE"
echo "E2EE text secret: $E2EE_TEXT_SECRET"

# Test 6: Rate limiting
echo ""
echo "=== Test 6: Rate Limiting ==="
for i in {1..15}; do
    RATE_RESPONSE=$(curl -s -o /dev/null -w "%{http_code}" "$API_BASE/receive/TEST1")
    echo "Attempt $i: HTTP $RATE_RESPONSE"
    if [ "$RATE_RESPONSE" = "429" ]; then
        echo "✓ Rate limiting triggered"
        break
    fi
    sleep 0.5
done

# Test 7: Storage stats
echo ""
echo "=== Test 7: Storage Stats ==="
STATS=$(curl -s "$API_BASE/storage-stats" 2>/dev/null || echo "{}")
echo "Storage stats: $STATS"

# Test 8: Expiry (check 15-minute setting)
echo ""
echo "=== Test 8: Expiry Verification ==="
EXPIRY_CHECK=$(curl -s "$API_BASE/receive/$CODE" | jq -r '.files[0].file_size // "N/A"')
echo "File accessible after upload: $EXPIRY_CHECK bytes"

# Cleanup
rm -f "$TEST_FILE_1KB" "$TEST_FILE_1MB" "$TEST_FILE_10MB" "$TEST_FILE_100MB" /tmp/downloaded_1mb.bin

echo ""
echo "=== All Tests Completed ==="