#!/usr/bin/env node

/**
 * COMPLETE TOOL CREATION AND DEPLOYMENT FLOW TEST
 * Tests the entire lifecycle from AI generation to public access
 */

const axios = require('axios');
const readline = require('readline');
const { v4: uuidv4 } = require('uuid');

const API_URL = process.env.API_URL || 'http://localhost:3001';
const APP_URL = process.env.APP_URL || 'http://localhost:5000';

// Test configuration
const TEST_CONFIG = {
    superadmin: {
        email: 'admin@prompt-machine.com',
        password: 'Admin123!@#'
    },
    tool: {
        name: 'Landlord & Tenant Lease Agreement ' + Date.now(),
        description: 'Generate comprehensive lease agreements between landlords and tenants with customizable terms, legal clauses, and jurisdiction-specific requirements.',
        type: 'legal',
        subdomain: 'lease-agreement-' + Date.now()
    }
};

// Color codes for console output
const colors = {
    reset: '\x1b[0m',
    green: '\x1b[32m',
    red: '\x1b[31m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    cyan: '\x1b[36m'
};

function log(message, color = 'reset') {
    console.log(`${colors[color]}${message}${colors.reset}`);
}

function logSection(title) {
    console.log('\n' + '='.repeat(60));
    log(title, 'cyan');
    console.log('='.repeat(60));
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

// Helper to pause execution
function pause(ms = 2000) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// Main test class
class ToolFlowTester {
    constructor() {
        this.token = null;
        this.userId = null;
        this.toolId = null;
        this.deploymentId = null;
        this.toolSlug = null;
        this.results = {
            passed: [],
            failed: [],
            warnings: []
        };
    }

    // 1. Test Login
    async testLogin() {
        logSection('1. TESTING SUPERADMIN LOGIN');
        
        try {
            const response = await axios.post(`${API_URL}/api/auth/login`, {
                email: TEST_CONFIG.superadmin.email,
                password: TEST_CONFIG.superadmin.password
            });

            if (response.data.success) {
                this.token = response.data.token;
                this.userId = response.data.user.id;
                
                const user = response.data.user;
                logSuccess(`Logged in as ${user.email}`);
                logInfo(`Role: ${user.role}`);
                logInfo(`User ID: ${user.id}`);
                
                if (user.role !== 'superadmin') {
                    logWarning('User is not superadmin, some features may be restricted');
                    this.results.warnings.push('User role is not superadmin');
                }
                
                this.results.passed.push('Login successful');
                return true;
            } else {
                throw new Error('Login failed');
            }
        } catch (error) {
            logError(`Login failed: ${error.response?.data?.message || error.message}`);
            this.results.failed.push(`Login: ${error.message}`);
            return false;
        }
    }

    // 2. Test AI Tool Generation
    async testAIGeneration() {
        logSection('2. TESTING AI TOOL GENERATION');
        
        try {
            // Step 1: Analyze the tool request
            logInfo('Analyzing tool request with AI...');
            const analysisResponse = await axios.post(
                `${API_URL}/api/prompt-engineer/v2/analyze`,
                {
                    description: TEST_CONFIG.tool.description,
                    toolType: TEST_CONFIG.tool.type,
                    targetAudience: 'landlords, property managers, tenants',
                    complexity: 'advanced',
                    features: ['legal compliance', 'customizable terms', 'jurisdiction-specific']
                },
                {
                    headers: { 'Authorization': `Bearer ${this.token}` }
                }
            );

            if (analysisResponse.data.success) {
                const analysis = analysisResponse.data.data;
                logSuccess('AI analysis completed');
                logInfo(`Suggested complexity: ${analysis.estimatedComplexity}`);
                logInfo(`Calculation type: ${analysis.calculationType}`);
                logInfo(`Field suggestions: ${analysis.fieldSuggestions?.length || 0} fields`);
                
                // Display field suggestions
                if (analysis.fieldSuggestions?.length > 0) {
                    console.log('\nSuggested Fields:');
                    analysis.fieldSuggestions.slice(0, 5).forEach((field, i) => {
                        console.log(`  ${i + 1}. ${field.label} (${field.type})`);
                    });
                }
                
                this.results.passed.push('AI analysis successful');
            }

            await pause(1000);

            // Step 2: Generate the tool
            logInfo('Generating tool with AI...');
            const generateResponse = await axios.post(
                `${API_URL}/api/prompt-engineer/v2/generate`,
                {
                    name: TEST_CONFIG.tool.name,
                    description: TEST_CONFIG.tool.description,
                    toolType: TEST_CONFIG.tool.type,
                    enableCalculations: false,
                    accessLevel: 'public',
                    fields: [
                        {
                            field_name: 'landlord_name',
                            field_label: 'Landlord Full Name',
                            field_type: 'text',
                            field_required: true,
                            field_placeholder: 'Enter landlord\'s full legal name'
                        },
                        {
                            field_name: 'tenant_name',
                            field_label: 'Tenant Full Name',
                            field_type: 'text',
                            field_required: true,
                            field_placeholder: 'Enter tenant\'s full legal name'
                        },
                        {
                            field_name: 'property_address',
                            field_label: 'Property Address',
                            field_type: 'textarea',
                            field_required: true,
                            field_placeholder: 'Enter complete property address'
                        },
                        {
                            field_name: 'monthly_rent',
                            field_label: 'Monthly Rent Amount',
                            field_type: 'number',
                            field_required: true,
                            field_placeholder: 'Enter monthly rent in dollars'
                        },
                        {
                            field_name: 'lease_term',
                            field_label: 'Lease Term',
                            field_type: 'select',
                            field_required: true,
                            choices: [
                                { value: '6_months', label: '6 Months' },
                                { value: '1_year', label: '1 Year' },
                                { value: '2_years', label: '2 Years' },
                                { value: 'month_to_month', label: 'Month-to-Month' }
                            ]
                        },
                        {
                            field_name: 'jurisdiction',
                            field_label: 'State/Province',
                            field_type: 'text',
                            field_required: true,
                            field_placeholder: 'e.g., California, Ontario'
                        }
                    ],
                    systemPrompt: 'You are a legal expert specializing in residential lease agreements. Generate comprehensive, legally-sound lease agreements based on the provided information.'
                },
                {
                    headers: { 'Authorization': `Bearer ${this.token}` }
                }
            );

            if (generateResponse.data.success) {
                const tool = generateResponse.data.data;
                this.toolId = tool.project.id;
                this.toolSlug = tool.project.slug;
                
                logSuccess('Tool generated successfully');
                logInfo(`Tool ID: ${this.toolId}`);
                logInfo(`Tool Slug: ${this.toolSlug}`);
                logInfo(`Fields created: ${tool.fields?.length || 0}`);
                
                this.results.passed.push('Tool generation successful');
                return true;
            } else {
                throw new Error('Tool generation failed');
            }

        } catch (error) {
            logError(`AI generation failed: ${error.response?.data?.message || error.message}`);
            
            // Check if it's an API key issue
            if (error.response?.data?.message?.includes('API key') || 
                error.response?.data?.message?.includes('Anthropic')) {
                logWarning('Anthropic API key may not be configured correctly');
                this.results.warnings.push('Anthropic API configuration issue');
            }
            
            this.results.failed.push(`AI generation: ${error.message}`);
            return false;
        }
    }

    // 3. Test Tool Creation Workflow
    async testToolWorkflow() {
        logSection('3. TESTING TOOL CREATION WORKFLOW');
        
        try {
            // Get the created tool
            logInfo('Fetching created tool details...');
            const toolResponse = await axios.get(
                `${API_URL}/api/tools/${this.toolId}`,
                {
                    headers: { 'Authorization': `Bearer ${this.token}` }
                }
            );

            if (toolResponse.data.success) {
                const tool = toolResponse.data.tool;
                logSuccess('Tool retrieved successfully');
                
                console.log('\nTool Details:');
                console.log(`  Name: ${tool.name}`);
                console.log(`  Status: ${tool.is_published ? 'Published' : 'Draft'}`);
                console.log(`  Fields: ${tool.field_count || 0}`);
                console.log(`  Created: ${new Date(tool.created_at).toLocaleString()}`);
                
                // Verify in "My Tools" list
                logInfo('Verifying tool appears in "My Tools" list...');
                const toolsListResponse = await axios.get(
                    `${API_URL}/api/tools`,
                    {
                        headers: { 'Authorization': `Bearer ${this.token}` }
                    }
                );

                const foundTool = toolsListResponse.data.tools.find(t => t.id === this.toolId);
                if (foundTool) {
                    logSuccess('Tool appears in "My Tools" list');
                    this.results.passed.push('Tool appears in list');
                } else {
                    logWarning('Tool not found in "My Tools" list');
                    this.results.warnings.push('Tool not in list');
                }
                
                this.results.passed.push('Tool workflow completed');
                return true;
            }

        } catch (error) {
            logError(`Tool workflow failed: ${error.response?.data?.message || error.message}`);
            this.results.failed.push(`Tool workflow: ${error.message}`);
            return false;
        }
    }

    // 4. Test Tool Deployment
    async testDeployment() {
        logSection('4. TESTING TOOL DEPLOYMENT');
        
        try {
            // First, check if direct deploy endpoint exists
            logInfo('Checking for /api/tools/:id/deploy endpoint...');
            
            try {
                const deployDirectResponse = await axios.post(
                    `${API_URL}/api/tools/${this.toolId}/deploy`,
                    {
                        subdomain: TEST_CONFIG.tool.subdomain
                    },
                    {
                        headers: { 'Authorization': `Bearer ${this.token}` }
                    }
                );
                
                if (deployDirectResponse.data.success) {
                    logSuccess('Direct deploy endpoint works');
                    this.deploymentId = deployDirectResponse.data.deployment.id;
                    this.results.passed.push('Direct deploy endpoint exists');
                }
            } catch (directError) {
                if (directError.response?.status === 404) {
                    logWarning('Direct deploy endpoint not found, using deployments API');
                    
                    // Use the standard deployments endpoint
                    logInfo('Creating deployment via /api/deployments...');
                    const deployResponse = await axios.post(
                        `${API_URL}/api/deployments`,
                        {
                            project_id: this.toolId,
                            subdomain: TEST_CONFIG.tool.subdomain,
                            deployment_config: {
                                enable_analytics: true
                            }
                        },
                        {
                            headers: { 'Authorization': `Bearer ${this.token}` }
                        }
                    );

                    if (deployResponse.data.success) {
                        this.deploymentId = deployResponse.data.deployment.id;
                        logSuccess('Deployment created successfully');
                        logInfo(`Deployment ID: ${this.deploymentId}`);
                        logInfo(`URL: ${deployResponse.data.deployment.url}`);
                        
                        // Wait for deployment to complete
                        logInfo('Waiting for deployment to activate...');
                        await pause(5000);
                        
                        // Check deployment status
                        const statusResponse = await axios.get(
                            `${API_URL}/api/deployments/${this.deploymentId}`,
                            {
                                headers: { 'Authorization': `Bearer ${this.token}` }
                            }
                        );
                        
                        const deployment = statusResponse.data.deployment;
                        logInfo(`Deployment status: ${deployment.status}`);
                        
                        if (deployment.status === 'active') {
                            logSuccess('Deployment is active');
                            this.results.passed.push('Deployment successful');
                        } else if (deployment.status === 'pending') {
                            logWarning('Deployment still pending (may take a few seconds)');
                            this.results.warnings.push('Deployment pending');
                        } else {
                            logError(`Deployment failed with status: ${deployment.status}`);
                            this.results.failed.push('Deployment failed');
                        }
                        
                        return true;
                    }
                } else {
                    throw directError;
                }
            }

        } catch (error) {
            logError(`Deployment failed: ${error.response?.data?.message || error.message}`);
            this.results.failed.push(`Deployment: ${error.message}`);
            return false;
        }
    }

    // 5. Test Public Access
    async testPublicAccess() {
        logSection('5. TESTING PUBLIC ACCESS');
        
        try {
            // Test public tool endpoint
            logInfo('Testing public tool access endpoint...');
            
            // Try the public endpoint without authentication
            try {
                const publicResponse = await axios.get(
                    `${API_URL}/api/public/tools/${this.toolSlug}`
                );
                
                if (publicResponse.data.success) {
                    logSuccess('Public endpoint exists and works');
                    this.results.passed.push('Public endpoint accessible');
                    
                    const tool = publicResponse.data.tool;
                    console.log('\nPublic Tool Data:');
                    console.log(`  Name: ${tool.name}`);
                    console.log(`  Fields: ${tool.fields?.length || 0}`);
                }
            } catch (publicError) {
                if (publicError.response?.status === 404) {
                    logWarning('Public endpoint not implemented, needs to be created');
                    this.results.warnings.push('Public endpoint missing');
                    
                    // Document what needs to be implemented
                    logInfo('Required implementation:');
                    console.log('  - Create /api/public/tools/:slug endpoint');
                    console.log('  - No authentication required');
                    console.log('  - Return tool configuration and fields');
                } else {
                    throw publicError;
                }
            }

            // Test tool execution endpoint
            logInfo('Testing tool execution endpoint...');
            
            try {
                const executeResponse = await axios.post(
                    `${API_URL}/api/tools/execute`,
                    {
                        tool_id: this.toolId,
                        inputs: {
                            landlord_name: 'John Smith',
                            tenant_name: 'Jane Doe',
                            property_address: '123 Main St, Apt 4B, San Francisco, CA 94102',
                            monthly_rent: '2500',
                            lease_term: '1_year',
                            jurisdiction: 'California'
                        },
                        subdomain: TEST_CONFIG.tool.subdomain
                    }
                );
                
                if (executeResponse.data.success) {
                    logSuccess('Tool execution successful');
                    this.results.passed.push('Tool execution works');
                    
                    console.log('\nGenerated Result Preview:');
                    const preview = executeResponse.data.result.substring(0, 200);
                    console.log(`  ${preview}...`);
                }
            } catch (executeError) {
                if (executeError.response?.status === 404) {
                    logWarning('Tool execution endpoint not implemented');
                    this.results.warnings.push('Execute endpoint missing');
                    
                    logInfo('Required implementation:');
                    console.log('  - Create /api/tools/execute endpoint');
                    console.log('  - Accept tool_id and inputs');
                    console.log('  - Generate AI response using configured prompts');
                } else if (executeError.response?.status === 401) {
                    logWarning('Tool execution requires authentication (should be public)');
                    this.results.warnings.push('Execute endpoint requires auth');
                } else {
                    throw executeError;
                }
            }

            return true;

        } catch (error) {
            logError(`Public access test failed: ${error.response?.data?.message || error.message}`);
            this.results.failed.push(`Public access: ${error.message}`);
            return false;
        }
    }

    // Generate summary report
    generateReport() {
        logSection('TEST RESULTS SUMMARY');
        
        const totalTests = this.results.passed.length + this.results.failed.length;
        const passRate = totalTests > 0 ? 
            ((this.results.passed.length / totalTests) * 100).toFixed(1) : 0;
        
        console.log('\n📊 Overall Results:');
        console.log(`  Total Tests: ${totalTests}`);
        console.log(`  ${colors.green}Passed: ${this.results.passed.length}${colors.reset}`);
        console.log(`  ${colors.red}Failed: ${this.results.failed.length}${colors.reset}`);
        console.log(`  ${colors.yellow}Warnings: ${this.results.warnings.length}${colors.reset}`);
        console.log(`  Pass Rate: ${passRate}%`);
        
        if (this.results.passed.length > 0) {
            console.log('\n✅ Passed Tests:');
            this.results.passed.forEach(test => {
                console.log(`  • ${test}`);
            });
        }
        
        if (this.results.failed.length > 0) {
            console.log('\n❌ Failed Tests:');
            this.results.failed.forEach(test => {
                console.log(`  • ${test}`);
            });
        }
        
        if (this.results.warnings.length > 0) {
            console.log('\n⚠️ Warnings:');
            this.results.warnings.forEach(warning => {
                console.log(`  • ${warning}`);
            });
        }
        
        // Recommendations
        console.log('\n📝 Recommendations:');
        
        if (!this.results.passed.includes('Direct deploy endpoint exists')) {
            console.log('  1. Implement /api/tools/:id/deploy endpoint for easier deployment');
        }
        
        if (this.results.warnings.includes('Public endpoint missing')) {
            console.log('  2. Create /api/public/tools/:slug endpoint for public tool access');
        }
        
        if (this.results.warnings.includes('Execute endpoint missing')) {
            console.log('  3. Implement /api/tools/execute endpoint for tool execution');
        }
        
        if (this.results.warnings.includes('Anthropic API configuration issue')) {
            console.log('  4. Verify ANTHROPIC_API_KEY is properly configured');
        }
        
        // Cleanup recommendations
        if (this.toolId) {
            console.log('\n🧹 Cleanup:');
            console.log(`  Tool ID created: ${this.toolId}`);
            console.log(`  Deployment ID: ${this.deploymentId || 'None'}`);
            console.log('  Run cleanup script to remove test data if needed');
        }
    }

    // Run all tests
    async runAllTests() {
        console.log('');
        log('🚀 PROMPT ENGINEER COMPLETE FLOW TEST', 'cyan');
        log('Testing from AI generation to public deployment', 'cyan');
        console.log('');
        
        // Run tests in sequence
        const loginSuccess = await this.testLogin();
        if (!loginSuccess) {
            logError('Cannot proceed without successful login');
            this.generateReport();
            return;
        }
        
        const aiSuccess = await this.testAIGeneration();
        if (!aiSuccess) {
            logWarning('AI generation failed, continuing with limited tests...');
        }
        
        if (this.toolId) {
            await this.testToolWorkflow();
            await this.testDeployment();
            await this.testPublicAccess();
        }
        
        // Generate final report
        this.generateReport();
    }
}

// Main execution
async function main() {
    const tester = new ToolFlowTester();
    
    try {
        await tester.runAllTests();
    } catch (error) {
        console.error('\nUnexpected error during testing:', error);
        process.exit(1);
    }
}

// Run the tests
main().catch(console.error);