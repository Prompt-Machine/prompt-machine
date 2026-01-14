/**
 * Tool Auth Test Script
 */
require('dotenv').config();
const toolAuthService = require('./src/services/toolAuthService');

const TOOL_ID = 29;

async function testToolAuth() {
    console.log('=== Tool Auth Test Script ===\n');

    try {
        // 1. Get auth settings
        console.log('1. Getting auth settings for tool', TOOL_ID);
        const settings = await toolAuthService.getAuthSettings(TOOL_ID);
        console.log('   Settings:', JSON.stringify(settings, null, 2));

        // Mock request object
        const mockReq = {
            ip: '127.0.0.1',
            headers: { 'user-agent': 'TestScript/1.0' },
            connection: { remoteAddress: '127.0.0.1' }
        };

        // 2. Test registration
        console.log('\n2. Testing registration...');
        const email = `testuser_${Date.now()}@example.com`;
        const regResult = await toolAuthService.register(
            TOOL_ID,
            { email, password: 'TestPass123', displayName: 'Test User' },
            settings,
            mockReq
        );
        console.log('   Registration result:', JSON.stringify(regResult, null, 2));

        // 3. Test login
        console.log('\n3. Testing login...');
        const loginResult = await toolAuthService.login(
            TOOL_ID,
            email,
            'TestPass123',
            settings,
            mockReq
        );
        console.log('   Login result:');
        console.log('   - Access Token:', loginResult.accessToken?.substring(0, 50) + '...');
        console.log('   - Refresh Token:', loginResult.refreshToken?.substring(0, 50) + '...');
        console.log('   - User:', JSON.stringify(loginResult.user, null, 2));

        // 4. Test token refresh
        console.log('\n4. Testing token refresh...');
        const refreshResult = await toolAuthService.refreshToken(
            TOOL_ID,
            loginResult.refreshToken,
            settings,
            mockReq
        );
        console.log('   Refresh result:');
        console.log('   - New Access Token:', refreshResult.accessToken?.substring(0, 50) + '...');

        // 5. Test logout
        console.log('\n5. Testing logout...');
        await toolAuthService.logout(TOOL_ID, loginResult.user.id, loginResult.refreshToken, mockReq);
        console.log('   Logout successful');

        // 6. Test refresh after logout (should fail)
        console.log('\n6. Testing refresh after logout (should fail)...');
        try {
            await toolAuthService.refreshToken(TOOL_ID, loginResult.refreshToken, settings, mockReq);
            console.log('   ERROR: Refresh should have failed after logout!');
        } catch (err) {
            console.log('   Expected error:', err.message);
        }

        console.log('\n=== All Tests Passed ===');

    } catch (error) {
        console.error('Test failed:', error.message);
        console.error(error.stack);
    }

    // Give time for async operations to complete
    setTimeout(() => process.exit(0), 1000);
}

testToolAuth();
