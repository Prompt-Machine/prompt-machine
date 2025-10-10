#!/usr/bin/env node

/**
 * Comprehensive Tool Creation Flow Test for Prompt Machine
 * Tests the complete workflow as superadmin:
 * 1. AI Analysis
 * 2. Tool Creation
 * 3. Deployment
 * 4. Database Verification
 */

const fetch = require('node-fetch');
const { Client } = require('pg');
const fs = require('fs');

// Configuration
const API_BASE = 'http://localhost:3001/api';
const FRONTEND_BASE = 'http://localhost:5000';

// Superadmin credentials (from seed.sql)
const SUPERADMIN = {
    email: 'admin@prompt-machine.com',
    password: 'Uhr4ryPWey'
};

// Test data for Lease Agreement Tool
const LEASE_TOOL_DATA = {
    description: "Landlord & Tenant Lease Agreement - A tool to generate customized residential lease agreements with all legal terms and conditions",
    category: "legal",
    targetAudience: "Property owners and managers"
};

// Colors for console output
const colors = {
    green: '\x1b[32m',
    red: '\x1b[31m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    cyan: '\x1b[36m',
    magenta: '\x1b[35m',
    reset: '\x1b[0m'
};

// Test results storage
const testResults = {
    timestamp: new Date().toISOString(),
    tests: [],
    summary: {
        total: 0,
        passed: 0,
        failed: 0,
        warnings: 0
    }
};

// Helper functions
function log(message, color = 'reset') {
    const timestamp = new Date().toISOString().split('T')[1].split('.')[0];
    console.log(`${colors[color]}[${timestamp}] ${message}${colors.reset}`);
}

function logSection(title) {
    console.log('\n' + '='.repeat(60));
    log(title, 'cyan');
    console.log('='.repeat(60));
}

function logResult(testName, success, data = null, error = null) {
    testResults.tests.push({
        name: testName,
        success: success,
        data: data,
        error: error,
        timestamp: new Date().toISOString()
    });
    
    testResults.summary.total++;
    if (success) {
        testResults.summary.passed++;
        log(`✓ ${testName}`, 'green');
    } else {
        testResults.summary.failed++;
        log(`✗ ${testName}: ${error}`, 'red');
    }
    
    if (data) {
        console.log(colors.blue + '  Response data:' + colors.reset);
        console.log('  ' + JSON.stringify(data, null, 2).split('\n').join('\n  '));
    }
}

function logWarning(message) {
    testResults.summary.warnings++;
    log(`⚠ ${message}`, 'yellow');
}

// API Helper functions
async function makeRequest(endpoint, options = {}) {
    try {
        const url = endpoint.startsWith('http') ? endpoint : `${API_BASE}${endpoint}`;
        const response = await fetch(url, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                ...options.headers
            }
        });
        
        const data = await response.json();
        
        return {
            success: response.ok,
            status: response.status,
            data: data
        };
    } catch (error) {
        return {
            success: false,
            status: 0,
            error: error.message
        };
    }
}

// Main test functions
async function loginAsSuperadmin() {
    logSection('1. SUPERADMIN AUTHENTICATION');
    
    const response = await makeRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify(SUPERADMIN)
    });
    
    if (response.success) {
        logResult('Superadmin login', true, {
            user: response.data.user,
            token: response.data.token ? 'Generated' : 'Missing'
        });
        return response.data.token;
    } else {
        logResult('Superadmin login', false, null, response.data.error || 'Login failed');
        return null;
    }
}

async function testAIAnalyzer(token) {
    logSection('2. AI TOOL ANALYZER ENDPOINT');
    
    log('Testing POST /api/prompt-engineer/v2/analyze', 'blue');
    
    const response = await makeRequest('/prompt-engineer/v2/analyze', {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(LEASE_TOOL_DATA)
    });
    
    if (response.success) {
        const analysis = response.data.data;
        logResult('AI Analyzer endpoint', true, {
            analysis: {
                suggestedCategory: analysis.analysis?.suggestedCategory,
                complexity: analysis.estimatedComplexity,
                feasibility: analysis.feasibility,
                calculationType: analysis.calculationType,
                fieldSuggestions: analysis.fieldSuggestions?.length || 0,
                systemPrompt: analysis.systemPrompt ? 'Generated' : 'Missing',
                suggestedTemplates: analysis.suggestedTemplates?.length || 0
            }
        });
        return analysis;
    } else {
        logResult('AI Analyzer endpoint', false, null, response.data.error || 'Analysis failed');
        return null;
    }
}

async function createToolWithAPI(token, analysisData) {
    logSection('3. CREATE TOOL VIA API');
    
    // Prepare tool creation data
    const toolData = {
        name: "Lease Agreement Generator",
        slug: "lease-agreement-" + Date.now(), // Add timestamp to ensure uniqueness
        description: "Generate customized residential lease agreements with all legal terms and conditions",
        prompt_system: analysisData?.systemPrompt || "You are a legal document assistant specializing in residential lease agreements.",
        prompt_template: "Generate a lease agreement based on: {{property_address}}, {{landlord_name}}, {{tenant_name}}, {{monthly_rent}}, {{lease_term}}",
        category: "legal",
        tags: ["legal", "lease", "rental", "agreement"],
        is_public: true,
        fields: []
    };
    
    // Add fields from AI suggestions or use defaults
    if (analysisData?.fieldSuggestions && analysisData.fieldSuggestions.length > 0) {
        toolData.fields = analysisData.fieldSuggestions.map((field, index) => ({
            name: field.name || `field_${index}`,
            label: field.label || field.name,
            type: field.type || 'text',
            placeholder: field.placeholder || '',
            description: field.helpText || '',
            required: field.required || false,
            sortOrder: index
        }));
    } else {
        // Use default fields for lease agreement
        toolData.fields = [
            {
                name: "property_address",
                label: "Property Address",
                type: "textarea",
                placeholder: "Enter the full property address",
                description: "Complete address of the rental property",
                required: true,
                sortOrder: 0
            },
            {
                name: "landlord_name",
                label: "Landlord Name",
                type: "text",
                placeholder: "Enter landlord's full name",
                description: "Legal name of the property owner",
                required: true,
                sortOrder: 1
            },
            {
                name: "tenant_name",
                label: "Tenant Name",
                type: "text",
                placeholder: "Enter tenant's full name",
                description: "Legal name of the tenant",
                required: true,
                sortOrder: 2
            },
            {
                name: "monthly_rent",
                label: "Monthly Rent Amount",
                type: "number",
                placeholder: "Enter monthly rent amount",
                description: "Monthly rental payment in dollars",
                required: true,
                sortOrder: 3
            },
            {
                name: "lease_term",
                label: "Lease Term",
                type: "select",
                description: "Duration of the lease agreement",
                required: true,
                sortOrder: 4,
                choices: [
                    { value: "6_months", label: "6 Months" },
                    { value: "12_months", label: "12 Months" },
                    { value: "24_months", label: "24 Months" },
                    { value: "month_to_month", label: "Month-to-Month" }
                ]
            }
        ];
    }
    
    log('Creating tool with name: ' + toolData.name, 'blue');
    log('Tool slug: ' + toolData.slug, 'blue');
    
    const response = await makeRequest('/tools', {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(toolData)
    });
    
    if (response.success) {
        logResult('Tool creation via API', true, {
            tool: {
                id: response.data.tool?.id,
                name: response.data.tool?.name,
                slug: response.data.tool?.slug,
                fields: response.data.tool?.fields?.length || 0
            }
        });
        return response.data.tool;
    } else {
        logResult('Tool creation via API', false, null, response.data.error || response.data.message);
        return null;
    }
}

async function testDeploymentEndpoints(token, toolId) {
    logSection('4. TEST DEPLOYMENT ENDPOINTS');
    
    // Check if deployment endpoints exist
    const deploymentEndpoints = [
        { path: '/deployments', method: 'GET', name: 'List deployments' },
        { path: '/deployments/available-domains', method: 'GET', name: 'Check available domains' },
        { path: `/deployments/tool/${toolId}`, method: 'GET', name: 'Get tool deployment status' }
    ];
    
    for (const endpoint of deploymentEndpoints) {
        const response = await makeRequest(endpoint.path, {
            method: endpoint.method,
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        if (response.status === 404) {
            logWarning(`${endpoint.name} endpoint not implemented (${endpoint.path})`);
        } else if (response.success) {
            logResult(`${endpoint.name} endpoint`, true, response.data);
        } else {
            logResult(`${endpoint.name} endpoint`, false, null, response.data.error || `Status: ${response.status}`);
        }
    }
    
    // Try to create a deployment
    log('\nAttempting to create deployment for tool...', 'blue');
    const deployResponse = await makeRequest('/deployments', {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
            project_id: toolId,
            subdomain: 'lease-agreement-' + Date.now(),
            deployment_type: 'subdomain'
        })
    });
    
    if (deployResponse.status === 404) {
        logWarning('Deployment creation endpoint not implemented');
    } else if (deployResponse.success) {
        logResult('Create deployment', true, deployResponse.data);
        return deployResponse.data.deployment;
    } else {
        logResult('Create deployment', false, null, deployResponse.data.error || 'Deployment failed');
    }
    
    return null;
}

async function verifyToolFunctionality(token, toolId) {
    logSection('5. VERIFY TOOL FUNCTIONALITY');
    
    // Get list of all tools
    log('Fetching all tools...', 'blue');
    const listResponse = await makeRequest('/tools', {
        method: 'GET',
        headers: {
            'Authorization': `Bearer ${token}`
        }
    });
    
    if (listResponse.success) {
        const tools = listResponse.data.tools || [];
        const createdTool = tools.find(t => t.id === toolId);
        
        if (createdTool) {
            logResult('Tool found in list', true, {
                found: true,
                tool: {
                    id: createdTool.id,
                    name: createdTool.name,
                    slug: createdTool.slug,
                    field_count: createdTool.field_count
                }
            });
        } else {
            logResult('Tool found in list', false, null, 'Tool not found in list');
        }
        
        log(`\nTotal tools found: ${tools.length}`, 'cyan');
    } else {
        logResult('Get tools list', false, null, listResponse.data.error);
    }
    
    // Get specific tool details
    log('\nFetching tool details...', 'blue');
    const detailsResponse = await makeRequest(`/tools/${toolId}`, {
        method: 'GET',
        headers: {
            'Authorization': `Bearer ${token}`
        }
    });
    
    if (detailsResponse.success) {
        const tool = detailsResponse.data.tool;
        logResult('Get tool details', true, {
            id: tool.id,
            name: tool.name,
            slug: tool.slug,
            fields: tool.fields?.length || 0,
            deployments: tool.deployments?.length || 0,
            analytics: tool.analytics
        });
        return tool;
    } else {
        logResult('Get tool details', false, null, detailsResponse.data.error);
        return null;
    }
}

async function checkDatabase(toolId) {
    logSection('6. DATABASE VERIFICATION');
    
    // Database connection using environment variable
    const client = new Client({
        connectionString: process.env.DATABASE_URL
    });
    
    try {
        await client.connect();
        log('Connected to database', 'green');
        
        // Check projects table
        const projectQuery = await client.query(
            'SELECT id, name, slug, category, is_published, created_at FROM projects WHERE id = $1',
            [toolId]
        );
        
        if (projectQuery.rows.length > 0) {
            logResult('Tool in projects table', true, projectQuery.rows[0]);
        } else {
            logResult('Tool in projects table', false, null, 'Tool not found in database');
        }
        
        // Check project_fields table
        const fieldsQuery = await client.query(
            'SELECT field_name, field_type, field_label, field_required FROM project_fields WHERE project_id = $1 ORDER BY sort_order',
            [toolId]
        );
        
        logResult('Fields in project_fields table', true, {
            count: fieldsQuery.rows.length,
            fields: fieldsQuery.rows
        });
        
        // Check if choices exist for select fields
        const choicesQuery = await client.query(`
            SELECT pf.field_name, COUNT(pc.id) as choice_count
            FROM project_fields pf
            LEFT JOIN project_choices pc ON pc.field_id = pf.id
            WHERE pf.project_id = $1 AND pf.field_type IN ('select', 'checkbox', 'radio')
            GROUP BY pf.field_name
        `, [toolId]);
        
        if (choicesQuery.rows.length > 0) {
            logResult('Choices for select fields', true, choicesQuery.rows);
        }
        
        // Check deployments table
        const deploymentQuery = await client.query(
            'SELECT id, subdomain, custom_domain, status FROM deployments WHERE project_id = $1',
            [toolId]
        );
        
        if (deploymentQuery.rows.length > 0) {
            logResult('Deployments in database', true, deploymentQuery.rows[0]);
        } else {
            logWarning('No deployments found in database');
        }
        
        // Check AI generation logs
        const aiLogQuery = await client.query(
            'SELECT generation_type, success, created_at FROM ai_generation_logs WHERE project_id = $1',
            [toolId]
        );
        
        if (aiLogQuery.rows.length > 0) {
            logResult('AI generation logs', true, {
                count: aiLogQuery.rows.length,
                logs: aiLogQuery.rows
            });
        }
        
    } catch (error) {
        logResult('Database verification', false, null, error.message);
    } finally {
        await client.end();
        log('Database connection closed', 'blue');
    }
}

async function generateReport() {
    logSection('TEST REPORT SUMMARY');
    
    const summary = testResults.summary;
    const successRate = ((summary.passed / summary.total) * 100).toFixed(1);
    
    console.log('\n' + '='.repeat(60));
    log('FINAL RESULTS', 'magenta');
    console.log('='.repeat(60));
    
    log(`Total Tests: ${summary.total}`, 'cyan');
    log(`Passed: ${summary.passed}`, 'green');
    log(`Failed: ${summary.failed}`, summary.failed > 0 ? 'red' : 'green');
    log(`Warnings: ${summary.warnings}`, summary.warnings > 0 ? 'yellow' : 'green');
    log(`Success Rate: ${successRate}%`, successRate >= 80 ? 'green' : 'yellow');
    
    // List failed tests
    if (summary.failed > 0) {
        console.log('\n' + colors.red + 'Failed Tests:' + colors.reset);
        testResults.tests
            .filter(t => !t.success)
            .forEach(t => console.log(`  - ${t.name}: ${t.error}`));
    }
    
    // Save detailed report to file
    const reportFilename = `test_report_${new Date().toISOString().replace(/:/g, '-')}.json`;
    fs.writeFileSync(reportFilename, JSON.stringify(testResults, null, 2));
    log(`\nDetailed report saved to: ${reportFilename}`, 'cyan');
    
    // Key findings
    console.log('\n' + colors.magenta + 'KEY FINDINGS:' + colors.reset);
    
    // Check for critical features
    const hasAIAnalyzer = testResults.tests.find(t => t.name === 'AI Analyzer endpoint')?.success;
    const hasToolCreation = testResults.tests.find(t => t.name === 'Tool creation via API')?.success;
    const hasDeployment = testResults.tests.find(t => t.name.includes('deployment'))?.success;
    
    console.log(`  ${hasAIAnalyzer ? '✓' : '✗'} AI Analyzer: ${hasAIAnalyzer ? 'Working' : 'Not working'}`);
    console.log(`  ${hasToolCreation ? '✓' : '✗'} Tool Creation: ${hasToolCreation ? 'Working' : 'Not working'}`);
    console.log(`  ${hasDeployment ? '✓' : '✗'} Deployment: ${hasDeployment ? 'Implemented' : 'Not implemented'}`);
    
    if (summary.warnings > 0) {
        console.log('\n' + colors.yellow + 'Missing/Incomplete Features:' + colors.reset);
        console.log('  - Deployment endpoints not fully implemented');
        console.log('  - Subdomain configuration may need setup');
    }
    
    console.log('\n' + '='.repeat(60));
}

// Main execution
async function runCompleteTest() {
    console.clear();
    log('PROMPT MACHINE - COMPLETE TOOL CREATION FLOW TEST', 'magenta');
    log('Testing as: SUPERADMIN', 'cyan');
    log('Target: Landlord & Tenant Lease Agreement Tool', 'cyan');
    console.log('='.repeat(60));
    
    try {
        // Step 1: Login
        const token = await loginAsSuperadmin();
        if (!token) {
            log('Cannot proceed without authentication', 'red');
            return;
        }
        
        // Step 2: Test AI Analyzer
        const analysisData = await testAIAnalyzer(token);
        
        // Step 3: Create Tool
        const createdTool = await createToolWithAPI(token, analysisData);
        if (!createdTool) {
            log('Tool creation failed - continuing with limited tests', 'yellow');
        }
        
        // Step 4: Test Deployment
        if (createdTool) {
            const deployment = await testDeploymentEndpoints(token, createdTool.id);
        }
        
        // Step 5: Verify Functionality
        if (createdTool) {
            const toolDetails = await verifyToolFunctionality(token, createdTool.id);
        }
        
        // Step 6: Database Verification
        if (createdTool) {
            await checkDatabase(createdTool.id);
        }
        
        // Generate final report
        await generateReport();
        
    } catch (error) {
        log(`Critical error: ${error.message}`, 'red');
        console.error(error);
    }
}

// Run the test suite
runCompleteTest().catch(error => {
    console.error('Test suite failed:', error);
    process.exit(1);
});