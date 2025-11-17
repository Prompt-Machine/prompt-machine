const { query } = require('./api/src/config/database');
const Anthropic = require('@anthropic-ai/sdk');

const anthropic = new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY || ''
});

const MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-5-20250929';

async function generatePublicDescription(name, description, targetAudience = 'general') {
    const prompt = `You are an SEO expert and technical writer. Generate a compelling, SEO-friendly public description for this AI tool.

Tool Name: ${name}
Internal Description: ${description}
Target Audience: ${targetAudience}

Requirements:
1. Keep it between 120-160 characters (optimal for meta descriptions)
2. Include relevant keywords naturally
3. Make it engaging and action-oriented
4. Focus on benefits to the user
5. Avoid technical jargon unless targeting professionals
6. Include a subtle call-to-action
7. Do NOT mention that this is an AI tool or use phrases like "AI-powered" unless absolutely necessary

Generate ONLY the description text, nothing else.`;

    const response = await anthropic.messages.create({
        model: MODEL,
        max_tokens: 200,
        temperature: 0.7,
        messages: [{
            role: 'user',
            content: prompt
        }]
    });

    return response.content[0].text.trim();
}

async function updateAllProjects() {
    try {
        console.log('Fetching all projects...');

        const result = await query(
            `SELECT id, name, description, metadata, user_id
             FROM projects
             WHERE user_id IS NOT NULL
             ORDER BY created_at DESC`
        );

        console.log(`Found ${result.rows.length} projects to update\n`);

        let updated = 0;
        let skipped = 0;
        let errors = 0;

        for (const project of result.rows) {
            try {
                const metadata = project.metadata || {};

                // Check if already has a public description different from regular description
                if (metadata.publicDescription &&
                    metadata.publicDescription !== project.description) {
                    console.log(`⏭️  Skipping "${project.name}" - already has custom public description`);
                    skipped++;
                    continue;
                }

                console.log(`🔄 Generating description for "${project.name}"...`);

                const publicDescription = await generatePublicDescription(
                    project.name,
                    project.description
                );

                // Update metadata with new public description
                const updatedMetadata = {
                    ...metadata,
                    publicDescription
                };

                await query(
                    `UPDATE projects
                     SET metadata = $1, updated_at = NOW()
                     WHERE id = $2`,
                    [JSON.stringify(updatedMetadata), project.id]
                );

                console.log(`✅ Updated "${project.name}"`);
                console.log(`   Description: ${publicDescription}\n`);
                updated++;

                // Small delay to avoid rate limiting
                await new Promise(resolve => setTimeout(resolve, 1000));

            } catch (error) {
                console.error(`❌ Error updating "${project.name}":`, error.message);
                errors++;
            }
        }

        console.log('\n========================================');
        console.log('Summary:');
        console.log(`✅ Updated: ${updated}`);
        console.log(`⏭️  Skipped: ${skipped}`);
        console.log(`❌ Errors: ${errors}`);
        console.log(`📊 Total: ${result.rows.length}`);
        console.log('========================================');

        process.exit(0);

    } catch (error) {
        console.error('Fatal error:', error);
        process.exit(1);
    }
}

updateAllProjects();
