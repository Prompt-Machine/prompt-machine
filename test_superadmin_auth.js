#!/usr/bin/env node
// Test script to verify superadmin authorization and settings functionality
const fetch = require('node-fetch');

const API_BASE = 'http://localhost:3001/api';
const FRONTEND_BASE = 'http://localhost:5000';

// Test credentials (from seed.sql)
const SUPERADMIN = {
    email: 'admin@prompt-machine.com',
    password: 'Uhr4ryPWey'
};

// Colors for output
const colors = {
    green: '\x1b[32m',
    red: '\x1b[31m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    reset: '\x1b[0m'
};

function log(message, color = 'reset') {
    console.log(`${colors[color]}${message}${colors.reset}`);
}

async function login(credentials) {
    try {
        const response = await fetch(`${API_BASE}/auth/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(credentials)
        });
        
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.message || 'Login failed');
        }
        
        return data.token;
    } catch (error) {
        throw new Error(`Login failed: ${error.message}`);
    }
}

async function getCSRFToken() {
    try {
        const response = await fetch(`${API_BASE}/auth/csrf-token`, {
            method: 'GET',
            credentials: 'include'
        });
        
        if (response.ok) {
            const data = await response.json();
            return data.csrfToken;
        }
        
        // Try to get from headers
        const tokenFromHeader = response.headers.get('X-CSRF-Token');
        if (tokenFromHeader) {
            return tokenFromHeader;
        }
        
        return null;
    } catch (error) {
        log(`Warning: Could not get CSRF token: ${error.message}`, 'yellow');
        return null;
    }
}

async function testEndpoint(name, method, url, token, body = null, needsCSRF = false) {
    try {
        const headers = {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
        };
        
        // Add CSRF token if needed
        if (needsCSRF) {
            const csrfToken = await getCSRFToken();
            if (csrfToken) {
                headers['x-csrf-token'] = csrfToken;
            }
        }
        
        const options = {
            method,
            headers,
            credentials: 'include'
        };
        
        if (body) {
            options.body = JSON.stringify(body);
        }
        
        const response = await fetch(url, options);
        const data = await response.json();
        
        if (response.ok) {
            log(`✓ ${name}: SUCCESS (${response.status})`, 'green');
            return { success: true, data };
        } else {
            log(`✗ ${name}: FAILED (${response.status}) - ${data.error || data.message}`, 'red');
            return { success: false, error: data.error || data.message };
        }
    } catch (error) {
        log(`✗ ${name}: ERROR - ${error.message}`, 'red');
        return { success: false, error: error.message };
    }
}

async function runTests() {
    log('\n=== SUPERADMIN AUTHORIZATION & SETTINGS TEST ===\n', 'blue');
    
    try {
        // 1. Login as superadmin
        log('1. Testing superadmin login...', 'blue');
        const token = await login(SUPERADMIN);
        log('✓ Login successful', 'green');
        
        // 2. Test authorization - superadmin should access everything
        log('\n2. Testing authorization bypass for superadmin...', 'blue');
        
        await testEndpoint(
            'Access admin dashboard',
            'GET',
            `${API_BASE}/dashboard`,
            token
        );
        
        await testEndpoint(
            'Access admin settings',
            'GET',
            `${API_BASE}/settings`,
            token
        );
        
        await testEndpoint(
            'Access user profile',
            'GET',
            `${API_BASE}/users/profile`,
            token
        );
        
        // 3. Test user settings endpoints
        log('\n3. Testing user settings endpoints...', 'blue');
        
        const userSettingsResult = await testEndpoint(
            'GET /api/user/settings',
            'GET',
            `${API_BASE}/user/settings`,
            token
        );
        
        if (userSettingsResult.success) {
            const testSettings = {
                notifications: {
                    email: true,
                    deployment_alerts: true,
                    marketing: false,
                    weekly_reports: true
                },
                privacy: {
                    profile_visible: true,
                    show_online: false,
                    share_analytics: true
                },
                timezone: 'America/New_York',
                language: 'en'
            };
            
            await testEndpoint(
                'PUT /api/user/settings',
                'PUT',
                `${API_BASE}/user/settings`,
                token,
                testSettings,
                true // needs CSRF
            );
        }
        
        // 4. Test admin system settings
        log('\n4. Testing admin system settings...', 'blue');
        
        const settingsResult = await testEndpoint(
            'GET /api/settings',
            'GET',
            `${API_BASE}/settings`,
            token
        );
        
        if (settingsResult.success) {
            await testEndpoint(
                'PUT /api/settings/platform_name',
                'PUT',
                `${API_BASE}/settings/platform_name`,
                token,
                { value: 'Prompt Machine', type: 'string' },
                true // needs CSRF
            );
            
            await testEndpoint(
                'PUT /api/settings/maintenance_mode',
                'PUT',
                `${API_BASE}/settings/maintenance_mode`,
                token,
                { value: false, type: 'boolean' },
                true // needs CSRF
            );
        }
        
        // 5. Test accessing both admin and user pages
        log('\n5. Testing navigation access...', 'blue');
        
        await testEndpoint(
            'Access admin users list',
            'GET',
            `${API_BASE}/users`,
            token
        );
        
        await testEndpoint(
            'Access user tools',
            'GET',
            `${API_BASE}/tools`,
            token
        );
        
        log('\n=== TEST SUMMARY ===', 'blue');
        log('All critical tests completed. Review the results above.', 'green');
        log('Superadmin should have passed ALL tests with no restrictions.', 'green');
        
    } catch (error) {
        log(`\nTest suite error: ${error.message}`, 'red');
    }
}

// Run tests
runTests().catch(console.error);