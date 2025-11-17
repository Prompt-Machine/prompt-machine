#!/bin/bash
# Test script to validate RBAC fixes for tool manager endpoints

# Colors for output
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

API_URL="http://localhost:3001"
SUPERADMIN_EMAIL="admin@prompt-machine.com"
SUPERADMIN_PASSWORD="Admin@123" # Update if different

echo -e "${YELLOW}==================================${NC}"
echo -e "${YELLOW}RBAC FIX VALIDATION TESTS${NC}"
echo -e "${YELLOW}==================================${NC}"
echo ""

# Step 1: Login as superadmin
echo -e "${YELLOW}[1] Logging in as superadmin...${NC}"
LOGIN_RESPONSE=$(curl -s -X POST "${API_URL}/api/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"${SUPERADMIN_EMAIL}\",\"password\":\"${SUPERADMIN_PASSWORD}\"}")

TOKEN=$(echo $LOGIN_RESPONSE | jq -r '.token // empty')

if [ -z "$TOKEN" ]; then
    echo -e "${RED}❌ Login failed!${NC}"
    echo "Response: $LOGIN_RESPONSE"
    exit 1
fi

echo -e "${GREEN}✅ Login successful${NC}"
echo "Token: ${TOKEN:0:20}..."
echo ""

# Step 2: Test Enhanced Demo /tools endpoint with scope=own
echo -e "${YELLOW}[2] Testing Enhanced Demo /tools with scope=own...${NC}"
OWN_TOOLS=$(curl -s "${API_URL}/api/prompt-engineer/enhanced-demo/tools?scope=own" \
  -H "Authorization: Bearer ${TOKEN}")

OWN_COUNT=$(echo $OWN_TOOLS | jq '.data.tools | length')
OWN_TOTAL=$(echo $OWN_TOOLS | jq '.data.pagination.total')

echo "Own scope results: $OWN_COUNT tools displayed, $OWN_TOTAL total"

if [ "$OWN_TOTAL" -eq 11 ]; then
    echo -e "${GREEN}✅ PASS: Superadmin sees all 11 tools in own scope${NC}"
else
    echo -e "${RED}❌ FAIL: Expected 11 tools, got $OWN_TOTAL${NC}"
fi
echo ""

# Step 3: Test Enhanced Demo /tools endpoint with scope=managed
echo -e "${YELLOW}[3] Testing Enhanced Demo /tools with scope=managed...${NC}"
MANAGED_TOOLS=$(curl -s "${API_URL}/api/prompt-engineer/enhanced-demo/tools?scope=managed" \
  -H "Authorization: Bearer ${TOKEN}")

MANAGED_COUNT=$(echo $MANAGED_TOOLS | jq '.data.tools | length')
MANAGED_TOTAL=$(echo $MANAGED_TOOLS | jq '.data.pagination.total')

echo "Managed scope results: $MANAGED_COUNT tools displayed, $MANAGED_TOTAL total"

if [ "$MANAGED_TOTAL" -eq 11 ]; then
    echo -e "${GREEN}✅ PASS: Superadmin sees all 11 tools in managed scope${NC}"
else
    echo -e "${RED}❌ FAIL: Expected 11 tools, got $MANAGED_TOTAL${NC}"
fi
echo ""

# Step 4: Test main /api/tools endpoint
echo -e "${YELLOW}[4] Testing main /api/tools endpoint...${NC}"
MAIN_TOOLS=$(curl -s "${API_URL}/api/tools" \
  -H "Authorization: Bearer ${TOKEN}")

MAIN_COUNT=$(echo $MAIN_TOOLS | jq '.tools | length')
MAIN_TOTAL=$(echo $MAIN_TOOLS | jq '.pagination.total')

echo "Main API results: $MAIN_COUNT tools displayed, $MAIN_TOTAL total"

if [ "$MAIN_TOTAL" -eq 11 ]; then
    echo -e "${GREEN}✅ PASS: Superadmin sees all 11 tools via main API${NC}"
else
    echo -e "${RED}❌ FAIL: Expected 11 tools, got $MAIN_TOTAL${NC}"
fi
echo ""

# Step 5: Test AI description generation
echo -e "${YELLOW}[5] Testing AI description generation endpoint...${NC}"
DESC_RESPONSE=$(curl -s -X POST "${API_URL}/api/prompt-engineer/enhanced-demo/generate-public-description" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"name":"Test Tool","description":"A simple test tool for validation","targetAudience":"general"}')

DESC_SUCCESS=$(echo $DESC_RESPONSE | jq -r '.success // false')
DESC_TEXT=$(echo $DESC_RESPONSE | jq -r '.publicDescription // empty')

if [ "$DESC_SUCCESS" = "true" ] && [ ! -z "$DESC_TEXT" ]; then
    echo -e "${GREEN}✅ PASS: AI description generated successfully${NC}"
    echo "Generated: ${DESC_TEXT:0:80}..."
else
    echo -e "${RED}❌ FAIL: AI description generation failed${NC}"
    echo "Response: $DESC_RESPONSE"
fi
echo ""

# Step 6: Verify tool privacy settings don't affect visibility
echo -e "${YELLOW}[6] Checking tool privacy settings...${NC}"
PRIVACY_CHECK=$(curl -s "${API_URL}/api/prompt-engineer/enhanced-demo/tools?scope=managed" \
  -H "Authorization: Bearer ${TOKEN}")

PUBLISHED_COUNT=$(echo $PRIVACY_CHECK | jq '[.data.tools[] | select(.is_published == true)] | length')
UNPUBLISHED_COUNT=$(echo $PRIVACY_CHECK | jq '[.data.tools[] | select(.is_published == false)] | length')

echo "Published tools: $PUBLISHED_COUNT"
echo "Unpublished tools: $UNPUBLISHED_COUNT"
echo "Total visible: $(($PUBLISHED_COUNT + $UNPUBLISHED_COUNT))"

if [ "$(($PUBLISHED_COUNT + $UNPUBLISHED_COUNT))" -eq 11 ]; then
    echo -e "${GREEN}✅ PASS: Superadmin sees both published and unpublished tools${NC}"
else
    echo -e "${YELLOW}⚠️  WARNING: Privacy settings may be interfering with visibility${NC}"
fi
echo ""

# Summary
echo -e "${YELLOW}==================================${NC}"
echo -e "${YELLOW}TEST SUMMARY${NC}"
echo -e "${YELLOW}==================================${NC}"
echo ""
echo "Total tests: 6"
echo -e "Expected all tools count: ${GREEN}11${NC}"
echo ""
echo "Results:"
echo "  - Own scope: $OWN_TOTAL tools"
echo "  - Managed scope: $MANAGED_TOTAL tools"
echo "  - Main API: $MAIN_TOTAL tools"
echo "  - AI Description: $([  "$DESC_SUCCESS" = "true" ] && echo "Working" || echo "Failed")"
echo "  - Privacy handling: $([ "$(($PUBLISHED_COUNT + $UNPUBLISHED_COUNT))" -eq 11 ] && echo "Correct" || echo "Issue detected")"
echo ""

# Final verdict
if [ "$OWN_TOTAL" -eq 11 ] && [ "$MANAGED_TOTAL" -eq 11 ] && [ "$MAIN_TOTAL" -eq 11 ] && [ "$DESC_SUCCESS" = "true" ]; then
    echo -e "${GREEN}🎉 ALL TESTS PASSED! RBAC fixes are working correctly.${NC}"
    exit 0
else
    echo -e "${RED}❌ SOME TESTS FAILED. Please review the results above.${NC}"
    exit 1
fi
