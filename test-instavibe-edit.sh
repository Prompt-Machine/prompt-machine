#!/bin/bash
# Test script for InstaVibe edit functionality
# This script verifies the API endpoint returns project data correctly

echo "=========================================="
echo "InstaVibe Edit Functionality Test"
echo "=========================================="
echo ""

# Colors
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if project ID is provided
if [ -z "$1" ]; then
    echo -e "${YELLOW}Usage: $0 <project-id> [auth-token]${NC}"
    echo ""
    echo "Example:"
    echo "  $0 ebc27b6a-ae0c-4995-977c-f29659e37970 your-jwt-token"
    echo ""
    echo "If no token is provided, you'll need to get one from localStorage in your browser."
    exit 1
fi

PROJECT_ID="$1"
TOKEN="$2"

if [ -z "$TOKEN" ]; then
    echo -e "${YELLOW}No token provided. Please provide a JWT token as the second argument.${NC}"
    echo ""
    echo "To get your token:"
    echo "1. Open browser console on prompt-machine.com"
    echo "2. Run: localStorage.getItem('token')"
    echo "3. Copy the token and run this script again with:"
    echo "   $0 $PROJECT_ID <your-token>"
    echo ""
    exit 1
fi

echo "Testing API endpoint..."
echo "Project ID: $PROJECT_ID"
echo ""

# Test the API endpoint
RESPONSE=$(curl -s -w "\n%{http_code}" \
    -H "Authorization: Bearer $TOKEN" \
    -H "Content-Type: application/json" \
    "http://localhost:5000/api/instavibe/projects/$PROJECT_ID")

HTTP_CODE=$(echo "$RESPONSE" | tail -n1)
BODY=$(echo "$RESPONSE" | head -n-1)

echo "HTTP Status: $HTTP_CODE"
echo ""

if [ "$HTTP_CODE" = "200" ]; then
    echo -e "${GREEN}✅ API Response: SUCCESS${NC}"
    echo ""
    echo "Response body:"
    echo "$BODY" | jq '.' 2>/dev/null || echo "$BODY"
    echo ""

    # Check if response has success field
    SUCCESS=$(echo "$BODY" | jq -r '.success' 2>/dev/null)
    if [ "$SUCCESS" = "true" ]; then
        echo -e "${GREEN}✅ Response has success: true${NC}"

        # Check if project data exists
        PROJECT_NAME=$(echo "$BODY" | jq -r '.project.name' 2>/dev/null)
        if [ "$PROJECT_NAME" != "null" ] && [ -n "$PROJECT_NAME" ]; then
            echo -e "${GREEN}✅ Project name found: $PROJECT_NAME${NC}"
        else
            echo -e "${RED}❌ Project name not found in response${NC}"
        fi

        # Check if generated_code exists
        HAS_CODE=$(echo "$BODY" | jq -r '.project.generated_code' 2>/dev/null)
        if [ "$HAS_CODE" != "null" ]; then
            echo -e "${GREEN}✅ Project has generated_code${NC}"

            FINAL_CODE=$(echo "$BODY" | jq -r '.project.generated_code.final' 2>/dev/null)
            if [ "$FINAL_CODE" != "null" ] && [ -n "$FINAL_CODE" ]; then
                CODE_LENGTH=${#FINAL_CODE}
                echo -e "${GREEN}✅ Final code exists (length: $CODE_LENGTH characters)${NC}"
            else
                echo -e "${YELLOW}⚠️  No final code generated yet${NC}"
            fi
        else
            echo -e "${YELLOW}⚠️  Project has no generated_code${NC}"
        fi

        # Check conversation history
        HISTORY=$(echo "$BODY" | jq -r '.project.conversation_history' 2>/dev/null)
        if [ "$HISTORY" != "null" ]; then
            HISTORY_LENGTH=$(echo "$BODY" | jq '.project.conversation_history | length' 2>/dev/null)
            if [ "$HISTORY_LENGTH" -gt 0 ]; then
                echo -e "${GREEN}✅ Conversation history exists ($HISTORY_LENGTH messages)${NC}"
            else
                echo -e "${YELLOW}⚠️  Conversation history is empty${NC}"
            fi
        else
            echo -e "${YELLOW}⚠️  No conversation history${NC}"
        fi

    else
        echo -e "${RED}❌ Response has success: false or missing${NC}"
    fi
elif [ "$HTTP_CODE" = "401" ]; then
    echo -e "${RED}❌ Authentication failed - Invalid or expired token${NC}"
    echo ""
    echo "Response:"
    echo "$BODY" | jq '.' 2>/dev/null || echo "$BODY"
elif [ "$HTTP_CODE" = "404" ]; then
    echo -e "${RED}❌ Project not found${NC}"
    echo ""
    echo "Response:"
    echo "$BODY" | jq '.' 2>/dev/null || echo "$BODY"
else
    echo -e "${RED}❌ Unexpected HTTP status code${NC}"
    echo ""
    echo "Response:"
    echo "$BODY" | jq '.' 2>/dev/null || echo "$BODY"
fi

echo ""
echo "=========================================="
echo "Frontend Fix Verification"
echo "=========================================="
echo ""

# Check that the fix is in place
echo "Checking builder.html for fixes..."

if grep -q "getElementById('app-preview')" /opt/prompt-machine/frontend/instavibe/builder.html; then
    echo -e "${GREEN}✅ Iframe ID fix is present (app-preview)${NC}"
else
    echo -e "${RED}❌ Iframe ID fix not found${NC}"
fi

if grep -q "document.getElementById('info-panel').classList.add('hidden')" /opt/prompt-machine/frontend/instavibe/builder.html; then
    echo -e "${GREEN}✅ Panel visibility toggle fix is present${NC}"
else
    echo -e "${RED}❌ Panel visibility toggle fix not found${NC}"
fi

if grep -q "currentAppId = existingProject.id" /opt/prompt-machine/frontend/instavibe/builder.html; then
    echo -e "${GREEN}✅ currentAppId assignment fix is present${NC}"
else
    echo -e "${RED}❌ currentAppId assignment fix not found${NC}"
fi

if grep -q "\[InstaVibe Edit\]" /opt/prompt-machine/frontend/instavibe/builder.html; then
    echo -e "${GREEN}✅ Enhanced error logging is present${NC}"
else
    echo -e "${RED}❌ Enhanced error logging not found${NC}"
fi

echo ""
echo "=========================================="
echo "Test Complete"
echo "=========================================="
