// Deployment Service
// Handles the actual deployment of tools to subdomains

const fs = require('fs').promises;
const path = require('path');
const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);
const { query } = require('../config/database');
const { logger } = require('../utils/logger');
const domainSettings = require('./domainSettings');

// Base directory for deployed tools
const DEPLOYMENTS_DIR = process.env.DEPLOYMENTS_DIR || path.join(__dirname, '../../deployed-tools');
const NGINX_SITES_DIR = '/etc/nginx/sites-available';
const NGINX_ENABLED_DIR = '/etc/nginx/sites-enabled';

// Get tool domain configuration from system settings
// This is now a wrapper around the centralized domainSettings service
async function getToolDomainConfig() {
    return await domainSettings.getToolDomainConfig();
}

// Deploy a tool to a subdomain
async function deployTool(deploymentId, project, subdomain) {
    try {
        logger.info(`Starting deployment for project ${project.id} to subdomain ${subdomain}`);

        // Get domain configuration
        const domainConfig = await getToolDomainConfig();

        // Get deployment record
        const deploymentResult = await query(
            'SELECT * FROM deployments WHERE id = $1',
            [deploymentId]
        );
        const deployment = deploymentResult.rows[0];

        // CRITICAL: Fetch advertising configuration from tool_advertising table
        const advertisingResult = await query(`
            SELECT ta.*,
                   ap.header_template,
                   ap.ad_unit_template,
                   ap.display_name as provider_name,
                   ap.slug as provider_slug
            FROM tool_advertising ta
            LEFT JOIN advertising_providers ap ON ta.provider_id = ap.id
            WHERE ta.tool_id = $1 AND ta.enabled = true
        `, [project.id]);

        const advertisingConfig = advertisingResult.rows[0] || null;
        logger.info(`Advertising config for tool ${project.id}:`, advertisingConfig ? 'Found' : 'None');

        // Create deployment directory
        const deploymentPath = path.join(DEPLOYMENTS_DIR, subdomain);
        await fs.mkdir(deploymentPath, { recursive: true });

        // Generate tool HTML with advertising config
        const toolHtml = await generateToolHTML(project, subdomain, deployment, advertisingConfig);
        await fs.writeFile(path.join(deploymentPath, 'index.html'), toolHtml);

        // Generate tool JavaScript
        const toolJs = generateToolJS(project);
        await fs.writeFile(path.join(deploymentPath, 'tool.js'), toolJs);

        // Generate tool CSS
        const toolCss = generateToolCSS(project);
        await fs.writeFile(path.join(deploymentPath, 'tool.css'), toolCss);

        // Copy static assets
        await copyStaticAssets(deploymentPath);

        // Configure Nginx (if running as root/sudo)
        if (process.env.CONFIGURE_NGINX === 'true') {
            await configureNginx(subdomain, deploymentPath);
        }

        // Update deployment record
        const fullUrl = `${domainConfig.protocol}://${subdomain}.${domainConfig.domain}`;
        await query(
            'UPDATE deployments SET status = $1, deployed_at = NOW() WHERE id = $2',
            ['active', deploymentId]
        );

        logger.info(`Successfully deployed project ${project.id} to ${subdomain}`);

        return {
            success: true,
            url: fullUrl
        };

    } catch (error) {
        logger.error('Deployment error:', error);

        // Update deployment record with error
        await query(
            'UPDATE deployments SET status = $1, error_log = $2 WHERE id = $3',
            ['failed', error.message, deploymentId]
        );

        throw error;
    }
}

// Undeploy a tool
async function undeployTool(deployment) {
    try {
        logger.info(`Starting undeployment for subdomain ${deployment.subdomain}`);
        
        // Remove deployment directory
        const deploymentPath = path.join(DEPLOYMENTS_DIR, deployment.subdomain);
        await fs.rm(deploymentPath, { recursive: true, force: true });
        
        // Remove Nginx configuration
        if (process.env.CONFIGURE_NGINX === 'true') {
            await removeNginxConfig(deployment.subdomain);
        }
        
        logger.info(`Successfully undeployed subdomain ${deployment.subdomain}`);
        
        return { success: true };
        
    } catch (error) {
        logger.error('Undeployment error:', error);
        throw error;
    }
}

// Update deployment configuration
async function updateDeployment(deploymentId, updates) {
    try {
        const deployment = await query(
            'SELECT * FROM deployments WHERE id = $1',
            [deploymentId]
        );
        
        if (deployment.rows.length === 0) {
            throw new Error('Deployment not found');
        }
        
        const { subdomain } = deployment.rows[0];
        
        // If custom domain changed, update Nginx
        if (updates.custom_domain && process.env.CONFIGURE_NGINX === 'true') {
            await updateNginxCustomDomain(subdomain, updates.custom_domain);
        }
        
        // If SSL settings changed, update certificates
        if (updates.ssl_enabled !== undefined) {
            await updateSSL(subdomain, updates.ssl_enabled);
        }
        
        return { success: true };
        
    } catch (error) {
        logger.error('Update deployment error:', error);
        throw error;
    }
}

// Generate tool HTML
async function generateToolHTML(project, subdomain, deployment = null, advertisingConfig = null) {
    // Get domain configuration
    const apiUrl = await domainSettings.getApiUrl();
    const appUrl = await domainSettings.getAppUrl();

    // Get project fields
    const fieldsResult = await query(`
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

    // Parse advertising config placements
    const placements = advertisingConfig ?
        (typeof advertisingConfig.placements === 'string' ?
            JSON.parse(advertisingConfig.placements) : advertisingConfig.placements)
        : {};

    // Parse provider config
    const providerConfig = advertisingConfig ?
        (typeof advertisingConfig.provider_config === 'string' ?
            JSON.parse(advertisingConfig.provider_config) : advertisingConfig.provider_config)
        : {};

    // Generate header script for ad provider
    let headerAdScript = '';
    if (advertisingConfig && advertisingConfig.header_template) {
        headerAdScript = advertisingConfig.header_template;
        // Replace template variables
        Object.keys(providerConfig).forEach(key => {
            const regex = new RegExp(`{{${key}}}`, 'g');
            headerAdScript = headerAdScript.replace(regex, providerConfig[key] || '');
        });
    }

    // Escape strings for JavaScript
    const escapedName = (project.name || '').replace(/'/g, "\\'").replace(/"/g, '\\"');
    const escapedDesc = (project.metadata?.publicDescription || project.description || '').replace(/'/g, "\\'").replace(/"/g, '\\"');

    const html = `<!DOCTYPE html>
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

    <!-- Tailwind CSS -->
    <script src="https://cdn.tailwindcss.com"></script>

    <!-- Font Awesome -->
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">

    <!-- Unified Tool Stylesheet -->
    <link rel="stylesheet" href="https://prompt-machine.com/css/deployed-tool.css">

    <!-- Custom CSS -->
    <link rel="stylesheet" href="tool.css">

    <!-- Tool Configuration -->
    <script>
        window.toolConfig = {
            id: '${project.id}',
            name: '${escapedName}',
            slug: '${project.slug}',
            subdomain: '${subdomain}',
            apiUrl: '${apiUrl}',
            version: '${project.version}'
        };
    </script>

    <!-- Unified Tool Configuration for Header/Footer -->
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
            platformVersion: '4.3.0',
            platformUrl: '${appUrl}',
            logoUrl: '${appUrl}/public/images/favicon.svg',
            requiresAuth: false,
            showSearch: false,
            enableSharing: true,
            adsEnabled: ${advertisingConfig ? 'true' : 'false'}
        };
    </script>

    ${headerAdScript ? `<!-- Advertising Provider Header Code -->\n    ${headerAdScript}` : ''}
</head>
<body class="pm-tool-container">
    <!-- Unified Platform Header -->
    <div id="pm-tool-header-placeholder"></div>
    <script src="https://prompt-machine.com/components/deployed-tool-header.js"></script>

    <!-- Header Ad Container -->
    <div class="ad-container ad-header"></div>

    ${placements?.header?.enabled ? generateAdSlot('header', advertisingConfig, providerConfig, placements.header) : ''}

    <div id="topAdContainer"></div>

    <div class="container mx-auto px-4 py-8 max-w-4xl">
        <!-- Tool Title Section -->
        <header class="mb-8 text-center">
            <h1 class="text-4xl font-bold text-gray-800 mb-2">${project.name}</h1>
            <p class="text-lg text-gray-600">${project.metadata?.publicDescription || project.description}</p>
            ${project.category ? `<span class="inline-block mt-2 px-3 py-1 bg-purple-100 text-purple-700 rounded-full text-sm">${project.category}</span>` : ''}
        </header>
        
        <!-- Main Form -->
        <div class="bg-white rounded-lg shadow-lg p-8">
            <form id="toolForm" class="space-y-6">
                ${fields.map(field => generateFieldHTML(field)).join('\n')}
                
                <!-- Submit Button -->
                <div class="pt-6">
                    <button type="submit" id="submitBtn" class="w-full bg-gradient-to-r from-purple-600 to-indigo-600 text-white font-semibold py-3 px-6 rounded-lg hover:from-purple-700 hover:to-indigo-700 transition duration-200 transform hover:scale-105 shadow-lg">
                        Generate Result
                    </button>
                </div>
            </form>
            
            <!-- Loading Indicator -->
            <div id="loading" class="hidden mt-8 text-center">
                <div class="inline-flex items-center">
                    <svg class="animate-spin h-5 w-5 mr-3 text-purple-600" viewBox="0 0 24 24">
                        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
                        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span class="text-gray-600">Generating your result...</span>
                </div>
            </div>
            
            <!-- Result Container -->
            <div id="resultContainer" class="hidden mt-8">
                <h2 class="text-2xl font-semibold text-gray-800 mb-4">Result:</h2>
                <div id="result" class="bg-gray-50 rounded-lg p-6 prose max-w-none"></div>

                <!-- Action Buttons -->
                <div class="mt-6 flex space-x-4">
                    <button onclick="shareResult()" class="flex-1 bg-blue-600 text-white py-2 px-4 rounded-lg hover:bg-blue-700 transition" id="shareResultBtn">
                        <i class="fas fa-share-alt mr-2"></i>Share Result
                    </button>
                    <button onclick="resetForm()" class="flex-1 bg-purple-600 text-white py-2 px-4 rounded-lg hover:bg-purple-700 transition">
                        Generate Another
                    </button>
                </div>

                ${placements?.content?.enabled ? `\n                ${generateAdSlot('content', advertisingConfig, providerConfig, placements.content)}` : ''}
            </div>
            
            <!-- Error Container -->
            <div id="errorContainer" class="hidden mt-8">
                <div class="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
                    <p class="font-semibold">Error:</p>
                    <p id="errorMessage"></p>
                </div>
            </div>
        </div>

        ${project.enable_public_gallery ? `
        <!-- Gallery Section -->
        <div id="gallerySection" class="hidden mt-8">
            <div class="bg-white rounded-xl shadow-lg p-8">
                <div class="flex justify-between items-center mb-6">
                    <h2 class="text-2xl font-semibold text-gray-800">
                        <i class="fas fa-images text-purple-600 mr-2"></i>
                        Recent Examples
                    </h2>
                    <a href="${appUrl}/gallery" class="text-purple-600 hover:text-purple-800 text-sm font-medium">
                        View All <i class="fas fa-arrow-right ml-1"></i>
                    </a>
                </div>

                <div id="galleryGrid" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    <!-- Gallery items loaded here -->
                </div>

                <div id="galleryEmpty" class="hidden text-center py-8 text-gray-500">
                    <i class="fas fa-inbox text-4xl mb-3"></i>
                    <p>No examples yet. Be the first to generate content!</p>
                </div>

                <div id="galleryLoading" class="text-center py-8">
                    <i class="fas fa-spinner fa-spin text-2xl text-purple-600"></i>
                    <p class="text-gray-600 mt-2">Loading examples...</p>
                </div>
            </div>
        </div>
        ` : ''}

        ${placements?.footer?.enabled ? generateAdSlot('footer', advertisingConfig, providerConfig, placements.footer) : ''}

        <!-- Bottom Ad Container (legacy) -->
        <div id="bottomAdContainer" class="mt-8"></div>
    </div>

    <!-- Footer Ad Container -->
    <div class="ad-container ad-footer"></div>

    <!-- Unified Platform Footer -->
    <div id="pm-tool-footer-placeholder"></div>
    <script src="https://prompt-machine.com/components/deployed-tool-footer.js"></script>

    <!-- Tool JavaScript -->
    <script src="tool.js"></script>
</body>
</html>`;
    
    return html;
}

// Generate field HTML based on type
function generateFieldHTML(field) {
    const required = field.field_required ? 'required' : '';
    const baseClasses = 'w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500';
    
    let html = `
    <div class="field-group">
        <label for="${field.field_name}" class="block text-sm font-medium text-gray-700 mb-2">
            ${field.field_label}
            ${field.field_required ? '<span class="text-red-500">*</span>' : ''}
        </label>`;
    
    if (field.field_description) {
        html += `<p class="text-sm text-gray-500 mb-2">${field.field_description}</p>`;
    }
    
    switch (field.field_type) {
        case 'textarea':
            html += `<textarea id="${field.field_name}" name="${field.field_name}" 
                     placeholder="${field.field_placeholder || ''}" 
                     rows="4" ${required} 
                     class="${baseClasses}">${field.field_default_value || ''}</textarea>`;
            break;
            
        case 'select':
            html += `<select id="${field.field_name}" name="${field.field_name}" ${required} 
                     class="${baseClasses}">
                     <option value="">Select an option</option>
                     ${field.choices ? field.choices.map(choice => 
                         `<option value="${choice.value}">${choice.label}</option>`
                     ).join('') : ''}
                     </select>`;
            break;
            
        case 'radio':
            html += `<div class="space-y-2">
                     ${field.choices ? field.choices.map(choice => `
                         <label class="inline-flex items-center">
                             <input type="radio" name="${field.field_name}" 
                                    value="${choice.value}" ${required}
                                    class="form-radio text-purple-600">
                             <span class="ml-2">${choice.label}</span>
                         </label><br>
                     `).join('') : ''}
                     </div>`;
            break;
            
        case 'checkbox':
            html += `<div class="space-y-2">
                     ${field.choices ? field.choices.map(choice => `
                         <label class="inline-flex items-center">
                             <input type="checkbox" name="${field.field_name}" 
                                    value="${choice.value}"
                                    class="form-checkbox text-purple-600">
                             <span class="ml-2">${choice.label}</span>
                         </label><br>
                     `).join('') : ''}
                     </div>`;
            break;
            
        case 'number':
            html += `<input type="number" id="${field.field_name}" name="${field.field_name}" 
                     placeholder="${field.field_placeholder || ''}" ${required}
                     value="${field.field_default_value || ''}"
                     class="${baseClasses}">`;
            break;
            
        case 'date':
            html += `<input type="date" id="${field.field_name}" name="${field.field_name}" 
                     ${required} value="${field.field_default_value || ''}"
                     class="${baseClasses}">`;
            break;
            
        default: // text
            html += `<input type="text" id="${field.field_name}" name="${field.field_name}" 
                     placeholder="${field.field_placeholder || ''}" ${required}
                     value="${field.field_default_value || ''}"
                     class="${baseClasses}">`;
    }
    
    html += `</div>`;
    return html;
}

// Generate tool JavaScript
function generateToolJS(project) {
    return `// Tool JavaScript
// Handles form submission and AI interaction

let currentResult = null; // Store the current result for sharing

document.addEventListener('DOMContentLoaded', function() {
    const form = document.getElementById('toolForm');
    const submitBtn = document.getElementById('submitBtn');
    const loading = document.getElementById('loading');
    const resultContainer = document.getElementById('resultContainer');
    const result = document.getElementById('result');
    const errorContainer = document.getElementById('errorContainer');
    const errorMessage = document.getElementById('errorMessage');

    form.addEventListener('submit', async function(e) {
        e.preventDefault();
        
        // Hide previous results/errors
        resultContainer.classList.add('hidden');
        errorContainer.classList.add('hidden');
        
        // Show loading
        loading.classList.remove('hidden');
        submitBtn.disabled = true;
        submitBtn.textContent = 'Generating...';
        
        // Collect form data
        const formData = new FormData(form);
        const inputs = {};
        
        for (let [key, value] of formData.entries()) {
            if (inputs[key]) {
                // Handle multiple values (checkboxes)
                if (Array.isArray(inputs[key])) {
                    inputs[key].push(value);
                } else {
                    inputs[key] = [inputs[key], value];
                }
            } else {
                inputs[key] = value;
            }
        }
        
        try {
            // Send to API
            const response = await fetch(\`\${window.toolConfig.apiUrl}/api/tools/execute\`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    tool_id: window.toolConfig.id,
                    inputs: inputs,
                    subdomain: window.toolConfig.subdomain
                })
            });
            
            if (!response.ok) {
                throw new Error('Failed to generate result');
            }
            
            const data = await response.json();

            // Store result for sharing
            currentResult = data.result;

            // Display result
            result.innerHTML = formatResult(data.result);
            resultContainer.classList.remove('hidden');

            // Track event
            trackEvent('tool_execution', 'success');
            
        } catch (error) {
            console.error('Error:', error);
            errorMessage.textContent = error.message || 'An error occurred. Please try again.';
            errorContainer.classList.remove('hidden');
            
            // Track error
            trackEvent('tool_execution', 'error');
            
        } finally {
            // Hide loading
            loading.classList.add('hidden');
            submitBtn.disabled = false;
            submitBtn.textContent = 'Generate Result';
        }
    });
});

function formatResult(text) {
    // Convert markdown-style formatting to HTML
    let formatted = text
        .replace(/\\n\\n/g, '</p><p>')
        .replace(/\\n/g, '<br>')
        .replace(/\\*\\*(.+?)\\*\\*/g, '<strong>$1</strong>')
        .replace(/\\*(.+?)\\*/g, '<em>$1</em>')
        .replace(/\`(.+?)\`/g, '<code>$1</code>');
    
    // Wrap in paragraphs
    if (!formatted.startsWith('<p>')) {
        formatted = '<p>' + formatted + '</p>';
    }
    
    return formatted;
}

async function shareResult() {
    if (!currentResult) {
        alert('No result to share');
        return;
    }

    const btn = document.getElementById('shareResultBtn');
    const originalHTML = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Preparing...';

    try {
        // Save to gallery first
        const response = await fetch(\`\${window.toolConfig.apiUrl}/api/output-gallery/save\`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                tool_id: window.toolConfig.id,
                tool_slug: window.toolConfig.slug,
                output: currentResult
            })
        });

        if (!response.ok) {
            throw new Error('Failed to save output');
        }

        const data = await response.json();

        if (data.success && data.output) {
            // Create a temporary output object for the share popup
            const outputForSharing = {
                id: data.output.id,
                output: currentResult,
                share_token: data.output.share_token,
                created_at: new Date().toISOString()
            };

            // Show share popup with inline style
            showSharePopupForResult(outputForSharing);
        }

    } catch (error) {
        console.error('Error sharing result:', error);
        alert('Failed to prepare sharing. Please try again.');
    } finally {
        btn.disabled = false;
        btn.innerHTML = originalHTML;
    }
}

function showSharePopupForResult(output) {
    const popup = document.createElement('div');
    popup.id = 'share-popup';
    popup.className = 'fixed inset-0 z-50 flex items-center justify-center p-4';
    popup.style.backgroundColor = 'rgba(0, 0, 0, 0.5)';

    const shareUrl = getShareUrl(output.share_token);
    const outputText = String(output.output || '');
    const preview = outputText.substring(0, 200) + (outputText.length > 200 ? '...' : '');

    popup.innerHTML = \`
        <div class="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl" onclick="event.stopPropagation()">
            <div class="flex items-center justify-between mb-4">
                <h3 class="text-xl font-bold text-gray-900">
                    <i class="fas fa-share-alt text-blue-600 mr-2"></i>Share Your Result
                </h3>
                <button onclick="closeSharePopup()" class="text-gray-500 hover:text-gray-700">
                    <i class="fas fa-times text-xl"></i>
                </button>
            </div>

            <div class="bg-gray-50 rounded-lg p-4 mb-4">
                <p class="text-sm text-gray-700 line-clamp-3">\${escapeHtml(preview)}</p>
            </div>

            <div class="grid grid-cols-2 gap-3">
                <button onclick="shareToTwitter('\${output.id}', '\${output.share_token}'); closeSharePopup();"
                        class="flex items-center justify-center gap-2 px-4 py-3 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition">
                    <i class="fab fa-twitter text-lg"></i>
                    <span class="font-medium">Twitter</span>
                </button>

                <button onclick="shareToFacebook('\${output.share_token}'); closeSharePopup();"
                        class="flex items-center justify-center gap-2 px-4 py-3 bg-blue-700 text-white rounded-lg hover:bg-blue-800 transition">
                    <i class="fab fa-facebook text-lg"></i>
                    <span class="font-medium">Facebook</span>
                </button>

                <button onclick="shareToLinkedIn('\${output.id}', '\${output.share_token}'); closeSharePopup();"
                        class="flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition">
                    <i class="fab fa-linkedin text-lg"></i>
                    <span class="font-medium">LinkedIn</span>
                </button>

                <button onclick="shareToReddit('\${output.id}', '\${output.share_token}'); closeSharePopup();"
                        class="flex items-center justify-center gap-2 px-4 py-3 bg-orange-50 text-orange-600 rounded-lg hover:bg-orange-100 transition">
                    <i class="fab fa-reddit text-lg"></i>
                    <span class="font-medium">Reddit</span>
                </button>

                <button onclick="shareToWhatsApp('\${output.share_token}'); closeSharePopup();"
                        class="flex items-center justify-center gap-2 px-4 py-3 bg-green-50 text-green-600 rounded-lg hover:bg-green-100 transition">
                    <i class="fab fa-whatsapp text-lg"></i>
                    <span class="font-medium">WhatsApp</span>
                </button>

                <button onclick="shareViaEmail('\${output.id}', '\${output.share_token}'); closeSharePopup();"
                        class="flex items-center justify-center gap-2 px-4 py-3 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition">
                    <i class="fas fa-envelope text-lg"></i>
                    <span class="font-medium">Email</span>
                </button>
            </div>

            <button onclick="copyShareLink('\${output.share_token}'); closeSharePopup();"
                    class="w-full mt-3 px-4 py-3 bg-purple-50 text-purple-600 rounded-lg hover:bg-purple-100 transition font-medium">
                <i class="fas fa-link mr-2"></i>Copy Link
            </button>
        </div>
    \`;

    popup.onclick = closeSharePopup;
    document.body.appendChild(popup);
}

function closeSharePopup() {
    const popup = document.getElementById('share-popup');
    if (popup) {
        popup.remove();
    }
}

function resetForm() {
    document.getElementById('toolForm').reset();
    document.getElementById('resultContainer').classList.add('hidden');
    document.getElementById('errorContainer').classList.add('hidden');
    window.scrollTo(0, 0);
}

function trackEvent(action, status) {
    // Send analytics event
    fetch(\`\${window.toolConfig.apiUrl}/api/analytics/track\`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            tool_id: window.toolConfig.id,
            subdomain: window.toolConfig.subdomain,
            event_type: action,
            event_category: 'tool',
            event_action: status,
            metadata: {
                timestamp: new Date().toISOString()
            }
        })
    }).catch(err => console.error('Analytics error:', err));
}

// Load gallery if enabled
${project.enable_public_gallery ? `
// Load gallery for this tool
async function loadGallery() {
    try {
        const gallerySection = document.getElementById('gallerySection');
        if (!gallerySection) return;

        gallerySection.classList.remove('hidden');
        document.getElementById('galleryLoading').classList.remove('hidden');
        document.getElementById('galleryGrid').innerHTML = '';
        document.getElementById('galleryEmpty').classList.add('hidden');

        const galleryUrl = \`\${window.toolConfig.apiUrl}/api/output-gallery/tool/\${window.toolConfig.slug}?limit=6\`;
        const response = await fetch(galleryUrl);

        if (!response.ok) {
            throw new Error(\`Failed to load gallery: \${response.status}\`);
        }

        const data = await response.json();
        document.getElementById('galleryLoading').classList.add('hidden');

        if (data.outputs && data.outputs.length > 0) {
            displayGalleryItems(data.outputs);
        } else {
            document.getElementById('galleryEmpty').classList.remove('hidden');
        }
    } catch (error) {
        console.error('Error loading gallery:', error);
        document.getElementById('galleryLoading').classList.add('hidden');
        document.getElementById('galleryEmpty').classList.remove('hidden');
    }
}

// Display gallery items
function displayGalleryItems(outputs) {
    const container = document.getElementById('galleryGrid');
    container.innerHTML = '';

    // Store outputs for sharing functions
    currentOutputs = outputs;

    outputs.forEach(output => {
        const card = document.createElement('div');
        card.className = 'bg-gray-50 border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow cursor-pointer';
        card.onclick = () => viewOutput(output);

        // Truncate output text
        const outputText = output.output.length > 150
            ? output.output.substring(0, 150) + '...'
            : output.output;

        card.innerHTML = \`
            <div class="mb-3">
                <p class="text-gray-800 text-sm leading-relaxed">\${escapeHtml(outputText)}</p>
            </div>

            <div class="flex items-center justify-between text-xs text-gray-500 mt-2 pt-2 border-t border-gray-200">
                <div class="flex items-center gap-3">
                    <span class="flex items-center gap-1">
                        <i class="fas fa-heart text-red-500"></i>
                        \${output.vote_count || 0}
                    </span>
                    <span class="flex items-center gap-1">
                        <i class="fas fa-eye text-blue-500"></i>
                        \${output.view_count || 0}
                    </span>
                </div>
                <button onclick="showSharePopup(event, '\${output.id}', '\${escapeHtml(output.share_token)}')"
                        class="flex items-center gap-1 px-2 py-1 text-blue-600 hover:bg-blue-50 rounded transition"
                        title="Share this content">
                    <i class="fas fa-share-alt"></i>
                    <span>Share</span>
                </button>
            </div>
        \`;

        container.appendChild(card);
    });
}

// View full output in modal
function viewOutput(output) {
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50';
    modal.onclick = (e) => {
        if (e.target === modal) {
            modal.remove();
        }
    };

    const content = document.createElement('div');
    content.className = 'bg-white rounded-xl p-6 max-w-2xl w-full max-h-[80vh] overflow-y-auto';

    content.innerHTML = \`
        <div class="flex justify-between items-start mb-4">
            <h3 class="text-xl font-semibold text-gray-900">
                <i class="fas fa-sparkles text-yellow-500 mr-2"></i>
                Generated Output
            </h3>
            <button onclick="this.closest('.fixed').remove()" class="text-gray-500 hover:text-gray-700">
                <i class="fas fa-times text-xl"></i>
            </button>
        </div>

        <div class="bg-gray-50 rounded-lg p-4 mb-4">
            <pre class="whitespace-pre-wrap text-gray-800 text-sm leading-relaxed" id="output-text-\${output.id}">\${escapeHtml(output.output)}</pre>
        </div>

        <div class="flex items-center justify-between text-sm text-gray-600 mb-4">
            <div class="flex items-center gap-4">
                <button onclick="voteOutput('\${output.id}')" class="flex items-center gap-2 px-3 py-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition">
                    <i class="fas fa-heart"></i>
                    <span id="vote-count-\${output.id}">\${output.vote_count || 0}</span>
                </button>
                <button onclick="copyOutputText('\${output.id}')" class="flex items-center gap-2 px-3 py-2 bg-purple-50 text-purple-600 rounded-lg hover:bg-purple-100 transition" id="copy-btn-\${output.id}">
                    <i class="fas fa-copy"></i>
                    Copy
                </button>
            </div>
            <span class="text-gray-500">\${formatDate(output.created_at)}</span>
        </div>

        <div class="border-t border-gray-200 pt-4">
            <p class="text-sm font-semibold text-gray-700 mb-3">
                <i class="fas fa-share-alt text-blue-600 mr-2"></i>Share this content:
            </p>
            <div class="flex flex-wrap gap-2">
                <button onclick="shareToTwitter('\${output.id}', '\${escapeHtml(output.share_token)}')" class="flex items-center gap-2 px-3 py-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition text-xs">
                    <i class="fab fa-twitter"></i>
                    Twitter
                </button>
                <button onclick="shareToFacebook('\${escapeHtml(output.share_token)}')" class="flex items-center gap-2 px-3 py-2 bg-blue-700 text-white rounded-lg hover:bg-blue-800 transition text-xs">
                    <i class="fab fa-facebook"></i>
                    Facebook
                </button>
                <button onclick="shareToLinkedIn('\${output.id}', '\${escapeHtml(output.share_token)}')" class="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition text-xs">
                    <i class="fab fa-linkedin"></i>
                    LinkedIn
                </button>
                <button onclick="shareToReddit('\${output.id}', '\${escapeHtml(output.share_token)}')" class="flex items-center gap-2 px-3 py-2 bg-orange-50 text-orange-600 rounded-lg hover:bg-orange-100 transition text-xs">
                    <i class="fab fa-reddit"></i>
                    Reddit
                </button>
                <button onclick="shareToWhatsApp('\${output.id}', '\${escapeHtml(output.share_token)}')" class="flex items-center gap-2 px-3 py-2 bg-green-50 text-green-600 rounded-lg hover:bg-green-100 transition text-xs">
                    <i class="fab fa-whatsapp"></i>
                    WhatsApp
                </button>
                <button onclick="shareViaEmail('\${output.id}', '\${escapeHtml(output.share_token)}')" class="flex items-center gap-2 px-3 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition text-xs">
                    <i class="fas fa-envelope"></i>
                    Email
                </button>
                <button onclick="copyShareLink('\${escapeHtml(output.share_token)}')" class="flex items-center gap-2 px-3 py-2 bg-purple-50 text-purple-600 rounded-lg hover:bg-purple-100 transition text-xs" id="share-link-btn-\${output.id}">
                    <i class="fas fa-link"></i>
                    Copy Link
                </button>
            </div>
        </div>
    \`;

    modal.appendChild(content);
    document.body.appendChild(modal);
}

// Vote on an output
async function voteOutput(outputId) {
    try {
        const response = await fetch(\`\${window.toolConfig.apiUrl}/api/output-gallery/vote/\${outputId}\`, {
            method: 'POST'
        });

        if (response.ok) {
            const data = await response.json();
            const countEl = document.getElementById(\`vote-count-\${outputId}\`);
            if (countEl) {
                countEl.textContent = data.vote_count || 0;
            }
            // Reload gallery to update counts
            loadGallery();
        }
    } catch (error) {
        console.error('Error voting:', error);
    }
}

// Copy output text to clipboard
function copyOutputText(outputId) {
    const pre = document.getElementById(\`output-text-\${outputId}\`);
    const text = pre.textContent;

    navigator.clipboard.writeText(text).then(() => {
        // Show success feedback
        const btn = document.getElementById(\`copy-btn-\${outputId}\`);
        const originalHTML = btn.innerHTML;
        btn.innerHTML = '<i class="fas fa-check mr-2"></i>Copied!';
        btn.classList.add('bg-green-50', 'text-green-600');
        btn.classList.remove('bg-purple-50', 'text-purple-600');

        setTimeout(() => {
            btn.innerHTML = originalHTML;
            btn.classList.remove('bg-green-50', 'text-green-600');
            btn.classList.add('bg-purple-50', 'text-purple-600');
        }, 2000);
    }).catch(err => {
        console.error('Failed to copy:', err);
        alert('Failed to copy to clipboard');
    });
}

// Format date helper
function formatDate(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return \`\${diffMins}m ago\`;
    if (diffHours < 24) return \`\${diffHours}h ago\`;
    if (diffDays < 7) return \`\${diffDays}d ago\`;

    return date.toLocaleDateString();
}

// Escape HTML helper
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Social Sharing Functions
let currentOutputs = []; // Store outputs for sharing

function getShareUrl(shareToken) {
    const baseUrl = window.DEPLOYED_TOOL_CONFIG?.platformUrl || 'https://app.prompt-machine.com';
    return \`\${baseUrl}/gallery/output.html?token=\${shareToken}\`;
}

function getOutputById(outputId) {
    return currentOutputs.find(o => o.id === outputId);
}

// Show inline share popup
function showSharePopup(event, outputId, shareToken) {
    event.stopPropagation(); // Prevent card click

    // Close any existing popups
    closeSharePopup();

    const output = getOutputById(outputId);
    if (!output) return;

    // Create popup
    const popup = document.createElement('div');
    popup.id = 'share-popup';
    popup.className = 'fixed inset-0 z-50 flex items-center justify-center p-4';

    // Backdrop
    const backdrop = document.createElement('div');
    backdrop.className = 'absolute inset-0 bg-black bg-opacity-50';
    backdrop.onclick = closeSharePopup;
    popup.appendChild(backdrop);

    // Popup content
    const content = document.createElement('div');
    content.className = 'relative bg-white rounded-xl shadow-2xl p-6 max-w-md w-full z-10';
    content.onclick = (e) => e.stopPropagation();

    content.innerHTML = \`
        <div class="flex justify-between items-center mb-4">
            <h3 class="text-lg font-semibold text-gray-900">
                <i class="fas fa-share-alt text-blue-600 mr-2"></i>Share this content
            </h3>
            <button onclick="closeSharePopup()" class="text-gray-400 hover:text-gray-600 transition">
                <i class="fas fa-times text-xl"></i>
            </button>
        </div>

        <div class="mb-4 p-3 bg-gray-50 rounded-lg max-h-32 overflow-y-auto">
            <p class="text-sm text-gray-700">\${escapeHtml(output.output.substring(0, 200))}\${output.output.length > 200 ? '...' : ''}</p>
        </div>

        \${navigator.share ? \`
        <div class="mb-3">
            <button onclick="shareNative('\${outputId}', '\${escapeHtml(shareToken)}').then(success => { if(success) closeSharePopup(); });"
                    class="w-full flex items-center justify-center gap-2 px-4 py-3 bg-gradient-to-r from-purple-500 to-indigo-600 text-white rounded-lg hover:from-purple-600 hover:to-indigo-700 transition shadow-md">
                <i class="fas fa-share-alt text-lg"></i>
                <span class="font-medium">Share (Native)</span>
            </button>
        </div>
        \` : ''}

        <div class="grid grid-cols-2 gap-3">
            <button onclick="shareToTwitter('\${outputId}', '\${escapeHtml(shareToken)}'); closeSharePopup();"
                    class="flex items-center justify-center gap-2 px-4 py-3 bg-gray-900 text-white rounded-lg hover:bg-black transition">
                <i class="fab fa-x-twitter text-lg"></i>
                <span class="font-medium">X</span>
            </button>
            <button onclick="shareToFacebook('\${escapeHtml(shareToken)}'); closeSharePopup();"
                    class="flex items-center justify-center gap-2 px-4 py-3 bg-blue-700 text-white rounded-lg hover:bg-blue-800 transition">
                <i class="fab fa-facebook text-lg"></i>
                <span class="font-medium">Facebook</span>
            </button>
            <button onclick="shareToLinkedIn('\${outputId}', '\${escapeHtml(shareToken)}'); closeSharePopup();"
                    class="flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition">
                <i class="fab fa-linkedin text-lg"></i>
                <span class="font-medium">LinkedIn</span>
            </button>
            <button onclick="shareToReddit('\${outputId}', '\${escapeHtml(shareToken)}'); closeSharePopup();"
                    class="flex items-center justify-center gap-2 px-4 py-3 bg-orange-50 text-orange-600 rounded-lg hover:bg-orange-100 transition">
                <i class="fab fa-reddit text-lg"></i>
                <span class="font-medium">Reddit</span>
            </button>
            <button onclick="shareToWhatsApp('\${outputId}', '\${escapeHtml(shareToken)}'); closeSharePopup();"
                    class="flex items-center justify-center gap-2 px-4 py-3 bg-green-50 text-green-600 rounded-lg hover:bg-green-100 transition">
                <i class="fab fa-whatsapp text-lg"></i>
                <span class="font-medium">WhatsApp</span>
            </button>
            <button onclick="shareViaEmail('\${outputId}', '\${escapeHtml(shareToken)}'); closeSharePopup();"
                    class="flex items-center justify-center gap-2 px-4 py-3 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition">
                <i class="fas fa-envelope text-lg"></i>
                <span class="font-medium">Email</span>
            </button>
        </div>

        <div class="mt-4 pt-4 border-t border-gray-200">
            <button onclick="copyShareLink('\${escapeHtml(shareToken)}'); closeSharePopup();"
                    class="w-full flex items-center justify-center gap-2 px-4 py-3 bg-purple-50 text-purple-600 rounded-lg hover:bg-purple-100 transition">
                <i class="fas fa-link text-lg"></i>
                <span class="font-medium">Copy Link</span>
            </button>
        </div>
    \`;

    popup.appendChild(content);
    document.body.appendChild(popup);
}

function closeSharePopup() {
    const popup = document.getElementById('share-popup');
    if (popup) {
        popup.remove();
    }
}

// Native share using Web Share API (mobile-first approach)
async function shareNative(outputId, shareToken) {
    const output = getOutputById(outputId);
    if (!output) return false;

    const shareUrl = getShareUrl(shareToken);
    const text = output.output.substring(0, 200) + '...';

    if (navigator.share) {
        try {
            await navigator.share({
                title: window.toolConfig.name || 'Check this out!',
                text: text,
                url: shareUrl
            });
            trackShare(outputId, 'native');
            return true;
        } catch (err) {
            if (err.name === 'AbortError') return false;
            // Fall through
        }
    }
    return false;
}

// Share functions - No popups, uses direct navigation
function shareToTwitter(outputId, shareToken) {
    const output = getOutputById(outputId);
    if (!output) return;

    const shareUrl = getShareUrl(shareToken);
    const text = output.output.substring(0, 240) + '...';
    const twitterUrl = \`https://twitter.com/intent/tweet?text=\${encodeURIComponent(text)}&url=\${encodeURIComponent(shareUrl)}\`;

    // Navigate directly - no popup
    window.location.href = twitterUrl;
    trackShare(outputId, 'twitter');
}

function shareToFacebook(shareToken) {
    const shareUrl = getShareUrl(shareToken);
    const facebookUrl = \`https://www.facebook.com/sharer/sharer.php?u=\${encodeURIComponent(shareUrl)}\`;

    // Navigate directly - no popup
    window.location.href = facebookUrl;
}

function shareToLinkedIn(outputId, shareToken) {
    const output = getOutputById(outputId);
    if (!output) return;

    const shareUrl = getShareUrl(shareToken);
    const linkedInUrl = \`https://www.linkedin.com/sharing/share-offsite/?url=\${encodeURIComponent(shareUrl)}\`;

    // Navigate directly - no popup
    window.location.href = linkedInUrl;
    trackShare(outputId, 'linkedin');
}

function shareToReddit(outputId, shareToken) {
    const output = getOutputById(outputId);
    if (!output) return;

    const shareUrl = getShareUrl(shareToken);
    const title = output.output.substring(0, 300);
    const redditUrl = \`https://reddit.com/submit?url=\${encodeURIComponent(shareUrl)}&title=\${encodeURIComponent(title)}\`;

    // Navigate directly - no popup
    window.location.href = redditUrl;
    trackShare(outputId, 'reddit');
}

function shareToWhatsApp(outputId, shareToken) {
    const output = getOutputById(outputId);
    if (!output) return;

    const shareUrl = getShareUrl(shareToken);
    const text = \`Check this out: \${output.output.substring(0, 200)}... \${shareUrl}\`;
    const whatsappUrl = \`https://wa.me/?text=\${encodeURIComponent(text)}\`;

    // Navigate directly - no popup
    window.location.href = whatsappUrl;
    trackShare(outputId, 'whatsapp');
}

function shareViaEmail(outputId, shareToken) {
    const output = getOutputById(outputId);
    if (!output) return;

    const shareUrl = getShareUrl(shareToken);
    const subject = \`Check out this \${window.toolConfig.name} result!\`;
    const body = \`I thought you might like this:\\n\\n\${output.output}\\n\\nView it here: \${shareUrl}\`;
    const mailtoUrl = \`mailto:?subject=\${encodeURIComponent(subject)}&body=\${encodeURIComponent(body)}\`;

    window.location.href = mailtoUrl;
    trackShare(outputId, 'email');
}

function copyShareLink(shareToken) {
    const shareUrl = getShareUrl(shareToken);

    navigator.clipboard.writeText(shareUrl).then(() => {
        // Show success feedback
        const btn = document.getElementById(\`share-link-btn-\${shareToken}\`);
        if (btn) {
            const originalHTML = btn.innerHTML;
            btn.innerHTML = '<i class="fas fa-check mr-2"></i>Copied!';
            btn.classList.add('bg-green-50', 'text-green-600');
            btn.classList.remove('bg-purple-50', 'text-purple-600');

            setTimeout(() => {
                btn.innerHTML = originalHTML;
                btn.classList.remove('bg-green-50', 'text-green-600');
                btn.classList.add('bg-purple-50', 'text-purple-600');
            }, 2000);
        }
    }).catch(err => {
        console.error('Failed to copy link:', err);
        alert('Failed to copy link to clipboard');
    });
}

function trackShare(outputId, platform) {
    // Track share event
    fetch(\`\${window.toolConfig.apiUrl}/api/output-gallery/share/\${outputId}\`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ platform })
    }).catch(err => console.error('Share tracking error:', err));
}

// Load gallery on page load
document.addEventListener('DOMContentLoaded', function() {
    loadGallery();
});
` : ''}`;
}

// Generate tool CSS
function generateToolCSS(project) {
    const settings = project.settings || {};
    const primaryColor = settings.primary_color || '#7c3aed';
    const secondaryColor = settings.secondary_color || '#4f46e5';
    
    return `/* Custom Tool Styles */
:root {
    --primary-color: ${primaryColor};
    --secondary-color: ${secondaryColor};
}

.field-group {
    margin-bottom: 1.5rem;
}

.prose {
    max-width: none;
    color: #374151;
    line-height: 1.7;
}

.prose p {
    margin-bottom: 1rem;
}

.prose strong {
    font-weight: 600;
    color: #1f2937;
}

.prose code {
    background-color: #f3f4f6;
    padding: 0.125rem 0.25rem;
    border-radius: 0.25rem;
    font-size: 0.875rem;
}

/* Custom scrollbar */
::-webkit-scrollbar {
    width: 8px;
    height: 8px;
}

::-webkit-scrollbar-track {
    background: #f1f1f1;
}

::-webkit-scrollbar-thumb {
    background: var(--primary-color);
    border-radius: 4px;
}

::-webkit-scrollbar-thumb:hover {
    background: var(--secondary-color);
}

/* Loading animation */
@keyframes pulse {
    0%, 100% {
        opacity: 1;
    }
    50% {
        opacity: 0.5;
    }
}

.animate-pulse {
    animation: pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
}

/* Responsive adjustments */
@media (max-width: 640px) {
    .container {
        padding-left: 1rem;
        padding-right: 1rem;
    }
    
    .bg-white {
        padding: 1.5rem;
    }
}`;
}

// Copy static assets
async function copyStaticAssets(deploymentPath) {
    // Create directories
    await fs.mkdir(path.join(deploymentPath, 'assets'), { recursive: true });
    
    // Copy favicon if exists
    const faviconPath = path.join(__dirname, '../../assets/favicon.ico');
    try {
        await fs.copyFile(faviconPath, path.join(deploymentPath, 'favicon.ico'));
    } catch (err) {
        // Favicon not found, skip
    }
}

// Configure Nginx for the subdomain
async function configureNginx(subdomain, deploymentPath) {
    // Get domain configuration
    const domainConfig = await getToolDomainConfig();

    const nginxConfig = `server {
    listen 80;
    server_name ${subdomain}.${domainConfig.domain};

    root ${deploymentPath};
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    # Security headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;

    # Cache static assets
    location ~* \\.(js|css|png|jpg|jpeg|gif|ico|svg)$ {
        expires 30d;
        add_header Cache-Control "public, immutable";
    }
}`;

    const configPath = path.join(NGINX_SITES_DIR, `${subdomain}.tool.conf`);
    const enabledPath = path.join(NGINX_ENABLED_DIR, `${subdomain}.tool.conf`);

    try {
        // Write configuration
        await fs.writeFile(configPath, nginxConfig);

        // Create symlink
        try {
            await fs.unlink(enabledPath); // Remove if exists
        } catch (err) {
            // File doesn't exist, continue
        }
        await fs.symlink(configPath, enabledPath);

        // Test Nginx configuration
        await execAsync('nginx -t');

        // Reload Nginx
        await execAsync('systemctl reload nginx');

        logger.info(`Nginx configured for subdomain ${subdomain}`);

    } catch (error) {
        logger.error('Nginx configuration error:', error);
        throw new Error('Failed to configure web server');
    }
}

// Remove Nginx configuration
async function removeNginxConfig(subdomain) {
    const configPath = path.join(NGINX_SITES_DIR, `${subdomain}.tool.conf`);
    const enabledPath = path.join(NGINX_ENABLED_DIR, `${subdomain}.tool.conf`);
    
    try {
        await fs.unlink(enabledPath);
        await fs.unlink(configPath);
        await execAsync('systemctl reload nginx');
        
        logger.info(`Nginx configuration removed for subdomain ${subdomain}`);
        
    } catch (error) {
        logger.error('Nginx removal error:', error);
    }
}

// Update Nginx for custom domain
async function updateNginxCustomDomain(subdomain, customDomain) {
    // Implementation for custom domain configuration
    logger.info(`Custom domain ${customDomain} configuration would be updated here`);
}

// Update SSL configuration
async function updateSSL(subdomain, enabled) {
    if (enabled) {
        // Run certbot for SSL
        try {
            const domainConfig = await getToolDomainConfig();
            await execAsync(`certbot --nginx -d ${subdomain}.${domainConfig.domain} --non-interactive --agree-tos --email admin@${domainConfig.domain}`);
            logger.info(`SSL enabled for subdomain ${subdomain}`);
        } catch (error) {
            logger.error('SSL configuration error:', error);
        }
    }
}

// Generate ad slot HTML
function generateAdSlot(zone, advertisingConfig, providerConfig, placement) {
    if (!advertisingConfig || !placement || !placement.enabled) {
        return '';
    }

    // Use custom code if specified
    if (advertisingConfig.use_custom_code && advertisingConfig.custom_body_code) {
        return `
    <!-- Ad Zone: ${zone} (Custom Code) -->
    <div class="ad-zone-${zone} my-6 flex justify-center">
        <div class="w-full max-w-4xl bg-white rounded-lg shadow-sm p-4">
            <div class="text-xs text-gray-400 text-center mb-2">Advertisement</div>
            ${advertisingConfig.custom_body_code}
        </div>
    </div>`;
    }

    // Use provider template
    if (advertisingConfig.ad_unit_template) {
        let adHTML = advertisingConfig.ad_unit_template;

        // Replace config variables (e.g., {{client_id}}, {{associate_id}})
        for (const [key, value] of Object.entries(providerConfig)) {
            const regex = new RegExp(`{{${key}}}`, 'g');
            adHTML = adHTML.replace(regex, value || '');
        }

        // Replace placement-specific variables (e.g., {{slot_id}})
        for (const [key, value] of Object.entries(placement)) {
            if (key !== 'enabled') {
                const regex = new RegExp(`{{${key}}}`, 'g');
                adHTML = adHTML.replace(regex, value || '');
            }
        }

        // Set default format based on zone
        const formatMap = {
            header: 'horizontal',
            footer: 'horizontal',
            sidebar: 'vertical',
            content: 'auto',
            inline: 'auto'
        };
        adHTML = adHTML.replace(/{{format}}/g, formatMap[zone] || 'auto');
        adHTML = adHTML.replace(/{{zone}}/g, zone);

        return `
    <!-- Ad Zone: ${zone} (${advertisingConfig.provider_name || advertisingConfig.provider_slug}) -->
    <div class="ad-zone-${zone} my-6 flex justify-center">
        <div class="w-full max-w-4xl bg-white rounded-lg shadow-sm p-4">
            <div class="text-xs text-gray-400 text-center mb-2">Advertisement</div>
            ${adHTML}
        </div>
    </div>`;
    }

    return '';
}

module.exports = {
    deployTool,
    undeployTool,
    updateDeployment
};
