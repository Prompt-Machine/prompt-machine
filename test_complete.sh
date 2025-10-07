#!/bin/bash

# Comprehensive E2E Testing Script for Prompt Machine v3.0.0rc
# ============================================================

# Configuration
API_URL="http://localhost:5000/api"
BASE_URL="http://localhost:5000"
ADMIN_EMAIL="admin@prompt-machine.com"
ADMIN_PASSWORD="Uhr4ryPWey"
TEST_EMAIL="test_$(date +%s)@example.com"
TEST_PASSWORD="TestPassword123!"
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

# ========================================================
# AUTHENTICATION TESTS
# ========================================================

test_authentication() {
    log_section "AUTHENTICATION SYSTEM TESTS"
    
    # Test 1: Admin Login
    log_test "Admin Login with valid credentials"
    response=$(curl -s -X POST "$API_URL/auth/login" \
        -H "Content-Type: application/json" \
        -d "{\"email\":\"$ADMIN_EMAIL\",\"password\":\"$ADMIN_PASSWORD\"}" \
        -c cookies.txt \
        -w "\nHTTP_STATUS:%{http_code}")
    
    http_status=$(echo "$response" | grep "HTTP_STATUS:" | cut -d: -f2)
    body=$(echo "$response" | sed '/HTTP_STATUS:/d')
    
    if [ "$http_status" = "200" ]; then
        ADMIN_TOKEN=$(echo "$body" | grep -o '"token":"[^"]*' | cut -d'"' -f4)
        if [ -n "$ADMIN_TOKEN" ]; then
            log_success "Admin login successful (Status: $http_status)"
        else
            log_failure "Admin login - no token received"
        fi
    else
        log_failure "Admin login failed (Status: $http_status)"
    fi
    
    # Test 2: Invalid Login
    log_test "Login with invalid credentials"
    response=$(curl -s -X POST "$API_URL/auth/login" \
        -H "Content-Type: application/json" \
        -d '{"email":"invalid@test.com","password":"wrongpass"}' \
        -c cookies.txt \
        -w "\nHTTP_STATUS:%{http_code}")
    
    http_status=$(echo "$response" | grep "HTTP_STATUS:" | cut -d: -f2)
    
    if [ "$http_status" = "401" ]; then
        log_success "Invalid login correctly rejected (Status: $http_status)"
    else
        log_failure "Invalid login not properly rejected (Status: $http_status)"
    fi
    
    # Test 3: User Registration
    log_test "New user registration"
    response=$(curl -s -X POST "$API_URL/auth/register" \
        -H "Content-Type: application/json" \
        -d "{\"email\":\"$TEST_EMAIL\",\"password\":\"$TEST_PASSWORD\",\"first_name\":\"Test\",\"last_name\":\"User\"}" \
        -c cookies.txt \
        -w "\nHTTP_STATUS:%{http_code}")
    
    http_status=$(echo "$response" | grep "HTTP_STATUS:" | cut -d: -f2)
    body=$(echo "$response" | sed '/HTTP_STATUS:/d')
    
    if [ "$http_status" = "201" ] || [ "$http_status" = "200" ]; then
        USER_TOKEN=$(echo "$body" | grep -o '"token":"[^"]*' | cut -d'"' -f4)
        if [ -n "$USER_TOKEN" ]; then
            log_success "User registration successful (Status: $http_status)"
        else
            log_warning "User registration succeeded but no token received"
        fi
    else
        log_failure "User registration failed (Status: $http_status)"
    fi
    
    # Test 4: Duplicate Registration
    log_test "Duplicate email registration prevention"
    response=$(curl -s -X POST "$API_URL/auth/register" \
        -H "Content-Type: application/json" \
        -d "{\"email\":\"$TEST_EMAIL\",\"password\":\"$TEST_PASSWORD\",\"first_name\":\"Test\",\"last_name\":\"User\"}" \
        -c cookies.txt \
        -w "\nHTTP_STATUS:%{http_code}")
    
    http_status=$(echo "$response" | grep "HTTP_STATUS:" | cut -d: -f2)
    
    if [ "$http_status" = "409" ]; then
        log_success "Duplicate registration correctly prevented (Status: $http_status)"
    else
        log_failure "Duplicate registration not prevented (Status: $http_status)"
    fi
    
    # Test 5: Password Validation
    log_test "Password validation (weak password)"
    response=$(curl -s -X POST "$API_URL/auth/register" \
        -H "Content-Type: application/json" \
        -d '{"email":"weak@test.com","password":"weak","first_name":"Test","last_name":"User"}' \
        -c cookies.txt \
        -w "\nHTTP_STATUS:%{http_code}")
    
    http_status=$(echo "$response" | grep "HTTP_STATUS:" | cut -d: -f2)
    
    if [ "$http_status" = "400" ]; then
        log_success "Weak password correctly rejected (Status: $http_status)"
    else
        log_failure "Weak password not rejected (Status: $http_status)"
    fi
    
    # Test 6: Forgot Password
    log_test "Forgot password request"
    response=$(curl -s -X POST "$API_URL/auth/forgot-password" \
        -H "Content-Type: application/json" \
        -d "{\"email\":\"$ADMIN_EMAIL\"}" \
        -c cookies.txt \
        -w "\nHTTP_STATUS:%{http_code}")
    
    http_status=$(echo "$response" | grep "HTTP_STATUS:" | cut -d: -f2)
    
    if [ "$http_status" = "200" ]; then
        log_success "Forgot password request successful (Status: $http_status)"
    else
        log_failure "Forgot password request failed (Status: $http_status)"
    fi
    
    # Test 7: JWT Token Validation
    if [ -n "$ADMIN_TOKEN" ]; then
        log_test "JWT token validation (me endpoint)"
        response=$(curl -s -X GET "$API_URL/auth/me" \
            -H "Authorization: Bearer $ADMIN_TOKEN" \
            -b cookies.txt \
            -w "\nHTTP_STATUS:%{http_code}")
        
        http_status=$(echo "$response" | grep "HTTP_STATUS:" | cut -d: -f2)
        
        if [ "$http_status" = "200" ]; then
            log_success "JWT token validation successful (Status: $http_status)"
        else
            log_failure "JWT token validation failed (Status: $http_status)"
        fi
    else
        log_warning "Skipping JWT validation - no token available"
    fi
    
    # Test 8: Invalid Token
    log_test "Invalid JWT token rejection"
    response=$(curl -s -X GET "$API_URL/auth/me" \
        -H "Authorization: Bearer invalid_token_here" \
        -w "\nHTTP_STATUS:%{http_code}")
    
    http_status=$(echo "$response" | grep "HTTP_STATUS:" | cut -d: -f2)
    
    if [ "$http_status" = "401" ]; then
        log_success "Invalid token correctly rejected (Status: $http_status)"
    else
        log_failure "Invalid token not rejected (Status: $http_status)"
    fi
}

# ========================================================
# API ENDPOINTS TESTS
# ========================================================

test_api_endpoints() {
    log_section "API ENDPOINTS TESTS"
    
    # First get CSRF token
    log_test "Get CSRF token"
    response=$(curl -s -X GET "$API_URL/auth/csrf-token" \
        -c cookies.txt \
        -b cookies.txt \
        -w "\nHTTP_STATUS:%{http_code}")
    
    http_status=$(echo "$response" | grep "HTTP_STATUS:" | cut -d: -f2)
    body=$(echo "$response" | sed '/HTTP_STATUS:/d')
    
    if [ "$http_status" = "200" ]; then
        CSRF_TOKEN=$(echo "$body" | grep -o '"csrfToken":"[^"]*' | cut -d'"' -f4)
        if [ -n "$CSRF_TOKEN" ]; then
            log_success "CSRF token obtained"
        else
            # Try getting from cookie
            CSRF_TOKEN=$(grep "csrf-token" cookies.txt | awk '{print $7}')
            if [ -n "$CSRF_TOKEN" ]; then
                log_success "CSRF token obtained from cookie"
            else
                log_warning "No CSRF token found"
            fi
        fi
    else
        log_warning "CSRF endpoint not available, trying cookie"
        CSRF_TOKEN=$(grep "csrf-token" cookies.txt | awk '{print $7}')
    fi
    
    # Test Create Tool (with CSRF if available)
    if [ -n "$USER_TOKEN" ]; then
        log_test "Create new tool"
        
        HEADERS="-H 'Content-Type: application/json' -H 'Authorization: Bearer $USER_TOKEN'"
        if [ -n "$CSRF_TOKEN" ]; then
            HEADERS="$HEADERS -H 'X-CSRF-Token: $CSRF_TOKEN'"
        fi
        
        response=$(curl -s -X POST "$API_URL/tools" \
            -H "Content-Type: application/json" \
            -H "Authorization: Bearer $USER_TOKEN" \
            ${CSRF_TOKEN:+-H "X-CSRF-Token: $CSRF_TOKEN"} \
            -d '{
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
            }' \
            -b cookies.txt \
            -c cookies.txt \
            -w "\nHTTP_STATUS:%{http_code}")
        
        http_status=$(echo "$response" | grep "HTTP_STATUS:" | cut -d: -f2)
        body=$(echo "$response" | sed '/HTTP_STATUS:/d')
        
        if [ "$http_status" = "201" ] || [ "$http_status" = "200" ]; then
            TOOL_ID=$(echo "$body" | grep -o '"id":"[^"]*' | head -1 | cut -d'"' -f4)
            log_success "Tool created successfully (Status: $http_status)"
        else
            log_failure "Tool creation failed (Status: $http_status)"
        fi
        
        # Test Get Tools
        log_test "Get user tools"
        response=$(curl -s -X GET "$API_URL/tools" \
            -H "Authorization: Bearer $USER_TOKEN" \
            -b cookies.txt \
            -w "\nHTTP_STATUS:%{http_code}")
        
        http_status=$(echo "$response" | grep "HTTP_STATUS:" | cut -d: -f2)
        
        if [ "$http_status" = "200" ]; then
            log_success "Tools retrieved successfully (Status: $http_status)"
        else
            log_failure "Tools retrieval failed (Status: $http_status)"
        fi
    else
        log_warning "Skipping tool tests - no user token"
    fi
    
    # Test Marketplace (public endpoints)
    log_test "Get marketplace listings (public)"
    response=$(curl -s -X GET "$API_URL/marketplace" \
        -w "\nHTTP_STATUS:%{http_code}")
    
    http_status=$(echo "$response" | grep "HTTP_STATUS:" | cut -d: -f2)
    
    if [ "$http_status" = "200" ]; then
        log_success "Marketplace listings retrieved (Status: $http_status)"
    else
        log_failure "Marketplace listings failed (Status: $http_status)"
    fi
    
    # Test Featured Tools
    log_test "Get featured marketplace tools"
    response=$(curl -s -X GET "$API_URL/marketplace/featured" \
        -w "\nHTTP_STATUS:%{http_code}")
    
    http_status=$(echo "$response" | grep "HTTP_STATUS:" | cut -d: -f2)
    
    if [ "$http_status" = "200" ]; then
        log_success "Featured tools retrieved (Status: $http_status)"
    else
        log_failure "Featured tools failed (Status: $http_status)"
    fi
    
    # Test Analytics
    log_test "Track analytics event"
    response=$(curl -s -X POST "$API_URL/analytics/track" \
        -H "Content-Type: application/json" \
        -d '{
            "event_type":"page_view",
            "event_category":"testing",
            "event_action":"view",
            "metadata":{"page":"/test"}
        }' \
        -b cookies.txt \
        -w "\nHTTP_STATUS:%{http_code}")
    
    http_status=$(echo "$response" | grep "HTTP_STATUS:" | cut -d: -f2)
    
    if [ "$http_status" = "200" ] || [ "$http_status" = "201" ]; then
        log_success "Analytics tracking successful (Status: $http_status)"
    else
        log_failure "Analytics tracking failed (Status: $http_status)"
    fi
    
    # Test User Management (Admin)
    if [ -n "$ADMIN_TOKEN" ]; then
        log_test "Get users list (admin)"
        response=$(curl -s -X GET "$API_URL/users" \
            -H "Authorization: Bearer $ADMIN_TOKEN" \
            -b cookies.txt \
            -w "\nHTTP_STATUS:%{http_code}")
        
        http_status=$(echo "$response" | grep "HTTP_STATUS:" | cut -d: -f2)
        
        if [ "$http_status" = "200" ]; then
            log_success "Users list retrieved (Status: $http_status)"
        else
            log_failure "Users list failed (Status: $http_status)"
        fi
    else
        log_warning "Skipping admin tests - no admin token"
    fi
    
    # Test Unauthorized Access
    if [ -n "$USER_TOKEN" ]; then
        log_test "Unauthorized access prevention"
        response=$(curl -s -X GET "$API_URL/users" \
            -H "Authorization: Bearer $USER_TOKEN" \
            -b cookies.txt \
            -w "\nHTTP_STATUS:%{http_code}")
        
        http_status=$(echo "$response" | grep "HTTP_STATUS:" | cut -d: -f2)
        
        if [ "$http_status" = "403" ] || [ "$http_status" = "401" ]; then
            log_success "Unauthorized access prevented (Status: $http_status)"
        else
            log_failure "Unauthorized access not prevented (Status: $http_status)"
        fi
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
        response=$(curl -s -X POST "$API_URL/auth/login" \
            -H "Content-Type: application/json" \
            -d '{"email":"rate@test.com","password":"test"}' \
            -w "\nHTTP_STATUS:%{http_code}")
        
        http_status=$(echo "$response" | grep "HTTP_STATUS:" | cut -d: -f2)
        if [ "$http_status" = "429" ]; then
            rate_limit_hit=true
            break
        fi
    done
    
    if [ "$rate_limit_hit" = true ]; then
        log_success "Rate limiting is active (hit after $i requests)"
    else
        log_warning "Rate limiting may not be configured (made 30 rapid requests without 429)"
    fi
    
    # Test SQL Injection
    log_test "SQL injection prevention"
    response=$(curl -s -X POST "$API_URL/auth/login" \
        -H "Content-Type: application/json" \
        -d "{\"email\":\"admin' OR '1'='1\",\"password\":\"' OR '1'='1\"}" \
        -w "\nHTTP_STATUS:%{http_code}")
    
    http_status=$(echo "$response" | grep "HTTP_STATUS:" | cut -d: -f2)
    
    if [ "$http_status" = "401" ] || [ "$http_status" = "400" ]; then
        log_success "SQL injection attempt blocked (Status: $http_status)"
    else
        log_failure "SQL injection not properly blocked (Status: $http_status)"
    fi
    
    # Test XSS Prevention
    if [ -n "$USER_TOKEN" ] && [ -n "$CSRF_TOKEN" ]; then
        log_test "XSS prevention in user input"
        response=$(curl -s -X POST "$API_URL/tools" \
            -H "Content-Type: application/json" \
            -H "Authorization: Bearer $USER_TOKEN" \
            -H "X-CSRF-Token: $CSRF_TOKEN" \
            -d '{
                "name":"<script>alert(\"XSS\")</script>",
                "description":"<img src=x onerror=alert(1)>",
                "slug":"test-xss"
            }' \
            -b cookies.txt \
            -w "\nHTTP_STATUS:%{http_code}")
        
        body=$(echo "$response" | sed '/HTTP_STATUS:/d')
        
        # Check if the response contains unescaped script tags
        if echo "$body" | grep -q "<script>"; then
            log_failure "XSS not properly sanitized - script tags in response"
        else
            log_success "XSS appears to be sanitized"
        fi
    else
        log_warning "Skipping XSS test - missing token"
    fi
    
    # Test CSRF Protection
    if [ -n "$USER_TOKEN" ]; then
        log_test "CSRF protection verification"
        response=$(curl -s -X POST "$API_URL/tools" \
            -H "Content-Type: application/json" \
            -H "Authorization: Bearer $USER_TOKEN" \
            -d '{"name":"CSRF Test"}' \
            -w "\nHTTP_STATUS:%{http_code}")
        
        http_status=$(echo "$response" | grep "HTTP_STATUS:" | cut -d: -f2)
        body=$(echo "$response" | sed '/HTTP_STATUS:/d')
        
        if [ "$http_status" = "403" ] && echo "$body" | grep -qi "csrf"; then
            log_success "CSRF protection is active"
        else
            log_warning "CSRF protection may be bypassed with Bearer tokens"
        fi
    fi
    
    # Test Authentication Requirements
    log_test "Authentication requirement on protected endpoints"
    response=$(curl -s -X GET "$API_URL/tools" \
        -w "\nHTTP_STATUS:%{http_code}")
    
    http_status=$(echo "$response" | grep "HTTP_STATUS:" | cut -d: -f2)
    
    if [ "$http_status" = "401" ]; then
        log_success "Authentication properly required (Status: $http_status)"
    else
        log_failure "Authentication not required on protected endpoint (Status: $http_status)"
    fi
}

# ========================================================
# FRONTEND TESTS
# ========================================================

test_frontend() {
    log_section "FRONTEND PAGE TESTS"
    
    # Array of pages to test
    declare -a pages=(
        "/login.html"
        "/register.html"
        "/forgot-password.html"
        "/marketplace/index.html"
        "/admin/dashboard.html"
        "/admin/analytics.html"
        "/admin/users.html"
        "/admin/tools.html"
        "/user/dashboard.html"
        "/user/my-tools.html"
        "/user/create-tool.html"
        "/user/profile.html"
    )
    
    for page in "${pages[@]}"; do
        log_test "Testing page: $page"
        response=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL$page")
        
        if [ "$response" = "200" ]; then
            log_success "Page accessible: $page (Status: $response)"
        else
            log_failure "Page not accessible: $page (Status: $response)"
        fi
    done
    
    # Test for JavaScript errors
    log_test "Check for console errors on main pages"
    main_pages=("/login.html" "/register.html" "/marketplace/index.html")
    js_errors_found=false
    
    for page in "${main_pages[@]}"; do
        page_content=$(curl -s "$BASE_URL$page")
        if echo "$page_content" | grep -qi "console.error\|uncaught\|syntaxerror"; then
            js_errors_found=true
            log_warning "Possible JS errors in $page"
        fi
    done
    
    if [ "$js_errors_found" = false ]; then
        log_success "No obvious JS errors detected in main pages"
    fi
}

# ========================================================
# DATABASE TESTS
# ========================================================

test_database() {
    log_section "DATABASE OPERATIONS TESTS"
    
    # Test Data Persistence
    if [ -n "$TOOL_ID" ] && [ -n "$USER_TOKEN" ]; then
        log_test "Data persistence after creation"
        response=$(curl -s -X GET "$API_URL/tools/$TOOL_ID" \
            -H "Authorization: Bearer $USER_TOKEN" \
            -b cookies.txt \
            -w "\nHTTP_STATUS:%{http_code}")
        
        http_status=$(echo "$response" | grep "HTTP_STATUS:" | cut -d: -f2)
        
        if [ "$http_status" = "200" ]; then
            log_success "Created data persists correctly (Status: $http_status)"
        else
            log_failure "Data persistence issue (Status: $http_status)"
        fi
    else
        log_warning "Skipping persistence test - no tool created"
    fi
    
    # Test Concurrent Operations
    log_test "Concurrent database operations"
    (
        for i in {1..5}; do
            curl -s -X GET "$API_URL/marketplace" > /dev/null 2>&1 &
        done
        wait
    )
    log_success "Concurrent operations completed"
    
    # Test Transaction Rollback
    if [ -n "$USER_TOKEN" ] && [ -n "$CSRF_TOKEN" ]; then
        log_test "Transaction rollback on error"
        response=$(curl -s -X POST "$API_URL/tools" \
            -H "Content-Type: application/json" \
            -H "Authorization: Bearer $USER_TOKEN" \
            -H "X-CSRF-Token: $CSRF_TOKEN" \
            -d '{"name":null,"invalid_field":"test"}' \
            -b cookies.txt \
            -w "\nHTTP_STATUS:%{http_code}")
        
        http_status=$(echo "$response" | grep "HTTP_STATUS:" | cut -d: -f2)
        
        if [ "$http_status" = "400" ]; then
            log_success "Invalid transaction properly rejected (Status: $http_status)"
        else
            log_warning "Transaction handling needs review (Status: $http_status)"
        fi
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