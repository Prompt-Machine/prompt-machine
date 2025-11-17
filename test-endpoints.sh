#!/bin/bash
# Test API endpoints

# Get token
TOKEN=$(curl -s -X POST "http://localhost:3001/api/auth/login" -H "Content-Type: application/json" -d '{"email":"admin@prompt-machine.com","password":"TestAdmin123!"}' | jq -r '.token')

echo "Token: ${TOKEN:0:30}..."
echo ""

# Test 1: Enhanced Demo /tools with scope=own
echo "===== Test 1: Enhanced Demo /tools (scope=own) ====="
curl -s "http://localhost:3001/api/prompt-engineer/enhanced-demo/tools?scope=own&limit=20" \
  -H "Authorization: Bearer $TOKEN" | jq '{success: .success, total: .data.pagination.total, shown: (.data.tools | length)}'
echo ""

# Test 2: Enhanced Demo /tools with scope=managed
echo "===== Test 2: Enhanced Demo /tools (scope=managed) ====="
curl -s "http://localhost:3001/api/prompt-engineer/enhanced-demo/tools?scope=managed&limit=20" \
  -H "Authorization: Bearer $TOKEN" | jq '{success: .success, total: .data.pagination.total, shown: (.data.tools | length)}'
echo ""

# Test 3: Main /api/tools
echo "===== Test 3: Main /api/tools ====="
curl -s "http://localhost:3001/api/tools?limit=20" \
  -H "Authorization: Bearer $TOKEN" | jq '{success: .success, total: .pagination.total, shown: (.tools | length)}'
echo ""

# Test 4: Tool privacy breakdown
echo "===== Test 4: Tool Privacy Breakdown ====="
curl -s "http://localhost:3001/api/prompt-engineer/enhanced-demo/tools?scope=managed&limit=20" \
  -H "Authorization: Bearer $TOKEN" | jq '[.data.tools[] | {id, name, is_published}] | {total: length, published: [.[] | select(.is_published == true)] | length, unpublished: [.[] | select(.is_published == false)] | length}'
echo ""

# Test 5: AI Description Generation
echo "===== Test 5: AI Description Generation ====="
curl -s -X POST "http://localhost:3001/api/prompt-engineer/enhanced-demo/generate-public-description" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"Test Tool","description":"A simple test tool"}' | jq '{success, description_length: (.publicDescription | length)}'
echo ""

echo "All tests completed!"
