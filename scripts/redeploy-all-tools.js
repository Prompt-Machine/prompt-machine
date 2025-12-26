#!/usr/bin/env node
/**
 * Redeploy All Tools Script
 *
 * Regenerates HTML for all deployed tools (PE2, PE 2.5, InstaVibe)
 * with the new unified header/footer styling.
 *
 * Usage: node scripts/redeploy-all-tools.js [--dry-run] [--module=pe2|pe25|instavibe|all]
 */

require('dotenv').config();
const { Pool } = require('pg');
const fs = require('fs').promises;
const path = require('path');

// Database connection
const pool = new Pool({
    host: process.env.DB_HOST || 'mtlsql.llnet-inc.ca',
    user: process.env.DB_USER || 'promptmachine_user061619',
    password: process.env.DB_PASSWORD || '94oE1q7K',
    database: process.env.DB_NAME || 'promptmachine_db061619',
    port: process.env.DB_PORT || 5432,
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false
});

// Platform configuration
const PLATFORM_URL = process.env.PLATFORM_URL || 'https://prompt-machine.com';
const API_URL = process.env.API_URL || 'https://api.prompt-machine.com';
const APP_URL = process.env.APP_URL || 'https://app.prompt-machine.com';
const DEPLOYED_TOOLS_DIR = '/opt/prompt-machine/deployed-tools';

// Parse command line arguments
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const moduleFilter = args.find(a => a.startsWith('--module='))?.split('=')[1] || 'all';

console.log('========================================');
console.log('Redeploy All Tools - Unified Styling');
console.log('========================================');
console.log(`Dry run: ${dryRun}`);
console.log(`Module filter: ${moduleFilter}`);
console.log('');

/**
 * Generate PE 2.5 tool HTML with new styling
 */
function generatePE25ToolHTML(project, subdomain) {
    const fields = project.fields || [];
    const validFields = fields.filter(f => f && f.name);

    // Generate field HTML
    const fieldsHtml = validFields.map(field => {
        const required = field.required ? 'required' : '';
        const helpText = field.help_text ? `<p class="pm-help-text">${field.help_text}</p>` : '';
        const premiumBadge = field.is_premium ? '<span class="pm-label-badge"><i class="fas fa-star"></i> Premium</span>' : '';

        switch (field.type) {
            case 'textarea':
                return `
                    <div class="pm-field-group">
                        <label class="pm-label">${field.label}${premiumBadge}</label>
                        <textarea name="${field.name}" id="${field.name}" ${required}
                            class="pm-textarea"
                            placeholder="${field.placeholder || ''}" rows="4"></textarea>
                        ${helpText}
                    </div>`;
            case 'select':
                const selectOptions = (field.options || []).map(opt => {
                    if (typeof opt === 'string') {
                        return `<option value="${opt}">${opt}</option>`;
                    }
                    return `<option value="${opt.value || opt}">${opt.label || opt}</option>`;
                }).join('');
                return `
                    <div class="pm-field-group">
                        <label class="pm-label">${field.label}${premiumBadge}</label>
                        <select name="${field.name}" id="${field.name}" ${required} class="pm-select">
                            <option value="">Select...</option>
                            ${selectOptions}
                        </select>
                        ${helpText}
                    </div>`;
            case 'radio':
                const radioOptions = (field.options || []).map((opt, idx) => {
                    const value = typeof opt === 'string' ? opt : (opt.value || opt);
                    const label = typeof opt === 'string' ? opt : (opt.label || opt);
                    return `
                        <label class="pm-radio-item">
                            <input type="radio" name="${field.name}" value="${value}" ${idx === 0 && field.required ? 'required' : ''}>
                            <span>${label}</span>
                        </label>`;
                }).join('');
                return `
                    <div class="pm-field-group">
                        <label class="pm-label">${field.label}${premiumBadge}</label>
                        <div class="pm-radio-group">
                            ${radioOptions}
                        </div>
                        ${helpText}
                    </div>`;
            case 'checkbox':
                return `
                    <div class="pm-field-group">
                        <label class="pm-checkbox-item">
                            <input type="checkbox" name="${field.name}" id="${field.name}">
                            <span>${field.label}${premiumBadge}</span>
                        </label>
                        ${helpText}
                    </div>`;
            case 'number':
                return `
                    <div class="pm-field-group">
                        <label class="pm-label">${field.label}${premiumBadge}</label>
                        <input type="number" name="${field.name}" id="${field.name}" ${required}
                            class="pm-input"
                            placeholder="${field.placeholder || ''}">
                        ${helpText}
                    </div>`;
            case 'slider':
                return `
                    <div class="pm-field-group">
                        <label class="pm-label">${field.label}${premiumBadge}</label>
                        <div class="pm-slider-container">
                            <input type="range" name="${field.name}" id="${field.name}"
                                min="${field.slider_min || 0}" max="${field.slider_max || 100}" step="${field.slider_step || 1}"
                                class="pm-slider">
                            <div class="pm-slider-labels">
                                <span>${field.slider_min || 0}${field.slider_unit || ''}</span>
                                <span id="${field.name}_value" class="pm-slider-value">${field.slider_min || 0}${field.slider_unit || ''}</span>
                                <span>${field.slider_max || 100}${field.slider_unit || ''}</span>
                            </div>
                        </div>
                        ${helpText}
                    </div>`;
            default:
                return `
                    <div class="pm-field-group">
                        <label class="pm-label">${field.label}${premiumBadge}</label>
                        <input type="${field.type || 'text'}" name="${field.name}" id="${field.name}" ${required}
                            class="pm-input"
                            placeholder="${field.placeholder || ''}">
                        ${helpText}
                    </div>`;
        }
    }).join('\n');

    const escapedName = (project.name || '').replace(/'/g, "\\'");
    const escapedDesc = (project.public_description || project.description || '').replace(/'/g, "\\'");

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${project.name} - Powered by Prompt Machine</title>
    <meta name="description" content="${project.public_description || project.description || ''}">
    <meta name="theme-color" content="#7c3aed">
    <meta property="og:title" content="${project.name}">
    <meta property="og:description" content="${project.public_description || project.description || ''}">
    <meta property="og:type" content="website">
    <script src="https://cdn.tailwindcss.com"></script>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <link rel="stylesheet" href="${PLATFORM_URL}/css/deployed-tool.css">
    <style>
        .field-group { margin-bottom: 1.5rem; }
        .loading { opacity: 0.7; pointer-events: none; }
        .output-section { display: none; }
        .output-section.visible { display: block; animation: pm-fadeIn 0.4s ease; }
        @keyframes pm-fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
    </style>
    <script>
        window.DEPLOYED_TOOL_CONFIG = {
            toolId: '${project.id}',
            toolName: '${escapedName}',
            toolDescription: '${escapedDesc}',
            toolSlug: '${project.slug}',
            creatorName: '',
            moduleType: 'pe25',
            moduleVersion: '2.5.1',
            platformName: 'Prompt Machine',
            platformVersion: '4.1.0',
            platformUrl: '${PLATFORM_URL}',
            logoUrl: '${PLATFORM_URL}/public/images/favicon.svg',
            requiresAuth: false,
            showSearch: false,
            enableSharing: true,
            adsEnabled: true
        };
    </script>
</head>
<body class="pm-tool-container">
    <div id="pm-tool-header-placeholder"></div>
    <script src="${PLATFORM_URL}/components/deployed-tool-header.js"></script>

    <div class="ad-container ad-header"></div>

    <main>
        <div class="container mx-auto px-4 py-8 max-w-3xl">
            <div class="pm-tool-card">
                <div class="pm-tool-header">
                    <h1 class="pm-tool-title">${project.name}</h1>
                    <p class="pm-tool-description">${project.description || ''}</p>
                </div>

                <form id="toolForm" class="pm-form">
                    ${fieldsHtml}

                    <button type="submit" id="submitBtn" class="pm-submit-btn">
                        <i class="fas fa-magic"></i>
                        <span>Generate</span>
                    </button>
                </form>

                <div id="outputSection" class="pm-output-section">
                    <div class="pm-output-divider"></div>
                    <div class="pm-output-header">
                        <i class="fas fa-sparkles pm-output-icon"></i>
                        <h2 class="pm-output-title">Results</h2>
                    </div>
                    <div id="output" class="pm-output-content"></div>
                    <div class="pm-output-actions">
                        <button onclick="copyOutput()" class="pm-action-btn pm-action-btn-secondary">
                            <i class="fas fa-copy"></i>Copy
                        </button>
                        <button onclick="downloadPDF()" class="pm-action-btn pm-action-btn-primary">
                            <i class="fas fa-file-pdf"></i>Download PDF
                        </button>
                    </div>
                </div>
            </div>
        </div>
    </main>

    <div class="ad-container ad-footer"></div>

    <div id="pm-tool-footer-placeholder"></div>
    <script src="${PLATFORM_URL}/components/deployed-tool-footer.js"></script>

    <script>
        const API_URL = '${API_URL}';
        const PROJECT_SLUG = '${project.slug}';

        document.getElementById('toolForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = document.getElementById('submitBtn');
            const originalText = btn.innerHTML;

            btn.innerHTML = '<i class="fas fa-spinner fa-spin spinner"></i> Generating...';
            btn.disabled = true;
            btn.classList.add('loading');

            try {
                const formData = new FormData(e.target);
                const data = Object.fromEntries(formData.entries());

                const response = await fetch(API_URL + '/api/pe2-runtime/execute/' + PROJECT_SLUG, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ inputs: data })
                });

                const result = await response.json();

                if (result.success) {
                    document.getElementById('output').innerHTML = formatOutput(result.data.output || result.data);
                    document.getElementById('outputSection').classList.add('visible');
                } else {
                    alert('Error: ' + (result.error || 'Generation failed'));
                }
            } catch (error) {
                alert('Error: ' + error.message);
            } finally {
                btn.innerHTML = originalText;
                btn.disabled = false;
                btn.classList.remove('loading');
            }
        });

        function formatOutput(text) {
            if (typeof text !== 'string') text = JSON.stringify(text, null, 2);
            return text
                .replace(/\\n/g, '<br>')
                .replace(/\\*\\*(.+?)\\*\\*/g, '<strong>$1</strong>')
                .replace(/^### (.+)$/gm, '<h3>$1</h3>')
                .replace(/^## (.+)$/gm, '<h2>$1</h2>')
                .replace(/^# (.+)$/gm, '<h1>$1</h1>')
                .replace(/^- (.+)$/gm, '<li>$1</li>');
        }

        function copyOutput() {
            const output = document.getElementById('output').innerText;
            navigator.clipboard.writeText(output);
            alert('Copied to clipboard!');
        }

        function downloadPDF() {
            alert('PDF generation coming soon!');
        }

        document.querySelectorAll('input[type="range"]').forEach(slider => {
            const valueDisplay = document.getElementById(slider.name + '_value');
            if (valueDisplay) {
                slider.addEventListener('input', () => {
                    valueDisplay.textContent = slider.value;
                });
            }
        });
    </script>
</body>
</html>`;
}

/**
 * Generate PE2 tool HTML with new styling
 */
async function generatePE2ToolHTML(project, subdomain) {
    // Get project fields
    const fieldsResult = await pool.query(`
        SELECT pf.*,
               array_agg(
                   json_build_object(
                       'value', pc.choice_value,
                       'label', pc.choice_label
                   ) ORDER BY pc.sort_order
               ) FILTER (WHERE pc.id IS NOT NULL) as choices
        FROM project_fields pf
        LEFT JOIN project_choices pc ON pc.field_id = pf.id
        WHERE pf.project_id = $1
        GROUP BY pf.id
        ORDER BY pf.sort_order
    `, [project.id]);

    const fields = fieldsResult.rows;

    // Generate field HTML
    const fieldsHtml = fields.map(field => {
        const required = field.field_required ? 'required' : '';

        let html = `
        <div class="pm-field-group">
            <label class="pm-label">${field.field_label}${field.field_required ? ' <span class="text-red-500">*</span>' : ''}</label>`;

        if (field.field_description) {
            html += `<p class="pm-help-text">${field.field_description}</p>`;
        }

        switch (field.field_type) {
            case 'textarea':
                html += `<textarea id="${field.field_name}" name="${field.field_name}"
                         placeholder="${field.field_placeholder || ''}"
                         rows="4" ${required}
                         class="pm-textarea">${field.field_default_value || ''}</textarea>`;
                break;

            case 'select':
                html += `<select id="${field.field_name}" name="${field.field_name}" ${required}
                         class="pm-select">
                         <option value="">Select an option</option>
                         ${field.choices ? field.choices.map(choice =>
                             `<option value="${choice.value}">${choice.label}</option>`
                         ).join('') : ''}
                         </select>`;
                break;

            case 'radio':
                html += `<div class="pm-radio-group">
                         ${field.choices ? field.choices.map(choice => `
                             <label class="pm-radio-item">
                                 <input type="radio" name="${field.field_name}"
                                        value="${choice.value}" ${required}>
                                 <span>${choice.label}</span>
                             </label>
                         `).join('') : ''}
                         </div>`;
                break;

            case 'checkbox':
                html += `<div class="pm-checkbox-group">
                         ${field.choices ? field.choices.map(choice => `
                             <label class="pm-checkbox-item">
                                 <input type="checkbox" name="${field.field_name}"
                                        value="${choice.value}">
                                 <span>${choice.label}</span>
                             </label>
                         `).join('') : ''}
                         </div>`;
                break;

            case 'number':
                html += `<input type="number" id="${field.field_name}" name="${field.field_name}"
                         placeholder="${field.field_placeholder || ''}" ${required}
                         value="${field.field_default_value || ''}"
                         class="pm-input">`;
                break;

            case 'date':
                html += `<input type="date" id="${field.field_name}" name="${field.field_name}"
                         ${required} value="${field.field_default_value || ''}"
                         class="pm-input">`;
                break;

            default:
                html += `<input type="text" id="${field.field_name}" name="${field.field_name}"
                         placeholder="${field.field_placeholder || ''}" ${required}
                         value="${field.field_default_value || ''}"
                         class="pm-input">`;
        }

        html += `</div>`;
        return html;
    }).join('\n');

    const escapedName = (project.name || '').replace(/'/g, "\\'");
    const escapedDesc = (project.metadata?.publicDescription || project.description || '').replace(/'/g, "\\'");

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${project.name} - Powered by Prompt Machine</title>
    <meta name="description" content="${project.metadata?.publicDescription || project.description}">
    <meta name="theme-color" content="#7c3aed">
    <meta property="og:title" content="${project.name}">
    <meta property="og:description" content="${project.metadata?.publicDescription || project.description}">
    <meta property="og:type" content="website">

    <script src="https://cdn.tailwindcss.com"></script>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <link rel="stylesheet" href="${PLATFORM_URL}/css/deployed-tool.css">
    <link rel="stylesheet" href="tool.css">

    <script>
        window.toolConfig = {
            id: '${project.id}',
            name: '${escapedName}',
            slug: '${project.slug}',
            subdomain: '${subdomain}',
            apiUrl: '${API_URL}',
            version: '${project.version || '1.0.0'}'
        };
    </script>

    <script>
        window.DEPLOYED_TOOL_CONFIG = {
            toolId: '${project.id}',
            toolName: '${escapedName}',
            toolDescription: '${escapedDesc}',
            toolSlug: '${project.slug}',
            creatorName: '',
            moduleType: 'pe2',
            moduleVersion: '2.0.0',
            platformName: 'Prompt Machine',
            platformVersion: '4.1.0',
            platformUrl: '${APP_URL}',
            logoUrl: '${APP_URL}/public/images/favicon.svg',
            requiresAuth: false,
            showSearch: false,
            enableSharing: true,
            adsEnabled: true
        };
    </script>
</head>
<body class="pm-tool-container">
    <div id="pm-tool-header-placeholder"></div>
    <script src="${PLATFORM_URL}/components/deployed-tool-header.js"></script>

    <div class="ad-container ad-header"></div>

    <main>
        <div class="container mx-auto px-4 py-8 max-w-3xl">
            <div class="pm-tool-card">
                <div class="pm-tool-header">
                    <h1 class="pm-tool-title">${project.name}</h1>
                    <p class="pm-tool-description">${project.metadata?.publicDescription || project.description}</p>
                    ${project.category ? `<span class="inline-block mt-2 px-3 py-1 bg-purple-100 text-purple-700 rounded-full text-sm">${project.category}</span>` : ''}
                </div>

                <form id="toolForm" class="pm-form">
                    ${fieldsHtml}

                    <button type="submit" id="submitBtn" class="pm-submit-btn">
                        <i class="fas fa-magic"></i>
                        <span>Generate Result</span>
                    </button>
                </form>

                <div id="loading" class="hidden mt-8 text-center">
                    <div class="inline-flex items-center">
                        <svg class="animate-spin h-5 w-5 mr-3 text-purple-600" viewBox="0 0 24 24">
                            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
                            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        <span class="text-gray-600">Generating your result...</span>
                    </div>
                </div>

                <div id="resultContainer" class="pm-output-section">
                    <div class="pm-output-divider"></div>
                    <div class="pm-output-header">
                        <i class="fas fa-sparkles pm-output-icon"></i>
                        <h2 class="pm-output-title">Result</h2>
                    </div>
                    <div id="result" class="pm-output-content"></div>
                    <div class="pm-output-actions">
                        <button onclick="resetForm()" class="pm-action-btn pm-action-btn-secondary">
                            <i class="fas fa-redo"></i>Generate Another
                        </button>
                        <button onclick="shareResult()" class="pm-action-btn pm-action-btn-primary" id="shareResultBtn">
                            <i class="fas fa-share-alt"></i>Share Result
                        </button>
                    </div>
                </div>

                <div id="errorContainer" class="hidden mt-8">
                    <div class="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
                        <p class="font-semibold">Error:</p>
                        <p id="errorMessage"></p>
                    </div>
                </div>
            </div>
        </div>
    </main>

    <div class="ad-container ad-footer"></div>

    <div id="pm-tool-footer-placeholder"></div>
    <script src="${PLATFORM_URL}/components/deployed-tool-footer.js"></script>

    <script src="tool.js"></script>
</body>
</html>`;
}

/**
 * Redeploy PE 2.5 tools
 */
async function redeployPE25Tools() {
    console.log('Fetching PE 2.5 deployments...');

    const result = await pool.query(`
        SELECT p.*, d.subdomain
        FROM pe25_projects p
        JOIN pe25_deployments d ON p.id = d.project_id
        WHERE p.status = 'active'
        ORDER BY p.name
    `);

    console.log(`Found ${result.rows.length} PE 2.5 deployments`);

    let updated = 0;
    let errors = 0;

    for (const project of result.rows) {
        const subdomain = project.subdomain;
        const toolDir = path.join(DEPLOYED_TOOLS_DIR, subdomain);

        try {
            // Check if directory exists
            await fs.access(toolDir);

            // Generate new HTML
            const html = generatePE25ToolHTML(project, subdomain);

            if (dryRun) {
                console.log(`[DRY RUN] Would update: ${subdomain} (PE 2.5)`);
            } else {
                await fs.writeFile(path.join(toolDir, 'index.html'), html, 'utf8');
                console.log(`Updated: ${subdomain} (PE 2.5)`);
            }
            updated++;

        } catch (err) {
            if (err.code === 'ENOENT') {
                console.log(`Skipped (no directory): ${subdomain}`);
            } else {
                console.error(`Error updating ${subdomain}:`, err.message);
                errors++;
            }
        }
    }

    return { updated, errors, total: result.rows.length };
}

/**
 * Redeploy PE2 tools
 */
async function redeployPE2Tools() {
    console.log('Fetching PE2 deployments...');

    const result = await pool.query(`
        SELECT p.*, d.subdomain
        FROM projects p
        JOIN deployments d ON p.id = d.project_id
        WHERE d.status = 'active'
        ORDER BY p.name
    `);

    console.log(`Found ${result.rows.length} PE2 deployments`);

    let updated = 0;
    let errors = 0;

    for (const project of result.rows) {
        const subdomain = project.subdomain;
        const toolDir = path.join(DEPLOYED_TOOLS_DIR, subdomain);

        try {
            // Check if directory exists
            await fs.access(toolDir);

            // Generate new HTML
            const html = await generatePE2ToolHTML(project, subdomain);

            if (dryRun) {
                console.log(`[DRY RUN] Would update: ${subdomain} (PE2)`);
            } else {
                await fs.writeFile(path.join(toolDir, 'index.html'), html, 'utf8');
                console.log(`Updated: ${subdomain} (PE2)`);
            }
            updated++;

        } catch (err) {
            if (err.code === 'ENOENT') {
                console.log(`Skipped (no directory): ${subdomain}`);
            } else {
                console.error(`Error updating ${subdomain}:`, err.message);
                errors++;
            }
        }
    }

    return { updated, errors, total: result.rows.length };
}

/**
 * Redeploy InstaVibe tools
 */
async function redeployInstaVibeTools() {
    console.log('Fetching InstaVibe deployments...');

    const result = await pool.query(`
        SELECT ip.*, ip.slug as subdomain
        FROM instavibe_projects ip
        WHERE ip.is_deployed = true
        ORDER BY ip.name
    `);

    console.log(`Found ${result.rows.length} InstaVibe deployments`);
    console.log('Note: InstaVibe tools require API regeneration - marking for manual review');

    // InstaVibe tools are more complex and need API-based regeneration
    // For now, just update the header/footer script references if they use the old ones
    let updated = 0;
    let errors = 0;

    for (const app of result.rows) {
        const subdomain = app.slug;
        const toolDir = path.join(DEPLOYED_TOOLS_DIR, subdomain);

        try {
            await fs.access(toolDir);
            const indexPath = path.join(toolDir, 'index.html');
            let html = await fs.readFile(indexPath, 'utf8');

            // Check if it uses old header/footer
            if (html.includes('deployed-app-header.js') || html.includes('deployed-app-footer.js')) {
                // Replace old header/footer with new unified ones
                html = html.replace('deployed-app-header.js', 'deployed-tool-header.js');
                html = html.replace('deployed-app-footer.js', 'deployed-tool-footer.js');
                html = html.replace('pm-app-header', 'pm-tool-header-placeholder');
                html = html.replace('pm-app-footer', 'pm-tool-footer-placeholder');
                html = html.replace('DEPLOYED_APP_CONFIG', 'DEPLOYED_TOOL_CONFIG');

                // Add CSS if not present
                if (!html.includes('deployed-tool.css')) {
                    html = html.replace('</head>', `    <link rel="stylesheet" href="${PLATFORM_URL}/css/deployed-tool.css">\n</head>`);
                }

                if (dryRun) {
                    console.log(`[DRY RUN] Would update: ${subdomain} (InstaVibe)`);
                } else {
                    await fs.writeFile(indexPath, html, 'utf8');
                    console.log(`Updated: ${subdomain} (InstaVibe)`);
                }
                updated++;
            } else if (html.includes('deployed-tool-header.js')) {
                console.log(`Already updated: ${subdomain} (InstaVibe)`);
            } else {
                console.log(`Manual review needed: ${subdomain} (InstaVibe)`);
            }

        } catch (err) {
            if (err.code === 'ENOENT') {
                console.log(`Skipped (no directory): ${subdomain}`);
            } else {
                console.error(`Error updating ${subdomain}:`, err.message);
                errors++;
            }
        }
    }

    return { updated, errors, total: result.rows.length };
}

/**
 * Main execution
 */
async function main() {
    try {
        let pe25Stats = { updated: 0, errors: 0, total: 0 };
        let pe2Stats = { updated: 0, errors: 0, total: 0 };
        let instavibeStats = { updated: 0, errors: 0, total: 0 };

        if (moduleFilter === 'all' || moduleFilter === 'pe25') {
            console.log('\n--- PE 2.5 Tools ---');
            pe25Stats = await redeployPE25Tools();
        }

        if (moduleFilter === 'all' || moduleFilter === 'pe2') {
            console.log('\n--- PE2 Tools ---');
            pe2Stats = await redeployPE2Tools();
        }

        if (moduleFilter === 'all' || moduleFilter === 'instavibe') {
            console.log('\n--- InstaVibe Tools ---');
            instavibeStats = await redeployInstaVibeTools();
        }

        console.log('');
        console.log('========================================');
        console.log('Redeploy Complete');
        console.log('========================================');
        console.log(`PE 2.5 Tools: ${pe25Stats.updated}/${pe25Stats.total} updated, ${pe25Stats.errors} errors`);
        console.log(`PE2 Tools: ${pe2Stats.updated}/${pe2Stats.total} updated, ${pe2Stats.errors} errors`);
        console.log(`InstaVibe Tools: ${instavibeStats.updated}/${instavibeStats.total} updated, ${instavibeStats.errors} errors`);

        if (dryRun) {
            console.log('');
            console.log('This was a DRY RUN. No files were modified.');
            console.log('Run without --dry-run to apply changes.');
        }

    } catch (error) {
        console.error('Fatal error:', error);
        process.exit(1);
    } finally {
        await pool.end();
    }
}

main();
