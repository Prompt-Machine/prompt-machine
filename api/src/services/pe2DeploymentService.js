// ========================================
// PE2 Deployment Service
// Handles deployment of PE2 tools to subdomains
// ========================================

const fs = require('fs').promises;
const path = require('path');
const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);
const { query } = require('../config/database');
const { logger } = require('../utils/logger');
const domainSettings = require('./domainSettings');
const DeploymentInjector = require('./deploymentInjector');

// Base directory for deployed tools
// __dirname is /opt/prompt-machine/api/src/services
// We want /opt/prompt-machine/deployed-tools (not /opt/prompt-machine/api/deployed-tools)
const DEPLOYMENTS_DIR = process.env.DEPLOYMENTS_DIR || path.join(__dirname, '../../../deployed-tools');

/**
 * Deploy a PE2 tool to a subdomain
 */
async function deployPE2Tool(deploymentId, pe2Project, subdomain) {
    try {
        logger.info('=== DEPLOY PE2 TOOL CALLED ===', { deploymentId, projectId: pe2Project.id, subdomain });
        logger.info(`Starting PE2 deployment for project ${pe2Project.id} to subdomain ${subdomain}`);

        // Get domain configuration
        logger.info('Step 1: Fetching domain configuration...');
        const domainConfig = await domainSettings.getToolDomainConfig();
        logger.info('Domain config retrieved:', domainConfig);

        logger.info('Step 2: Fetching API URL...');
        const apiUrl = await domainSettings.getApiUrl();
        logger.info('API URL retrieved:', apiUrl);

        logger.info('Step 3: Fetching App URL...');
        const appUrl = await domainSettings.getAppUrl();
        logger.info('App URL retrieved:', appUrl);

        // Get deployment record
        logger.info('Step 4: Fetching deployment record...');
        const deploymentResult = await query(
            'SELECT * FROM deployments WHERE id = $1',
            [deploymentId]
        );
        const deployment = deploymentResult.rows[0];
        logger.info('Deployment record retrieved:', deployment ? 'found' : 'not found');

        // Get PE2 project fields
        logger.info('Step 5: Fetching project fields...');
        const fieldsResult = await query(`
            SELECT f.*,
                   json_agg(
                       json_build_object(
                           'value', fc.choice_value,
                           'label', fc.choice_label,
                           'order', fc.choice_order,
                           'isDefault', fc.is_default
                       ) ORDER BY fc.choice_order
                   ) FILTER (WHERE fc.id IS NOT NULL) as choices
            FROM pe2_fields f
            LEFT JOIN pe2_field_choices fc ON fc.field_id = f.id
            WHERE f.project_id = $1
            GROUP BY f.id
            ORDER BY f.step_number, f.field_order
        `, [pe2Project.id]);

        const fields = fieldsResult.rows;
        logger.info(`Fields retrieved: ${fields.length} fields found`);

        // Create deployment directory
        const deploymentPath = path.join(DEPLOYMENTS_DIR, subdomain);
        logger.info(`Step 6: Creating deployment directory: ${deploymentPath}`);
        await fs.mkdir(deploymentPath, { recursive: true });
        logger.info('Directory created successfully');

        // Generate PE2 tool HTML
        logger.info('Step 7: Generating HTML...');
        let toolHtml = await generatePE2ToolHTML(pe2Project, fields, subdomain, apiUrl, appUrl);
        logger.info(`HTML generated: ${toolHtml.length} bytes`);

        // Get user ID from deployment config
        const userId = deployment.deployment_config?.user_id || null;

        // Load advertising configuration for this PE2 project from tool_advertising table
        logger.info('Step 7a: Loading advertising configuration...');
        let advertisingConfig = { enabled: false };

        try {
            const adConfigResult = await query(
                `SELECT ta.*, ap.display_name as provider_name
                 FROM tool_advertising ta
                 LEFT JOIN advertising_providers ap ON ta.provider_id = ap.id
                 WHERE ta.tool_id = $1 AND ta.enabled = true`,
                [pe2Project.id]
            );

            if (adConfigResult.rows.length > 0) {
                const adConfig = adConfigResult.rows[0];
                advertisingConfig = {
                    enabled: true,
                    provider: adConfig.provider_slug,
                    provider_config: adConfig.provider_config,
                    placements: adConfig.placements,
                    custom_header_code: adConfig.custom_header_code,
                    custom_body_code: adConfig.custom_body_code,
                    use_custom_code: adConfig.use_custom_code
                };
                logger.info(`Advertising config loaded for PE2 project: provider=${adConfig.provider_slug}, enabled=true`);
            } else {
                logger.info('No advertising configuration found for PE2 project');
            }
        } catch (adError) {
            logger.error('Error loading advertising config for PE2:', adError);
            // Continue with ads disabled if loading fails
        }

        // Apply standardized deployment injection (header, footer, ads, tier info, feature gating)
        logger.info('Step 7b: Applying standardized deployment injection...');
        toolHtml = await DeploymentInjector.injectAll({
            html: toolHtml,
            appName: pe2Project.name,
            moduleName: 'Prompt Engineer',
            moduleSlug: 'pe2',
            subdomain: subdomain,
            userId: userId,
            toolId: pe2Project.id,
            advertisingConfig: advertisingConfig,
            customLinks: [],
            additionalFooterLinks: [],
            analytics: {},
            options: {
                injectHeader: true,
                injectFooter: true,
                injectAds: advertisingConfig.enabled === true,
                injectTierInfo: true,
                injectFeatureGate: true,
                injectCookieConsent: advertisingConfig.enabled === true,
                showBreadcrumbs: true,
                showAnalytics: false // PE2 tools typically show analytics in-app
            }
        });
        logger.info(`Standardized injection complete: ${toolHtml.length} bytes`);

        const htmlPath = path.join(deploymentPath, 'index.html');
        logger.info(`Writing HTML to: ${htmlPath}`);
        await fs.writeFile(htmlPath, toolHtml);
        logger.info('HTML file written successfully');

        // Generate PE2 tool JavaScript
        logger.info('Step 8: Generating JavaScript...');
        const toolJs = generatePE2ToolJS(pe2Project, subdomain, apiUrl);
        logger.info(`JavaScript generated: ${toolJs.length} bytes`);

        const jsPath = path.join(deploymentPath, 'tool.js');
        logger.info(`Writing JavaScript to: ${jsPath}`);
        await fs.writeFile(jsPath, toolJs);
        logger.info('JavaScript file written successfully');

        // Generate tool CSS
        logger.info('Step 9: Generating CSS...');
        const toolCss = generatePE2ToolCSS(pe2Project);
        logger.info(`CSS generated: ${toolCss.length} bytes`);

        const cssPath = path.join(deploymentPath, 'tool.css');
        logger.info(`Writing CSS to: ${cssPath}`);
        await fs.writeFile(cssPath, toolCss);
        logger.info('CSS file written successfully');

        // Update deployment record
        logger.info('Step 10: Updating deployment record...');
        const fullUrl = `${domainConfig.protocol}://${subdomain}.${domainConfig.domain}`;
        logger.info(`Full URL: ${fullUrl}`);

        await query(
            'UPDATE deployments SET status = $1, deployed_at = NOW() WHERE id = $2',
            ['active', deploymentId]
        );
        logger.info('Deployment record updated to active');

        logger.info(`Successfully deployed PE2 project ${pe2Project.id} to ${subdomain}`);
        logger.info('=== DEPLOYMENT COMPLETED SUCCESSFULLY ===');

        return {
            success: true,
            url: fullUrl
        };

    } catch (error) {
        logger.error('=== DEPLOYMENT ERROR ===');
        logger.error('Error details:', error);
        logger.error('Error stack:', error.stack);
        logger.error('PE2 Deployment error:', error);

        // Update deployment record with error
        try {
            await query(
                'UPDATE deployments SET status = $1, error_log = $2 WHERE id = $3',
                ['failed', error.message, deploymentId]
            );
        } catch (updateError) {
            logger.error('Failed to update deployment status:', updateError);
        }

        throw error;
    }
}

/**
 * Generate PE2 Tool HTML
 */
async function generatePE2ToolHTML(project, fields, subdomain, apiUrl, appUrl) {
    const isMultiStep = project.enable_multi_step && fields.some(f => f.step_number > 1);
    const steps = isMultiStep ? groupFieldsByStep(fields) : null;

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${project.name} - Powered by Prompt Machine PE2</title>
    <meta name="description" content="${project.public_description || project.description}">

    <!-- Tailwind CSS -->
    <script src="https://cdn.tailwindcss.com"></script>

    <!-- Font Awesome -->
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">

    <!-- Custom CSS -->
    <link rel="stylesheet" href="tool.css">

    <!-- Tool Configuration -->
    <script>
        window.pe2Config = {
            id: ${project.id},
            name: '${project.name.replace(/'/g, "\\'")}',
            slug: '${project.slug}',
            subdomain: '${subdomain}',
            apiUrl: '${apiUrl}',
            appUrl: '${appUrl}',
            version: ${project.version || 1},
            isMultiStep: ${isMultiStep},
            enableGallery: ${project.enable_public_gallery},
            enablePdfExport: ${project.enable_pdf_export},
            enableImageGeneration: ${project.enable_image_generation},
            outputStyle: '${project.output_style || 'detailed'}'
        };
    </script>
</head>
<body class="bg-gray-50 min-h-screen">
    <!-- PE2 Branded Header -->
    <div class="bg-gradient-to-r from-purple-600 to-indigo-600 text-white py-2 shadow-md">
        <div class="container mx-auto px-4 flex items-center justify-between">
            <div class="flex items-center gap-2 text-sm">
                <i class="fas fa-brain"></i>
                <span class="font-semibold">Powered by</span>
                <a href="${appUrl}" target="_blank" class="hover:underline font-bold">Prompt Machine PE2</a>
            </div>
            <a href="${appUrl}/pe2/builder.html" target="_blank" class="text-xs hover:underline flex items-center gap-1">
                <span>Create Your Own AI Tool</span>
                <i class="fas fa-arrow-right text-xs"></i>
            </a>
        </div>
    </div>

    <div class="container mx-auto px-4 py-8 max-w-4xl">
        <!-- Header -->
        <header class="mb-8 text-center">
            <h1 class="text-4xl font-bold text-gray-800 mb-2">${project.name}</h1>
            <p class="text-lg text-gray-600">${project.public_description || project.description}</p>
            <div class="mt-4 flex justify-center gap-3">
                <span class="inline-block px-3 py-1 bg-purple-100 text-purple-700 rounded-full text-sm">
                    <i class="fas fa-layer-group mr-1"></i>${project.complexity_level || 'moderate'}
                </span>
                <span class="inline-block px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-sm">
                    <i class="fas fa-users mr-1"></i>${project.target_audience || 'general'}
                </span>
            </div>
        </header>

        <!-- Main Form -->
        <div class="bg-white rounded-lg shadow-lg p-8">
            ${isMultiStep ? generateMultiStepHTML(steps) : generateSingleStepHTML(fields)}

            <!-- Loading Indicator -->
            <div id="loading" class="hidden mt-8 text-center">
                <div class="inline-flex items-center">
                    <svg class="animate-spin h-5 w-5 mr-3 text-purple-600" viewBox="0 0 24 24">
                        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
                        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span class="text-gray-600">AI is generating your result...</span>
                </div>
            </div>

            <!-- Result Container -->
            <div id="resultContainer" class="hidden mt-8">
                <h2 class="text-2xl font-semibold text-gray-800 mb-4 flex items-center">
                    <i class="fas fa-sparkles text-yellow-500 mr-2"></i>
                    Result:
                </h2>
                <div id="result" class="bg-gray-50 rounded-lg p-6 prose max-w-none"></div>

                <!-- Generated Image (if enabled and generated) -->
                <div id="generatedImageContainer" class="hidden mt-6">
                    <h3 class="text-lg font-semibold text-gray-800 mb-3 flex items-center">
                        <i class="fas fa-image text-blue-500 mr-2"></i>
                        Generated Image:
                    </h3>
                    <div class="bg-white rounded-lg border-2 border-gray-200 p-4">
                        <img id="generatedImage" src="" alt="Generated Image" class="w-full rounded-lg shadow-md">
                        <div class="mt-3 flex space-x-3">
                            <button onclick="downloadImage()" class="flex-1 bg-blue-600 text-white py-2 px-4 rounded-lg hover:bg-blue-700 transition text-sm">
                                <i class="fas fa-download mr-2"></i>Download Image
                            </button>
                            <button id="saveImageBtn" onclick="saveImageToFiles()" class="hidden flex-1 bg-indigo-600 text-white py-2 px-4 rounded-lg hover:bg-indigo-700 transition text-sm">
                                <i class="fas fa-save mr-2"></i>Save to My Files
                            </button>
                        </div>
                    </div>
                </div>

                <!-- Action Buttons -->
                <div class="mt-6 flex flex-wrap gap-3">
                    ${project.enable_pdf_export ? `
                    <button onclick="exportToPDF()" class="flex-1 bg-green-600 text-white py-2 px-4 rounded-lg hover:bg-green-700 transition min-w-[150px]">
                        <i class="fas fa-file-pdf mr-2"></i>Download PDF
                    </button>
                    <button id="savePdfBtn" onclick="savePDFToFiles()" class="hidden flex-1 bg-emerald-600 text-white py-2 px-4 rounded-lg hover:bg-emerald-700 transition min-w-[150px]">
                        <i class="fas fa-save mr-2"></i>Save PDF to Files
                    </button>` : ''}
                    ${project.enable_image_generation ? `
                    <button id="generateImageBtn" onclick="generateImage()" class="flex-1 bg-blue-600 text-white py-2 px-4 rounded-lg hover:bg-blue-700 transition min-w-[150px]">
                        <i class="fas fa-magic mr-2"></i>Generate Image
                    </button>` : ''}
                    <button onclick="shareResult()" class="flex-1 bg-indigo-600 text-white py-2 px-4 rounded-lg hover:bg-indigo-700 transition min-w-[150px]" id="shareResultBtn">
                        <i class="fas fa-share-alt mr-2"></i>Share Result
                    </button>
                    <button onclick="resetForm()" class="flex-1 bg-purple-600 text-white py-2 px-4 rounded-lg hover:bg-purple-700 transition min-w-[150px]">
                        <i class="fas fa-redo mr-2"></i>Generate Another
                    </button>
                </div>

                <!-- User Authentication Notice (for save features) -->
                <div id="authNotice" class="hidden mt-4 bg-blue-50 border border-blue-200 text-blue-800 px-4 py-3 rounded-lg text-sm">
                    <i class="fas fa-info-circle mr-2"></i>
                    <a href="${appUrl}/login" class="font-semibold underline">Log in</a> to save results to your files and access them anytime!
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

        ${project.enable_public_gallery ? `
        <!-- Gallery Section -->
        <div id="gallerySection" class="mt-8">
            <div class="bg-white rounded-xl shadow-lg p-8">
                <div class="flex justify-between items-center mb-6">
                    <h2 class="text-2xl font-semibold text-gray-800">
                        <i class="fas fa-images text-purple-600 mr-2"></i>
                        Recent Examples
                    </h2>
                    <a href="${appUrl}/gallery/${project.slug}" class="text-purple-600 hover:text-purple-800 text-sm font-medium">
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
    </div>

    <!-- PE2 Footer -->
    <footer class="bg-gradient-to-r from-purple-600 to-indigo-600 text-white py-6 mt-12">
        <div class="container mx-auto px-4">
            <div class="flex flex-col md:flex-row items-center justify-between gap-4">
                <div class="flex items-center gap-3">
                    <i class="fas fa-brain text-2xl"></i>
                    <div>
                        <div class="font-bold text-lg">Powered by Prompt Machine PE2</div>
                        <div class="text-sm text-purple-200">Advanced AI Tool Builder</div>
                    </div>
                </div>
                <div class="flex gap-4">
                    <a href="${appUrl}/pe2/gallery.html" target="_blank" class="hover:text-purple-200 transition text-sm">
                        <i class="fas fa-images mr-1"></i>PE2 Gallery
                    </a>
                    <a href="${appUrl}/pe2/builder.html" target="_blank" class="bg-white text-purple-600 px-4 py-2 rounded-lg font-semibold hover:bg-purple-50 transition text-sm">
                        <i class="fas fa-plus-circle mr-1"></i>Create Your Tool
                    </a>
                </div>
            </div>
            <div class="text-center text-purple-200 text-xs mt-4">
                © ${new Date().getFullYear()} Prompt Machine PE2. All rights reserved.
            </div>
        </div>
    </footer>

    <!-- Tool JavaScript -->
    <script src="tool.js"></script>
</body>
</html>`;

    return html;
}

/**
 * Generate single-step form HTML
 */
function generateSingleStepHTML(fields) {
    return `
        <form id="pe2Form" class="space-y-6">
            ${fields.map(field => generatePE2FieldHTML(field)).join('\n')}

            <!-- Submit Button -->
            <div class="pt-6">
                <button type="submit" id="submitBtn" class="w-full bg-gradient-to-r from-purple-600 to-indigo-600 text-white font-semibold py-3 px-6 rounded-lg hover:from-purple-700 hover:to-indigo-700 transition duration-200 transform hover:scale-105 shadow-lg">
                    <i class="fas fa-magic mr-2"></i>Generate Result
                </button>
            </div>
        </form>
    `;
}

/**
 * Generate multi-step wizard HTML
 */
function generateMultiStepHTML(steps) {
    const stepNumbers = Object.keys(steps).sort((a, b) => parseInt(a) - parseInt(b));

    return `
        <!-- Step Progress -->
        <div class="mb-8">
            <div class="flex justify-between mb-2">
                ${stepNumbers.map((num, index) => `
                    <div class="flex items-center ${index < stepNumbers.length - 1 ? 'flex-1' : ''}">
                        <div id="step-indicator-${num}" class="step-indicator ${num === '1' ? 'active' : ''} w-10 h-10 rounded-full flex items-center justify-center font-bold">
                            ${num}
                        </div>
                        ${index < stepNumbers.length - 1 ? '<div class="flex-1 h-1 bg-gray-200 mx-2"></div>' : ''}
                    </div>
                `).join('')}
            </div>
            <div class="text-center">
                <p id="step-title" class="text-lg font-semibold text-gray-700">${steps['1'].label || 'Step 1'}</p>
            </div>
        </div>

        <form id="pe2Form" class="space-y-6">
            ${stepNumbers.map(num => `
                <div id="step-${num}" class="step-content ${num === '1' ? '' : 'hidden'}">
                    ${steps[num].fields.map(field => generatePE2FieldHTML(field)).join('\n')}
                </div>
            `).join('\n')}

            <!-- Navigation Buttons -->
            <div class="pt-6 flex gap-4">
                <button type="button" id="prevBtn" class="hidden flex-1 bg-gray-500 text-white py-3 px-6 rounded-lg hover:bg-gray-600 transition">
                    <i class="fas fa-arrow-left mr-2"></i>Previous
                </button>
                <button type="button" id="nextBtn" class="flex-1 bg-purple-600 text-white py-3 px-6 rounded-lg hover:bg-purple-700 transition">
                    Next<i class="fas fa-arrow-right ml-2"></i>
                </button>
                <button type="submit" id="submitBtn" class="hidden flex-1 bg-gradient-to-r from-purple-600 to-indigo-600 text-white font-semibold py-3 px-6 rounded-lg hover:from-purple-700 hover:to-indigo-700 transition duration-200 transform hover:scale-105 shadow-lg">
                    <i class="fas fa-magic mr-2"></i>Generate Result
                </button>
            </div>
        </form>
    `;
}

/**
 * Group fields by step
 */
function groupFieldsByStep(fields) {
    const steps = {};

    fields.forEach(field => {
        const stepNum = field.step_number || 1;
        if (!steps[stepNum]) {
            steps[stepNum] = {
                label: field.step_label || `Step ${stepNum}`,
                fields: []
            };
        }
        steps[stepNum].fields.push(field);
    });

    return steps;
}

/**
 * Generate PE2 field HTML
 */
function generatePE2FieldHTML(field) {
    const required = field.required ? 'required' : '';
    const baseClasses = 'w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500';

    let html = `
    <div class="field-group">
        <label for="${field.name}" class="block text-sm font-medium text-gray-700 mb-2">
            ${field.label}
            ${field.required ? '<span class="text-red-500">*</span>' : ''}
        </label>`;

    if (field.help_text) {
        html += `<p class="text-sm text-gray-500 mb-2">${field.help_text}</p>`;
    }

    switch (field.type) {
        case 'textarea':
            html += `<textarea id="${field.name}" name="${field.name}"
                     placeholder="${field.placeholder || ''}"
                     rows="4" ${required}
                     ${field.min_length ? `minlength="${field.min_length}"` : ''}
                     ${field.max_length ? `maxlength="${field.max_length}"` : ''}
                     class="${baseClasses}"></textarea>`;
            break;

        case 'select':
            html += `<select id="${field.name}" name="${field.name}" ${required}
                     class="${baseClasses}">
                     <option value="">Select an option</option>
                     ${field.choices ? field.choices.map(choice =>
                         `<option value="${choice.value}" ${choice.isDefault ? 'selected' : ''}>${choice.label}</option>`
                     ).join('') : ''}
                     </select>`;
            break;

        case 'radio':
            html += `<div class="space-y-2">
                     ${field.choices ? field.choices.map(choice => `
                         <label class="inline-flex items-center">
                             <input type="radio" name="${field.name}"
                                    value="${choice.value}" ${required}
                                    ${choice.isDefault ? 'checked' : ''}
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
                             <input type="checkbox" name="${field.name}"
                                    value="${choice.value}"
                                    ${choice.isDefault ? 'checked' : ''}
                                    class="form-checkbox text-purple-600">
                             <span class="ml-2">${choice.label}</span>
                         </label><br>
                     `).join('') : ''}
                     </div>`;
            break;

        case 'number':
            html += `<input type="number" id="${field.name}" name="${field.name}"
                     placeholder="${field.placeholder || ''}" ${required}
                     ${field.min_value !== null ? `min="${field.min_value}"` : ''}
                     ${field.max_value !== null ? `max="${field.max_value}"` : ''}
                     class="${baseClasses}">`;
            break;

        case 'slider':
            const min = field.min_value || 0;
            const max = field.max_value || 100;
            const defaultValue = (min + max) / 2;
            html += `
                <div class="flex items-center gap-4">
                    <input type="range" id="${field.name}" name="${field.name}"
                           min="${min}" max="${max}" value="${defaultValue}"
                           class="flex-1" oninput="updateSliderValue('${field.name}')">
                    <span id="${field.name}-value" class="text-lg font-semibold text-purple-600 w-12 text-center">${defaultValue}</span>
                </div>`;
            break;

        case 'date':
            html += `<input type="date" id="${field.name}" name="${field.name}"
                     ${required} class="${baseClasses}">`;
            break;

        case 'time':
            html += `<input type="time" id="${field.name}" name="${field.name}"
                     ${required} class="${baseClasses}">`;
            break;

        case 'email':
            html += `<input type="email" id="${field.name}" name="${field.name}"
                     placeholder="${field.placeholder || ''}" ${required}
                     class="${baseClasses}">`;
            break;

        case 'url':
            html += `<input type="url" id="${field.name}" name="${field.name}"
                     placeholder="${field.placeholder || ''}" ${required}
                     class="${baseClasses}">`;
            break;

        case 'tel':
            html += `<input type="tel" id="${field.name}" name="${field.name}"
                     placeholder="${field.placeholder || ''}" ${required}
                     ${field.pattern ? `pattern="${field.pattern}"` : ''}
                     class="${baseClasses}">`;
            break;

        case 'color':
            html += `<input type="color" id="${field.name}" name="${field.name}"
                     ${required} class="w-full h-12 rounded-lg cursor-pointer">`;
            break;

        default: // text
            html += `<input type="text" id="${field.name}" name="${field.name}"
                     placeholder="${field.placeholder || ''}" ${required}
                     ${field.min_length ? `minlength="${field.min_length}"` : ''}
                     ${field.max_length ? `maxlength="${field.max_length}"` : ''}
                     ${field.pattern ? `pattern="${field.pattern}"` : ''}
                     class="${baseClasses}">`;
    }

    if (field.validation_message) {
        html += `<p class="text-xs text-gray-400 mt-1">${field.validation_message}</p>`;
    }

    html += `</div>`;
    return html;
}

/**
 * Generate PE2 tool JavaScript
 */
function generatePE2ToolJS(project, subdomain, apiUrl) {
    return `// PE2 Tool JavaScript
// Handles form submission and AI interaction

let currentResult = null;
let currentInputs = null;
let currentStats = null;
let currentGeneratedImage = null;
let currentStep = 1;
const totalSteps = ${project.enable_multi_step ? 'document.querySelectorAll(".step-content").length' : '1'};
let isAuthenticated = false;

document.addEventListener('DOMContentLoaded', function() {
    const form = document.getElementById('pe2Form');
    const submitBtn = document.getElementById('submitBtn');
    const loading = document.getElementById('loading');
    const resultContainer = document.getElementById('resultContainer');
    const result = document.getElementById('result');
    const errorContainer = document.getElementById('errorContainer');
    const errorMessage = document.getElementById('errorMessage');

    // Check authentication status
    checkAuthentication();

    // Multi-step navigation
    if (window.pe2Config.isMultiStep) {
        const prevBtn = document.getElementById('prevBtn');
        const nextBtn = document.getElementById('nextBtn');

        prevBtn?.addEventListener('click', () => navigateStep(-1));
        nextBtn?.addEventListener('click', () => navigateStep(1));
    }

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
            // Send to PE2 runtime API
            const response = await fetch(\`\${window.pe2Config.apiUrl}/api/pe2-runtime/execute\`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    tool_id: window.pe2Config.id,
                    inputs: inputs,
                    subdomain: window.pe2Config.subdomain
                })
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.message || 'Failed to generate result');
            }

            const data = await response.json();

            if (!data.success) {
                throw new Error(data.message || 'Generation failed');
            }

            // Store result and metadata for export/save
            currentResult = data.result;
            currentInputs = inputs;
            currentStats = {
                execution_time_ms: data.execution_time_ms,
                tokens_used: data.tokens_used,
                cost_incurred: data.cost_incurred
            };

            // Display result
            result.innerHTML = formatResult(data.result);
            resultContainer.classList.remove('hidden');

            // Show auth notice if user is not logged in
            if (!isAuthenticated) {
                document.getElementById('authNotice')?.classList.remove('hidden');
            }

            // Track event
            trackEvent('pe2_tool_execution', 'success');

        } catch (error) {
            console.error('Error:', error);
            errorMessage.textContent = error.message || 'An error occurred. Please try again.';
            errorContainer.classList.remove('hidden');

            // Track error
            trackEvent('pe2_tool_execution', 'error');

        } finally {
            // Hide loading
            loading.classList.add('hidden');
            submitBtn.disabled = false;
            submitBtn.innerHTML = '<i class="fas fa-magic mr-2"></i>Generate Result';
        }
    });

    // Load gallery if enabled
    if (window.pe2Config.enableGallery) {
        loadGallery();
    }
});

function navigateStep(direction) {
    const steps = document.querySelectorAll('.step-content');
    const indicators = document.querySelectorAll('.step-indicator');
    const prevBtn = document.getElementById('prevBtn');
    const nextBtn = document.getElementById('nextBtn');
    const submitBtn = document.getElementById('submitBtn');
    const stepTitle = document.getElementById('step-title');

    // Hide current step
    steps[currentStep - 1].classList.add('hidden');
    indicators[currentStep - 1].classList.remove('active');

    // Update step number
    currentStep += direction;

    // Show new step
    steps[currentStep - 1].classList.remove('hidden');
    indicators[currentStep - 1].classList.add('active');

    // Update step title
    const stepLabel = steps[currentStep - 1].querySelector('[data-step-label]')?.dataset.stepLabel || \`Step \${currentStep}\`;
    stepTitle.textContent = stepLabel;

    // Update buttons
    prevBtn.classList.toggle('hidden', currentStep === 1);
    nextBtn.classList.toggle('hidden', currentStep === totalSteps);
    submitBtn.classList.toggle('hidden', currentStep !== totalSteps);
}

function updateSliderValue(fieldName) {
    const slider = document.getElementById(fieldName);
    const display = document.getElementById(fieldName + '-value');
    if (display) {
        display.textContent = slider.value;
    }
}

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
        // For PE2, we'll use the gallery save endpoint
        const response = await fetch(\`\${window.pe2Config.apiUrl}/api/output-gallery/save\`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                tool_id: window.pe2Config.slug, // Use slug for gallery
                tool_slug: window.pe2Config.slug,
                output: currentResult,
                source: 'pe2'
            })
        });

        if (!response.ok) {
            throw new Error('Failed to save output');
        }

        const data = await response.json();

        if (data.success && data.output) {
            showSharePopup(data.output);
        }

    } catch (error) {
        console.error('Error sharing result:', error);
        alert('Failed to prepare sharing. Please try again.');
    } finally {
        btn.disabled = false;
        btn.innerHTML = originalHTML;
    }
}

// ========================================
// Export and File Management Functions
// ========================================

async function checkAuthentication() {
    try {
        const response = await fetch(\`\${window.pe2Config.apiUrl}/api/auth/check\`, {
            credentials: 'include'
        });
        const data = await response.json();
        isAuthenticated = data.authenticated || false;

        // Show/hide save buttons based on auth status
        if (isAuthenticated) {
            document.getElementById('savePdfBtn')?.classList.remove('hidden');
            document.getElementById('saveImageBtn')?.classList.remove('hidden');
            document.getElementById('authNotice')?.classList.add('hidden');
        }
    } catch (error) {
        console.error('Auth check error:', error);
        isAuthenticated = false;
    }
}

async function exportToPDF() {
    if (!currentResult) {
        alert('No result to export');
        return;
    }

    try {
        const btn = event.target;
        const originalHTML = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Generating PDF...';

        const response = await fetch(\`\${window.pe2Config.apiUrl}/api/pe2-runtime/generate-pdf\`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            credentials: 'include',
            body: JSON.stringify({
                project_id: window.pe2Config.id,
                project_name: window.pe2Config.name,
                inputs: currentInputs || {},
                output: currentResult,
                stats: currentStats || {},
                generated_image_path: currentGeneratedImage,
                save_to_files: false
            })
        });

        if (!response.ok) {
            throw new Error('Failed to generate PDF');
        }

        const data = await response.json();

        // Download the PDF
        const downloadUrl = \`\${window.pe2Config.apiUrl}\${data.pdf.downloadUrl}\`;
        const a = document.createElement('a');
        a.href = downloadUrl;
        a.download = data.pdf.filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);

        // Show success message
        showNotification('PDF downloaded successfully!', 'success');

        btn.disabled = false;
        btn.innerHTML = originalHTML;

    } catch (error) {
        console.error('PDF export error:', error);
        showNotification('Failed to export PDF. Please try again.', 'error');
        event.target.disabled = false;
        event.target.innerHTML = '<i class="fas fa-file-pdf mr-2"></i>Download PDF';
    }
}

async function savePDFToFiles() {
    if (!currentResult) {
        alert('No result to save');
        return;
    }

    if (!isAuthenticated) {
        if (confirm('You must be logged in to save files. Would you like to log in now?')) {
            window.location.href = \`\${window.pe2Config.apiUrl.replace('/api', '')}/login?redirect=\${window.location.href}\`;
        }
        return;
    }

    try {
        const btn = event.target;
        const originalHTML = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Saving...';

        const response = await fetch(\`\${window.pe2Config.apiUrl}/api/pe2-runtime/generate-pdf\`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            credentials: 'include',
            body: JSON.stringify({
                project_id: window.pe2Config.id,
                project_name: window.pe2Config.name,
                inputs: currentInputs || {},
                output: currentResult,
                stats: currentStats || {},
                generated_image_path: currentGeneratedImage,
                save_to_files: true
            })
        });

        if (!response.ok) {
            throw new Error('Failed to save PDF');
        }

        const data = await response.json();

        if (data.pdf.savedToFiles) {
            showNotification('PDF saved to your files successfully!', 'success');
        } else {
            throw new Error('PDF was not saved');
        }

        btn.disabled = false;
        btn.innerHTML = originalHTML;

    } catch (error) {
        console.error('PDF save error:', error);
        showNotification('Failed to save PDF. Please try again.', 'error');
        event.target.disabled = false;
        event.target.innerHTML = '<i class="fas fa-save mr-2"></i>Save PDF to Files';
    }
}

async function generateImage() {
    if (!currentResult) {
        alert('Generate a result first before creating an image');
        return;
    }

    if (!isAuthenticated) {
        if (confirm('You must be logged in to generate images. Would you like to log in now?')) {
            window.location.href = \`\${window.pe2Config.apiUrl.replace('/api', '')}/login?redirect=\${window.location.href}\`;
        }
        return;
    }

    try {
        const btn = document.getElementById('generateImageBtn');
        const originalHTML = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Generating Image...';

        const response = await fetch(\`\${window.pe2Config.apiUrl}/api/pe2-runtime/generate-image\`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            credentials: 'include',
            body: JSON.stringify({
                project_id: window.pe2Config.id,
                project_name: window.pe2Config.name,
                tool_output: currentResult,
                inputs: currentInputs || {},
                save_to_files: false
            })
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.message || 'Failed to generate image');
        }

        const data = await response.json();

        // Store image path for PDF export
        currentGeneratedImage = data.image.filename;

        // Display image
        const imageUrl = \`\${window.pe2Config.apiUrl}\${data.image.imageUrl}\`;
        document.getElementById('generatedImage').src = imageUrl;
        document.getElementById('generatedImageContainer').classList.remove('hidden');

        showNotification('Image generated successfully!', 'success');

        btn.disabled = false;
        btn.innerHTML = originalHTML;

    } catch (error) {
        console.error('Image generation error:', error);
        showNotification(error.message || 'Failed to generate image. Please try again.', 'error');
        const btn = document.getElementById('generateImageBtn');
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-magic mr-2"></i>Generate Image';
        }
    }
}

async function downloadImage() {
    const img = document.getElementById('generatedImage');
    if (!img.src) {
        alert('No image to download');
        return;
    }

    const a = document.createElement('a');
    a.href = img.src;
    a.download = \`\${window.pe2Config.slug}-image-\${Date.now()}.png\`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    showNotification('Image downloaded!', 'success');
}

async function saveImageToFiles() {
    if (!currentGeneratedImage) {
        alert('No image to save');
        return;
    }

    if (!isAuthenticated) {
        if (confirm('You must be logged in to save files. Would you like to log in now?')) {
            window.location.href = \`\${window.pe2Config.apiUrl.replace('/api', '')}/login?redirect=\${window.location.href}\`;
        }
        return;
    }

    try {
        const btn = document.getElementById('saveImageBtn');
        const originalHTML = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Saving...';

        // Re-generate with save_to_files = true
        const response = await fetch(\`\${window.pe2Config.apiUrl}/api/pe2-runtime/generate-image\`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            credentials: 'include',
            body: JSON.stringify({
                project_id: window.pe2Config.id,
                project_name: window.pe2Config.name,
                tool_output: currentResult,
                inputs: currentInputs || {},
                save_to_files: true
            })
        });

        if (!response.ok) {
            throw new Error('Failed to save image');
        }

        const data = await response.json();

        if (data.image.savedToFiles) {
            showNotification('Image saved to your files successfully!', 'success');
        } else {
            throw new Error('Image was not saved');
        }

        btn.disabled = false;
        btn.innerHTML = originalHTML;

    } catch (error) {
        console.error('Image save error:', error);
        showNotification('Failed to save image. Please try again.', 'error');
        const btn = document.getElementById('saveImageBtn');
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-save mr-2"></i>Save to My Files';
        }
    }
}

function showNotification(message, type = 'info') {
    const colors = {
        success: 'bg-green-500',
        error: 'bg-red-500',
        info: 'bg-blue-500'
    };

    const notification = document.createElement('div');
    notification.className = \`fixed top-4 right-4 \${colors[type]} text-white px-6 py-3 rounded-lg shadow-lg z-50 transform transition-all duration-300\`;
    notification.innerHTML = \`
        <div class="flex items-center">
            <i class="fas fa-\${type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : 'info-circle'} mr-2"></i>
            <span>\${message}</span>
        </div>
    \`;

    document.body.appendChild(notification);

    setTimeout(() => {
        notification.style.opacity = '0';
        setTimeout(() => {
            document.body.removeChild(notification);
        }, 300);
    }, 3000);
}

function showSharePopup(output) {
    // Implementation for share popup
    const baseUrl = window.pe2Config?.appUrl || 'https://app.prompt-machine.com';
    const shareUrl = \`\${baseUrl}/o/\${output.share_token}\`;

    // Simple implementation - you can enhance this with a modal
    if (navigator.share) {
        navigator.share({
            title: window.pe2Config.name,
            text: 'Check out this AI-generated content!',
            url: shareUrl
        });
    } else {
        // Copy to clipboard
        navigator.clipboard.writeText(shareUrl).then(() => {
            alert('Share link copied to clipboard!');
        });
    }
}

function resetForm() {
    document.getElementById('pe2Form').reset();
    document.getElementById('resultContainer').classList.add('hidden');
    document.getElementById('errorContainer').classList.add('hidden');

    // Reset to first step if multi-step
    if (window.pe2Config.isMultiStep && currentStep !== 1) {
        navigateStep(1 - currentStep);
    }

    window.scrollTo(0, 0);
}

function trackEvent(action, status) {
    // Send analytics event
    fetch(\`\${window.pe2Config.apiUrl}/api/analytics/track\`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            tool_id: window.pe2Config.id,
            tool_type: 'pe2',
            subdomain: window.pe2Config.subdomain,
            event_type: action,
            event_category: 'pe2_tool',
            event_action: status,
            metadata: {
                timestamp: new Date().toISOString()
            }
        })
    }).catch(err => console.error('Analytics error:', err));
}

async function loadGallery() {
    // Implementation for loading gallery items
    try {
        const response = await fetch(\`\${window.pe2Config.apiUrl}/api/output-gallery/tool/\${window.pe2Config.slug}?limit=6\`);

        if (response.ok) {
            const data = await response.json();
            displayGalleryItems(data.outputs || []);
        }
    } catch (error) {
        console.error('Gallery load error:', error);
    }
}

function displayGalleryItems(outputs) {
    const grid = document.getElementById('galleryGrid');
    const empty = document.getElementById('galleryEmpty');
    const loading = document.getElementById('galleryLoading');

    loading?.classList.add('hidden');

    if (outputs.length === 0) {
        empty?.classList.remove('hidden');
        return;
    }

    grid.innerHTML = outputs.map(output => \`
        <div class="bg-gray-50 border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow cursor-pointer">
            <p class="text-gray-800 text-sm leading-relaxed line-clamp-3">\${escapeHtml(output.output)}</p>
            <div class="flex items-center justify-between text-xs text-gray-500 mt-3 pt-3 border-t">
                <span><i class="fas fa-clock"></i> \${formatDate(output.created_at)}</span>
                <span><i class="fas fa-eye"></i> \${output.view_count || 0}</span>
            </div>
        </div>
    \`).join('');
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function formatDate(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);

    if (diffMins < 60) return \`\${diffMins}m ago\`;
    if (diffMins < 1440) return \`\${Math.floor(diffMins / 60)}h ago\`;
    return date.toLocaleDateString();
}`;
}

/**
 * Generate PE2 tool CSS
 */
function generatePE2ToolCSS(project) {
    return `/* PE2 Tool Styles */
:root {
    --primary-color: #7c3aed;
    --secondary-color: #4f46e5;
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

/* Multi-step wizard styles */
.step-indicator {
    background: #e5e7eb;
    color: #6b7280;
    transition: all 0.3s ease;
}

.step-indicator.active {
    background: linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%);
    color: white;
}

.step-content {
    animation: fadeIn 0.3s ease;
}

@keyframes fadeIn {
    from {
        opacity: 0;
        transform: translateY(10px);
    }
    to {
        opacity: 1;
        transform: translateY(0);
    }
}

/* Slider styles */
input[type="range"] {
    -webkit-appearance: none;
    appearance: none;
    height: 6px;
    background: #e5e7eb;
    border-radius: 5px;
    outline: none;
}

input[type="range"]::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 20px;
    height: 20px;
    background: var(--primary-color);
    border-radius: 50%;
    cursor: pointer;
}

input[type="range"]::-moz-range-thumb {
    width: 20px;
    height: 20px;
    background: var(--primary-color);
    border-radius: 50%;
    cursor: pointer;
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

/* Line clamp utility */
.line-clamp-3 {
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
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

module.exports = {
    deployPE2Tool
};