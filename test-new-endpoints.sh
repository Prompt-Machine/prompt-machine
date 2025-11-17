#!/bin/bash

# Test script for new Enhanced Demo endpoints
# This tests the three new endpoints we just implemented

API_URL="http://localhost:3001"

# Colors for output
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${YELLOW}Testing New Enhanced Demo Endpoints${NC}"
echo "=========================================="

# Get auth token (you'll need to replace with actual credentials)
echo -e "\n${YELLOW}Step 1: Getting authentication token...${NC}"
TOKEN_RESPONSE=$(curl -s -X POST "$API_URL/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@prompt-machine.com","password":"Uhr4ryPWey"}')

TOKEN=$(echo $TOKEN_RESPONSE | grep -o '"token":"[^"]*' | cut -d'"' -f4)

if [ -z "$TOKEN" ]; then
    echo -e "${RED}❌ Failed to get authentication token${NC}"
    echo "Response: $TOKEN_RESPONSE"
    exit 1
fi

echo -e "${GREEN}✓ Authentication successful${NC}"

# Get CSRF token
echo -e "\n${YELLOW}Step 1.5: Getting CSRF token...${NC}"
CSRF_RESPONSE=$(curl -s "$API_URL/api/auth/csrf-token")
CSRF_TOKEN=$(echo $CSRF_RESPONSE | grep -o '"csrfToken":"[^"]*' | cut -d'"' -f4)

if [ -z "$CSRF_TOKEN" ]; then
    echo -e "${RED}❌ Failed to get CSRF token${NC}"
    echo "Response: $CSRF_RESPONSE"
    exit 1
fi

echo -e "${GREEN}✓ CSRF token obtained${NC}"

# Test 1: Suggest Fields Endpoint
echo -e "\n${YELLOW}Step 2: Testing suggest-fields endpoint...${NC}"
SUGGEST_RESPONSE=$(curl -s -X POST "$API_URL/api/prompt-engineer/enhanced-demo/suggest-fields" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -H "x-csrf-token: $CSRF_TOKEN" \
  -d '{
    "description": "A business idea validation tool that analyzes startup concepts",
    "existingFields": [
      {"label": "Business Idea", "type": "textarea", "helpText": "Describe your business idea"}
    ],
    "toolType": "business"
  }')

if echo "$SUGGEST_RESPONSE" | grep -q '"success":true'; then
    FIELD_COUNT=$(echo "$SUGGEST_RESPONSE" | grep -o '"suggestedFields":\[' | wc -l)
    echo -e "${GREEN}✓ suggest-fields endpoint working${NC}"
    echo "Response preview:"
    echo "$SUGGEST_RESPONSE" | head -c 500
    echo "..."
else
    echo -e "${RED}❌ suggest-fields endpoint failed${NC}"
    echo "Response: $SUGGEST_RESPONSE"
fi

# Test 2: Create Custom Field Endpoint
echo -e "\n${YELLOW}Step 3: Testing create-custom-field endpoint...${NC}"
CUSTOM_RESPONSE=$(curl -s -X POST "$API_URL/api/prompt-engineer/enhanced-demo/create-custom-field" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -H "x-csrf-token: $CSRF_TOKEN" \
  -d '{
    "toolDescription": "A content generator for social media posts",
    "fieldSuggestion": "A dropdown where users can select the platform (Twitter, LinkedIn, Facebook, Instagram)",
    "isPremium": false,
    "existingFields": []
  }')

if echo "$CUSTOM_RESPONSE" | grep -q '"success":true'; then
    echo -e "${GREEN}✓ create-custom-field endpoint working${NC}"
    echo "Response preview:"
    echo "$CUSTOM_RESPONSE" | head -c 500
    echo "..."
else
    echo -e "${RED}❌ create-custom-field endpoint failed${NC}"
    echo "Response: $CUSTOM_RESPONSE"
fi

# Test 3: Generate Layered with PDF Download
echo -e "\n${YELLOW}Step 4: Testing generate-layered with enablePdfDownload...${NC}"
GENERATE_RESPONSE=$(curl -s -X POST "$API_URL/api/prompt-engineer/enhanced-demo/generate-layered" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -H "x-csrf-token: $CSRF_TOKEN" \
  -d '{
    "name": "Test Tool PDF Export",
    "description": "A test tool to verify PDF download feature",
    "architecture": {"approach": "multi-layered", "layers": 2, "category": "utility"},
    "fields": [
      {"label": "Input Text", "name": "input_text", "type": "text", "required": true, "helpText": "Enter your text"}
    ],
    "enableCalculations": false,
    "enableMonetization": false,
    "enablePublicGallery": false,
    "enablePdfDownload": true
  }')

if echo "$GENERATE_RESPONSE" | grep -q '"success":true'; then
    PROJECT_ID=$(echo "$GENERATE_RESPONSE" | grep -o '"id":"[^"]*' | head -1 | cut -d'"' -f4)
    echo -e "${GREEN}✓ generate-layered endpoint working with PDF download${NC}"
    echo "Project ID: $PROJECT_ID"

    # Verify PDF download was saved in metadata
    if echo "$GENERATE_RESPONSE" | grep -q 'enable_pdf_download'; then
        echo -e "${GREEN}✓ PDF download setting saved in metadata${NC}"
    fi

    # Clean up test project
    if [ ! -z "$PROJECT_ID" ]; then
        echo -e "\n${YELLOW}Cleaning up test project...${NC}"
        DELETE_RESPONSE=$(curl -s -X DELETE "$API_URL/api/prompt-engineer/enhanced-demo/tools/$PROJECT_ID" \
          -H "Authorization: Bearer $TOKEN")
        if echo "$DELETE_RESPONSE" | grep -q '"success":true'; then
            echo -e "${GREEN}✓ Test project cleaned up${NC}"
        fi
    fi
else
    echo -e "${RED}❌ generate-layered endpoint failed${NC}"
    echo "Response: $GENERATE_RESPONSE"
fi

echo -e "\n${GREEN}========================================${NC}"
echo -e "${GREEN}All tests completed!${NC}"
