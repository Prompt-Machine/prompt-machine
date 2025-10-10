#!/usr/bin/env node

const axios = require('axios');
const API_URL = process.env.API_URL || 'http://localhost:3001';

async function testGeneration() {
    try {
        // Login first
        console.log('Logging in...');
        const loginResponse = await axios.post(`${API_URL}/api/auth/login`, {
            email: 'admin@prompt-machine.com',
            password: 'Admin123!@#'
        });
        
        const token = loginResponse.data.token;
        console.log('✓ Logged in successfully');
        
        // Test generation with explicit fields
        console.log('\nTesting generation with explicit fields...');
        const generateResponse = await axios.post(
            `${API_URL}/api/prompt-engineer/v2/generate`,
            {
                name: 'Test Tool ' + Date.now(),
                description: 'A test tool for debugging',
                toolType: 'utility',
                enableCalculations: false,
                accessLevel: 'public',
                fields: [
                    {
                        name: 'test_field',
                        label: 'Test Field',
                        type: 'text',
                        required: true,
                        placeholder: 'Enter test',
                        helpText: 'This is a test field'
                    }
                ]
            },
            {
                headers: { 'Authorization': `Bearer ${token}` }
            }
        );
        
        console.log('✓ Generation successful');
        console.log('Tool ID:', generateResponse.data.data.project.id);
        console.log('Fields created:', generateResponse.data.data.fields?.length || 0);
        
    } catch (error) {
        console.error('Error:', error.response?.data || error.message);
        
        // Log detailed error
        if (error.response?.data) {
            console.error('\nDetailed error:');
            console.error('Status:', error.response.status);
            console.error('Message:', error.response.data.message);
            console.error('Error:', error.response.data.error);
        }
    }
}

testGeneration();