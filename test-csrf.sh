#!/bin/bash
# Test AI description generation with CSRF token

TOKEN=$(curl -s -X POST "http://localhost:3001/api/auth/login" -H "Content-Type: application/json" -d '{"email":"admin@prompt-machine.com","password":"TestAdmin123!"}' | jq -r '.token')

echo "Token obtained"

# Get CSRF token
CSRF_TOKEN=$(curl -s "http://localhost:3001/api/auth/csrf-token" -H "Authorization: Bearer $TOKEN" | jq -r '.csrfToken')

echo "CSRF Token: ${CSRF_TOKEN:0:20}..."
echo ""

# Test with CSRF token
echo "Testing AI description generation with CSRF protection..."
RESULT=$(curl -s -X POST "http://localhost:3001/api/prompt-engineer/enhanced-demo/generate-public-description" \
  -H "Authorization: Bearer $TOKEN" \
  -H "x-csrf-token: $CSRF_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"Test Tool","description":"A simple test tool for testing"}')

echo "$RESULT" | jq '{success, has_description: (.publicDescription != null)}'
echo ""
echo "Generated description:"
echo "$RESULT" | jq -r '.publicDescription'
