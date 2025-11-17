#!/bin/bash

# Get admin credentials from environment or use defaults
ADMIN_EMAIL="${ADMIN_EMAIL:-admin@prompt-machine.com}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-admin123}"

echo "Logging in as admin..."

# Login to get token
LOGIN_RESPONSE=$(curl -s -X POST https://api.prompt-machine.com/api/auth/login \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$ADMIN_EMAIL\",\"password\":\"$ADMIN_PASSWORD\"}")

TOKEN=$(echo $LOGIN_RESPONSE | grep -o '"token":"[^"]*"' | cut -d'"' -f4)

if [ -z "$TOKEN" ]; then
    echo "Failed to login. Response:"
    echo $LOGIN_RESPONSE
    exit 1
fi

echo "Successfully logged in. Token obtained."
echo ""
echo "Getting CSRF token..."

# Get CSRF token
CSRF_RESPONSE=$(curl -s https://api.prompt-machine.com/api/auth/csrf-token \
  -H "Authorization: Bearer $TOKEN")

CSRF_TOKEN=$(echo $CSRF_RESPONSE | grep -o '"csrfToken":"[^"]*"' | cut -d'"' -f4)

if [ -z "$CSRF_TOKEN" ]; then
    echo "Failed to get CSRF token. Response:"
    echo $CSRF_RESPONSE
    exit 1
fi

echo "CSRF token obtained."
echo ""
echo "Starting bulk description update..."
echo "This may take a while depending on the number of tools..."
echo ""

# Call the update endpoint with CSRF token
UPDATE_RESPONSE=$(curl -s -X POST https://api.prompt-machine.com/api/prompt-engineer/enhanced-demo/update-all-descriptions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -H "x-csrf-token: $CSRF_TOKEN")

echo "Response:"
echo $UPDATE_RESPONSE | python3 -m json.tool 2>/dev/null || echo $UPDATE_RESPONSE

echo ""
echo "Update complete!"
