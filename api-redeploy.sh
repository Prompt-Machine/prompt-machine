#!/bin/bash

ADMIN_EMAIL="${ADMIN_EMAIL:-admin@prompt-machine.com}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-Uhr4ryPWey}"

echo "Logging in..."
LOGIN_RESPONSE=$(curl -s -X POST https://api.prompt-machine.com/api/auth/login \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$ADMIN_EMAIL\",\"password\":\"$ADMIN_PASSWORD\"}")

TOKEN=$(echo $LOGIN_RESPONSE | grep -o '"token":"[^"]*"' | cut -d'"' -f4)

if [ -z "$TOKEN" ]; then
    echo "Failed to login"
    exit 1
fi

echo "Getting deployments..."
DEPLOYMENTS=$(curl -s https://api.prompt-machine.com/api/deployments \
  -H "Authorization: Bearer $TOKEN")

# Extract deployment IDs
IDS=$(echo $DEPLOYMENTS | grep -o '"id":"[^"]*"' | cut -d'"' -f4)

if [ -z "$IDS" ]; then
    echo "No deployments found"
    exit 0
fi

echo "Found deployments. Triggering redeploy for each..."
echo ""

for ID in $IDS; do
    echo "Redeploying $ID..."

    # Get deployment details first
    DEPLOYMENT=$(curl -s https://api.prompt-machine.com/api/deployments/$ID \
      -H "Authorization: Bearer $TOKEN")

    SUBDOMAIN=$(echo $DEPLOYMENT | grep -o '"subdomain":"[^"]*"' | cut -d'"' -f4)
    PROJECT_ID=$(echo $DEPLOYMENT | grep -o '"project_id":"[^"]*"' | cut -d'"' -f4)

    if [ -n "$SUBDOMAIN" ] && [ -n "$PROJECT_ID" ]; then
        echo "  Subdomain: $SUBDOMAIN"
        echo "  Project ID: $PROJECT_ID"

        # Trigger redeploy by creating a new deployment (this will overwrite the existing one)
        REDEPLOY_RESPONSE=$(curl -s -X POST https://api.prompt-machine.com/api/deployments \
          -H "Content-Type: application/json" \
          -H "Authorization: Bearer $TOKEN" \
          -d "{\"project_id\":\"$PROJECT_ID\",\"subdomain\":\"$SUBDOMAIN\",\"ssl_enabled\":true}")

        if echo $REDEPLOY_RESPONSE | grep -q '"success":true'; then
            echo "  ✅ Redeployed successfully"
        else
            echo "  ❌ Failed: $(echo $REDEPLOY_RESPONSE | grep -o '"message":"[^"]*"' | cut -d'"' -f4)"
        fi
    fi

    echo ""
    sleep 2
done

echo "Redeployment complete!"
