// Generate Lifetime Meter App
const path = require('path');

// Set up environment
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const { query } = require('./src/config/database');
const conversationService = require('./src/services/instavibeConversation');
const codeGeneratorService = require('./src/services/instavibeCodeGenerator');
const { logger } = require('./src/utils/logger');

const PROJECT_ID = '06908290-884c-4838-8201-ad47dcf04bba';

async function generateApp() {
    try {
        console.log('🚀 Starting Lifetime Meter app generation...\n');

        // Get project details
        const projectResult = await query(
            'SELECT * FROM instavibe_projects WHERE id = $1',
            [PROJECT_ID]
        );

        if (projectResult.rows.length === 0) {
            throw new Error('Project not found');
        }

        const project = projectResult.rows[0];
        console.log('✓ Project found:', project.name);
        console.log('✓ Status:', project.status);

        // Get conversation history
        const conversationResult = await query(
            'SELECT * FROM instavibe_conversations WHERE project_id = $1 ORDER BY created_at ASC',
            [PROJECT_ID]
        );

        console.log('✓ Conversation messages:', conversationResult.rows.length);

        if (conversationResult.rows.length === 0) {
            throw new Error('No conversation found');
        }

        const initialMessage = conversationResult.rows[0];
        console.log('✓ Initial request found\n');

        // Update project status to generating
        await query(
            'UPDATE instavibe_projects SET status = $1, updated_at = NOW() WHERE id = $2',
            ['generating', PROJECT_ID]
        );
        console.log('📝 Updated project status to: generating\n');

        // Generate the app code
        console.log('🤖 Calling AI agents to generate code...');
        console.log('This may take several minutes...\n');

        const generatedCode = await codeGeneratorService.generateApplication({
            requirements: initialMessage.content,
            projectId: PROJECT_ID,
            userId: project.user_id,
            conversationHistory: conversationResult.rows.map(msg => ({
                role: msg.role,
                content: msg.content
            })),
            projectName: project.name,
            advertisingEnabled: true
        });

        console.log('✓ Code generation complete!\n');
        console.log('Generated files:');
        console.log('  - HTML:', generatedCode.code && generatedCode.code.html ? 'Yes' : 'No');
        console.log('  - CSS:', generatedCode.code && generatedCode.code.css ? 'Yes' : 'No');
        console.log('  - JavaScript:', generatedCode.code && generatedCode.code.js ? 'Yes' : 'No');
        console.log('  - SEO Data:', generatedCode.seo ? 'Yes' : 'No');
        console.log('  - Q&A Pairs:', generatedCode.qa_pairs ? generatedCode.qa_pairs.length : 0);

        // Note: The code is already saved to the database by generateApplication()
        // No need to update it again here

        console.log('\n✅ Project saved to database by code generator!');
        console.log('✓ Status: ready');
        console.log('\nNext steps:');
        console.log('1. Review the generated code');
        console.log('2. Deploy the app');
        console.log('3. Test all features');

    } catch (error) {
        logger.error('Generation failed:', error);
        console.error('\n❌ Error:', error.message);
        console.error(error.stack);

        // Update project status to error
        try {
            await query(
                'UPDATE instavibe_projects SET status = $1, updated_at = NOW() WHERE id = $2',
                ['error', PROJECT_ID]
            );
        } catch (updateError) {
            console.error('Failed to update project status:', updateError);
        }

        process.exit(1);
    }
}

generateApp();
