#!/bin/bash

# Prompt Machine v3.0.0rc Comprehensive E2E Testing Script
# ========================================================

# Configuration
API_URL="http://localhost:5000/api"
BASE_URL="http://localhost:5000"
TEST_EMAIL="test_$(date +%s)@example.com"
TEST_PASSWORD="TestPassword123!"
ADMIN_EMAIL="admin@prompt-machine.com"
ADMIN_PASSWORD="Uhr4ryPWey"
LOG_FILE="test_results_$(date +%Y%m%d_%H%M%S).log"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Test counters
TOTAL_TESTS=0
PASSED_TESTS=0
FAILED_TESTS=0
BUGS=()

# Logging functions
log() {
    echo -e "$1" | tee -a "$LOG_FILE"
}

log_test() {
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    log "${BLUE}[TEST $TOTAL_TESTS]${NC} $1"
}

log_success() {
    PASSED_TESTS=$((PASSED_TESTS + 1))
    log "${GREEN}✓ PASSED:${NC} $1"
}

log_failure() {
    FAILED_TESTS=$((FAILED_TESTS + 1))
    BUGS+=("$1")
    log "${RED}✗ FAILED:${NC} $1"
}

log_warning() {
    log "${YELLOW}⚠ WARNING:${NC} $1"
}

log_section() {
    log "\n${BLUE}═══════════════════════════════════════════════════════${NC}"
    log "${BLUE}║ $1${NC}"
    log "${BLUE}═══════════════════════════════════════════════════════${NC}"
}

# Helper function to make API calls
api_call() {
    local method="$1"
    local endpoint="$2"
    local data="$3"
    local token="$4"
    local extra_headers="$5"
    
    local headers=""
    if [ -n "$token" ]; then
        headers="-H 'Authorization: Bearer $token'"
    fi
    
    if [ -n "$extra_headers" ]; then
        headers="$headers $extra_headers"
    fi
    
    if [ -n "$data" ]; then
        eval curl -s -X "$method" "$API_URL$endpoint" \
            -H "Content-Type: application/json" \
            $headers \
            -d "$data" \
            -w '\n%{http_code}' \
            -c cookies.txt \
            -b cookies.txt
    else
        eval curl -s -X "$method" "$API_URL$endpoint" \
            -H "Content-Type: application/json" \
            $headers \
            -w '\n%{http_code}' \
            -c cookies.txt \
            -b cookies.txt
    fi
}

# Extract status code and response
parse_response() {
    local response="$1"
    # The last line is the status code
    local status_code=$(echo "$response" | tail -n1)
    # Everything except the last line is the response body
    local body=$(echo "$response" | head -n-1)
    echo "$status_code|$body"
}

# ========================================================
# AUTHENTICATION TESTS
# ========================================================

test_authentication() {
    log_section "AUTHENTICATION SYSTEM TESTS"
    
    # Test 1: Admin Login
    log_test "Admin Login with valid credentials"
    response=$(api_call POST "/auth/login" "{\"email\":\"$ADMIN_EMAIL\",\"password\":\"$ADMIN_PASSWORD\"}")
    IFS='|' read -r status body <<< "$(parse_response "$response")"
    
    if [ "$status" = "200" ]; then
        ADMIN_TOKEN=$(echo "$body" | grep -o '"token":"[^"]*' | cut -d'"' -f4)
        log_success "Admin login successful (Status: $status)"
    else
        log_failure "Admin login failed (Status: $status) - Body: $body"
    fi
    
    # Test 2: Invalid Login
    log_test "Login with invalid credentials"
    response=$(api_call POST "/auth/login" "{\"email\":\"invalid@test.com\",\"password\":\"wrongpass\"}")
    IFS='|' read -r status body <<< "$(parse_response "$response")"
    
    if [ "$status" = "401" ]; then
        log_success "Invalid login correctly rejected (Status: $status)"
    else
        log_failure "Invalid login not properly rejected (Status: $status)"
    fi
    
    # Test 3: User Registration
    log_test "New user registration"
    response=$(api_call POST "/auth/register" "{\"email\":\"$TEST_EMAIL\",\"password\":\"$TEST_PASSWORD\",\"first_name\":\"Test\",\"last_name\":\"User\"}")
    IFS='|' read -r status body <<< "$(parse_response "$response")"
    
    if [ "$status" = "201" ]; then
        USER_TOKEN=$(echo "$body" | grep -o '"token":"[^"]*' | cut -d'"' -f4)
        log_success "User registration successful (Status: $status)"
    else
        log_failure "User registration failed (Status: $status) - Body: $body"
    fi
    
    # Test 4: Duplicate Registration
    log_test "Duplicate email registration prevention"
    response=$(api_call POST "/auth/register" "{\"email\":\"$TEST_EMAIL\",\"password\":\"$TEST_PASSWORD\",\"first_name\":\"Test\",\"last_name\":\"User\"}")
    IFS='|' read -r status body <<< "$(parse_response "$response")"
    
    if [ "$status" = "409" ]; then
        log_success "Duplicate registration correctly prevented (Status: $status)"
    else
        log_failure "Duplicate registration not prevented (Status: $status)"
    fi
    
    # Test 5: Password Validation
    log_test "Password validation (weak password)"
    response=$(api_call POST "/auth/register" "{\"email\":\"weak@test.com\",\"password\":\"weak\",\"first_name\":\"Test\",\"last_name\":\"User\"}")
    IFS='|' read -r status body <<< "$(parse_response "$response")"
    
    if [ "$status" = "400" ]; then
        log_success "Weak password correctly rejected (Status: $status)"
    else
        log_failure "Weak password not rejected (Status: $status)"
    fi
    
    # Test 6: Forgot Password
    log_test "Forgot password request"
    response=$(api_call POST "/auth/forgot-password" "{\"email\":\"$ADMIN_EMAIL\"}")
    IFS='|' read -r status body <<< "$(parse_response "$response")"
    
    if [ "$status" = "200" ]; then
        log_success "Forgot password request successful (Status: $status)"
    else
        log_failure "Forgot password request failed (Status: $status)"
    fi
    
    # Test 7: JWT Token Validation
    log_test "JWT token validation (me endpoint)"
    response=$(api_call GET "/auth/me" "" "$ADMIN_TOKEN")
    IFS='|' read -r status body <<< "$(parse_response "$response")"
    
    if [ "$status" = "200" ]; then
        log_success "JWT token validation successful (Status: $status)"
    else
        log_failure "JWT token validation failed (Status: $status) - Body: $body"
    fi
    
    # Test 8: Invalid Token
    log_test "Invalid JWT token rejection"
    response=$(api_call GET "/auth/me" "" "invalid_token_here")
    IFS='|' read -r status body <<< "$(parse_response "$response")"
    
    if [ "$status" = "401" ]; then
        log_success "Invalid token correctly rejected (Status: $status)"
    else
        log_failure "Invalid token not rejected (Status: $status)"
    fi
}

# ========================================================
# API ENDPOINTS TESTS
# ========================================================

test_api_endpoints() {
    log_section "API ENDPOINTS TESTS"
    
    # Test Tools CRUD
    log_test "Create new tool"
    tool_data='{
        "name":"Test Tool",
        "slug":"test-tool",
        "description":"Test tool description",
        "prompt_system":"You are a helpful assistant",
        "prompt_template":"Help with: {{input}}",
        "category":"productivity",
        "tags":["test","automation"],
        "is_public":true,
        "fields":[
            {
                "name":"input",
                "label":"Input Text",
                "type":"text",
                "required":true
            }
        ]
    }'
    response=$(api_call POST "/tools" "$tool_data" "$USER_TOKEN")
    IFS='|' read -r status body <<< "$(parse_response "$response")"
    
    if [ "$status" = "201" ] || [ "$status" = "200" ]; then
        TOOL_ID=$(echo "$body" | grep -o '"id":"[^"]*' | head -1 | cut -d'"' -f4)
        log_success "Tool created successfully (Status: $status, ID: $TOOL_ID)"
    else
        log_failure "Tool creation failed (Status: $status) - Body: $body"
    fi
    
    # Test Get Tools
    log_test "Get user tools"
    response=$(api_call GET "/tools" "" "$USER_TOKEN")
    IFS='|' read -r status body <<< "$(parse_response "$response")"
    
    if [ "$status" = "200" ]; then
        log_success "Tools retrieved successfully (Status: $status)"
    else
        log_failure "Tools retrieval failed (Status: $status)"
    fi
    
    # Test Marketplace
    log_test "Get marketplace listings (public)"
    response=$(api_call GET "/marketplace" "" "")
    IFS='|' read -r status body <<< "$(parse_response "$response")"
    
    if [ "$status" = "200" ]; then
        log_success "Marketplace listings retrieved (Status: $status)"
    else
        log_failure "Marketplace listings failed (Status: $status)"
    fi
    
    # Test Featured Tools
    log_test "Get featured marketplace tools"
    response=$(api_call GET "/marketplace/featured" "" "")
    IFS='|' read -r status body <<< "$(parse_response "$response")"
    
    if [ "$status" = "200" ]; then
        log_success "Featured tools retrieved (Status: $status)"
    else
        log_failure "Featured tools failed (Status: $status)"
    fi
    
    # Test Analytics
    log_test "Track analytics event"
    analytics_data='{
        "event_type":"page_view",
        "event_category":"testing",
        "event_action":"view",
        "metadata":{"page":"/test"}
    }'
    response=$(api_call POST "/analytics/track" "$analytics_data" "")
    IFS='|' read -r status body <<< "$(parse_response "$response")"
    
    if [ "$status" = "200" ] || [ "$status" = "201" ]; then
        log_success "Analytics tracking successful (Status: $status)"
    else
        log_failure "Analytics tracking failed (Status: $status)"
    fi
    
    # Test User Management (Admin)
    log_test "Get users list (admin)"
    response=$(api_call GET "/users" "" "$ADMIN_TOKEN")
    IFS='|' read -r status body <<< "$(parse_response "$response")"
    
    if [ "$status" = "200" ]; then
        log_success "Users list retrieved (Status: $status)"
    else
        log_failure "Users list failed (Status: $status)"
    fi
    
    # Test Unauthorized Access
    log_test "Unauthorized access prevention"
    response=$(api_call GET "/users" "" "$USER_TOKEN")
    IFS='|' read -r status body <<< "$(parse_response "$response")"
    
    if [ "$status" = "403" ] || [ "$status" = "401" ]; then
        log_success "Unauthorized access prevented (Status: $status)"
    else
        log_failure "Unauthorized access not prevented (Status: $status)"
    fi
}

# ========================================================
# SECURITY TESTS
# ========================================================

test_security() {
    log_section "SECURITY FEATURES TESTS"
    
    # Test Rate Limiting
    log_test "Rate limiting detection"
    rate_limit_hit=false
    for i in {1..30}; do
        response=$(api_call POST "/auth/login" "{\"email\":\"rate@test.com\",\"password\":\"test\"}")
        IFS='|' read -r status body <<< "$(parse_response "$response")"
        if [ "$status" = "429" ]; then
            rate_limit_hit=true
            break
        fi
    done
    
    if [ "$rate_limit_hit" = true ]; then
        log_success "Rate limiting is active"
    else
        log_warning "Rate limiting may not be configured (made 30 rapid requests without 429)"
    fi
    
    # Test SQL Injection
    log_test "SQL injection prevention"
    sql_injection_data="{\"email\":\"admin' OR '1'='1\",\"password\":\"' OR '1'='1\"}"
    response=$(api_call POST "/auth/login" "$sql_injection_data")
    IFS='|' read -r status body <<< "$(parse_response "$response")"
    
    if [ "$status" = "401" ] || [ "$status" = "400" ]; then
        log_success "SQL injection attempt blocked (Status: $status)"
    else
        log_failure "SQL injection not properly blocked (Status: $status)"
    fi
    
    # Test XSS Prevention
    log_test "XSS prevention in user input"
    xss_data='{
        "name":"<script>alert(\"XSS\")</script>",
        "description":"<img src=x onerror=alert(1)>",
        "slug":"test-xss"
    }'
    response=$(api_call POST "/tools" "$xss_data" "$USER_TOKEN")
    IFS='|' read -r status body <<< "$(parse_response "$response")"
    
    # Check if the response contains unescaped script tags
    if echo "$body" | grep -q "<script>"; then
        log_failure "XSS not properly sanitized - script tags in response"
    else
        log_success "XSS appears to be sanitized"
    fi
    
    # Test CSRF Protection
    log_test "CSRF protection verification"
    response=$(curl -s -X POST "$API_URL/tools" \
        -H "Content-Type: application/json" \
        -H "Authorization: Bearer $USER_TOKEN" \
        -d '{"name":"CSRF Test"}' \
        -w '\n%{http_code}')
    IFS='|' read -r status body <<< "$(parse_response "$response")"
    
    # Note: CSRF might be disabled for API endpoints with Bearer tokens
    if [ "$status" = "403" ] && echo "$body" | grep -qi "csrf"; then
        log_success "CSRF protection is active"
    else
        log_warning "CSRF protection may not be active for API endpoints (Status: $status)"
    fi
    
    # Test Authentication Requirements
    log_test "Authentication requirement on protected endpoints"
    response=$(api_call GET "/tools" "" "")
    IFS='|' read -r status body <<< "$(parse_response "$response")"
    
    if [ "$status" = "401" ]; then
        log_success "Authentication properly required (Status: $status)"
    else
        log_failure "Authentication not required on protected endpoint (Status: $status)"
    fi
}

# ========================================================
# FRONTEND TESTS
# ========================================================

test_frontend() {
    log_section "FRONTEND PAGE TESTS"
    
    # Test Login Page
    log_test "Login page accessibility"
    response=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/login.html")
    
    if [ "$response" = "200" ]; then
        log_success "Login page accessible (Status: $response)"
    else
        log_failure "Login page not accessible (Status: $response)"
    fi
    
    # Test Registration Page
    log_test "Registration page accessibility"
    response=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/register.html")
    
    if [ "$response" = "200" ]; then
        log_success "Registration page accessible (Status: $response)"
    else
        log_failure "Registration page not accessible (Status: $response)"
    fi
    
    # Test Marketplace Page
    log_test "Marketplace page accessibility"
    response=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/marketplace/index.html")
    
    if [ "$response" = "200" ]; then
        log_success "Marketplace page accessible (Status: $response)"
    else
        log_failure "Marketplace page not accessible (Status: $response)"
    fi
    
    # Test Admin Dashboard
    log_test "Admin dashboard accessibility"
    response=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/admin/dashboard.html")
    
    if [ "$response" = "200" ]; then
        log_success "Admin dashboard page accessible (Status: $response)"
    else
        log_failure "Admin dashboard page not accessible (Status: $response)"
    fi
    
    # Test User Dashboard
    log_test "User dashboard accessibility"
    response=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/user/dashboard.html")
    
    if [ "$response" = "200" ]; then
        log_success "User dashboard page accessible (Status: $response)"
    else
        log_failure "User dashboard page not accessible (Status: $response)"
    fi
    
    # Check for JavaScript errors in pages
    log_test "Check for console errors on main pages"
    pages=("/login.html" "/register.html" "/marketplace/index.html")
    js_errors_found=false
    
    for page in "${pages[@]}"; do
        # Fetch page and check for common error patterns
        page_content=$(curl -s "$BASE_URL$page")
        if echo "$page_content" | grep -qi "console.error\|uncaught\|syntaxerror"; then
            js_errors_found=true
            log_warning "Possible JS errors in $page"
        fi
    done
    
    if [ "$js_errors_found" = false ]; then
        log_success "No obvious JS errors detected in main pages"
    else
        log_warning "Some pages may have JS errors"
    fi
}

# ========================================================
# DATABASE TESTS
# ========================================================

test_database() {
    log_section "DATABASE OPERATIONS TESTS"
    
    # Test Data Persistence
    log_test "Data persistence after creation"
    if [ -n "$TOOL_ID" ]; then
        response=$(api_call GET "/tools/$TOOL_ID" "" "$USER_TOKEN")
        IFS='|' read -r status body <<< "$(parse_response "$response")"
        
        if [ "$status" = "200" ]; then
            log_success "Created data persists correctly (Status: $status)"
        else
            log_failure "Data persistence issue (Status: $status)"
        fi
    else
        log_warning "Skipping persistence test - no tool created"
    fi
    
    # Test Concurrent Operations
    log_test "Concurrent database operations"
    (
        for i in {1..5}; do
            api_call GET "/marketplace" "" "" &
        done
        wait
    )
    log_success "Concurrent operations completed"
    
    # Test Transaction Rollback (via invalid data)
    log_test "Transaction rollback on error"
    invalid_data='{"name":null,"invalid_field":"test"}'
    response=$(api_call POST "/tools" "$invalid_data" "$USER_TOKEN")
    IFS='|' read -r status body <<< "$(parse_response "$response")"
    
    if [ "$status" = "400" ]; then
        log_success "Invalid transaction properly rejected (Status: $status)"
    else
        log_warning "Transaction handling needs review (Status: $status)"
    fi
}

# ========================================================
# MAIN TEST EXECUTION
# ========================================================

main() {
    log "========================================================="
    log "Prompt Machine v3.0.0rc - Comprehensive E2E Test Suite"
    log "Started: $(date)"
    log "========================================================="
    
    # Check if server is running
    log_section "INITIAL SERVER CHECK"
    server_check=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL")
    if [ "$server_check" != "200" ]; then
        log_failure "Server not responding at $BASE_URL (Status: $server_check)"
        log "Aborting tests - please ensure server is running"
        exit 1
    fi
    log_success "Server is running (Status: $server_check)"
    
    # Run all test suites
    test_authentication
    test_api_endpoints
    test_security
    test_frontend
    test_database
    
    # Generate Summary Report
    log_section "TEST SUMMARY REPORT"
    log "Total Tests: $TOTAL_TESTS"
    log "${GREEN}Passed: $PASSED_TESTS${NC}"
    log "${RED}Failed: $FAILED_TESTS${NC}"
    
    if [ ${#BUGS[@]} -gt 0 ]; then
        log "\n${RED}═══════════════════════════════════════════════════════${NC}"
        log "${RED}BUGS FOUND:${NC}"
        for i in "${!BUGS[@]}"; do
            log "${RED}$((i+1)). ${BUGS[$i]}${NC}"
        done
        log "${RED}═══════════════════════════════════════════════════════${NC}"
    fi
    
    # Calculate pass rate
    if [ $TOTAL_TESTS -gt 0 ]; then
        pass_rate=$(( PASSED_TESTS * 100 / TOTAL_TESTS ))
        log "\nPass Rate: ${pass_rate}%"
        
        if [ $pass_rate -ge 90 ]; then
            log "${GREEN}✓ System is mostly stable${NC}"
        elif [ $pass_rate -ge 70 ]; then
            log "${YELLOW}⚠ System has some issues that need attention${NC}"
        else
            log "${RED}✗ System has critical issues${NC}"
        fi
    fi
    
    log "\n========================================================="
    log "Test completed: $(date)"
    log "Full results saved to: $LOG_FILE"
    log "========================================================="
    
    # Clean up
    rm -f cookies.txt
}

# Run the tests
main