#!/usr/bin/env node
/**
 * Re-deploy all active deployments to update headers
 */

require('dotenv').config({ path: '/opt/prompt-machine/.env' });
const pool = require('../api/src/config/database');
const fs = require('fs').promises;
const path = require('path');

// Import the deployment functions
const pe25Routes = require('../api/src/routes/pe25');
const monetizerRoutes = require('../api/src/routes/monetizer');

async function redeployAll() {
    console.log('Starting re-deployment of all subdomains...\n');

    // 1. Re-deploy Monetizer Content
    console.log('=== Monetizer Content ===');
    try {
        const monetizerContent = await pool.query(`
            SELECT mc.*, mc2.name as campaign_name, mc2.niche
            FROM monetizer_content mc
            LEFT JOIN monetizer_campaigns mc2 ON mc2.id = mc.campaign_id
            WHERE mc.is_deployed = true AND mc.subdomain IS NOT NULL
        `);

        console.log(`Found ${monetizerContent.rows.length} deployed monetizer content pages`);

        for (const content of monetizerContent.rows) {
            try {
                console.log(`  Re-deploying: ${content.title.substring(0, 50)}...`);

                // Get ad config
                let adConfig = { enabled: false };
                if (content.show_ads) {
                    try {
                        const adSettings = await pool.query(`
                            SELECT value FROM system_settings WHERE key = 'module_advertising_pe25'
                        `);
                        if (adSettings.rows.length > 0) {
                            adConfig = JSON.parse(adSettings.rows[0].value);
                        }
                    } catch (e) {}
                }

                // Build the HTML
                const html = buildMonetizerHtml(content, adConfig);

                // Write to deployment directory
                const deployDir = path.join('/opt/prompt-machine/deployed-tools', content.subdomain);
                await fs.mkdir(deployDir, { recursive: true });
                await fs.writeFile(path.join(deployDir, 'index.html'), html);

                console.log(`    Done: ${content.subdomain}`);
            } catch (err) {
                console.error(`    Error: ${err.message}`);
            }
        }
    } catch (err) {
        console.error('Error fetching monetizer content:', err.message);
    }

    // 2. Re-deploy PE 2.5 Tools
    console.log('\n=== PE 2.5 Tools ===');
    try {
        const pe25Deployments = await pool.query(`
            SELECT d.*, p.name, p.description, p.system_prompt, p.user_id
            FROM pe25_deployments d
            JOIN pe25_projects p ON p.id = d.project_id
            WHERE d.is_active = true AND d.subdomain IS NOT NULL
        `);

        console.log(`Found ${pe25Deployments.rows.length} active PE 2.5 deployments`);

        for (const deployment of pe25Deployments.rows) {
            try {
                console.log(`  Re-deploying: ${deployment.name}`);

                // Get fields for this project
                const fieldsResult = await pool.query(`
                    SELECT * FROM pe25_fields
                    WHERE project_id = $1
                    ORDER BY display_order
                `, [deployment.project_id]);

                const project = {
                    ...deployment,
                    fields: fieldsResult.rows,
                    settings: {}
                };

                // Get advertising config
                let advertisingConfig = { enabled: false };
                try {
                    const moduleSettingsResult = await pool.query(
                        `SELECT value FROM system_settings WHERE key = 'advertising_module_pe25'`
                    );
                    if (moduleSettingsResult.rows.length > 0) {
                        const moduleSettings = JSON.parse(moduleSettingsResult.rows[0].value);
                        if (moduleSettings && !moduleSettings.inherit && moduleSettings.enabled) {
                            advertisingConfig = {
                                enabled: true,
                                provider: moduleSettings.provider || 'demo',
                                provider_config: {
                                    publisher_id: moduleSettings.publisher_id || '',
                                    client_id: moduleSettings.publisher_id || ''
                                },
                                placements: {
                                    header: { enabled: moduleSettings.slots?.header || false },
                                    sidebar: { enabled: moduleSettings.slots?.sidebar || false },
                                    content: { enabled: moduleSettings.slots?.content || false },
                                    footer: { enabled: moduleSettings.slots?.footer || false }
                                }
                            };
                        }
                    }
                } catch (e) {}

                // Generate HTML
                const html = generatePE25ToolHTML(project, deployment.subdomain, advertisingConfig);

                // Write to deployment directory
                const deployDir = path.join('/opt/prompt-machine/deployed-tools', deployment.subdomain);
                await fs.mkdir(deployDir, { recursive: true });
                await fs.writeFile(path.join(deployDir, 'index.html'), html);

                console.log(`    Done: ${deployment.subdomain}`);
            } catch (err) {
                console.error(`    Error: ${err.message}`);
            }
        }
    } catch (err) {
        console.error('Error fetching PE 2.5 deployments:', err.message);
    }

    console.log('\n=== Complete ===');
    console.log('All subdomains have been re-deployed with updated headers!');
    process.exit(0);
}

function escapeHtml(text) {
    if (!text) return '';
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function buildMonetizerHtml(content, adConfig) {
    const affiliateLink = content.affiliate_link || '#';
    const trackingLink = `/api/monetizer/click/${content.id}`;

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeHtml(content.meta_title || content.title)}</title>
    <meta name="description" content="${escapeHtml(content.meta_description || '')}">
    <meta property="og:title" content="${escapeHtml(content.meta_title || content.title)}">
    <meta property="og:description" content="${escapeHtml(content.meta_description || '')}">
    <meta property="og:type" content="article">

    <!-- Tailwind CSS -->
    <script src="https://cdn.tailwindcss.com"></script>

    <!-- Google Fonts -->
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">

    <style>
        body { font-family: 'Inter', sans-serif; }
        .content h2 { font-size: 1.5rem; font-weight: 700; margin-top: 2rem; margin-bottom: 1rem; color: #1f2937; }
        .content h3 { font-size: 1.25rem; font-weight: 600; margin-top: 1.5rem; margin-bottom: 0.75rem; color: #374151; }
        .content p { margin-bottom: 1rem; line-height: 1.75; color: #4b5563; }
        .content ul, .content ol { margin-bottom: 1rem; padding-left: 1.5rem; }
        .content li { margin-bottom: 0.5rem; color: #4b5563; }
        .content a { color: #7c3aed; text-decoration: underline; }
        .content a:hover { color: #5b21b6; }
        .cta-button {
            display: inline-block;
            background: linear-gradient(135deg, #7c3aed 0%, #5b21b6 100%);
            color: white;
            padding: 1rem 2rem;
            border-radius: 0.5rem;
            font-weight: 600;
            text-decoration: none;
            transition: transform 0.2s, box-shadow 0.2s;
        }
        .cta-button:hover {
            transform: translateY(-2px);
            box-shadow: 0 10px 25px rgba(124, 58, 237, 0.3);
        }
    </style>

    ${adConfig.enabled ? `
    <script>
        window.AD_CONFIG = ${JSON.stringify(adConfig)};
    </script>
    <script src="/components/ad-injection.js" defer></script>
    ` : ''}
</head>
<body class="bg-gray-50 min-h-screen">
    <!-- Site Header -->
    <header class="bg-gradient-to-r from-purple-700 to-indigo-700 shadow-lg sticky top-0 z-50">
        <div class="max-w-6xl mx-auto px-4">
            <div class="flex items-center justify-between h-14">
                <a href="https://prompt-machine.com" target="_blank" class="flex items-center space-x-2 text-white hover:opacity-90 transition">
                    <div class="w-8 h-8 bg-white rounded-lg flex items-center justify-center">
                        <svg class="w-5 h-5 text-purple-600" fill="currentColor" viewBox="0 0 20 20">
                            <path d="M10 2L3 7l7 5 7-5-7-5zM3 12l7 5 7-5M3 17l7 5 7-5"/>
                        </svg>
                    </div>
                    <span class="font-bold text-lg hidden sm:inline">Prompt Machine</span>
                </a>
                <nav class="flex items-center space-x-4">
                    <a href="https://prompt-machine.com/directory" target="_blank" class="text-white hover:text-purple-200 transition text-sm font-medium flex items-center space-x-1">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"/>
                        </svg>
                        <span>Directory</span>
                    </a>
                    <a href="https://prompt-machine.com" target="_blank" class="bg-white text-purple-700 px-4 py-1.5 rounded-lg text-sm font-semibold hover:bg-purple-50 transition">
                        Create Your Own
                    </a>
                </nav>
            </div>
        </div>
    </header>

    <!-- Header Ad Slot -->
    ${adConfig.enabled ? '<div id="ad-slot-header" class="max-w-4xl mx-auto px-4 pt-4"></div>' : ''}

    <article class="max-w-4xl mx-auto px-4 py-8">
        <!-- Article Header -->
        <header class="mb-8">
            <h1 class="text-3xl md:text-4xl font-bold text-gray-900 mb-4">${escapeHtml(content.title)}</h1>
            <p class="text-gray-500 text-sm">
                <span class="inline-flex items-center">
                    <svg class="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                    </svg>
                    ${new Date(content.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
                </span>
                <span class="mx-2">•</span>
                <span>${content.content_type || 'Article'}</span>
            </p>
        </header>

        <!-- Primary CTA -->
        <div class="bg-gradient-to-r from-purple-600 to-indigo-600 rounded-xl p-6 mb-8 text-center">
            <p class="text-white/90 mb-4">Ready to get started?</p>
            <a href="${trackingLink}" class="cta-button bg-white !text-black hover:bg-gray-100" target="_blank" rel="noopener sponsored">
                Check It Out Now →
            </a>
        </div>

        <!-- Mid Content Ad Slot -->
        ${adConfig.enabled ? '<div id="ad-slot-mid" class="my-8"></div>' : ''}

        <!-- Main Content -->
        <div class="content prose max-w-none">
            ${content.content_html || '<p>Content is being generated...</p>'}
        </div>

        <!-- Bottom CTA -->
        <div class="mt-12 bg-gray-100 rounded-xl p-8 text-center">
            <h3 class="text-xl font-bold text-gray-900 mb-4">Don't Miss Out!</h3>
            <p class="text-gray-600 mb-6">Take advantage of this opportunity today.</p>
            <a href="${trackingLink}" class="cta-button" target="_blank" rel="noopener sponsored">
                Get Started Now →
            </a>
        </div>

        <!-- Footer Ad Slot -->
        ${adConfig.enabled ? '<div id="ad-slot-footer" class="my-8"></div>' : ''}
    </article>

    <!-- Footer -->
    <footer class="bg-gray-900 text-white py-8 mt-12">
        <div class="max-w-4xl mx-auto px-4 text-center">
            <p class="text-gray-400 text-sm">
                This page contains affiliate links. We may earn a commission at no extra cost to you.
            </p>
            <p class="text-gray-500 text-xs mt-4">
                Powered by <a href="https://prompt-machine.com" class="text-purple-400 hover:text-purple-300">Prompt Machine</a> - Using The <a href="https://prompt-machine.com/monetizer" class="text-purple-400 hover:text-purple-300">AI Content Monetizer</a>
            </p>
        </div>
    </footer>

    <!-- Click tracking script -->
    <script>
        document.querySelectorAll('a[href*="/api/monetizer/click/"]').forEach(link => {
            link.addEventListener('click', function(e) {
                e.preventDefault();
                const url = this.href;
                fetch(url).then(r => r.json()).then(data => {
                    if (data.redirect) window.open(data.redirect, '_blank');
                }).catch(() => {
                    window.open('${affiliateLink}', '_blank');
                });
            });
        });
    </script>
</body>
</html>`;
}

function generatePE25ToolHTML(project, subdomain, advertisingConfig) {
    const platformUrl = 'https://prompt-machine.com';
    const apiUrl = 'https://api.prompt-machine.com';

    const fields = project.fields || [];
    const settings = typeof project.settings === 'string' ? JSON.parse(project.settings) : (project.settings || {});

    // Build form fields HTML
    let fieldsHTML = '';
    for (const field of fields) {
        const fieldSettings = typeof field.settings === 'string' ? JSON.parse(field.settings) : (field.settings || {});
        const required = field.is_required ? 'required' : '';
        const placeholder = fieldSettings.placeholder || '';

        fieldsHTML += `
            <div class="form-group">
                <label for="${field.field_key}">${escapeHtml(field.label)}${field.is_required ? ' *' : ''}</label>
        `;

        if (field.field_type === 'textarea') {
            fieldsHTML += `<textarea id="${field.field_key}" name="${field.field_key}" placeholder="${escapeHtml(placeholder)}" ${required}></textarea>`;
        } else if (field.field_type === 'select' && fieldSettings.options) {
            fieldsHTML += `<select id="${field.field_key}" name="${field.field_key}" ${required}>
                <option value="">Select...</option>
                ${fieldSettings.options.map(opt => `<option value="${escapeHtml(opt)}">${escapeHtml(opt)}</option>`).join('')}
            </select>`;
        } else {
            fieldsHTML += `<input type="${field.field_type || 'text'}" id="${field.field_key}" name="${field.field_key}" placeholder="${escapeHtml(placeholder)}" ${required}>`;
        }

        if (field.help_text) {
            fieldsHTML += `<small class="help-text">${escapeHtml(field.help_text)}</small>`;
        }

        fieldsHTML += '</div>';
    }

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeHtml(project.name)} - Prompt Machine</title>
    <meta name="description" content="${escapeHtml(project.description || '')}">
    <link rel="stylesheet" href="${platformUrl}/css/deployed-tool.css">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <script>
        window.DEPLOYED_TOOL_CONFIG = {
            toolId: '${project.project_id}',
            toolName: '${escapeHtml(project.name)}',
            toolDescription: '${escapeHtml(project.description || '')}',
            platformName: 'Prompt Machine',
            platformVersion: '4.1.0',
            platformUrl: '${platformUrl}',
            moduleType: 'pe25',
            moduleVersion: '2.5.1',
            enableSharing: true,
            adsEnabled: ${advertisingConfig.enabled}
        };
    </script>
    <script src="${platformUrl}/components/deployed-tool-header.js"></script>
</head>
<body>
    <div id="pm-tool-header-placeholder"></div>

    <main class="tool-container">
        <div class="tool-header">
            <h1>${escapeHtml(project.name)}</h1>
            ${project.description ? `<p class="tool-description">${escapeHtml(project.description)}</p>` : ''}
        </div>

        <form id="toolForm" class="tool-form">
            ${fieldsHTML}
            <button type="submit" id="submitBtn" class="submit-btn">
                <i class="fas fa-magic"></i> Generate
            </button>
        </form>

        <div id="output" class="output-container" style="display: none;">
            <div class="output-header">
                <h2>Result</h2>
                <button type="button" id="copyBtn" class="copy-btn">
                    <i class="fas fa-copy"></i> Copy
                </button>
            </div>
            <div id="outputContent" class="output-content"></div>
        </div>
    </main>

    <script src="${platformUrl}/components/deployed-tool-footer.js"></script>
    <script>
        const form = document.getElementById('toolForm');
        const output = document.getElementById('output');
        const outputContent = document.getElementById('outputContent');
        const submitBtn = document.getElementById('submitBtn');
        const copyBtn = document.getElementById('copyBtn');

        form.addEventListener('submit', async (e) => {
            e.preventDefault();

            submitBtn.disabled = true;
            submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Generating...';
            output.style.display = 'none';

            const formData = new FormData(form);
            const data = Object.fromEntries(formData.entries());

            try {
                const response = await fetch('${apiUrl}/api/pe2-runtime/execute/${project.project_id}', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ inputs: data })
                });

                const result = await response.json();

                if (result.success) {
                    outputContent.innerHTML = result.output || result.result || 'No output generated';
                    output.style.display = 'block';
                } else {
                    outputContent.innerHTML = '<p class="error">Error: ' + (result.error || 'Generation failed') + '</p>';
                    output.style.display = 'block';
                }
            } catch (error) {
                outputContent.innerHTML = '<p class="error">Error: ' + error.message + '</p>';
                output.style.display = 'block';
            } finally {
                submitBtn.disabled = false;
                submitBtn.innerHTML = '<i class="fas fa-magic"></i> Generate';
            }
        });

        copyBtn.addEventListener('click', () => {
            const text = outputContent.innerText;
            navigator.clipboard.writeText(text).then(() => {
                copyBtn.innerHTML = '<i class="fas fa-check"></i> Copied!';
                setTimeout(() => {
                    copyBtn.innerHTML = '<i class="fas fa-copy"></i> Copy';
                }, 2000);
            });
        });
    </script>
</body>
</html>`;
}

redeployAll().catch(err => {
    console.error('Fatal error:', err);
    process.exit(1);
});
