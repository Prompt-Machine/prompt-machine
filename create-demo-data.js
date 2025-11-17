// Create Comprehensive Demo Data for Monetization System
const { query } = require('./api/src/config/database');
const { v4: uuidv4 } = require('uuid');

async function createDemoData() {
    try {
        console.log('🚀 Creating comprehensive demo data...\n');

        // Get user IDs
        const usersResult = await query(`
            SELECT id, email, role FROM users
            WHERE email IN ('admin@prompt-machine.com', 'demo-admin@prompt-machine.com', 'demo-user@prompt-machine.com')
        `);
        const users = {};
        usersResult.rows.forEach(u => {
            users[u.role === 'superadmin' ? 'superadmin' : u.role] = u.id;
        });

        console.log('✓ Found users:', Object.keys(users));

        // 1. Create demo tools/projects
        console.log('\n📝 Creating demo tools...');

        const demoProject1 = uuidv4();
        await query(`
            INSERT INTO projects (id, user_id, name, slug, description, category, prompt_template, metadata, is_published, version)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
            ON CONFLICT (slug) DO UPDATE SET name = $3
        `, [
            demoProject1,
            users.superadmin,
            'AI Blog Post Generator',
            'ai-blog-post-generator-demo',
            'Generate high-quality blog posts on any topic with AI assistance',
            'content',
            'Write a comprehensive blog post about {{topic}} for {{audience}}. The post should be {{tone}} in tone and include {{sections}} sections.',
            JSON.stringify({ enhanced_demo: 'true', featured: true }),
            true,
            '1.0.0'
        ]);
        console.log('  ✓ Created: AI Blog Post Generator');

        const demoProject2 = uuidv4();
        await query(`
            INSERT INTO projects (id, user_id, name, slug, description, category, prompt_template, metadata, is_published, version)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
            ON CONFLICT (slug) DO UPDATE SET name = $3
        `, [
            demoProject2,
            users.admin,
            'Product Description Writer',
            'product-description-writer-demo',
            'Create compelling product descriptions that convert',
            'marketing',
            'Write a product description for {{product_name}}. Target audience: {{target_audience}}. Key features: {{features}}. Tone: {{tone}}.',
            JSON.stringify({ enhanced_demo: 'true', premium: true }),
            true,
            '1.0.0'
        ]);
        console.log('  ✓ Created: Product Description Writer');

        const demoProject3 = uuidv4();
        await query(`
            INSERT INTO projects (id, user_id, name, slug, description, category, prompt_template, metadata, is_published, version)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
            ON CONFLICT (slug) DO UPDATE SET name = $3
        `, [
            demoProject3,
            users.user,
            'Email Newsletter Generator',
            'email-newsletter-generator-demo',
            'Generate engaging email newsletters in minutes',
            'marketing',
            'Create an email newsletter about {{topic}}. Include {{sections}} sections. Tone: {{tone}}. Call to action: {{cta}}.',
            JSON.stringify({ enhanced_demo: 'true' }),
            true,
            '1.0.0'
        ]);
        console.log('  ✓ Created: Email Newsletter Generator');

        // 2. Create deployments with advertising configurations
        console.log('\n🚀 Creating deployments with advertising...');

        const deployment1 = uuidv4();
        await query(`
            INSERT INTO deployments (id, project_id, subdomain, status, ssl_enabled, advertising_config)
            VALUES ($1, $2, $3, $4, $5, $6)
            ON CONFLICT (subdomain) DO UPDATE SET advertising_config = $6
        `, [
            deployment1,
            demoProject1,
            'ai-blog-generator-demo',
            'active',
            true,
            JSON.stringify({
                enabled: true,
                provider: 'google-adsense',
                publisher_id: 'ca-pub-DEMO123456789',
                slots: {
                    header: { enabled: true, slot_id: '1234567890' },
                    content: { enabled: true, slot_id: '0987654321' },
                    footer: { enabled: true, slot_id: '1122334455' }
                },
                revenue_share: {
                    enabled: true,
                    percentage: 70
                }
            })
        ]);
        console.log('  ✓ Deployed: ai-blog-generator-demo (with Google AdSense @ 70% revenue share)');

        const deployment2 = uuidv4();
        await query(`
            INSERT INTO deployments (id, project_id, subdomain, status, ssl_enabled, advertising_config)
            VALUES ($1, $2, $3, $4, $5, $6)
            ON CONFLICT (subdomain) DO UPDATE SET advertising_config = $6
        `, [
            deployment2,
            demoProject2,
            'product-description-demo',
            'active',
            true,
            JSON.stringify({
                enabled: true,
                provider: 'custom-html',
                custom_code: '<div class="demo-ad" style="padding: 20px; background: #f0f0f0; text-align: center;">📢 Custom Ad Slot</div>',
                slots: {
                    header: { enabled: true },
                    footer: { enabled: true }
                },
                revenue_share: {
                    enabled: true,
                    percentage: 80
                }
            })
        ]);
        console.log('  ✓ Deployed: product-description-demo (with Custom HTML @ 80% revenue share)');

        const deployment3 = uuidv4();
        await query(`
            INSERT INTO deployments (id, project_id, subdomain, status, ssl_enabled, advertising_config)
            VALUES ($1, $2, $3, $4, $5, $6)
            ON CONFLICT (subdomain) DO UPDATE SET advertising_config = $6
        `, [
            deployment3,
            demoProject3,
            'email-newsletter-demo',
            'active',
            true,
            JSON.stringify({
                enabled: false,
                provider: null,
                revenue_share: {
                    enabled: false,
                    percentage: 0
                }
            })
        ]);
        console.log('  ✓ Deployed: email-newsletter-demo (no ads)');

        // 3. Update advertising settings
        console.log('\n💰 Updating advertising settings...');

        await query(`
            UPDATE advertising_settings
            SET setting_value = $1
            WHERE setting_key = 'default_config'
        `, [JSON.stringify({
            enabled: true,
            default_provider: 'google-adsense',
            default_revenue_share: 70,
            minimum_revenue_share: 50,
            maximum_revenue_share: 90
        })]);
        console.log('  ✓ Updated default_config');

        await query(`
            UPDATE advertising_settings
            SET setting_value = $1
            WHERE setting_key = 'revenue_rules'
        `, [JSON.stringify({
            platform_minimum: 10,
            platform_maximum: 50,
            creator_minimum: 50,
            creator_maximum: 90,
            default_split: { platform: 30, creator: 70 }
        })]);
        console.log('  ✓ Updated revenue_rules');

        // 4. Create demo analytics events
        console.log('\n📊 Creating demo analytics...');

        for (let i = 0; i < 10; i++) {
            await query(`
                INSERT INTO analytics_events (id, event_type, user_id, metadata)
                VALUES ($1, $2, $3, $4)
            `, [
                uuidv4(),
                'tool_execution',
                users[i % 2 === 0 ? 'superadmin' : 'user'],
                JSON.stringify({
                    project_id: i % 3 === 0 ? demoProject1 : i % 3 === 1 ? demoProject2 : demoProject3,
                    execution_time_ms: Math.floor(Math.random() * 5000) + 500,
                    tokens_used: Math.floor(Math.random() * 2000) + 100
                })
            ]);
        }
        console.log('  ✓ Created 10 analytics events');

        console.log('\n✅ Demo data creation complete!\n');
        console.log('📋 Summary:');
        console.log('  - 3 demo tools created');
        console.log('  - 3 deployments (2 with ads, 1 without)');
        console.log('  - Advertising settings configured');
        console.log('  - 10 analytics events generated');
        console.log('\n🌐 Deployed tools:');
        console.log('  - https://ai-blog-generator-demo.tool.prompt-machine.com');
        console.log('  - https://product-description-demo.tool.prompt-machine.com');
        console.log('  - https://email-newsletter-demo.tool.prompt-machine.com');

        process.exit(0);
    } catch (error) {
        console.error('❌ Error creating demo data:', error);
        process.exit(1);
    }
}

createDemoData();
