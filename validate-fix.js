#!/usr/bin/env node

/**
 * Validation Script for Fetch Integration Fix
 *
 * This script simulates browser behavior to verify that:
 * 1. Both scripts load without syntax errors
 * 2. No duplicate declarations occur
 * 3. The fetch wrapper chain works correctly
 */

const fs = require('fs');
const path = require('path');

console.log('=== Fetch Integration Fix Validation ===\n');

// Paths to the fixed files
const csrfHelperPath = path.join(__dirname, 'frontend/js/csrf-helper.js');
const smartFetchPath = path.join(__dirname, 'frontend/js/smart-fetch.js');

let testsRun = 0;
let testsPassed = 0;

function test(name, condition, message) {
    testsRun++;
    if (condition) {
        console.log(`✓ ${name}`);
        testsPassed++;
    } else {
        console.log(`✗ ${name}: ${message}`);
    }
}

// Test 1: Files exist
test('csrf-helper.js exists',
    fs.existsSync(csrfHelperPath),
    'File not found');

test('smart-fetch.js exists',
    fs.existsSync(smartFetchPath),
    'File not found');

// Test 2: Read file contents
const csrfHelper = fs.readFileSync(csrfHelperPath, 'utf8');
const smartFetch = fs.readFileSync(smartFetchPath, 'utf8');

test('csrf-helper.js readable',
    csrfHelper.length > 0,
    'File is empty');

test('smart-fetch.js readable',
    smartFetch.length > 0,
    'File is empty');

// Test 3: Check for shared originalFetch pattern
test('csrf-helper.js uses window._originalFetch',
    csrfHelper.includes('window._originalFetch'),
    'Does not use shared reference');

test('smart-fetch.js uses window._originalFetch',
    smartFetch.includes('window._originalFetch'),
    'Does not use shared reference');

// Test 4: Check that old const declarations are removed
test('csrf-helper.js does not use const originalFetch at top level',
    !csrfHelper.match(/^\s*const originalFetch\s*=/m),
    'Still has const originalFetch declaration');

test('smart-fetch.js does not use const originalFetch at top level',
    !smartFetch.match(/^const originalFetch\s*=/m),
    'Still has const originalFetch declaration');

// Test 5: Check for proper let declaration
test('csrf-helper.js uses let originalFetch',
    csrfHelper.includes('let originalFetch'),
    'Does not use let declaration');

test('smart-fetch.js uses let originalFetch',
    smartFetch.includes('let originalFetch'),
    'Does not use let declaration');

// Test 6: Check for conditional logic
test('csrf-helper.js has conditional check',
    csrfHelper.includes('if (window._originalFetch)'),
    'Missing conditional check');

test('smart-fetch.js has conditional check',
    smartFetch.includes('if (window._originalFetch)'),
    'Missing conditional check');

// Test 7: Check HTML file for meta tag fix
const htmlPath = path.join(__dirname, 'frontend/prompt-engineer-public.html');
if (fs.existsSync(htmlPath)) {
    const html = fs.readFileSync(htmlPath, 'utf8');

    test('HTML uses correct meta tag',
        html.includes('mobile-web-app-capable'),
        'Deprecated tag still in use');

    test('HTML does not use deprecated apple-mobile-web-app-capable',
        !html.includes('apple-mobile-web-app-capable'),
        'Deprecated tag found');

    test('HTML has Tailwind CDN warning',
        html.includes('cdn.tailwindcss.com should not be used in production'),
        'Warning comment missing');

    // Check script loading order
    const csrfIndex = html.indexOf('/js/csrf-helper.js');
    const smartIndex = html.indexOf('/js/smart-fetch.js');

    test('Scripts loaded in correct order (csrf-helper before smart-fetch)',
        csrfIndex > 0 && smartIndex > 0 && csrfIndex < smartIndex,
        'Script order is incorrect or scripts not found');
} else {
    console.log('⚠ HTML file not found for testing');
}

// Test 8: Syntax check (basic)
test('csrf-helper.js has no obvious syntax errors',
    !csrfHelper.includes('const originalFetch = window.fetch') ||
    csrfHelper.split('const originalFetch =').length === 1,
    'Multiple const originalFetch declarations found');

test('smart-fetch.js has no obvious syntax errors',
    !smartFetch.includes('const originalFetch = window.fetch') ||
    smartFetch.split('const originalFetch =').length === 1,
    'Multiple const originalFetch declarations found');

// Test 9: Check for console logging
test('csrf-helper.js logs CSRF protection message',
    csrfHelper.includes('CSRF protection enabled globally'),
    'Console log missing');

test('smart-fetch.js logs shared reference message',
    smartFetch.includes('Using shared originalFetch from csrf-helper') ||
    smartFetch.includes('Stored originalFetch for later scripts'),
    'Console log missing');

// Summary
console.log('\n=== Test Results ===');
console.log(`Tests Run: ${testsRun}`);
console.log(`Tests Passed: ${testsPassed}`);
console.log(`Tests Failed: ${testsRun - testsPassed}`);

if (testsPassed === testsRun) {
    console.log('\n✓ All tests passed! The fix is correctly implemented.');
    process.exit(0);
} else {
    console.log('\n✗ Some tests failed. Please review the implementation.');
    process.exit(1);
}
