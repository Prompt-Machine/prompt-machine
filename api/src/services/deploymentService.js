// Deployment Service
// Handles the actual deployment of tools to subdomains

const fs = require('fs').promises;
const path = require('path');
const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);
const { query } = require('../config/database');
const { logger } = require('../utils/logger');

// Base directory for deployed tools
const DEPLOYMENTS_DIR = process.env.DEPLOYMENTS_DIR || path.join(__dirname, '../../deployed-tools');
const NGINX_SITES_DIR = '/etc/nginx/sites-available';
const NGINX_ENABLED_DIR = '/etc/nginx/sites-enabled';

// Deploy a tool to a subdomain
async function deployTool(deploymentId, project, subdomain) {
    try {
        logger.info(`Starting deployment for project ${project.id} to subdomain ${subdomain}`);
        
        // Create deployment directory
        const deploymentPath = path.join(DEPLOYMENTS_DIR, subdomain);
        await fs.mkdir(deploymentPath, { recursive: true });
        
        // Generate tool HTML
        const toolHtml = await generateToolHTML(project, subdomain);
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
        await query(
            'UPDATE deployments SET status = $1, deployed_at = NOW() WHERE id = $2',
            ['active', deploymentId]
        );
        
        logger.info(`Successfully deployed project ${project.id} to ${subdomain}`);
        
        return {
            success: true,
            url: `https://${subdomain}.tool.${process.env.TOOL_DOMAIN || 'prompt-machine.ca'}`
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
async function generateToolHTML(project, subdomain) {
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
    
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${project.name} - Powered by Prompt Machine</title>
    <meta name="description" content="${project.description}">
    
    <!-- Tailwind CSS -->
    <script src="https://cdn.tailwindcss.com"></script>
    
    <!-- Custom CSS -->
    <link rel="stylesheet" href="tool.css">
    
    <!-- Tool Configuration -->
    <script>
        window.toolConfig = {
            id: '${project.id}',
            name: '${project.name}',
            subdomain: '${subdomain}',
            apiUrl: '${process.env.API_URL || 'https://api.prompt-machine.ca'}',
            version: '${project.version}'
        };
    </script>
</head>
<body class="bg-gray-50 min-h-screen">
    <div class="container mx-auto px-4 py-8 max-w-4xl">
        <!-- Header -->
        <header class="mb-8 text-center">
            <h1 class="text-4xl font-bold text-gray-800 mb-2">${project.name}</h1>
            <p class="text-lg text-gray-600">${project.description}</p>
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
                    <button onclick="copyResult()" class="flex-1 bg-gray-600 text-white py-2 px-4 rounded-lg hover:bg-gray-700 transition">
                        Copy to Clipboard
                    </button>
                    <button onclick="resetForm()" class="flex-1 bg-purple-600 text-white py-2 px-4 rounded-lg hover:bg-purple-700 transition">
                        Generate Another
                    </button>
                </div>
            </div>
            
            <!-- Error Container -->
            <div id="errorContainer" class="hidden mt-8">
                <div class="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
                    <p class="font-semibold">Error:</p>
                    <p id="errorMessage"></p>
                </div>
            </div>
        </div>
        
        <!-- Footer -->
        <footer class="mt-12 text-center text-gray-500 text-sm">
            <p>Powered by <a href="https://prompt-machine.ca" class="text-purple-600 hover:text-purple-700">Prompt Machine</a></p>
            <p class="mt-2">© ${new Date().getFullYear()} All rights reserved</p>
        </footer>
    </div>
    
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

function copyResult() {
    const resultText = document.getElementById('result').innerText;
    navigator.clipboard.writeText(resultText).then(() => {
        // Show confirmation
        const btn = event.target;
        const originalText = btn.textContent;
        btn.textContent = 'Copied!';
        btn.classList.add('bg-green-600');
        
        setTimeout(() => {
            btn.textContent = originalText;
            btn.classList.remove('bg-green-600');
        }, 2000);
    });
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
}`;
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
    const nginxConfig = `server {
    listen 80;
    server_name ${subdomain}.tool.${process.env.TOOL_DOMAIN || 'prompt-machine.ca'};
    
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
            await execAsync(`certbot --nginx -d ${subdomain}.tool.${process.env.TOOL_DOMAIN} --non-interactive --agree-tos --email admin@${process.env.TOOL_DOMAIN}`);
            logger.info(`SSL enabled for subdomain ${subdomain}`);
        } catch (error) {
            logger.error('SSL configuration error:', error);
        }
    }
}

module.exports = {
    deployTool,
    undeployTool,
    updateDeployment
};
