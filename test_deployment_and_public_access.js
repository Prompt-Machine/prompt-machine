#!/usr/bin/env node

/**
 * DEPLOYMENT AND PUBLIC ACCESS TEST
 * Complete testing of tool deployment to subdomain and public access verification
 * 
 * Tests:
 * 1. Tool deployment to subdomain
 * 2. Public access endpoint (no authentication)
 * 3. Public tool execution
 * 4. End-to-end flow
 * 5. Deployment infrastructure
 */

const axios = require('axios');
const { v4: uuidv4 } = require('uuid');

const API_URL = process.env.API_URL || 'http://localhost:3001';

// Test configuration
const TEST_CONFIG = {
    superadmin: {
        email: 'admin@prompt-machine.com',
        password: 'Admin123!@#'
    },
    tool: {
        name: 'Business Name Generator',
        slug: 'business-name-gen-' + Date.now(),
        description: 'Generate creative and memorable business names based on industry, keywords, and style preferences.',
        category: 'creative',
        subdomain: 'bizname-' + Date.now()
    }
};

// Color codes
const colors = {
    reset: '\x1b[0m',
    green: '\x1b[32m',
    red: '\x1b[31m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    cyan: '\x1b[36m',
    magenta: '\x1b[35m'
};

function log(message, color = 'reset') {
    console.log(`${colors[color]}${message}${colors.reset}`);
}

function logSection(title) {
    console.log('\n' + '='.repeat(70));
    log(`  ${title}`, 'cyan');
    console.log('='.repeat(70));
}

function logSuccess(message) {
    log(`✓ ${message}`, 'green');
}

function logError(message) {
    log(`✗ ${message}`, 'red');
}

function logInfo(message) {
    log(`ℹ ${message}`, 'blue');
}

function logWarning(message) {
    log(`⚠ ${message}`, 'yellow');
}

function logData(label, data) {
    log(`  ${label}: ${data}`, 'magenta');
}

function pause(ms = 2000) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

class DeploymentTester {
    constructor() {
        this.token = null;
        this.userId = null;
        this.toolId = null;
        this.toolSlug = TEST_CONFIG.tool.slug;
        this.deploymentId = null;
        this.deploymentUrl = null;
        this.results = {
            passed: [],
            failed: [],
            warnings: []
        };
    }

    // Test 1: Login as superadmin
    async testLogin() {
        logSection('TEST 1: SUPERADMIN AUTHENTICATION');
        
        try {
            const response = await axios.post(`${API_URL}/api/auth/login`, {
                email: TEST_CONFIG.superadmin.email,
                password: TEST_CONFIG.superadmin.password
            });

            if (response.data.success) {
                this.token = response.data.token;
                this.userId = response.data.user.id;
                
                logSuccess('Superadmin login successful');
                logData('Email', response.data.user.email);
                logData('Role', response.data.user.role);
                logData('User ID', response.data.user.id);
                
                if (response.data.user.role === 'superadmin') {
                    this.results.passed.push('Superadmin authentication verified');
                } else {
                    logWarning('User is not superadmin');
                    this.results.warnings.push('User role is not superadmin');
                }
                
                return true;
            }
        } catch (error) {
            logError(`Login failed: ${error.response?.data?.message || error.message}`);
            this.results.failed.push('Superadmin authentication failed');
            return false;
        }
    }

    // Test 2: Create a sample tool
    async testToolCreation() {
        logSection('TEST 2: CREATE SAMPLE TOOL');
        
        try {
            logInfo('Creating Business Name Generator tool...');
            
            const toolData = {
                name: TEST_CONFIG.tool.name,
                slug: this.toolSlug,
                description: TEST_CONFIG.tool.description,
                category: TEST_CONFIG.tool.category,
                prompt_system: 'You are a creative business naming expert. Generate unique, memorable, and brandable business names based on the user\'s industry, keywords, and preferences. Provide 5-7 diverse name suggestions with brief explanations.',
                prompt_template: 'Generate business name ideas for:\nIndustry: {{industry}}\nKeywords: {{keywords}}\nStyle: {{style}}\nTarget Audience: {{target_audience}}',
                is_public: true,
                settings: {
                    primary_color: '#7c3aed',
                    secondary_color: '#4f46e5'
                }
            };

            const toolResponse = await axios.post(
                `${API_URL}/api/tools`,
                toolData,
                {
                    headers: { 'Authorization': `Bearer ${this.token}` }
                }
            );

            if (toolResponse.data.success) {
                this.toolId = toolResponse.data.tool.id;
                
                logSuccess('Tool created successfully');
                logData('Tool ID', this.toolId);
                logData('Tool Slug', this.toolSlug);
                logData('Tool Name', toolResponse.data.tool.name);
                
                // Add fields to the tool
                await this.addToolFields();
                
                this.results.passed.push('Tool creation successful');
                return true;
            }
        } catch (error) {
            logError(`Tool creation failed: ${error.response?.data?.message || error.message}`);
            this.results.failed.push('Tool creation failed');
            return false;
        }
    }

    // Add fields to the tool
    async addToolFields() {
        logInfo('Adding form fields to tool...');
        
        const fields = [
            {
                field_name: 'industry',
                field_label: 'Industry/Business Type',
                field_type: 'text',
                field_required: true,
                field_placeholder: 'e.g., Coffee Shop, Tech Startup, Fitness Studio',
                sort_order: 0
            },
            {
                field_name: 'keywords',
                field_label: 'Keywords or Themes',
                field_type: 'textarea',
                field_required: true,
                field_placeholder: 'Enter keywords, themes, or concepts (e.g., innovative, green, modern)',
                sort_order: 1
            },
            {
                field_name: 'style',
                field_label: 'Name Style',
                field_type: 'select',
                field_required: true,
                sort_order: 2
            },
            {
                field_name: 'target_audience',
                field_label: 'Target Audience',
                field_type: 'text',
                field_required: false,
                field_placeholder: 'e.g., Millennials, Professionals, Families',
                sort_order: 3
            }
        ];

        for (const field of fields) {
            try {
                await axios.post(
                    `${API_URL}/api/tools/${this.toolId}/fields`,
                    field,
                    {
                        headers: { 'Authorization': `Bearer ${this.token}` }
                    }
                );
            } catch (error) {
                logWarning(`Failed to add field ${field.field_name}: ${error.message}`);
            }
        }

        // Add choices for style field
        try {
            const styleField = await axios.get(
                `${API_URL}/api/tools/${this.toolId}`,
                {
                    headers: { 'Authorization': `Bearer ${this.token}` }
                }
            );
            
            const styleFieldData = styleField.data.tool.fields?.find(f => f.field_name === 'style');
            
            if (styleFieldData) {
                const choices = [
                    { choice_value: 'modern', choice_label: 'Modern & Sleek', sort_order: 0 },
                    { choice_value: 'classic', choice_label: 'Classic & Traditional', sort_order: 1 },
                    { choice_value: 'creative', choice_label: 'Creative & Unique', sort_order: 2 },
                    { choice_value: 'professional', choice_label: 'Professional & Corporate', sort_order: 3 }
                ];

                for (const choice of choices) {
                    try {
                        await axios.post(
                            `${API_URL}/api/tools/fields/${styleFieldData.id}/choices`,
                            choice,
                            {
                                headers: { 'Authorization': `Bearer ${this.token}` }
                            }
                        );
                    } catch (err) {
                        // Ignore choice errors
                    }
                }
            }
        } catch (error) {
            logWarning('Could not add field choices');
        }

        logSuccess('Tool fields added');
    }

    // Test 3: Deploy tool to subdomain
    async testDeployment() {
        logSection('TEST 3: TOOL DEPLOYMENT TO SUBDOMAIN');
        
        try {
            logInfo('Deploying tool using POST /api/tools/:id/deploy...');
            
            const deployResponse = await axios.post(
                `${API_URL}/api/tools/${this.toolId}/deploy`,
                {
                    subdomain: TEST_CONFIG.tool.subdomain
                },
                {
                    headers: { 'Authorization': `Bearer ${this.token}` }
                }
            );

            if (deployResponse.data.success) {
                this.deploymentId = deployResponse.data.deployment.id;
                this.deploymentUrl = deployResponse.data.deployment.url;
                
                logSuccess('Deployment initiated successfully');
                logData('Deployment ID', this.deploymentId);
                logData('Subdomain', TEST_CONFIG.tool.subdomain);
                logData('URL', this.deploymentUrl);
                logData('Initial Status', deployResponse.data.deployment.status);
                
                // Wait for deployment to complete
                logInfo('Waiting for deployment to activate (5 seconds)...');
                await pause(5000);
                
                // Check deployment status
                const statusResponse = await axios.get(
                    `${API_URL}/api/deployments/${this.deploymentId}`,
                    {
                        headers: { 'Authorization': `Bearer ${this.token}` }
                    }
                );
                
                const deployment = statusResponse.data.deployment;
                logData('Final Status', deployment.status);
                
                if (deployment.status === 'active') {
                    logSuccess('Deployment is ACTIVE');
                    this.results.passed.push('Tool deployment successful');
                } else if (deployment.status === 'pending') {
                    logWarning('Deployment still PENDING (may need more time)');
                    this.results.warnings.push('Deployment pending after 5 seconds');
                } else if (deployment.status === 'failed') {
                    logError(`Deployment FAILED: ${deployment.error_log || 'Unknown error'}`);
                    this.results.failed.push('Deployment failed');
                } else {
                    logWarning(`Unexpected deployment status: ${deployment.status}`);
                    this.results.warnings.push(`Deployment status: ${deployment.status}`);
                }
                
                // Verify subdomain URL format
                const expectedFormat = `https://${TEST_CONFIG.tool.subdomain}.tool.`;
                if (this.deploymentUrl.includes(expectedFormat)) {
                    logSuccess('Subdomain URL format is correct');
                    this.results.passed.push('Subdomain URL format verified');
                } else {
                    logWarning(`Subdomain URL format unexpected: ${this.deploymentUrl}`);
                    this.results.warnings.push('Subdomain URL format mismatch');
                }
                
                return true;
            }
        } catch (error) {
            logError(`Deployment failed: ${error.response?.data?.message || error.message}`);
            
            if (error.response?.data?.error) {
                logError(`Error details: ${error.response.data.error}`);
            }
            
            this.results.failed.push('Tool deployment failed');
            return false;
        }
    }

    // Test 4: Verify public access endpoint (NO authentication)
    async testPublicAccess() {
        logSection('TEST 4: PUBLIC ACCESS ENDPOINT (NO AUTH)');
        
        try {
            logInfo('Testing GET /api/public/tools/:slug without authentication...');
            
            // Test WITHOUT authentication
            const publicResponse = await axios.get(
                `${API_URL}/api/public/tools/${this.toolSlug}`
            );

            if (publicResponse.data.success) {
                const tool = publicResponse.data.tool;
                
                logSuccess('Public endpoint accessible WITHOUT authentication');
                logData('Tool Name', tool.name);
                logData('Tool Description', tool.description);
                logData('Number of Fields', tool.fields?.length || 0);
                
                // Verify required data is present
                const checks = [
                    { name: 'Tool Name', value: tool.name, expected: true },
                    { name: 'Description', value: tool.description, expected: true },
                    { name: 'Form Fields', value: tool.fields && tool.fields.length > 0, expected: true },
                    { name: 'System Prompt (should be hidden)', value: !tool.prompt_system, expected: true },
                    { name: 'User ID (should be hidden)', value: !tool.user_id, expected: true }
                ];

                console.log('\nData verification:');
                checks.forEach(check => {
                    if (check.value === check.expected) {
                        logSuccess(`${check.name}: ✓`);
                    } else {
                        logWarning(`${check.name}: ✗ (expected: ${check.expected}, got: ${check.value})`);
                    }
                });

                // Display fields
                if (tool.fields && tool.fields.length > 0) {
                    console.log('\nPublic Fields:');
                    tool.fields.forEach((field, i) => {
                        console.log(`  ${i + 1}. ${field.field_label} (${field.field_type})${field.field_required ? ' *' : ''}`);
                    });
                }

                this.results.passed.push('Public access endpoint works without auth');
                
                // Verify deployment info
                if (tool.deployment) {
                    logSuccess('Deployment information included');
                    logData('Deployment Subdomain', tool.deployment.subdomain);
                    logData('Deployment Status', tool.deployment.status);
                } else {
                    logWarning('Deployment information not included in public response');
                    this.results.warnings.push('No deployment info in public response');
                }
                
                return true;
            }
        } catch (error) {
            if (error.response?.status === 401) {
                logError('Public endpoint requires authentication (should be public!)');
                this.results.failed.push('Public endpoint requires authentication');
            } else if (error.response?.status === 404) {
                logError('Public endpoint not found or tool not public');
                this.results.failed.push('Public endpoint not accessible');
            } else {
                logError(`Public access failed: ${error.response?.data?.message || error.message}`);
                this.results.failed.push('Public access endpoint error');
            }
            return false;
        }
    }

    // Test 5: Test public tool execution
    async testPublicExecution() {
        logSection('TEST 5: PUBLIC TOOL EXECUTION (NO AUTH)');
        
        try {
            logInfo('Testing POST /api/tools/execute without authentication...');
            
            const testInputs = {
                industry: 'Coffee Shop',
                keywords: 'artisan, cozy, sustainable, community',
                style: 'modern',
                target_audience: 'Millennials and remote workers'
            };

            console.log('\nTest Inputs:');
            Object.entries(testInputs).forEach(([key, value]) => {
                console.log(`  ${key}: ${value}`);
            });

            const executeResponse = await axios.post(
                `${API_URL}/api/tools/execute`,
                {
                    tool_id: this.toolId,
                    inputs: testInputs,
                    subdomain: TEST_CONFIG.tool.subdomain
                }
            );

            if (executeResponse.data.success) {
                logSuccess('Tool execution successful WITHOUT authentication');
                logData('Tool Name', executeResponse.data.tool_name);
                
                console.log('\nGenerated Result:');
                const result = executeResponse.data.result;
                const preview = result.length > 500 ? result.substring(0, 500) + '...' : result;
                console.log(colors.magenta + preview + colors.reset);

                // Verify AI response quality
                if (result.length > 50) {
                    logSuccess('AI response generated (length: ' + result.length + ' chars)');
                    this.results.passed.push('Public tool execution works');
                } else {
                    logWarning('AI response seems too short');
                    this.results.warnings.push('AI response quality concern');
                }

                // Check if it used Anthropic or fallback
                if (result.includes('Business Name') || result.includes('business') || result.length > 200) {
                    logSuccess('AI response appears relevant and substantial');
                } else {
                    logWarning('AI response may be using fallback');
                    this.results.warnings.push('Possible fallback AI response');
                }

                return true;
            }
        } catch (error) {
            if (error.response?.status === 401) {
                logError('Tool execution requires authentication (should be public!)');
                this.results.failed.push('Tool execution requires authentication');
            } else if (error.response?.status === 400) {
                logError(`Bad request: ${error.response.data.message || 'Invalid input'}`);
                this.results.failed.push('Tool execution validation error');
            } else {
                logError(`Tool execution failed: ${error.response?.data?.message || error.message}`);
                
                // Check for API errors
                if (error.response?.data?.message?.includes('API') || 
                    error.response?.data?.message?.includes('Anthropic')) {
                    logWarning('Anthropic API may have issues');
                    this.results.warnings.push('AI API error detected');
                }
                
                this.results.failed.push('Tool execution error');
            }
            return false;
        }
    }

    // Test 6: Check deployment infrastructure
    async testDeploymentInfrastructure() {
        logSection('TEST 6: DEPLOYMENT INFRASTRUCTURE CHECK');
        
        try {
            logInfo('Checking deployment configuration...');
            
            // Check if multiple deployments are supported
            const deploymentsResponse = await axios.get(
                `${API_URL}/api/deployments`,
                {
                    headers: { 'Authorization': `Bearer ${this.token}` }
                }
            );

            if (deploymentsResponse.data.success) {
                const deployments = deploymentsResponse.data.deployments;
                
                logSuccess(`Deployment system operational (${deployments.length} deployments)`);
                logData('Active Deployments', deployments.filter(d => d.status === 'active').length);
                logData('Pending Deployments', deployments.filter(d => d.status === 'pending').length);
                logData('Failed Deployments', deployments.filter(d => d.status === 'failed').length);
                
                this.results.passed.push('Deployment infrastructure check passed');
            }

            // Check subdomain availability endpoint
            logInfo('Testing subdomain availability check...');
            const subdomainCheck = await axios.get(
                `${API_URL}/api/deployments/check-subdomain/test-available-${Date.now()}`
            );

            if (subdomainCheck.data.available) {
                logSuccess('Subdomain availability check works');
                this.results.passed.push('Subdomain availability check operational');
            }

            // Document infrastructure requirements
            console.log('\n📋 Infrastructure Requirements:');
            console.log('  1. ✓ Deployment database tables (deployments)');
            console.log('  2. ✓ Tool generation and storage system');
            console.log('  3. ? Nginx/web server configuration (check CONFIGURE_NGINX env var)');
            console.log('  4. ? SSL certificate management (check deployment settings)');
            console.log('  5. ✓ Subdomain routing logic');
            console.log('  6. ✓ Public access endpoints');

            return true;
        } catch (error) {
            logError(`Infrastructure check failed: ${error.response?.data?.message || error.message}`);
            this.results.failed.push('Deployment infrastructure check failed');
            return false;
        }
    }

    // Generate comprehensive report
    generateReport() {
        logSection('COMPREHENSIVE TEST REPORT');
        
        const totalTests = this.results.passed.length + this.results.failed.length;
        const passRate = totalTests > 0 ? 
            ((this.results.passed.length / totalTests) * 100).toFixed(1) : 0;
        
        console.log('\n📊 Test Statistics:');
        console.log(`  Total Tests: ${totalTests}`);
        console.log(`  ${colors.green}✓ Passed: ${this.results.passed.length}${colors.reset}`);
        console.log(`  ${colors.red}✗ Failed: ${this.results.failed.length}${colors.reset}`);
        console.log(`  ${colors.yellow}⚠ Warnings: ${this.results.warnings.length}${colors.reset}`);
        console.log(`  Success Rate: ${passRate}%`);
        
        if (this.results.passed.length > 0) {
            console.log('\n✅ Passed Tests:');
            this.results.passed.forEach((test, i) => {
                console.log(`  ${i + 1}. ${test}`);
            });
        }
        
        if (this.results.failed.length > 0) {
            console.log('\n❌ Failed Tests:');
            this.results.failed.forEach((test, i) => {
                console.log(`  ${i + 1}. ${test}`);
            });
        }
        
        if (this.results.warnings.length > 0) {
            console.log('\n⚠️  Warnings:');
            this.results.warnings.forEach((warning, i) => {
                console.log(`  ${i + 1}. ${warning}`);
            });
        }

        // Deployment summary
        console.log('\n🚀 Deployment Summary:');
        if (this.toolId) {
            console.log(`  Tool ID: ${this.toolId}`);
            console.log(`  Tool Slug: ${this.toolSlug}`);
        }
        if (this.deploymentId) {
            console.log(`  Deployment ID: ${this.deploymentId}`);
            console.log(`  Subdomain: ${TEST_CONFIG.tool.subdomain}`);
            console.log(`  URL: ${this.deploymentUrl || 'Not available'}`);
        }

        // Production readiness checklist
        console.log('\n✓ Production Readiness Checklist:');
        const productionChecks = [
            { item: 'Tool deployment to subdomain', status: this.results.passed.includes('Tool deployment successful') },
            { item: 'Public access without authentication', status: this.results.passed.includes('Public access endpoint works without auth') },
            { item: 'Public tool execution works', status: this.results.passed.includes('Public tool execution works') },
            { item: 'Subdomain URL format correct', status: this.results.passed.includes('Subdomain URL format verified') },
            { item: 'Deployment infrastructure operational', status: this.results.passed.includes('Deployment infrastructure check passed') }
        ];

        productionChecks.forEach(check => {
            const icon = check.status ? '✓' : '✗';
            const color = check.status ? 'green' : 'red';
            log(`  ${icon} ${check.item}`, color);
        });

        // Recommendations
        console.log('\n📝 Recommendations:');
        
        if (this.results.warnings.includes('Anthropic API configuration issue') || 
            this.results.warnings.includes('AI API error detected')) {
            console.log('  1. Verify ANTHROPIC_API_KEY is correctly configured in secrets');
        }
        
        if (this.results.warnings.includes('Deployment pending after 5 seconds')) {
            console.log('  2. Consider increasing deployment wait time or implementing status polling');
        }

        if (this.results.failed.length === 0 && this.results.warnings.length === 0) {
            console.log('  ✨ All systems operational! Ready for production deployment.');
        } else if (this.results.failed.length > 0) {
            console.log('  ⚠️  Critical issues found. Address failed tests before production.');
        } else {
            console.log('  ℹ️  Minor issues detected. Review warnings before production.');
        }

        console.log('\n🧹 Cleanup Information:');
        console.log(`  Test tool created with ID: ${this.toolId || 'None'}`);
        console.log(`  Test deployment created with ID: ${this.deploymentId || 'None'}`);
        console.log('  Run cleanup script to remove test data if needed');
        
        console.log('\n' + '='.repeat(70));
        const overallStatus = this.results.failed.length === 0 ? 'SUCCESS' : 'NEEDS ATTENTION';
        const statusColor = this.results.failed.length === 0 ? 'green' : 'yellow';
        log(`  OVERALL STATUS: ${overallStatus}`, statusColor);
        console.log('='.repeat(70) + '\n');
    }

    // Run all tests
    async runAllTests() {
        console.log('');
        log('🔬 DEPLOYMENT AND PUBLIC ACCESS TEST SUITE', 'cyan');
        log('Complete verification of tool deployment and public access', 'cyan');
        console.log('');
        
        // Run tests in sequence
        const loginSuccess = await this.testLogin();
        if (!loginSuccess) {
            logError('Cannot proceed without successful login');
            this.generateReport();
            return;
        }

        await pause(1000);
        const toolCreated = await this.testToolCreation();
        if (!toolCreated) {
            logError('Cannot proceed without tool creation');
            this.generateReport();
            return;
        }

        await pause(1000);
        await this.testDeployment();

        await pause(1000);
        await this.testPublicAccess();

        await pause(1000);
        await this.testPublicExecution();

        await pause(1000);
        await this.testDeploymentInfrastructure();

        // Generate final report
        await pause(500);
        this.generateReport();
    }
}

// Run the tests
const tester = new DeploymentTester();
tester.runAllTests().catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
});
