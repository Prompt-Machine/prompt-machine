// PE2 Builder - AI-Enhanced Tool Creation
// State Management
const state = {
    currentStep: 1,
    projectId: null,
    toolData: {
        name: '',
        description: '',
        targetAudience: 'general'
    },
    analysisData: null,
    fields: [],
    chatHistory: [],
    systemPrompt: '',
    executionTemplate: ''
};

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    // Check for edit mode or marketplace template
    const urlParams = new URLSearchParams(window.location.search);
    const editId = urlParams.get('edit');
    const template = urlParams.get('template');
    const autoCreate = urlParams.get('autoCreate');

    if (editId) {
        loadProjectForEditing(editId);
    } else if (template && autoCreate === 'true') {
        // Marketplace one-click creation
        loadMarketplaceTemplate(urlParams);
    }

    // Load templates
    loadTemplates();
});

// Utility Functions
function showLoading(message) {
    document.getElementById('loadingMessage').textContent = message;
    document.getElementById('loadingOverlay').classList.remove('hidden');
}

function hideLoading() {
    document.getElementById('loadingOverlay').classList.add('hidden');
}

function showToast(message, type = 'info') {
    const toast = document.getElementById('toast');
    const icon = document.getElementById('toastIcon');
    const messageEl = document.getElementById('toastMessage');

    const config = {
        success: { icon: 'fas fa-check-circle', color: 'border-green-500', iconColor: 'text-green-600' },
        error: { icon: 'fas fa-exclamation-circle', color: 'border-red-500', iconColor: 'text-red-600' },
        info: { icon: 'fas fa-info-circle', color: 'border-blue-500', iconColor: 'text-blue-600' }
    };

    const { icon: iconClass, color, iconColor } = config[type] || config.info;

    toast.className = `fixed bottom-4 right-4 bg-white rounded-lg shadow-2xl p-4 min-w-[300px] z-50 border-l-4 ${color}`;
    icon.className = `${iconClass} ${iconColor} text-2xl`;
    messageEl.textContent = message;

    toast.classList.remove('hidden');
    setTimeout(() => closeToast(), 5000);
}

function closeToast() {
    document.getElementById('toast').classList.add('hidden');
}

// PDF Configuration Toggle
function togglePE2PdfConfig() {
    const pdfCheckbox = document.getElementById('generatePdfCheckbox');
    const pdfConfigPanel = document.getElementById('pe2PdfConfigPanel');
    if (pdfConfigPanel) {
        pdfConfigPanel.classList.toggle('hidden', !pdfCheckbox?.checked);
    }
}

// Step Navigation
// Templates Library Functions
function toggleTemplatesView() {
    const container = document.getElementById('templatesContainer');
    const toggle = document.getElementById('templatesToggle');

    if (container.classList.contains('hidden')) {
        container.classList.remove('hidden');
        toggle.innerHTML = '<i class="fas fa-chevron-up mr-1"></i>Hide Templates';
    } else {
        container.classList.add('hidden');
        toggle.innerHTML = '<i class="fas fa-chevron-down mr-1"></i>Show Templates';
    }
}

async function loadTemplates() {
    // Use frontend-defined templates
    // In future, this could be enhanced to fetch user's custom templates from backend
    displayTemplates(getDefaultTemplates());
}

function getDefaultTemplates() {
    return [
        {
            id: 'blog-post',
            name: 'Blog Post Generator',
            description: 'Generate engaging blog posts on any topic',
            icon: 'fa-pen-fancy',
            category: 'content',
            fields: [
                { name: 'topic', label: 'Topic', type: 'text', helpText: 'Main subject of the blog post', required: true },
                { name: 'tone', label: 'Tone', type: 'select', choices: ['Professional', 'Casual', 'Humorous', 'Educational'], required: true },
                { name: 'length', label: 'Length (words)', type: 'number', placeholder: '500', required: false }
            ]
        },
        {
            id: 'email-writer',
            name: 'Professional Email Writer',
            description: 'Craft professional emails for any purpose',
            icon: 'fa-envelope',
            category: 'communication',
            fields: [
                { name: 'recipient', label: 'Recipient', type: 'text', helpText: 'Who is this email for?', required: true },
                { name: 'purpose', label: 'Purpose', type: 'textarea', helpText: 'What do you want to communicate?', required: true },
                { name: 'tone', label: 'Tone', type: 'select', choices: ['Formal', 'Semi-formal', 'Friendly'], required: true }
            ]
        },
        {
            id: 'business-analyzer',
            name: 'Business Idea Analyzer',
            description: 'Evaluate business ideas with AI insights',
            icon: 'fa-lightbulb',
            category: 'business',
            fields: [
                { name: 'idea', label: 'Business Idea', type: 'textarea', helpText: 'Describe your business concept', required: true },
                { name: 'target_market', label: 'Target Market', type: 'text', helpText: 'Who are your customers?', required: true },
                { name: 'budget', label: 'Initial Budget', type: 'number', placeholder: '10000', required: false }
            ]
        },
        {
            id: 'social-media',
            name: 'Social Media Post Creator',
            description: 'Create engaging social media content',
            icon: 'fa-share-nodes',
            category: 'content',
            fields: [
                { name: 'platform', label: 'Platform', type: 'select', choices: ['Twitter/X', 'LinkedIn', 'Instagram', 'Facebook'], required: true },
                { name: 'topic', label: 'Topic/Message', type: 'textarea', helpText: 'What do you want to post about?', required: true },
                { name: 'include_hashtags', label: 'Include Hashtags', type: 'checkbox', required: false }
            ]
        },
        {
            id: 'code-explainer',
            name: 'Code Explainer',
            description: 'Explain code in plain language',
            icon: 'fa-code',
            category: 'technical',
            fields: [
                { name: 'code', label: 'Code Snippet', type: 'textarea', helpText: 'Paste your code here', required: true },
                { name: 'language', label: 'Programming Language', type: 'text', placeholder: 'JavaScript', required: true },
                { name: 'detail_level', label: 'Detail Level', type: 'select', choices: ['Beginner', 'Intermediate', 'Advanced'], required: true }
            ]
        },
        {
            id: 'resume-optimizer',
            name: 'Resume Optimizer',
            description: 'Improve your resume with AI suggestions',
            icon: 'fa-file-alt',
            category: 'career',
            fields: [
                { name: 'current_resume', label: 'Current Resume Content', type: 'textarea', helpText: 'Paste your resume text', required: true },
                { name: 'target_job', label: 'Target Job Title', type: 'text', helpText: 'What position are you applying for?', required: true },
                { name: 'industry', label: 'Industry', type: 'text', required: false }
            ]
        }
    ];
}

function displayTemplates(templates) {
    const container = document.getElementById('templatesList');

    if (!templates || templates.length === 0) {
        container.innerHTML = '<p class="text-gray-500 text-sm col-span-full text-center">No templates available</p>';
        return;
    }

    container.innerHTML = templates.map(template => `
        <div onclick="applyTemplate('${template.id}')"
             class="cursor-pointer bg-white border-2 border-indigo-200 hover:border-indigo-400 rounded-lg p-4 transition group">
            <div class="flex items-start gap-3 mb-3">
                <div class="bg-indigo-100 text-indigo-600 rounded-lg w-12 h-12 flex items-center justify-center flex-shrink-0 group-hover:bg-indigo-600 group-hover:text-white transition">
                    <i class="fas ${template.icon} text-xl"></i>
                </div>
                <div class="flex-1">
                    <h4 class="font-bold text-gray-900 group-hover:text-indigo-600 transition">${template.name}</h4>
                    <p class="text-xs text-gray-600 mt-1">${template.description}</p>
                </div>
            </div>
            <div class="flex items-center justify-between text-xs">
                <span class="text-indigo-600 font-semibold">${template.fields.length} fields</span>
                <span class="text-gray-500 group-hover:text-indigo-600 transition">
                    <i class="fas fa-arrow-right"></i>
                </span>
            </div>
        </div>
    `).join('');
}

function applyTemplate(templateId) {
    const templates = getDefaultTemplates();
    const template = templates.find(t => t.id === templateId);

    if (!template) {
        showToast('Template not found', 'error');
        return;
    }

    // Populate form fields
    document.getElementById('toolName').value = template.name;
    document.getElementById('toolDescription').value = template.description;

    // Pre-populate fields in state
    state.fields = template.fields.map((field, index) => ({
        ...field,
        id: `template_field_${index}`,
        selected: true,
        aiGenerated: false
    }));

    // Collapse templates
    document.getElementById('templatesContainer').classList.add('hidden');
    document.getElementById('templatesToggle').innerHTML = '<i class="fas fa-chevron-down mr-1"></i>Show Templates';

    showToast(`Applied "${template.name}" template! Review and customize the fields.`, 'success');

    // Scroll to form
    document.getElementById('toolName').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// Load marketplace template with one-click creation
async function loadMarketplaceTemplate(urlParams) {
    const templateId = urlParams.get('template');
    const name = urlParams.get('name');
    const description = urlParams.get('description');
    const prompt = urlParams.get('prompt');

    // Display marketplace banner
    showMarketplaceBanner(name);

    // Pre-fill form fields
    if (name) document.getElementById('toolName').value = decodeURIComponent(name);
    if (description) document.getElementById('toolDescription').value = decodeURIComponent(description);

    // Collapse templates section
    const templatesContainer = document.getElementById('templatesContainer');
    if (templatesContainer) {
        templatesContainer.classList.add('hidden');
    }

    // Store marketplace metadata
    state.marketplaceTemplate = {
        id: templateId,
        name: name,
        autoCreated: true
    };

    // Show success message
    showToast(`🔥 Marketplace template loaded: ${decodeURIComponent(name)}`, 'success');

    // Auto-trigger AI analysis after a short delay to let the form populate
    setTimeout(() => {
        const analyzeBtn = document.querySelector('button[onclick*="analyzeWithAI"]');
        if (analyzeBtn && !analyzeBtn.disabled) {
            showToast('Starting AI analysis automatically...', 'info');
            setTimeout(() => analyzeWithAI(), 1000);
        }
    }, 500);

    // Scroll to form
    document.getElementById('toolName').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Show marketplace banner
function showMarketplaceBanner(toolName) {
    const step1Content = document.getElementById('step1Content');
    if (!step1Content) return;

    const banner = document.createElement('div');
    banner.className = 'mb-6 bg-gradient-to-r from-orange-50 to-red-50 border-2 border-orange-300 rounded-xl p-6';
    banner.innerHTML = `
        <div class="flex items-start gap-4">
            <div class="flex-shrink-0">
                <div class="w-12 h-12 bg-gradient-to-br from-orange-500 to-red-500 rounded-full flex items-center justify-center">
                    <i class="fas fa-fire text-white text-2xl"></i>
                </div>
            </div>
            <div class="flex-1">
                <div class="flex items-center gap-2 mb-2">
                    <h3 class="text-lg font-bold text-gray-900">Hot AI Tool - One-Click Creation</h3>
                    <span class="bg-orange-500 text-white px-3 py-1 rounded-full text-xs font-bold">
                        TRENDING
                    </span>
                </div>
                <p class="text-sm text-gray-700 mb-3">
                    You're creating <strong>${decodeURIComponent(toolName)}</strong> from our marketplace of high-demand AI tools.
                    This template has been pre-configured with market-validated prompts and optimal architecture.
                </p>
                <div class="flex gap-4 text-xs text-gray-600">
                    <span><i class="fas fa-check text-green-600 mr-1"></i>Auto-optimized prompts</span>
                    <span><i class="fas fa-check text-green-600 mr-1"></i>Pre-configured fields</span>
                    <span><i class="fas fa-check text-green-600 mr-1"></i>Ready to deploy</span>
                </div>
            </div>
            <button onclick="this.parentElement.parentElement.remove()" class="text-gray-400 hover:text-gray-600">
                <i class="fas fa-times"></i>
            </button>
        </div>
    `;

    step1Content.insertBefore(banner, step1Content.firstChild);
}

/**
 * Navigate to a specific step - called when clicking on step indicators
 * This handles validation and ensures the step can be displayed
 */
function navigateToStep(stepNum) {
    // Step 1 is always accessible
    if (stepNum === 1) {
        goToStep(1);
        return;
    }

    // Step 2 requires either:
    // - analysisData (from AI analysis or loaded project)
    // - fields already defined
    // - tool name and description filled in
    if (stepNum === 2) {
        const name = document.getElementById('toolName').value.trim();
        const description = document.getElementById('toolDescription').value.trim();

        // If we don't have analysisData but have fields or basic info, create mock data
        if (!state.analysisData) {
            if (state.fields && state.fields.length > 0) {
                state.analysisData = {
                    toolType: 'Manual Configuration',
                    complexity: 'moderate',
                    outputStyle: 'detailed',
                    suggestedFields: state.fields
                };
            } else if (name && description) {
                // Allow going to step 2 with just name/description - user can add fields manually
                state.toolData = { name, description, targetAudience: document.getElementById('targetAudience').value };
                state.analysisData = {
                    toolType: 'Manual Configuration',
                    complexity: 'moderate',
                    outputStyle: 'detailed',
                    suggestedFields: []
                };
                showToast('You can add fields manually or use AI to suggest fields', 'info');
            } else {
                showToast('Please fill in the tool name and description first', 'warning');
                return;
            }
        }
        goToStep(2);
        return;
    }

    // Step 3 requires fields to be defined
    if (stepNum === 3) {
        if (!state.fields || state.fields.length === 0) {
            showToast('Please add at least one field before proceeding to Step 3', 'warning');
            return;
        }
        // Ensure analysisData exists for consistency
        if (!state.analysisData) {
            state.analysisData = {
                toolType: 'Manual Configuration',
                complexity: 'moderate',
                outputStyle: 'detailed',
                suggestedFields: state.fields
            };
        }
        goToStep(3);
        return;
    }
}

function goToStep(stepNum) {
    // Hide all steps
    for (let i = 1; i <= 3; i++) {
        const content = document.getElementById(`step${i}Content`);
        if (content) content.classList.add('hidden');

        const indicator = document.getElementById(`step${i}`);
        if (indicator) {
            indicator.classList.remove('step-active', 'step-completed', 'step-pending');

            if (i < stepNum) {
                indicator.classList.add('step-completed');
            } else if (i === stepNum) {
                indicator.classList.add('step-active');
            } else {
                indicator.classList.add('step-pending');
            }
        }
    }

    // Show current step
    const currentContent = document.getElementById(`step${stepNum}Content`);
    if (currentContent) {
        currentContent.classList.remove('hidden');
    }

    // Update label
    document.getElementById('currentStepLabel').textContent = `Step ${stepNum} of 3`;
    state.currentStep = stepNum;

    // Populate step-specific content
    if (stepNum === 2 && state.analysisData) {
        displayFieldDesigner();
    } else if (stepNum === 3) {
        prepareGenerationStep();
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Step 1: AI Analysis
async function analyzeWithAI() {
    const name = document.getElementById('toolName').value.trim();
    const description = document.getElementById('toolDescription').value.trim();
    const targetAudience = document.getElementById('targetAudience').value;

    if (!name || !description) {
        showToast('Please provide tool name and description', 'error');
        return;
    }

    state.toolData = { name, description, targetAudience };

    // If template was applied with fields, skip AI analysis
    if (state.fields && state.fields.length > 0) {
        // Create mock analysis data
        state.analysisData = {
            toolType: 'Template-based',
            complexity: 'moderate',
            outputStyle: 'detailed',
            suggestedFields: state.fields
        };
        showToast('Using template fields! You can modify or add more fields.', 'info');
        goToStep(2);
        return;
    }

    showLoading('AI is analyzing your tool requirements...');

    try {
        const response = await fetch(getApiUrl('/pe2/analyze'), {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({
                description,
                targetAudience
            })
        });

        const data = await response.json();

        if (!data.success) {
            throw new Error(data.message || 'Analysis failed');
        }

        state.analysisData = data.data.analysis;
        state.fields = (state.analysisData.suggestedFields || []).map((field, index) => ({
            ...field,
            id: `field_${index}`,
            selected: field.recommended !== false
        }));

        hideLoading();
        showToast('AI analysis complete!', 'success');
        goToStep(2);

    } catch (error) {
        console.error('Analysis error:', error);
        hideLoading();
        showToast('Analysis failed: ' + error.message, 'error');
    }
}

// AI Chat
async function sendChatMessage() {
    const input = document.getElementById('chatInput');
    const message = input.value.trim();

    if (!message) return;

    // Add user message to chat
    addChatMessage(message, 'user');
    input.value = '';

    showLoading('AI is thinking...');

    try {
        const response = await fetch(getApiUrl('/pe2/chat'), {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({
                projectId: state.projectId,
                toolName: state.toolData.name,
                toolDescription: state.toolData.description,
                currentFields: state.fields.map(f => ({
                    name: f.name,
                    label: f.label,
                    type: f.type,
                    selected: f.selected,
                    helpText: f.helpText
                })),
                message,
                chatHistory: state.chatHistory
            })
        });

        const data = await response.json();

        if (!data.success) {
            throw new Error(data.message || 'Chat failed');
        }

        // Add AI response to chat with suggestions
        addChatMessage(data.data.response, 'assistant', data.data.suggestions);

        // Update chat history
        state.chatHistory.push(
            { role: 'user', content: message },
            { role: 'assistant', content: data.data.response }
        );

        // Apply suggestions if provided
        if (data.data.suggestions) {
            handleChatSuggestions(data.data.suggestions);
        }

        hideLoading();

    } catch (error) {
        console.error('Chat error:', error);
        hideLoading();
        showToast('Chat failed: ' + error.message, 'error');
    }
}

function addChatMessage(content, role, suggestions = null) {
    const container = document.getElementById('chatMessages');
    const div = document.createElement('div');
    div.className = `chat-message ${role === 'assistant' ? 'ai-suggestion' : 'bg-white'} rounded-lg p-4`;

    const isAI = role === 'assistant';

    let suggestionsHtml = '';
    if (suggestions && suggestions.length > 0) {
        suggestionsHtml = `
            <div class="mt-3 pt-3 border-t border-purple-200">
                <div class="text-xs font-semibold text-purple-700 mb-2">
                    <i class="fas fa-magic mr-1"></i>Actionable Suggestions:
                </div>
                <div class="space-y-2">
                    ${suggestions.map((suggestion, idx) => `
                        <button onclick="applyChatSuggestion(${idx})"
                                class="w-full text-left px-3 py-2 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-lg text-xs transition group">
                            <div class="flex items-center justify-between">
                                <span class="text-gray-900">${suggestion.action}</span>
                                <i class="fas fa-arrow-right text-purple-600 group-hover:translate-x-1 transition-transform"></i>
                            </div>
                        </button>
                    `).join('')}
                </div>
            </div>
        `;
    }

    div.innerHTML = `
        <div class="flex items-start gap-3">
            <div class="${isAI ? 'bg-purple-600' : 'bg-blue-600'} text-white rounded-full w-8 h-8 flex items-center justify-center flex-shrink-0">
                <i class="fas ${isAI ? 'fa-robot' : 'fa-user'} text-sm"></i>
            </div>
            <div class="flex-1">
                <p class="text-sm text-gray-700 whitespace-pre-wrap">${escapeHtml(content)}</p>
                ${suggestionsHtml}
            </div>
        </div>
    `;

    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
}

let pendingChatSuggestions = [];

function handleChatSuggestions(suggestions) {
    // Store suggestions globally so buttons can access them
    pendingChatSuggestions = suggestions;
}

function applyChatSuggestion(index) {
    const suggestion = pendingChatSuggestions[index];
    if (!suggestion) return;

    switch (suggestion.type) {
        case 'add_field':
            // Add the suggested field
            state.fields.push({
                ...suggestion.field,
                id: `chat_field_${Date.now()}`,
                aiGenerated: true,
                selected: true
            });
            renderFields();
            showToast(`Added field: ${suggestion.field.label}`, 'success');
            break;

        case 'modify_field':
            // Find and modify the field
            const fieldIndex = state.fields.findIndex(f => f.name === suggestion.fieldName);
            if (fieldIndex !== -1) {
                state.fields[fieldIndex] = {
                    ...state.fields[fieldIndex],
                    ...suggestion.updates
                };
                renderFields();
                showToast(`Updated field: ${state.fields[fieldIndex].label}`, 'success');
            }
            break;

        case 'remove_field':
            // Remove the specified field
            const removeIndex = state.fields.findIndex(f => f.name === suggestion.fieldName);
            if (removeIndex !== -1) {
                state.fields.splice(removeIndex, 1);
                renderFields();
                showToast(`Removed field: ${suggestion.fieldName}`, 'success');
            }
            break;

        default:
            showToast('Suggestion applied', 'info');
    }
}

// Step 2: Field Designer
function displayFieldDesigner() {
    // Show AI analysis summary
    const summary = document.getElementById('aiAnalysisSummary');
    summary.innerHTML = `
        <div class="bg-gradient-to-r from-purple-50 to-indigo-50 border-2 border-purple-200 rounded-xl p-6">
            <h3 class="font-bold text-gray-900 mb-3">
                <i class="fas fa-lightbulb text-purple-600 mr-2"></i>
                AI Analysis Results
            </h3>
            <div class="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                <div>
                    <span class="text-gray-600">Tool Type:</span>
                    <span class="ml-2 font-semibold text-gray-900">${state.analysisData.toolType || 'General'}</span>
                </div>
                <div>
                    <span class="text-gray-600">Complexity:</span>
                    <span class="ml-2 font-semibold text-gray-900">${state.analysisData.complexity || 'Moderate'}</span>
                </div>
                <div>
                    <span class="text-gray-600">Output Style:</span>
                    <span class="ml-2 font-semibold text-gray-900">${state.analysisData.outputStyle || 'Detailed'}</span>
                </div>
            </div>
        </div>
    `;

    // Display fields
    renderFields();
}

function renderFields() {
    const container = document.getElementById('fieldsContainer');
    container.innerHTML = '';

    if (state.fields.length === 0) {
        container.innerHTML = `
            <div class="text-center py-12 text-gray-500">
                <i class="fas fa-inbox text-6xl mb-4"></i>
                <p>No fields yet. Add some fields to get started!</p>
            </div>
        `;
        return;
    }

    // When wizard mode is enabled, only show unassigned fields
    // Fields assigned to wizard steps are managed within the wizard UI
    if (state.multiStepEnabled && state.wizardSteps && state.wizardSteps.length > 0) {
        // Get all field IDs assigned to any wizard step
        const assignedFieldIds = new Set();
        state.wizardSteps.forEach(step => {
            step.fields.forEach(fId => assignedFieldIds.add(fId));
        });

        // Only show unassigned fields
        const unassignedFields = state.fields.filter(f => !assignedFieldIds.has(f.id));

        if (unassignedFields.length === 0) {
            container.innerHTML = `
                <div class="text-center py-8 text-gray-500 bg-gradient-to-r from-green-50 to-emerald-50 rounded-lg border-2 border-green-200">
                    <i class="fas fa-check-circle text-green-500 text-4xl mb-3"></i>
                    <p class="font-semibold text-green-700">All fields are assigned to wizard steps!</p>
                    <p class="text-sm text-gray-600 mt-1">Manage fields in the wizard configuration above.</p>
                </div>
            `;
            return;
        }

        // Show header for unassigned fields
        const headerDiv = document.createElement('div');
        headerDiv.className = 'mb-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg';
        headerDiv.innerHTML = `
            <div class="flex items-center gap-2 text-yellow-800">
                <i class="fas fa-exclamation-triangle"></i>
                <span class="font-semibold">Unassigned Fields (${unassignedFields.length})</span>
            </div>
            <p class="text-sm text-yellow-700 mt-1">These fields are not assigned to any wizard step. Assign them above or they won't appear in the tool.</p>
        `;
        container.appendChild(headerDiv);

        unassignedFields.forEach((field, index) => {
            const actualIndex = state.fields.findIndex(f => f.id === field.id);
            const fieldCard = createFieldCard(field, actualIndex);
            container.appendChild(fieldCard);
        });
    } else {
        // Normal mode - show all fields
        state.fields.forEach((field, index) => {
            const fieldCard = createFieldCard(field, index);
            container.appendChild(fieldCard);
        });
    }
}

function createFieldCard(field, index) {
    const div = document.createElement('div');
    div.className = `border-2 ${field.selected ? 'border-purple-500 bg-purple-50' : 'border-gray-200 bg-white'} rounded-lg p-4 cursor-pointer transition hover:shadow-md`;
    div.onclick = () => toggleFieldSelection(index);

    const choicesHtml = field.choices && field.choices.length > 0
        ? `<div class="text-xs text-gray-600 mt-2">
               <i class="fas fa-list mr-1"></i>
               Options: ${field.choices.slice(0, 3).map(c => escapeHtml(typeof c === 'string' ? c : c.label || c.value)).join(', ')}${field.choices.length > 3 ? '...' : ''}
           </div>`
        : '';

    const examplesHtml = field.examples && field.examples.length > 0
        ? `<div class="mt-3 p-3 bg-gradient-to-r from-blue-50 to-cyan-50 border border-blue-200 rounded-lg">
               <div class="flex items-center justify-between mb-2">
                   <span class="text-xs font-semibold text-gray-700">
                       <i class="fas fa-lightbulb text-yellow-500 mr-1"></i>
                       Example Values:
                   </span>
                   <button onclick="event.stopPropagation(); generateFieldExamples(${index})"
                           class="text-xs text-blue-600 hover:text-blue-800">
                       <i class="fas fa-sync-alt mr-1"></i>Refresh
                   </button>
               </div>
               <div class="flex flex-wrap gap-2">
                   ${field.examples.map(ex => `
                       <span class="inline-block px-3 py-1 bg-white border border-blue-200 rounded-full text-xs text-gray-700 font-mono">
                           ${escapeHtml(ex.length > 30 ? ex.substring(0, 30) + '...' : ex)}
                       </span>
                   `).join('')}
               </div>
           </div>`
        : `<div class="mt-3">
               <button onclick="event.stopPropagation(); generateFieldExamples(${index})"
                       class="text-xs bg-gradient-to-r from-blue-100 to-cyan-100 text-blue-700 px-3 py-2 rounded-lg hover:from-blue-200 hover:to-cyan-200 transition font-semibold">
                   <i class="fas fa-robot mr-1"></i>Generate Example Values
               </button>
           </div>`;

    div.innerHTML = `
        <div class="flex items-start justify-between">
            <div class="flex-1">
                <div class="flex items-center gap-2 mb-2">
                    <input type="checkbox" ${field.selected ? 'checked' : ''}
                           onclick="event.stopPropagation(); toggleFieldSelection(${index})"
                           class="w-4 h-4 text-purple-600 rounded">
                    <h4 class="font-semibold text-gray-900">${escapeHtml(field.label || field.name)}</h4>
                    ${field.aiGenerated ? '<span class="text-xs bg-purple-100 text-purple-800 px-2 py-1 rounded">AI</span>' : ''}
                </div>
                <p class="text-sm text-gray-600">${escapeHtml(field.helpText || 'No description')}</p>
                <div class="flex gap-2 mt-2">
                    <span class="text-xs px-2 py-1 bg-gray-100 rounded">${field.type}</span>
                    ${field.required ? '<span class="text-xs px-2 py-1 bg-red-100 text-red-800 rounded">Required</span>' : ''}
                    ${field.conditionalLogic ? '<span class="text-xs px-2 py-1 bg-orange-100 text-orange-800 rounded"><i class="fas fa-code-branch mr-1"></i>Conditional</span>' : ''}
                </div>
                ${choicesHtml}
                ${field.conditionalLogic ? createConditionalLogicDisplay(field.conditionalLogic) : ''}
                ${examplesHtml}
            </div>
            <div class="flex gap-2 ml-4">
                <button onclick="event.stopPropagation(); editField(${index})"
                        class="text-blue-600 hover:text-blue-800 p-2">
                    <i class="fas fa-edit"></i>
                </button>
                <button onclick="event.stopPropagation(); deleteField(${index})"
                        class="text-red-600 hover:text-red-800 p-2">
                    <i class="fas fa-trash"></i>
                </button>
            </div>
        </div>
    `;

    return div;
}

function createConditionalLogicDisplay(logic) {
    const triggerField = state.fields.find(f => f.id === logic.field);
    const fieldLabel = triggerField ? triggerField.label : 'Unknown Field';

    const operatorLabels = {
        'equals': '=',
        'not_equals': '≠',
        'contains': '⊃',
        'greater_than': '>',
        'less_than': '<',
        'is_empty': 'is empty',
        'is_not_empty': 'is not empty'
    };

    return `
        <div class="mt-2 p-2 bg-orange-50 border border-orange-200 rounded text-xs">
            <i class="fas fa-code-branch text-orange-600 mr-1"></i>
            <span class="text-gray-700">Show when <strong>${escapeHtml(fieldLabel)}</strong> ${operatorLabels[logic.operator] || logic.operator} ${logic.value ? `"${escapeHtml(logic.value)}"` : ''}</span>
        </div>
    `;
}

function toggleFieldSelection(index) {
    state.fields[index].selected = !state.fields[index].selected;
    renderFields();
}

function deleteField(index) {
    if (confirm('Delete this field?')) {
        state.fields.splice(index, 1);
        renderFields();
    }
}

function editField(index) {
    const field = state.fields[index];
    currentEditingFieldIndex = index;

    // Create edit modal
    const modal = document.createElement('div');
    modal.id = 'editFieldModal';
    modal.className = 'fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4 overflow-y-auto';

    // Determine if field type supports choices
    const supportsChoices = ['select', 'radio', 'checkbox'].includes(field.type);

    // Build choices HTML
    let choicesHtml = '';
    if (supportsChoices && field.choices && field.choices.length > 0) {
        choicesHtml = field.choices.map((choice, i) => `
            <div class="flex gap-2 items-center mb-2">
                <input type="text"
                       value="${escapeHtml(typeof choice === 'string' ? choice : choice.label || choice.value)}"
                       class="edit-choice-input flex-1 px-3 py-2 border rounded-lg"
                       placeholder="Choice ${i + 1}"
                       data-choice-index="${i}">
                <button type="button" onclick="removeEditChoice(${i})"
                        class="px-3 py-2 bg-red-100 text-red-700 rounded-lg hover:bg-red-200">
                    <i class="fas fa-trash"></i>
                </button>
            </div>
        `).join('');
    }

    modal.innerHTML = `
        <div class="bg-white rounded-2xl p-8 max-w-2xl w-full shadow-2xl max-h-[90vh] overflow-y-auto">
            <div class="flex items-center justify-between mb-6">
                <h3 class="text-2xl font-bold text-gray-900">
                    <i class="fas fa-edit text-blue-600 mr-2"></i>Edit Field
                </h3>
                <button onclick="closeEditFieldModal()" class="text-gray-400 hover:text-gray-600">
                    <i class="fas fa-times text-2xl"></i>
                </button>
            </div>

            <form id="editFieldForm" class="space-y-6">
                <!-- Field Name -->
                <div>
                    <label class="block text-sm font-semibold text-gray-700 mb-2">
                        Field Name (Internal ID)
                    </label>
                    <input type="text" id="editFieldName" value="${escapeHtml(field.name)}"
                           class="w-full px-4 py-2 border-2 border-gray-300 rounded-lg focus:border-purple-500 focus:outline-none"
                           pattern="[a-z0-9_]+" placeholder="field_name" required>
                    <p class="text-xs text-gray-500 mt-1">Lowercase, numbers, and underscores only</p>
                </div>

                <!-- Field Label -->
                <div>
                    <label class="block text-sm font-semibold text-gray-700 mb-2">
                        Field Label (Displayed to users)
                    </label>
                    <input type="text" id="editFieldLabel" value="${escapeHtml(field.label || '')}"
                           class="w-full px-4 py-2 border-2 border-gray-300 rounded-lg focus:border-purple-500 focus:outline-none"
                           placeholder="User-friendly label" required>
                </div>

                <!-- Field Type -->
                <div>
                    <label class="block text-sm font-semibold text-gray-700 mb-2">
                        Field Type
                    </label>
                    <select id="editFieldType" onchange="handleEditFieldTypeChange()"
                            class="w-full px-4 py-2 border-2 border-gray-300 rounded-lg focus:border-purple-500 focus:outline-none">
                        <option value="text" ${field.type === 'text' ? 'selected' : ''}>Text</option>
                        <option value="textarea" ${field.type === 'textarea' ? 'selected' : ''}>Text Area</option>
                        <option value="number" ${field.type === 'number' ? 'selected' : ''}>Number</option>
                        <option value="email" ${field.type === 'email' ? 'selected' : ''}>Email</option>
                        <option value="url" ${field.type === 'url' ? 'selected' : ''}>URL</option>
                        <option value="tel" ${field.type === 'tel' ? 'selected' : ''}>Phone</option>
                        <option value="date" ${field.type === 'date' ? 'selected' : ''}>Date</option>
                        <option value="time" ${field.type === 'time' ? 'selected' : ''}>Time</option>
                        <option value="select" ${field.type === 'select' ? 'selected' : ''}>Dropdown</option>
                        <option value="radio" ${field.type === 'radio' ? 'selected' : ''}>Radio Buttons</option>
                        <option value="checkbox" ${field.type === 'checkbox' ? 'selected' : ''}>Checkboxes</option>
                        <option value="slider" ${field.type === 'slider' ? 'selected' : ''}>Slider</option>
                        <option value="color" ${field.type === 'color' ? 'selected' : ''}>Color Picker</option>
                    </select>
                </div>

                <!-- Help Text -->
                <div>
                    <label class="block text-sm font-semibold text-gray-700 mb-2">
                        Help Text
                    </label>
                    <textarea id="editFieldHelpText"
                              class="w-full px-4 py-2 border-2 border-gray-300 rounded-lg focus:border-purple-500 focus:outline-none"
                              rows="2" placeholder="Brief description or instructions">${escapeHtml(field.helpText || '')}</textarea>
                </div>

                <!-- Placeholder -->
                <div>
                    <label class="block text-sm font-semibold text-gray-700 mb-2">
                        Placeholder Text
                    </label>
                    <input type="text" id="editFieldPlaceholder" value="${escapeHtml(field.placeholder || '')}"
                           class="w-full px-4 py-2 border-2 border-gray-300 rounded-lg focus:border-purple-500 focus:outline-none"
                           placeholder="Example: Enter your name...">
                </div>

                <!-- Required Toggle -->
                <div class="flex items-center">
                    <input type="checkbox" id="editFieldRequired" ${field.required ? 'checked' : ''}
                           class="w-5 h-5 text-purple-600 rounded">
                    <label for="editFieldRequired" class="ml-2 text-sm font-semibold text-gray-700">
                        Required Field
                    </label>
                </div>

                <!-- Choices Section (for select/radio/checkbox) -->
                <div id="editChoicesSection" class="${supportsChoices ? '' : 'hidden'}">
                    <label class="block text-sm font-semibold text-gray-700 mb-2">
                        Choices
                    </label>
                    <div id="editChoicesList" class="space-y-2 mb-3">
                        ${choicesHtml}
                    </div>
                    <button type="button" onclick="addEditChoice()"
                            class="px-4 py-2 bg-purple-100 text-purple-700 rounded-lg hover:bg-purple-200 text-sm font-semibold">
                        <i class="fas fa-plus mr-2"></i>Add Choice
                    </button>
                </div>

                <!-- Validation Section (for text/number fields) -->
                <div id="editValidationSection" class="${['text', 'textarea', 'number'].includes(field.type) ? '' : 'hidden'}">
                    <label class="block text-sm font-semibold text-gray-700 mb-2">
                        Validation Rules
                    </label>
                    <div class="grid grid-cols-2 gap-4">
                        ${field.type === 'number' ? `
                            <div>
                                <label class="block text-xs text-gray-600 mb-1">Min Value</label>
                                <input type="number" id="editMinValue" value="${field.min_value || ''}"
                                       class="w-full px-3 py-2 border rounded-lg text-sm">
                            </div>
                            <div>
                                <label class="block text-xs text-gray-600 mb-1">Max Value</label>
                                <input type="number" id="editMaxValue" value="${field.max_value || ''}"
                                       class="w-full px-3 py-2 border rounded-lg text-sm">
                            </div>
                        ` : `
                            <div>
                                <label class="block text-xs text-gray-600 mb-1">Min Length</label>
                                <input type="number" id="editMinLength" value="${field.min_length || ''}"
                                       class="w-full px-3 py-2 border rounded-lg text-sm">
                            </div>
                            <div>
                                <label class="block text-xs text-gray-600 mb-1">Max Length</label>
                                <input type="number" id="editMaxLength" value="${field.max_length || ''}"
                                       class="w-full px-3 py-2 border rounded-lg text-sm">
                            </div>
                        `}
                    </div>
                </div>

                <!-- Action Buttons -->
                <div class="flex gap-3 pt-6">
                    <button type="button" onclick="closeEditFieldModal()"
                            class="flex-1 px-6 py-3 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 font-semibold">
                        Cancel
                    </button>
                    <button type="submit"
                            class="flex-1 px-6 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-lg hover:from-blue-700 hover:to-indigo-700 font-semibold shadow-lg">
                        <i class="fas fa-save mr-2"></i>Save Changes
                    </button>
                </div>
            </form>
        </div>
    `;

    document.body.appendChild(modal);

    // Handle form submission
    document.getElementById('editFieldForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        await saveFieldEdits();
    });
}

let currentEditingFieldIndex = null;

function handleEditFieldTypeChange() {
    const type = document.getElementById('editFieldType').value;
    const choicesSection = document.getElementById('editChoicesSection');
    const validationSection = document.getElementById('editValidationSection');

    // Show/hide choices section
    const supportsChoices = ['select', 'radio', 'checkbox'].includes(type);
    choicesSection.classList.toggle('hidden', !supportsChoices);

    // Show/hide validation section
    const supportsValidation = ['text', 'textarea', 'number'].includes(type);
    validationSection.classList.toggle('hidden', !supportsValidation);

    // If switching to a choice-based field and no choices exist, add first input
    if (supportsChoices && document.querySelectorAll('.edit-choice-input').length === 0) {
        addEditChoice();
    }
}

function addEditChoice() {
    const choicesList = document.getElementById('editChoicesList');
    const index = document.querySelectorAll('.edit-choice-input').length;

    const choiceDiv = document.createElement('div');
    choiceDiv.className = 'flex gap-2 items-center mb-2';
    choiceDiv.innerHTML = `
        <input type="text"
               class="edit-choice-input flex-1 px-3 py-2 border rounded-lg"
               placeholder="Choice ${index + 1}"
               data-choice-index="${index}">
        <button type="button" onclick="removeEditChoice(${index})"
                class="px-3 py-2 bg-red-100 text-red-700 rounded-lg hover:bg-red-200">
            <i class="fas fa-trash"></i>
        </button>
    `;

    choicesList.appendChild(choiceDiv);
}

function removeEditChoice(index) {
    const inputs = document.querySelectorAll('.edit-choice-input');
    if (inputs.length > 1) {
        inputs[index].parentElement.remove();
    } else {
        showToast('At least one choice is required', 'error');
    }
}

async function saveFieldEdits() {
    if (currentEditingFieldIndex === null) return;

    const field = state.fields[currentEditingFieldIndex];

    try {
        // Collect form data
        const updates = {
            name: document.getElementById('editFieldName').value.trim(),
            label: document.getElementById('editFieldLabel').value.trim(),
            type: document.getElementById('editFieldType').value,
            help_text: document.getElementById('editFieldHelpText').value.trim(),
            placeholder: document.getElementById('editFieldPlaceholder').value.trim(),
            required: document.getElementById('editFieldRequired').checked
        };

        // Add validation rules based on type
        if (updates.type === 'number') {
            const minValue = document.getElementById('editMinValue')?.value;
            const maxValue = document.getElementById('editMaxValue')?.value;
            if (minValue) updates.min_value = parseFloat(minValue);
            if (maxValue) updates.max_value = parseFloat(maxValue);
        } else if (updates.type === 'text' || updates.type === 'textarea') {
            const minLength = document.getElementById('editMinLength')?.value;
            const maxLength = document.getElementById('editMaxLength')?.value;
            if (minLength) updates.min_length = parseInt(minLength);
            if (maxLength) updates.max_length = parseInt(maxLength);
        }

        // Collect choices if applicable
        if (['select', 'radio', 'checkbox'].includes(updates.type)) {
            const choiceInputs = document.querySelectorAll('.edit-choice-input');
            updates.choices = Array.from(choiceInputs)
                .map(input => input.value.trim())
                .filter(v => v.length > 0);

            if (updates.choices.length === 0) {
                showToast('Please add at least one choice', 'error');
                return;
            }
        }

        // If field exists in database (has ID), update via API
        if (field.id) {
            showLoading('Saving field changes...');

            const response = await fetch(getApiUrl(`/pe2/fields/${field.id}`), {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                },
                body: JSON.stringify(updates)
            });

            hideLoading();

            const data = await response.json();

            if (!data.success) {
                throw new Error(data.message || 'Failed to update field');
            }

            // Update field in state with returned data
            const updatedField = data.data.field;
            state.fields[currentEditingFieldIndex] = {
                ...field,
                id: updatedField.id,
                name: updatedField.name,
                label: updatedField.label,
                type: updatedField.type,
                helpText: updatedField.help_text,
                placeholder: updatedField.placeholder,
                required: updatedField.required,
                min_length: updatedField.min_length,
                max_length: updatedField.max_length,
                min_value: updatedField.min_value,
                max_value: updatedField.max_value,
                choices: updatedField.choices ? updatedField.choices.map(c => c.value) : []
            };

            showToast('Field updated successfully!', 'success');
        } else {
            // Field not yet saved to database, just update in state
            state.fields[currentEditingFieldIndex] = {
                ...field,
                ...updates,
                helpText: updates.help_text
            };
            showToast('Field updated!', 'success');
        }

        // Close modal and refresh display
        closeEditFieldModal();
        renderFieldsList();

    } catch (error) {
        console.error('Error saving field edits:', error);
        showToast('Failed to save changes: ' + error.message, 'error');
        hideLoading();
    }
}

function closeEditFieldModal() {
    const modal = document.getElementById('editFieldModal');
    if (modal) {
        modal.remove();
    }
    currentEditingFieldIndex = null;
}

async function generateFieldExamples(fieldIndex) {
    const field = state.fields[fieldIndex];
    showLoading(`Generating example values for "${field.label}"...`);

    try {
        const response = await fetch(getApiUrl('/pe2/generate-field-examples'), {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({
                field: {
                    name: field.name,
                    label: field.label,
                    type: field.type,
                    helpText: field.helpText,
                    placeholder: field.placeholder
                },
                toolContext: state.toolData.description,
                count: 5
            })
        });

        const data = await response.json();

        if (!data.success) {
            throw new Error(data.message || 'Failed to generate examples');
        }

        // Update field with examples
        state.fields[fieldIndex].examples = data.data.examples;
        renderFields();

        hideLoading();
        showToast(`Generated ${data.data.examples.length} example values!`, 'success');

    } catch (error) {
        console.error('Example generation error:', error);
        hideLoading();
        showToast('Failed to generate examples: ' + error.message, 'error');
    }
}

// AI Suggest More Fields
async function aiSuggestMoreFields() {
    showLoading('AI is suggesting additional fields...');

    try {
        const response = await fetch(getApiUrl('/pe2/suggest-more-fields'), {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({
                toolName: state.toolData.name,
                toolDescription: state.toolData.description,
                existingFields: state.fields.map(f => ({
                    name: f.name,
                    label: f.label,
                    type: f.type
                })),
                complexity: state.analysisData?.complexity || 'moderate'
            })
        });

        const data = await response.json();

        if (!data.success) {
            throw new Error(data.message || 'Suggestion failed');
        }

        // Add suggested fields
        const newFields = data.data.suggestions.map((field, i) => ({
            ...field,
            id: `ai_field_${Date.now()}_${i}`,
            aiGenerated: true,
            selected: true
        }));

        state.fields.push(...newFields);
        renderFields();

        hideLoading();
        showToast(`AI suggested ${newFields.length} new field(s)!`, 'success');

    } catch (error) {
        console.error('Suggestion error:', error);
        hideLoading();
        showToast('Failed to get AI suggestions: ' + error.message, 'error');
    }
}

// Multi-Step Wizard Functions
function toggleMultiStepMode() {
    const isEnabled = document.getElementById('multiStepToggle').checked;
    const configSection = document.getElementById('multiStepConfig');

    if (isEnabled) {
        configSection.classList.remove('hidden');
        state.multiStepEnabled = true;

        // Initialize with one step if none exist
        if (!state.wizardSteps || state.wizardSteps.length === 0) {
            state.wizardSteps = [{
                id: 'step_1',
                name: 'Step 1',
                description: 'Basic Information',
                fields: []
            }];
            renderWizardSteps();
        }
    } else {
        configSection.classList.add('hidden');
        state.multiStepEnabled = false;
    }

    // Refresh field list to show/hide based on wizard mode
    renderFields();
}

function addWizardStep() {
    if (!state.wizardSteps) state.wizardSteps = [];

    const stepNumber = state.wizardSteps.length + 1;
    const newStep = {
        id: `step_${stepNumber}`,
        name: `Step ${stepNumber}`,
        description: '',
        fields: []
    };

    state.wizardSteps.push(newStep);
    renderWizardSteps();
    showToast(`Step ${stepNumber} added!`, 'success');
}

function removeWizardStep(stepId) {
    state.wizardSteps = state.wizardSteps.filter(s => s.id !== stepId);

    // Renumber remaining steps
    state.wizardSteps.forEach((step, index) => {
        step.id = `step_${index + 1}`;
        step.name = `Step ${index + 1}`;
    });

    renderWizardSteps();
    showToast('Step removed', 'success');
}

function updateStepName(stepId, newName) {
    const step = state.wizardSteps.find(s => s.id === stepId);
    if (step) {
        step.name = newName;
    }
}

function updateStepDescription(stepId, newDescription) {
    const step = state.wizardSteps.find(s => s.id === stepId);
    if (step) {
        step.description = newDescription;
    }
}

function assignFieldToStep(fieldId, stepId) {
    // Remove field from all steps first
    state.wizardSteps.forEach(step => {
        step.fields = step.fields.filter(fId => fId !== fieldId);
    });

    // Add to target step (if stepId is provided)
    if (stepId) {
        const step = state.wizardSteps.find(s => s.id === stepId);
        if (step && !step.fields.includes(fieldId)) {
            step.fields.push(fieldId);
        }
    }

    renderWizardSteps();
    renderFields(); // Update field list to show/hide assigned fields
}

function renderWizardSteps() {
    const container = document.getElementById('wizardStepsContainer');
    if (!state.wizardSteps || state.wizardSteps.length === 0) {
        container.innerHTML = '<p class="text-gray-500 text-sm italic">No steps configured yet. Click "Add Step" to get started.</p>';
        return;
    }

    container.innerHTML = state.wizardSteps.map((step, index) => {
        const stepFields = step.fields
            .map(fId => state.fields.find(f => f.id === fId))
            .filter(Boolean);

        return `
            <div class="border-2 border-indigo-200 rounded-lg p-4 bg-white">
                <div class="flex items-center justify-between mb-3">
                    <div class="flex items-center gap-3 flex-1">
                        <div class="bg-indigo-600 text-white rounded-full w-8 h-8 flex items-center justify-center font-bold text-sm">
                            ${index + 1}
                        </div>
                        <input type="text" value="${step.name}"
                               onchange="updateStepName('${step.id}', this.value)"
                               class="font-bold text-gray-900 bg-transparent border-b-2 border-transparent hover:border-indigo-300 focus:border-indigo-500 focus:outline-none px-2 py-1">
                    </div>
                    ${state.wizardSteps.length > 1 ? `
                        <button onclick="removeWizardStep('${step.id}')"
                                class="text-red-600 hover:text-red-700 ml-2">
                            <i class="fas fa-trash"></i>
                        </button>
                    ` : ''}
                </div>

                <input type="text" value="${step.description}"
                       placeholder="Step description (optional)"
                       onchange="updateStepDescription('${step.id}', this.value)"
                       class="w-full text-sm text-gray-600 bg-transparent border-b border-gray-300 hover:border-indigo-300 focus:border-indigo-500 focus:outline-none px-2 py-1 mb-3">

                <!-- Assigned Fields -->
                <div class="mb-3">
                    <label class="text-xs font-semibold text-gray-700 mb-2 block">Assigned Fields:</label>
                    <div class="flex flex-wrap gap-2">
                        ${stepFields.length > 0 ? stepFields.map(field => `
                            <span class="inline-flex items-center gap-1 bg-purple-100 text-purple-700 px-3 py-1 rounded-full text-xs">
                                <i class="fas fa-grip-vertical"></i>
                                ${field.label}
                                <button onclick="assignFieldToStep('${field.id}', null)"
                                        class="ml-1 text-purple-500 hover:text-purple-700">
                                    <i class="fas fa-times text-xs"></i>
                                </button>
                            </span>
                        `).join('') : '<span class="text-xs text-gray-400 italic">No fields assigned</span>'}
                    </div>
                </div>

                <!-- Field Assignment Dropdown -->
                <div class="flex items-center gap-2">
                    <select onchange="if(this.value) { assignFieldToStep(this.value, '${step.id}'); this.value = ''; }"
                            class="flex-1 text-sm px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500">
                        <option value="">+ Add field to this step...</option>
                        ${state.fields.filter(f => f.selected).map(field => `
                            <option value="${field.id}">${field.label}</option>
                        `).join('')}
                    </select>
                </div>
            </div>
        `;
    }).join('');
}

async function aiSuggestWizardSteps() {
    showLoading('AI is organizing your fields into logical steps...');

    try {
        const selectedFields = state.fields.filter(f => f.selected);

        const response = await fetch(getApiUrl('/pe2/suggest-wizard-steps'), {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({
                toolDescription: state.toolData.description,
                fields: selectedFields.map(f => ({
                    id: f.id,
                    name: f.name,
                    label: f.label,
                    type: f.type,
                    helpText: f.helpText
                }))
            })
        });

        const data = await response.json();

        if (!data.success) {
            throw new Error(data.message || 'AI suggestion failed');
        }

        // Map AI suggestions to wizard steps
        state.wizardSteps = data.data.steps.map((step, index) => ({
            id: `step_${index + 1}`,
            name: step.name,
            description: step.description,
            fields: step.fieldIds
        }));

        renderWizardSteps();
        renderFields(); // Update field list to hide assigned fields
        hideLoading();
        showToast(`AI organized ${selectedFields.length} fields into ${state.wizardSteps.length} logical steps!`, 'success');

    } catch (error) {
        console.error('AI wizard suggestion error:', error);
        hideLoading();
        showToast('Failed to get AI suggestions: ' + error.message, 'error');
    }
}

// Global state for AI suggestion
let aiSuggestionDebounce = null;
let currentAISuggestion = null;

function showAddFieldDialog() {
    document.getElementById('addFieldModal').classList.remove('hidden');
    // Reset form
    document.getElementById('newFieldName').value = '';
    document.getElementById('newFieldLabel').value = '';
    document.getElementById('newFieldType').value = 'text';
    document.getElementById('newFieldHelpText').value = '';
    document.getElementById('newFieldPlaceholder').value = '';
    document.getElementById('newFieldChoices').value = '';
    document.getElementById('newFieldRequired').checked = false;
    document.getElementById('aiSuggestionBox').classList.add('hidden');
    document.getElementById('choicesContainer').classList.add('hidden');
    document.getElementById('enableConditional').checked = false;
    document.getElementById('conditionalConfig').classList.add('hidden');
    currentAISuggestion = null;

    // Populate conditional field dropdown with existing fields
    populateConditionalFields();
}

function toggleConditionalLogic() {
    const isEnabled = document.getElementById('enableConditional').checked;
    const configSection = document.getElementById('conditionalConfig');

    if (isEnabled) {
        configSection.classList.remove('hidden');
        populateConditionalFields();
    } else {
        configSection.classList.add('hidden');
    }
}

function populateConditionalFields() {
    const select = document.getElementById('conditionalField');
    const currentFields = state.fields.filter(f => f.selected);

    select.innerHTML = '<option value="">Select a field...</option>';

    currentFields.forEach(field => {
        const option = document.createElement('option');
        option.value = field.id;
        option.textContent = `${field.label} (${field.type})`;
        select.appendChild(option);
    });
}

function closeAddFieldModal() {
    document.getElementById('addFieldModal').classList.add('hidden');
}

function handleFieldTypeChange() {
    const type = document.getElementById('newFieldType').value;
    const choicesContainer = document.getElementById('choicesContainer');

    if (type === 'select' || type === 'radio' || type === 'checkbox') {
        choicesContainer.classList.remove('hidden');
    } else {
        choicesContainer.classList.add('hidden');
    }
}

// Debounced AI suggestion when user types field name
function debounceAISuggestion() {
    const fieldName = document.getElementById('newFieldName').value.trim();

    // Clear existing timeout
    if (aiSuggestionDebounce) {
        clearTimeout(aiSuggestionDebounce);
    }

    // Hide suggestion if field is empty
    if (fieldName.length < 3) {
        document.getElementById('aiSuggestionBox').classList.add('hidden');
        return;
    }

    // Wait 800ms after user stops typing
    aiSuggestionDebounce = setTimeout(() => {
        getAIFieldSuggestion(fieldName);
    }, 800);
}

async function getAIFieldSuggestion(fieldName) {
    try {
        const response = await fetch(getApiUrl('/pe2/suggest-field-type'), {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({
                fieldName,
                fieldDescription: '',
                toolContext: state.toolData.description
            })
        });

        const data = await response.json();

        if (!data.success) {
            throw new Error(data.message || 'Suggestion failed');
        }

        currentAISuggestion = data.data.suggestion;
        displayAISuggestion(currentAISuggestion);

    } catch (error) {
        console.error('AI suggestion error:', error);
        // Silently fail - don't interrupt user
    }
}

function displayAISuggestion(suggestion) {
    const box = document.getElementById('aiSuggestionBox');
    const content = document.getElementById('aiSuggestionContent');

    const choicesHtml = suggestion.choices && suggestion.choices.length > 0
        ? `<div class="mt-2">
               <strong>Options:</strong> ${suggestion.choices.slice(0, 3).join(', ')}${suggestion.choices.length > 3 ? '...' : ''}
           </div>`
        : '';

    content.innerHTML = `
        <div class="space-y-2">
            <div><strong>Type:</strong> <span class="text-purple-600 font-semibold">${suggestion.type}</span></div>
            <div><strong>Label:</strong> ${suggestion.label}</div>
            ${suggestion.helpText ? `<div><strong>Help Text:</strong> ${suggestion.helpText}</div>` : ''}
            ${suggestion.placeholder ? `<div><strong>Placeholder:</strong> ${suggestion.placeholder}</div>` : ''}
            ${choicesHtml}
            ${suggestion.reasoning ? `<div class="mt-3 p-3 bg-white rounded border-l-4 border-purple-600 text-xs italic">"${suggestion.reasoning}"</div>` : ''}
        </div>
    `;

    box.classList.remove('hidden');
}

function applyAISuggestion() {
    if (!currentAISuggestion) return;

    document.getElementById('newFieldLabel').value = currentAISuggestion.label || '';
    document.getElementById('newFieldType').value = currentAISuggestion.type || 'text';
    document.getElementById('newFieldHelpText').value = currentAISuggestion.helpText || '';
    document.getElementById('newFieldPlaceholder').value = currentAISuggestion.placeholder || '';
    document.getElementById('newFieldRequired').checked = currentAISuggestion.required || false;

    // Handle choices
    if (currentAISuggestion.choices && currentAISuggestion.choices.length > 0) {
        document.getElementById('newFieldChoices').value = currentAISuggestion.choices.join('\n');
        document.getElementById('choicesContainer').classList.remove('hidden');
    }

    showToast('AI suggestion applied!', 'success');
}

function saveNewField() {
    const name = document.getElementById('newFieldName').value.trim();
    const label = document.getElementById('newFieldLabel').value.trim();
    const type = document.getElementById('newFieldType').value;
    const helpText = document.getElementById('newFieldHelpText').value.trim();
    const placeholder = document.getElementById('newFieldPlaceholder').value.trim();
    const required = document.getElementById('newFieldRequired').checked;

    if (!name) {
        showToast('Field name is required', 'error');
        return;
    }

    // Parse choices if applicable
    let choices = null;
    if (type === 'select' || type === 'radio' || type === 'checkbox') {
        const choicesText = document.getElementById('newFieldChoices').value.trim();
        if (choicesText) {
            choices = choicesText.split('\n').map(c => c.trim()).filter(c => c.length > 0);
        }
    }

    // Get conditional logic if enabled
    let conditionalLogic = null;
    if (document.getElementById('enableConditional').checked) {
        const conditionalField = document.getElementById('conditionalField').value;
        const conditionalOperator = document.getElementById('conditionalOperator').value;
        const conditionalValue = document.getElementById('conditionalValue').value;

        if (conditionalField) {
            conditionalLogic = {
                field: conditionalField,
                operator: conditionalOperator,
                value: conditionalValue
            };
        }
    }

    const newField = {
        id: `field_${Date.now()}`,
        name: name.replace(/[^a-z0-9_]/gi, '_').toLowerCase(),
        label: label || name,
        type,
        helpText,
        placeholder,
        required,
        choices,
        selected: true,
        aiGenerated: false,
        conditionalLogic
    };

    state.fields.push(newField);
    renderFields();
    closeAddFieldModal();
    showToast('Field added successfully!', 'success');
}

// Step 3: Generate & Test
function prepareGenerationStep() {
    // Generate prompts
    generatePrompts();

    // Create test input fields
    createTestFields();

    // Automatically analyze prompt quality
    setTimeout(() => {
        analyzePromptQuality();
    }, 500); // Small delay to let UI render first
}

function generatePrompts() {
    const selectedFields = state.fields.filter(f => f.selected);

    // System Prompt
    state.systemPrompt = state.analysisData?.systemPromptSuggestion ||
        `You are a helpful AI assistant that ${state.toolData.description.toLowerCase()}. Be ${state.analysisData?.outputStyle || 'detailed'} and professional.`;

    // Execution Template
    const fieldPlaceholders = selectedFields
        .map(f => `{{${f.name}}}`)
        .join(', ');

    state.executionTemplate = state.analysisData?.executionTemplateSuggestion ||
        `${state.toolData.description}\n\nInputs: ${fieldPlaceholders}`;

    document.getElementById('systemPrompt').value = state.systemPrompt;
    document.getElementById('executionTemplate').value = state.executionTemplate;

    // Initialize visual highlighting
    highlightPromptVariables('systemPrompt');
    highlightPromptVariables('executionTemplate');

    // Show performance prediction
    showPerformancePrediction();
}

// Visual Prompt Editor Functions
let promptEditorMode = 'visual'; // 'visual' or 'code'

function setPromptEditorMode(mode) {
    promptEditorMode = mode;

    const visualBtn = document.getElementById('visualModeBtn');
    const codeBtn = document.getElementById('codeModeBtn');

    if (mode === 'visual') {
        visualBtn.className = 'px-4 py-2 rounded-lg font-semibold transition bg-purple-600 text-white';
        codeBtn.className = 'px-4 py-2 rounded-lg font-semibold transition bg-gray-200 text-gray-700';

        document.getElementById('systemPromptVisual').classList.remove('hidden');
        document.getElementById('systemPromptCode').classList.add('hidden');
        document.getElementById('executionTemplateVisual').classList.remove('hidden');
        document.getElementById('executionTemplateCode').classList.add('hidden');

        highlightPromptVariables('systemPrompt');
        highlightPromptVariables('executionTemplate');
    } else {
        visualBtn.className = 'px-4 py-2 rounded-lg font-semibold transition bg-gray-200 text-gray-700';
        codeBtn.className = 'px-4 py-2 rounded-lg font-semibold transition bg-purple-600 text-white';

        document.getElementById('systemPromptVisual').classList.add('hidden');
        document.getElementById('systemPromptCode').classList.remove('hidden');
        document.getElementById('executionTemplateVisual').classList.add('hidden');
        document.getElementById('executionTemplateCode').classList.remove('hidden');

        // Sync content to plain textareas
        document.getElementById('systemPromptPlain').value = document.getElementById('systemPrompt').value;
        document.getElementById('executionTemplatePlain').value = document.getElementById('executionTemplate').value;
    }
}

function highlightPromptVariables(fieldId) {
    const textarea = document.getElementById(fieldId);
    const highlightDiv = document.getElementById(fieldId + 'Highlight');
    const statsDiv = document.getElementById(fieldId + 'Stats');

    if (!textarea || !highlightDiv) return;

    const text = textarea.value;
    const selectedFields = state.fields.filter(f => f.selected);
    const validVariables = selectedFields.map(f => f.name);

    // Find all variables {{variableName}}
    const variableRegex = /\{\{([^}]+)\}\}/g;
    const variables = [];
    let match;

    while ((match = variableRegex.exec(text)) !== null) {
        variables.push({
            name: match[1],
            isValid: validVariables.includes(match[1])
        });
    }

    // Highlight the text
    let highlightedText = text.replace(variableRegex, (fullMatch, varName) => {
        const isValid = validVariables.includes(varName);
        const cssClass = isValid ? 'prompt-variable' : 'prompt-variable prompt-variable-invalid';
        return `<span class="${cssClass}" title="${isValid ? 'Field: ' + varName : 'INVALID: Field not found'}">${fullMatch}</span>`;
    });

    // Escape HTML except our span tags
    highlightedText = highlightedText.replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/&lt;span/g, '<span')
        .replace(/span&gt;/g, 'span>')
        .replace(/&quot;/g, '"');

    highlightDiv.innerHTML = highlightedText || '&nbsp;'; // Prevent collapse

    // Update stats
    const validCount = variables.filter(v => v.isValid).length;
    const invalidCount = variables.filter(v => !v.isValid).length;

    if (variables.length > 0) {
        statsDiv.innerHTML = `
            <i class="fas fa-info-circle text-blue-600 mr-1"></i>
            <span class="text-green-600 font-semibold">${validCount} valid variable(s)</span>
            ${invalidCount > 0 ? `<span class="text-red-600 font-semibold ml-2">${invalidCount} invalid variable(s)</span>` : ''}
        `;
    } else {
        statsDiv.innerHTML = '<i class="fas fa-info-circle text-gray-400 mr-1"></i><span class="text-gray-500">No variables used</span>';
    }

    // Sync scrolling
    highlightDiv.scrollTop = textarea.scrollTop;
    highlightDiv.scrollLeft = textarea.scrollLeft;
}

function showFieldVariableMenu(targetField) {
    const selectedFields = state.fields.filter(f => f.selected);

    if (selectedFields.length === 0) {
        showToast('No fields available. Add fields in Step 2 first.', 'info');
        return;
    }

    // Create a simple dropdown menu
    const menu = document.createElement('div');
    menu.className = 'fixed bg-white rounded-lg shadow-2xl border-2 border-purple-300 p-4 z-50';
    menu.style.maxHeight = '400px';
    menu.style.overflowY = 'auto';
    menu.style.left = '50%';
    menu.style.top = '50%';
    menu.style.transform = 'translate(-50%, -50%)';
    menu.style.width = '400px';

    menu.innerHTML = `
        <div class="mb-3 flex items-center justify-between">
            <h3 class="font-bold text-gray-900">
                <i class="fas fa-plus-circle text-purple-600 mr-2"></i>
                Insert Field Variable
            </h3>
            <button onclick="this.closest('div').parentElement.remove()"
                    class="text-gray-400 hover:text-gray-600">
                <i class="fas fa-times"></i>
            </button>
        </div>
        <div class="space-y-2">
            ${selectedFields.map(field => `
                <button onclick="insertVariable('${targetField}', '${field.name}'); this.closest('.fixed').remove();"
                        class="w-full text-left px-4 py-3 rounded-lg hover:bg-purple-50 border border-gray-200 hover:border-purple-300 transition group">
                    <div class="font-semibold text-gray-900 group-hover:text-purple-600">
                        {{${field.name}}}
                    </div>
                    <div class="text-xs text-gray-600 mt-1">${field.label} (${field.type})</div>
                </button>
            `).join('')}
        </div>
    `;

    document.body.appendChild(menu);
}

function insertVariable(targetField, variableName) {
    const textarea = document.getElementById(targetField);
    const cursorPos = textarea.selectionStart;
    const textBefore = textarea.value.substring(0, cursorPos);
    const textAfter = textarea.value.substring(cursorPos);

    const variable = `{{${variableName}}}`;
    textarea.value = textBefore + variable + textAfter;

    // Move cursor after inserted variable
    textarea.selectionStart = textarea.selectionEnd = cursorPos + variable.length;
    textarea.focus();

    // Update highlighting
    highlightPromptVariables(targetField);

    showToast(`Inserted {{${variableName}}}`, 'success');
}

function showPerformancePrediction() {
    const container = document.getElementById('performancePrediction');
    const estimatedTokens = Math.ceil((state.systemPrompt.length + state.executionTemplate.length) / 4) + 1000;
    const estimatedCost = (estimatedTokens / 1000) * 0.018;

    container.innerHTML = `
        <div class="bg-blue-50 border-2 border-blue-200 rounded-lg p-4">
            <h4 class="font-semibold text-gray-900 mb-3">
                <i class="fas fa-chart-line text-blue-600 mr-2"></i>
                Performance Prediction
            </h4>
            <div class="grid grid-cols-3 gap-4 text-sm">
                <div>
                    <div class="text-gray-600">Est. Tokens/Run</div>
                    <div class="text-lg font-bold text-gray-900">${estimatedTokens.toLocaleString()}</div>
                </div>
                <div>
                    <div class="text-gray-600">Est. Cost/Run</div>
                    <div class="text-lg font-bold text-gray-900">$${estimatedCost.toFixed(4)}</div>
                </div>
                <div>
                    <div class="text-gray-600">Est. Response Time</div>
                    <div class="text-lg font-bold text-gray-900">3-5 sec</div>
                </div>
            </div>
        </div>
    `;
}

async function optimizePrompts() {
    showLoading('AI is optimizing your prompts...');

    try {
        // Store current quality score for before/after comparison
        const scoreBefore = state.qualityScore?.score || null;

        const response = await fetch(getApiUrl('/pe2/optimize-prompt'), {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({
                systemPrompt: state.systemPrompt,
                executionTemplate: state.executionTemplate,
                toolDescription: state.toolData.description,
                fields: state.fields.filter(f => f.selected)
            })
        });

        const data = await response.json();

        if (!data.success) {
            throw new Error(data.message || 'Optimization failed');
        }

        // Update prompts
        state.systemPrompt = data.data.optimizedSystemPrompt;
        state.executionTemplate = data.data.optimizedExecutionTemplate;

        document.getElementById('systemPrompt').value = state.systemPrompt;
        document.getElementById('executionTemplate').value = state.executionTemplate;

        hideLoading();

        // Reanalyze quality to get new score
        await analyzePromptQuality();

        // Show before/after comparison
        if (scoreBefore && state.qualityScore?.score) {
            displayScoreComparison(scoreBefore, state.qualityScore.score);
            const improvement = state.qualityScore.score - scoreBefore;
            showToast(`Prompts optimized! Quality improved by +${improvement} points (${scoreBefore}% → ${state.qualityScore.score}%)`, 'success');
        } else {
            showToast('Prompts optimized successfully!', 'success');
        }

    } catch (error) {
        console.error('Optimization error:', error);
        hideLoading();
        showToast('Optimization failed: ' + error.message, 'error');
    }
}

async function analyzePromptQuality() {
    // Show the quality score section if hidden
    document.getElementById('promptQualityScore').classList.remove('hidden');

    try {
        const response = await fetch(getApiUrl('/pe2/analyze-quality'), {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({
                systemPrompt: state.systemPrompt,
                executionTemplate: state.executionTemplate,
                toolDescription: state.toolData.description,
                fields: state.fields.filter(f => f.selected)
            })
        });

        const data = await response.json();

        if (!data.success) {
            throw new Error(data.message || 'Quality analysis failed');
        }

        // Store quality data in state
        state.qualityScore = data.data;

        // Display the quality score
        displayQualityScore(data.data);

    } catch (error) {
        console.error('Quality analysis error:', error);
        showToast('Quality analysis failed: ' + error.message, 'error');
    }
}

function displayQualityScore(qualityData) {
    const { score, rating, description, improvements } = qualityData;

    // Update score value and circle animation
    document.getElementById('qualityScoreValue').textContent = score;

    // Animate the circular progress
    const circle = document.getElementById('scoreCircle');
    const circumference = 314; // 2 * PI * 50
    const offset = circumference - (score / 100) * circumference;
    circle.style.strokeDashoffset = offset;

    // Update circle color based on score
    if (score >= 80) {
        circle.style.stroke = '#10b981'; // green
    } else if (score >= 60) {
        circle.style.stroke = '#8b5cf6'; // purple
    } else if (score >= 40) {
        circle.style.stroke = '#f59e0b'; // orange
    } else {
        circle.style.stroke = '#ef4444'; // red
    }

    // Update rating text
    const ratingElement = document.getElementById('scoreRating');
    ratingElement.textContent = rating;
    if (score >= 80) {
        ratingElement.className = 'text-xl font-bold mb-2 text-green-600';
    } else if (score >= 60) {
        ratingElement.className = 'text-xl font-bold mb-2 text-purple-600';
    } else if (score >= 40) {
        ratingElement.className = 'text-xl font-bold mb-2 text-orange-600';
    } else {
        ratingElement.className = 'text-xl font-bold mb-2 text-red-600';
    }

    // Update description
    document.getElementById('scoreDescription').textContent = description;

    // Display improvement suggestions
    const improvementsList = document.getElementById('improvementsList');
    improvementsList.innerHTML = '';

    if (improvements && improvements.length > 0) {
        improvements.forEach((improvement, index) => {
            const div = document.createElement('div');
            div.className = 'flex items-start gap-2 text-sm';
            div.innerHTML = `
                <span class="bg-purple-100 text-purple-700 rounded-full w-6 h-6 flex items-center justify-center flex-shrink-0 text-xs font-bold">
                    ${index + 1}
                </span>
                <span class="text-gray-700 flex-1">${improvement}</span>
            `;
            improvementsList.appendChild(div);
        });
    } else {
        improvementsList.innerHTML = '<p class="text-sm text-gray-600 italic">No specific improvements needed - your prompts are well-optimized!</p>';
    }
}

function displayScoreComparison(before, after) {
    const comparisonDiv = document.getElementById('scoreComparison');
    comparisonDiv.classList.remove('hidden');

    document.getElementById('scoreBefore').textContent = before;
    document.getElementById('scoreAfter').textContent = after;

    const improvement = after - before;
    const improvementText = improvement > 0 ? `+${improvement} points improvement` : `${improvement} points`;
    document.getElementById('scoreImprovement').textContent = improvementText;
}

function createTestFields() {
    const container = document.getElementById('testFieldsContainer');
    const selectedFields = state.fields.filter(f => f.selected);

    if (selectedFields.length === 0) {
        container.innerHTML = '<p class="text-gray-500 text-sm">No fields to test</p>';
        return;
    }

    // Check if wizard mode is enabled and has steps with assigned fields
    if (state.multiStepEnabled && state.wizardSteps && state.wizardSteps.length > 0) {
        // Check if any steps have fields assigned
        const hasAssignedFields = state.wizardSteps.some(step => step.fields && step.fields.length > 0);

        if (hasAssignedFields) {
            createWizardTestFields(container, selectedFields);
            return;
        }
    }

    // Default: flat grid of all fields
    container.innerHTML = '<div class="grid grid-cols-1 md:grid-cols-2 gap-4"></div>';
    const grid = container.querySelector('div');

    selectedFields.forEach(field => {
        const div = document.createElement('div');
        div.innerHTML = `
            <label class="block text-sm font-semibold text-gray-700 mb-2">${field.label}</label>
            ${createFieldInput(field)}
        `;
        grid.appendChild(div);
    });
}

// Track current wizard test step
let currentTestWizardStep = 0;

function createWizardTestFields(container, selectedFields) {
    currentTestWizardStep = 0;

    // Build wizard UI
    container.innerHTML = `
        <div class="wizard-test-container">
            <!-- Step Progress Indicator -->
            <div class="flex items-center justify-center mb-6">
                ${state.wizardSteps.map((step, index) => `
                    <div class="flex items-center">
                        <div id="wizardStepIndicator_${index}"
                             class="w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm transition-all
                                    ${index === 0 ? 'bg-purple-600 text-white' : 'bg-gray-200 text-gray-500'}">
                            ${index + 1}
                        </div>
                        ${index < state.wizardSteps.length - 1 ? `
                            <div class="w-12 h-1 mx-1 ${index < currentTestWizardStep ? 'bg-purple-600' : 'bg-gray-200'}"></div>
                        ` : ''}
                    </div>
                `).join('')}
            </div>

            <!-- Step Title -->
            <div id="wizardStepTitle" class="text-center mb-4">
                <h4 class="text-lg font-bold text-gray-900">${state.wizardSteps[0].name}</h4>
                <p class="text-sm text-gray-600">${state.wizardSteps[0].description || ''}</p>
            </div>

            <!-- Step Content -->
            <div id="wizardStepContent" class="mb-6"></div>

            <!-- Navigation Buttons -->
            <div class="flex justify-between mt-6">
                <button id="wizardPrevBtn" onclick="navigateWizardTest(-1)"
                        class="hidden px-6 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition font-semibold">
                    <i class="fas fa-arrow-left mr-2"></i>Previous
                </button>
                <div class="flex-1"></div>
                <button id="wizardNextBtn" onclick="navigateWizardTest(1)"
                        class="px-6 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition font-semibold">
                    Next<i class="fas fa-arrow-right ml-2"></i>
                </button>
            </div>
        </div>
    `;

    // Render first step
    renderWizardTestStep(0);
}

function renderWizardTestStep(stepIndex) {
    const step = state.wizardSteps[stepIndex];
    if (!step) return;

    const contentContainer = document.getElementById('wizardStepContent');
    const stepFields = step.fields
        .map(fId => state.fields.find(f => f.id === fId))
        .filter(Boolean);

    if (stepFields.length === 0) {
        contentContainer.innerHTML = `
            <div class="text-center py-8 text-gray-500">
                <i class="fas fa-inbox text-3xl mb-2"></i>
                <p>No fields assigned to this step</p>
            </div>
        `;
    } else {
        contentContainer.innerHTML = '<div class="grid grid-cols-1 md:grid-cols-2 gap-4"></div>';
        const grid = contentContainer.querySelector('div');

        stepFields.forEach(field => {
            const div = document.createElement('div');
            div.innerHTML = `
                <label class="block text-sm font-semibold text-gray-700 mb-2">${field.label}</label>
                ${createFieldInput(field)}
            `;
            grid.appendChild(div);
        });
    }

    // Update step title
    const titleContainer = document.getElementById('wizardStepTitle');
    titleContainer.innerHTML = `
        <h4 class="text-lg font-bold text-gray-900">${step.name}</h4>
        <p class="text-sm text-gray-600">${step.description || ''}</p>
    `;

    // Update step indicators
    state.wizardSteps.forEach((s, i) => {
        const indicator = document.getElementById(`wizardStepIndicator_${i}`);
        if (indicator) {
            if (i < stepIndex) {
                indicator.className = 'w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm transition-all bg-green-500 text-white';
            } else if (i === stepIndex) {
                indicator.className = 'w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm transition-all bg-purple-600 text-white';
            } else {
                indicator.className = 'w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm transition-all bg-gray-200 text-gray-500';
            }
        }
    });

    // Update navigation buttons
    const prevBtn = document.getElementById('wizardPrevBtn');
    const nextBtn = document.getElementById('wizardNextBtn');

    if (stepIndex === 0) {
        prevBtn.classList.add('hidden');
    } else {
        prevBtn.classList.remove('hidden');
    }

    if (stepIndex === state.wizardSteps.length - 1) {
        nextBtn.innerHTML = '<i class="fas fa-check mr-2"></i>Complete';
        nextBtn.className = 'px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition font-semibold';
    } else {
        nextBtn.innerHTML = 'Next<i class="fas fa-arrow-right ml-2"></i>';
        nextBtn.className = 'px-6 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition font-semibold';
    }
}

function navigateWizardTest(direction) {
    const newStep = currentTestWizardStep + direction;

    if (newStep < 0) return;

    if (newStep >= state.wizardSteps.length) {
        // Completed all steps - show completion message
        showToast('All wizard steps completed! You can now run the test.', 'success');
        return;
    }

    currentTestWizardStep = newStep;
    renderWizardTestStep(newStep);
}

function createFieldInput(field) {
    if (field.type === 'textarea') {
        return `<textarea id="test_${field.name}" rows="3"
                    class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                    placeholder="${field.placeholder || ''}"></textarea>`;
    } else if (field.type === 'select' && field.choices && field.choices.length > 0) {
        // Handle choices as objects with value/label or as strings
        const options = field.choices.map(c => {
            const value = typeof c === 'object' ? (c.value || c.choice_value || c) : c;
            const label = typeof c === 'object' ? (c.label || c.choice_label || c) : c;
            return `<option value="${value}">${label}</option>`;
        }).join('');
        return `<select id="test_${field.name}"
                    class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500">
                    <option value="">Select...</option>
                    ${options}
                </select>`;
    } else if (field.type === 'radio' && field.choices && field.choices.length > 0) {
        // Handle radio buttons
        const options = field.choices.map((c, idx) => {
            const value = typeof c === 'object' ? (c.value || c.choice_value || c) : c;
            const label = typeof c === 'object' ? (c.label || c.choice_label || c) : c;
            return `
                <label class="flex items-center gap-2 cursor-pointer">
                    <input type="radio" name="test_${field.name}" value="${value}"
                           id="test_${field.name}_${idx}"
                           class="text-purple-600 focus:ring-purple-500">
                    <span>${label}</span>
                </label>`;
        }).join('');
        return `<div class="space-y-2">${options}</div>`;
    } else if (field.type === 'checkbox' && field.choices && field.choices.length > 0) {
        // Handle checkboxes
        const options = field.choices.map((c, idx) => {
            const value = typeof c === 'object' ? (c.value || c.choice_value || c) : c;
            const label = typeof c === 'object' ? (c.label || c.choice_label || c) : c;
            return `
                <label class="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" name="test_${field.name}[]" value="${value}"
                           id="test_${field.name}_${idx}"
                           class="rounded text-purple-600 focus:ring-purple-500">
                    <span>${label}</span>
                </label>`;
        }).join('');
        return `<div class="space-y-2">${options}</div>`;
    } else {
        return `<input type="${field.type}" id="test_${field.name}"
                    class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                    placeholder="${field.placeholder || ''}">`;
    }
}

async function generateAITestData() {
    showLoading('Generating realistic test data...');

    try {
        const response = await fetch(getApiUrl('/pe2/generate-test-data'), {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({
                fields: state.fields.filter(f => f.selected),
                toolDescription: state.toolData.description,
                count: 1
            })
        });

        const data = await response.json();

        if (!data.success) {
            throw new Error(data.message || 'Generation failed');
        }

        // Populate test fields
        const testData = data.data.testSets[0];
        for (const [fieldName, value] of Object.entries(testData)) {
            const input = document.getElementById(`test_${fieldName}`);
            if (input) {
                input.value = value;
            }
        }

        hideLoading();
        showToast('Test data generated!', 'success');

    } catch (error) {
        console.error('Test data generation error:', error);
        hideLoading();
        showToast('Failed to generate test data: ' + error.message, 'error');
    }
}

async function runTest() {
    // Check if project is saved
    if (!state.projectId) {
        showToast('Please save your project first before testing', 'error');
        return;
    }

    // Collect test inputs
    const selectedFields = state.fields.filter(f => f.selected);
    const testInputs = {};

    for (const field of selectedFields) {
        const input = document.getElementById(`test_${field.name}`);
        if (input) {
            testInputs[field.name] = input.value;
        }
    }

    // Check if user wants PDF
    const generatePdfCheckbox = document.getElementById('generatePdfCheckbox');
    const generatePdf = generatePdfCheckbox ? generatePdfCheckbox.checked : false;

    // Get PDF configuration options
    const pdfStyle = document.getElementById('pe2PdfStyle')?.value || 'clean-modern';
    const pdfQrEnabled = document.getElementById('pe2PdfQrEnabled')?.checked || false;

    showLoading(generatePdf ? 'Running test and generating PDF...' : 'Running test...');

    try {
        const response = await fetch(getApiUrl(`/pe2/projects/${state.projectId}/test`), {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({
                testInputs,
                useAiData: false,
                generatePdf,
                pdfStyle,
                pdfQrEnabled
            })
        });

        const data = await response.json();

        hideLoading();

        if (data.success) {
            const result = data.data;

            document.getElementById('testOutput').classList.remove('hidden');
            document.getElementById('testResult').textContent = result.output;

            // Update stats display
            const statsHtml = `
                <div class="grid grid-cols-3 gap-4">
                    <div><strong>Execution Time:</strong> ${result.execution_time_ms}ms</div>
                    <div><strong>Tokens Used:</strong> ${result.tokens_used.toLocaleString()}</div>
                    <div><strong>Cost:</strong> $${result.cost_incurred.toFixed(4)}</div>
                </div>
            `;
            document.getElementById('testStats').innerHTML = statsHtml;

            // Show PDF download if available
            if (result.pdf) {
                // Remove /api prefix if it exists since getApiUrl() will add it
                let downloadUrl = result.pdf.downloadUrl;
                if (downloadUrl.startsWith('/api/')) {
                    downloadUrl = downloadUrl.substring(4); // Remove '/api' but keep the '/'
                } else if (!downloadUrl.startsWith('/')) {
                    downloadUrl = '/' + downloadUrl; // Ensure leading slash
                }

                const pdfDownloadHtml = `
                    <div class="mt-4 p-4 bg-green-50 border border-green-200 rounded-lg">
                        <div class="flex items-center justify-between">
                            <div class="flex items-center gap-3">
                                <i class="fas fa-file-pdf text-red-600 text-2xl"></i>
                                <div>
                                    <p class="font-semibold text-gray-900">PDF Generated Successfully</p>
                                    <p class="text-sm text-gray-600">${result.pdf.filename} (${(result.pdf.fileSize / 1024).toFixed(1)} KB)</p>
                                </div>
                            </div>
                            <div class="flex gap-2">
                                <a href="${getApiUrl(downloadUrl)}"
                                   class="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg transition font-semibold flex items-center gap-2"
                                   download="${result.pdf.filename}">
                                    <i class="fas fa-download"></i>
                                    Download PDF
                                </a>
                                <button onclick="savePdfToMyFiles('${result.pdf.filename}', '${downloadUrl}', ${result.pdf.fileSize})"
                                        class="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg transition font-semibold flex items-center gap-2">
                                    <i class="fas fa-save"></i>
                                    Save to My Files
                                </button>
                            </div>
                        </div>
                    </div>
                `;
                document.getElementById('testStats').innerHTML += pdfDownloadHtml;
            }

            showToast(generatePdf ? 'Test completed and PDF generated!' : 'Test completed successfully!', 'success');
        } else {
            showToast('Test failed: ' + (data.message || 'Unknown error'), 'error');
        }

    } catch (error) {
        console.error('Test error:', error);
        hideLoading();
        showToast('Test failed: ' + error.message, 'error');
    }
}

async function saveProject() {
    showLoading('Saving your project...');

    try {
        const selectedFields = state.fields.filter(f => f.selected);

        const projectData = {
            name: state.toolData.name,
            description: state.toolData.description,
            publicDescription: state.toolData.description,
            systemPrompt: state.systemPrompt,
            executionTemplate: state.executionTemplate,
            fields: selectedFields,
            targetAudience: state.toolData.targetAudience,
            complexity: state.analysisData?.complexity || 'moderate',
            outputStyle: state.analysisData?.outputStyle || 'detailed',
            isPublic: true,
            multiStepEnabled: state.multiStepEnabled || false,
            wizardSteps: state.wizardSteps || [],
            enablePdfExport: document.getElementById('generatePdfCheckbox')?.checked || false,
            pdfConfig: {
                style: document.getElementById('pe2PdfStyle')?.value || 'clean-modern',
                qr_enabled: document.getElementById('pe2PdfQrEnabled')?.checked || false
            }
        };

        const response = await fetch(getApiUrl('/pe2/projects'), {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify(projectData)
        });

        const data = await response.json();

        if (!data.success) {
            throw new Error(data.message || 'Save failed');
        }

        state.projectId = data.data.project.id;

        hideLoading();
        showToast('Project saved successfully!', 'success');

        // Show deployment prompt instead of immediate redirect
        setTimeout(() => {
            showDeploymentPrompt(data.data.project);
        }, 500);

    } catch (error) {
        console.error('Save error:', error);
        hideLoading();
        showToast('Failed to save project: ' + error.message, 'error');
    }
}

async function loadProjectForEditing(projectId) {
    showLoading('Loading project...');

    try {
        const response = await fetch(getApiUrl(`/pe2/projects/${projectId}`), {
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            }
        });

        const data = await response.json();

        if (!data.success) {
            throw new Error(data.message || 'Load failed');
        }

        const project = data.data.project;

        // Populate state
        state.projectId = project.id;
        state.toolData = {
            name: project.name,
            description: project.description,
            targetAudience: project.target_audience
        };
        state.systemPrompt = project.system_prompt;
        state.executionTemplate = project.execution_template;
        state.fields = data.data.fields.map((f, i) => ({
            id: f.id,
            name: f.name,
            label: f.label,
            type: f.type,
            helpText: f.help_text,
            placeholder: f.placeholder,
            required: f.required,
            choices: f.choices,
            selected: true
        }));
        state.chatHistory = data.data.chatHistory || [];

        // Populate form
        document.getElementById('toolName').value = project.name;
        document.getElementById('toolDescription').value = project.description;
        document.getElementById('targetAudience').value = project.target_audience;

        // Populate PDF export checkbox
        const pdfCheckbox = document.getElementById('generatePdfCheckbox');
        if (pdfCheckbox) {
            pdfCheckbox.checked = project.enable_pdf_export || false;
        }

        // Set mock analysisData so Step 2 works properly when editing
        // This allows the user to navigate to Step 2/3 without re-running AI analysis
        if (state.fields && state.fields.length > 0) {
            state.analysisData = {
                toolType: 'Existing Project',
                complexity: 'moderate',
                outputStyle: 'detailed',
                suggestedFields: state.fields
            };
        }

        hideLoading();
        showToast('Project loaded! You can edit any step.', 'success');

        // Auto-navigate to appropriate step based on project completeness
        if (state.systemPrompt && state.executionTemplate && state.fields.length > 0) {
            // Project has prompts and fields - go to Step 3 (Generate & Test)
            goToStep(3);
        } else if (state.fields.length > 0) {
            // Project has fields but maybe missing prompts - go to Step 2
            goToStep(2);
        }
        // Otherwise stay on Step 1

    } catch (error) {
        console.error('Load error:', error);
        hideLoading();
        showToast('Failed to load project: ' + error.message, 'error');
    }
}

// A/B Testing Functions
let abTestState = {
    variantA: null,
    variantB: null,
    testResults: null,
    winner: null
};

// Task monitor animation utilities
function updateTaskMonitor(monitorPrefix, step, status, progress) {
    // Update status text
    const statusEl = document.getElementById(`${monitorPrefix}TaskStatus`);
    if (statusEl) statusEl.textContent = status;

    // Update progress bar
    const progressBar = document.getElementById(`${monitorPrefix}ProgressBar`);
    if (progressBar) progressBar.style.width = `${progress}%`;

    // Update step states
    for (let i = 1; i <= 5; i++) {
        const stepEl = document.getElementById(`${monitorPrefix}Step${i}`);
        if (!stepEl) continue;

        stepEl.classList.remove('active', 'completed', 'pending');
        if (i < step) {
            stepEl.classList.add('completed');
            const icon = stepEl.querySelector('.task-step-icon i');
            if (icon) icon.className = 'fas fa-check';
        } else if (i === step) {
            stepEl.classList.add('active');
            const icon = stepEl.querySelector('.task-step-icon i');
            if (icon) icon.className = 'fas fa-circle';
        } else {
            stepEl.classList.add('pending');
            const icon = stepEl.querySelector('.task-step-icon i');
            if (icon) icon.className = 'fas fa-circle';
        }
    }
}

function showTaskMonitor(monitorId) {
    const monitor = document.getElementById(monitorId);
    if (monitor) {
        monitor.classList.remove('hidden');
        // Reset all steps to initial state
        const prefix = monitorId.replace('TaskMonitor', '');
        for (let i = 1; i <= 5; i++) {
            const stepEl = document.getElementById(`${prefix}Step${i}`);
            if (stepEl) {
                stepEl.classList.remove('active', 'completed');
                stepEl.classList.add(i === 1 ? 'active' : 'pending');
                const icon = stepEl.querySelector('.task-step-icon i');
                if (icon) icon.className = 'fas fa-circle';
            }
        }
        const progressBar = document.getElementById(`${prefix}ProgressBar`);
        if (progressBar) progressBar.style.width = '0%';
    }
}

function hideTaskMonitor(monitorId) {
    const monitor = document.getElementById(monitorId);
    if (monitor) monitor.classList.add('hidden');
}

function openABTestModal() {
    // Open slide-in panel
    const panel = document.getElementById('abTestPanel');
    const backdrop = document.getElementById('abTestBackdrop');

    if (panel) panel.classList.add('open');
    if (backdrop) backdrop.classList.add('open');

    // Prevent body scroll when panel is open
    document.body.style.overflow = 'hidden';

    // Set Variant A (current prompts)
    abTestState.variantA = {
        systemPrompt: state.systemPrompt,
        executionTemplate: state.executionTemplate
    };

    document.getElementById('variantASystem').textContent = state.systemPrompt;
    document.getElementById('variantAExecution').textContent = state.executionTemplate;

    // Reset variant B
    abTestState.variantB = null;
    document.getElementById('variantBContent').innerHTML = `
        <i class="fas fa-lightbulb text-3xl text-orange-300 mb-2"></i>
        <p>Click Generate to create an optimized alternative</p>
    `;
    document.getElementById('variantBContent').classList.remove('hidden');
    document.getElementById('runTestBtn').disabled = true;
    document.getElementById('abTestResults').classList.add('hidden');
    document.getElementById('applyWinnerBtn').classList.add('hidden');

    // Reset task monitors
    hideTaskMonitor('variantBTaskMonitor');
    hideTaskMonitor('runTestTaskMonitor');

    // Reset score
    document.getElementById('variantAScore').textContent = 'Not tested';
}

function closeABTestModal() {
    closeABTestPanel();
}

function closeABTestPanel() {
    const panel = document.getElementById('abTestPanel');
    const backdrop = document.getElementById('abTestBackdrop');

    if (panel) panel.classList.remove('open');
    if (backdrop) backdrop.classList.remove('open');

    // Restore body scroll
    document.body.style.overflow = '';
}

async function generateVariantB() {
    // Disable button and hide content, show task monitor
    const generateBtn = document.getElementById('generateVariantBBtn');
    if (generateBtn) generateBtn.disabled = true;

    document.getElementById('variantBContent').classList.add('hidden');
    showTaskMonitor('variantBTaskMonitor');

    // Simulate progress steps
    updateTaskMonitor('variantB', 1, 'Analyzing current prompts...', 10);

    try {
        // Step 2: Identifying opportunities
        setTimeout(() => {
            updateTaskMonitor('variantB', 2, 'Identifying optimization opportunities...', 30);
        }, 500);

        // Step 3: Generating
        setTimeout(() => {
            updateTaskMonitor('variantB', 3, 'Generating optimized variant...', 60);
        }, 1000);

        const response = await fetch(getApiUrl('/pe2/optimize-prompt'), {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({
                systemPrompt: state.systemPrompt,
                executionTemplate: state.executionTemplate,
                toolDescription: state.toolData.description,
                fields: state.fields.filter(f => f.selected)
            })
        });

        const data = await response.json();

        if (!data.success) {
            throw new Error(data.message || 'Optimization failed');
        }

        // Step 4: Finalizing
        updateTaskMonitor('variantB', 4, 'Finalizing result...', 90);

        // Store Variant B
        abTestState.variantB = {
            systemPrompt: data.data.optimizedSystemPrompt,
            executionTemplate: data.data.optimizedExecutionTemplate
        };

        // Short delay to show completion
        await new Promise(resolve => setTimeout(resolve, 500));
        updateTaskMonitor('variantB', 5, 'Complete!', 100);

        // Hide task monitor after brief success display
        await new Promise(resolve => setTimeout(resolve, 800));
        hideTaskMonitor('variantBTaskMonitor');

        // Display Variant B with mobile-friendly layout
        document.getElementById('variantBContent').innerHTML = `
            <div class="space-y-3">
                <div>
                    <label class="block text-xs font-semibold text-gray-700 mb-1">System Prompt</label>
                    <div class="bg-white p-2 sm:p-3 rounded-lg border border-orange-300 text-xs font-mono max-h-24 sm:max-h-32 overflow-y-auto">${escapeHtml(abTestState.variantB.systemPrompt)}</div>
                </div>
                <div>
                    <label class="block text-xs font-semibold text-gray-700 mb-1">Execution Template</label>
                    <div class="bg-white p-2 sm:p-3 rounded-lg border border-orange-300 text-xs font-mono max-h-24 sm:max-h-32 overflow-y-auto">${escapeHtml(abTestState.variantB.executionTemplate)}</div>
                </div>
            </div>
        `;
        document.getElementById('variantBContent').classList.remove('hidden');

        // Enable Run Test button
        document.getElementById('runTestBtn').disabled = false;

        showToast('Variant B generated successfully!', 'success');

    } catch (error) {
        console.error('Variant generation error:', error);
        hideTaskMonitor('variantBTaskMonitor');
        document.getElementById('variantBContent').innerHTML = `
            <div class="text-center py-4">
                <i class="fas fa-exclamation-triangle text-3xl text-red-400 mb-2"></i>
                <p class="text-red-600 text-sm">Failed to generate: ${escapeHtml(error.message)}</p>
                <p class="text-gray-500 text-xs mt-1">Click Generate to try again</p>
            </div>
        `;
        document.getElementById('variantBContent').classList.remove('hidden');
        showToast('Failed to generate variant: ' + error.message, 'error');
    } finally {
        if (generateBtn) generateBtn.disabled = false;
    }
}

// Helper function to escape HTML for safe rendering in innerHTML
function escapeHtml(text) {
    if (text === null || text === undefined) return '';
    const str = String(text);
    const htmlEscapes = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    };
    return str.replace(/[&<>"']/g, char => htmlEscapes[char]);
}

async function runABTest() {
    if (!abTestState.variantA || !abTestState.variantB) {
        showToast('Both variants are required to run test', 'error');
        return;
    }

    // Disable button and show task monitor
    const runBtn = document.getElementById('runTestBtn');
    if (runBtn) runBtn.disabled = true;

    showTaskMonitor('runTestTaskMonitor');
    updateTaskMonitor('runTest', 1, 'Preparing test scenarios...', 10);

    try {
        // Step 2: Evaluating Variant A
        setTimeout(() => {
            updateTaskMonitor('runTest', 2, 'Evaluating Variant A...', 25);
        }, 600);

        // Step 3: Evaluating Variant B
        setTimeout(() => {
            updateTaskMonitor('runTest', 3, 'Evaluating Variant B...', 45);
        }, 1200);

        // Step 4: Comparing
        setTimeout(() => {
            updateTaskMonitor('runTest', 4, 'Comparing results...', 65);
        }, 1800);

        const response = await fetch(getApiUrl('/pe2/ab-test'), {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({
                variantA: abTestState.variantA,
                variantB: abTestState.variantB,
                toolDescription: state.toolData.description,
                fields: state.fields.filter(f => f.selected)
            })
        });

        const data = await response.json();

        if (!data.success) {
            throw new Error(data.message || 'A/B test failed');
        }

        // Step 5: Determining winner
        updateTaskMonitor('runTest', 5, 'Determining winner...', 90);

        abTestState.testResults = data.data;
        abTestState.winner = data.data.winner;

        // Short delay to show completion
        await new Promise(resolve => setTimeout(resolve, 500));
        updateTaskMonitor('runTest', 5, `Winner: Variant ${data.data.winner}!`, 100);

        // Hide task monitor after brief success display
        await new Promise(resolve => setTimeout(resolve, 1000));
        hideTaskMonitor('runTestTaskMonitor');

        // Display results
        displayABTestResults(data.data);

        showToast(`Test complete! ${data.data.winner === 'A' ? 'Original' : 'Optimized'} variant won!`, 'success');

    } catch (error) {
        console.error('A/B test error:', error);
        hideTaskMonitor('runTestTaskMonitor');
        showToast('A/B test failed: ' + error.message, 'error');
    } finally {
        // Only re-enable if we have variant B
        if (runBtn && abTestState.variantB) runBtn.disabled = false;
    }
}

function displayABTestResults(results) {
    const resultsDiv = document.getElementById('abTestResults');
    const contentDiv = document.getElementById('testResultsContent');

    // Update Variant A score in header
    const scoreEl = document.getElementById('variantAScore');
    if (scoreEl) {
        scoreEl.innerHTML = `<span class="text-sm sm:text-base font-bold ${results.winner === 'A' ? 'text-green-600' : 'text-gray-600'}">${results.variantA.score}/100 ${results.winner === 'A' ? '<i class="fas fa-crown text-yellow-500"></i>' : ''}</span>`;
    }

    // Build mobile-friendly results display
    contentDiv.innerHTML = `
        <!-- Score Comparison -->
        <div class="grid grid-cols-2 gap-2 sm:gap-4 mb-4">
            <div class="text-center p-2 sm:p-4 rounded-lg ${results.winner === 'A' ? 'bg-green-100 border-2 border-green-500' : 'bg-gray-100'}">
                <div class="text-2xl sm:text-3xl font-bold ${results.winner === 'A' ? 'text-green-600' : 'text-gray-600'}">${results.variantA.score}</div>
                <div class="text-xs sm:text-sm text-gray-700 mt-1">Variant A</div>
                ${results.winner === 'A' ? '<div class="text-xs text-green-700 font-semibold mt-1 sm:mt-2"><i class="fas fa-trophy mr-1"></i>WINNER</div>' : ''}
            </div>
            <div class="text-center p-2 sm:p-4 rounded-lg ${results.winner === 'B' ? 'bg-green-100 border-2 border-green-500' : 'bg-gray-100'}">
                <div class="text-2xl sm:text-3xl font-bold ${results.winner === 'B' ? 'text-green-600' : 'text-gray-600'}">${results.variantB.score}</div>
                <div class="text-xs sm:text-sm text-gray-700 mt-1">Variant B</div>
                ${results.winner === 'B' ? '<div class="text-xs text-green-700 font-semibold mt-1 sm:mt-2"><i class="fas fa-trophy mr-1"></i>WINNER</div>' : ''}
            </div>
        </div>

        <!-- Reasoning -->
        <div class="mb-4 p-3 bg-purple-50 rounded-lg border border-purple-200">
            <h5 class="font-semibold text-gray-900 mb-2 text-xs sm:text-sm flex items-center gap-2">
                <i class="fas fa-lightbulb text-purple-600"></i>
                Why ${results.winner === 'A' ? 'Original' : 'Optimized'} Won
            </h5>
            <p class="text-xs sm:text-sm text-gray-700">${escapeHtml(results.reasoning)}</p>
        </div>

        <!-- Strengths Comparison -->
        <div class="space-y-3 text-xs">
            <div class="p-2 bg-blue-50 rounded-lg">
                <h6 class="font-semibold text-blue-800 mb-1 flex items-center gap-1">
                    <span class="bg-blue-600 text-white px-1.5 py-0.5 rounded text-xs">A</span>
                    Strengths
                </h6>
                <ul class="list-disc list-inside space-y-0.5 text-gray-600">
                    ${(results.variantA.strengths || []).map(s => `<li>${escapeHtml(s)}</li>`).join('')}
                </ul>
            </div>
            <div class="p-2 bg-orange-50 rounded-lg">
                <h6 class="font-semibold text-orange-800 mb-1 flex items-center gap-1">
                    <span class="bg-orange-600 text-white px-1.5 py-0.5 rounded text-xs">B</span>
                    Strengths
                </h6>
                <ul class="list-disc list-inside space-y-0.5 text-gray-600">
                    ${(results.variantB.strengths || []).map(s => `<li>${escapeHtml(s)}</li>`).join('')}
                </ul>
            </div>
        </div>
    `;

    resultsDiv.classList.remove('hidden');
    document.getElementById('applyWinnerBtn').classList.remove('hidden');
}

function applyWinningVariant() {
    if (!abTestState.winner) {
        showToast('No winner determined yet', 'error');
        return;
    }

    const winningVariant = abTestState.winner === 'A' ? abTestState.variantA : abTestState.variantB;

    // Apply to state
    state.systemPrompt = winningVariant.systemPrompt;
    state.executionTemplate = winningVariant.executionTemplate;

    // Update UI
    document.getElementById('systemPrompt').value = state.systemPrompt;
    document.getElementById('executionTemplate').value = state.executionTemplate;

    // Update highlighting
    highlightPromptVariables('systemPrompt');
    highlightPromptVariables('executionTemplate');

    closeABTestModal();
    showToast(`Applied winning variant (${abTestState.winner})!`, 'success');

    // Reanalyze quality
    setTimeout(() => {
        analyzePromptQuality();
    }, 500);
}

// ==================== EXPORT/IMPORT FUNCTIONALITY ====================

let importState = {
    method: 'file', // 'file' or 'paste'
    configData: null
};

/**
 * Export current tool configuration as JSON file
 */
function exportToolConfig() {
    try {
        // Build export object with all configuration
        const exportData = {
            version: '1.0.0',
            exportedAt: new Date().toISOString(),
            tool: {
                name: state.toolData.name || '',
                description: state.toolData.description || '',
                category: state.toolData.category || '',
                icon: state.toolData.icon || '',
                isPublic: state.toolData.isPublic || false
            },
            fields: state.fields.filter(f => f.selected).map(field => ({
                name: field.name,
                label: field.label,
                type: field.type,
                placeholder: field.placeholder || '',
                helpText: field.helpText || '',
                required: field.required !== false,
                options: field.options || [],
                validation: field.validation || {},
                metadata: field.metadata || {},
                aiGenerated: field.aiGenerated || false,
                conditionalLogic: field.conditionalLogic || null
            })),
            prompts: {
                systemPrompt: state.systemPrompt || '',
                executionTemplate: state.executionTemplate || ''
            },
            qualityScore: state.qualityScore || null,
            metadata: {
                generatedByPE2: true,
                hasConditionalLogic: state.fields.some(f => f.conditionalLogic),
                fieldCount: state.fields.filter(f => f.selected).length,
                aiGeneratedFields: state.fields.filter(f => f.aiGenerated).length
            }
        };

        // Create downloadable file
        const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;

        // Generate filename
        const toolName = state.toolData.name || 'untitled-tool';
        const safeName = toolName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        const timestamp = new Date().toISOString().split('T')[0];
        a.download = `${safeName}-config-${timestamp}.json`;

        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        showToast('Configuration exported successfully!', 'success');

        // Log export event
        logAnalyticsEvent('export_config', {
            toolName: state.toolData.name,
            fieldCount: exportData.fields.length,
            hasPrompts: !!(exportData.prompts.systemPrompt || exportData.prompts.executionTemplate)
        });

    } catch (error) {
        console.error('Export error:', error);
        showToast('Failed to export configuration', 'error');
    }
}

/**
 * Open import modal
 */
function openImportModal() {
    document.getElementById('importModal').classList.remove('hidden');

    // Reset state
    importState = {
        method: 'file',
        configData: null
    };

    // Reset UI
    document.getElementById('importError').classList.add('hidden');
    document.getElementById('importPreview').classList.add('hidden');
    document.getElementById('configFileInput').value = '';
    document.getElementById('pasteConfigInput').value = '';
    document.getElementById('selectedFileName').classList.add('hidden');

    setImportMethod('file');
}

/**
 * Close import modal
 */
function closeImportModal() {
    document.getElementById('importModal').classList.add('hidden');
    importState = { method: 'file', configData: null };
}

/**
 * Set import method (file upload or paste JSON)
 */
function setImportMethod(method) {
    importState.method = method;

    // Update button styles
    const fileBtn = document.getElementById('importMethodFile');
    const pasteBtn = document.getElementById('importMethodPaste');

    if (method === 'file') {
        fileBtn.className = 'flex-1 py-3 px-4 rounded-lg border-2 border-purple-600 bg-purple-50 text-purple-700 font-semibold';
        pasteBtn.className = 'flex-1 py-3 px-4 rounded-lg border-2 border-gray-300 bg-white text-gray-700 font-semibold hover:bg-gray-50';
        document.getElementById('fileImportSection').classList.remove('hidden');
        document.getElementById('pasteImportSection').classList.add('hidden');
    } else {
        fileBtn.className = 'flex-1 py-3 px-4 rounded-lg border-2 border-gray-300 bg-white text-gray-700 font-semibold hover:bg-gray-50';
        pasteBtn.className = 'flex-1 py-3 px-4 rounded-lg border-2 border-purple-600 bg-purple-50 text-purple-700 font-semibold';
        document.getElementById('fileImportSection').classList.add('hidden');
        document.getElementById('pasteImportSection').classList.remove('hidden');
    }

    // Reset preview
    document.getElementById('importPreview').classList.add('hidden');
    document.getElementById('importError').classList.add('hidden');
}

/**
 * Validate pasted JSON in real-time
 */
function validatePastedJSON() {
    const jsonText = document.getElementById('pasteConfigInput').value.trim();

    if (!jsonText) {
        document.getElementById('importPreview').classList.add('hidden');
        document.getElementById('importError').classList.add('hidden');
        return;
    }

    try {
        const configData = JSON.parse(jsonText);
        validateAndPreviewConfig(configData);
    } catch (error) {
        // Only show error if there's substantial input
        if (jsonText.length > 20) {
            showImportError('Invalid JSON syntax');
        }
    }
}

/**
 * Handle file selection
 */
function handleFileSelect(event) {
    const file = event.target.files[0];
    if (!file) return;

    if (!file.name.endsWith('.json')) {
        showImportError('Please select a valid JSON file');
        return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const configData = JSON.parse(e.target.result);
            validateAndPreviewConfig(configData);
            document.getElementById('fileNameDisplay').textContent = file.name;
            document.getElementById('selectedFileName').classList.remove('hidden');
        } catch (error) {
            showImportError('Invalid JSON file: ' + error.message);
        }
    };

    reader.readAsText(file);
}

/**
 * Validate and preview imported configuration
 */
function validateAndPreviewConfig(configData) {
    try {
        // Basic validation
        if (!configData.tool || !configData.fields) {
            throw new Error('Invalid configuration format. Missing required fields.');
        }

        if (!configData.tool.name || !configData.tool.description) {
            throw new Error('Configuration must include tool name and description');
        }

        if (!Array.isArray(configData.fields)) {
            throw new Error('Fields must be an array');
        }

        // Store validated config
        importState.configData = configData;

        // Show preview
        document.getElementById('previewName').textContent = configData.tool.name;
        document.getElementById('previewFieldCount').textContent = configData.fields.length;
        document.getElementById('previewHasSystemPrompt').textContent =
            configData.prompts?.systemPrompt ? 'Yes' : 'No';
        document.getElementById('previewHasTemplate').textContent =
            configData.prompts?.executionTemplate ? 'Yes' : 'No';

        document.getElementById('importPreview').classList.remove('hidden');
        document.getElementById('importError').classList.add('hidden');

    } catch (error) {
        showImportError(error.message);
        importState.configData = null;
    }
}

/**
 * Show import error
 */
function showImportError(message) {
    document.getElementById('importErrorMessage').textContent = message;
    document.getElementById('importError').classList.remove('hidden');
    document.getElementById('importPreview').classList.add('hidden');
}

/**
 * Perform import
 */
async function performImport() {
    try {
        // Get config data based on method
        let configData = importState.configData;

        if (importState.method === 'paste') {
            const jsonText = document.getElementById('pasteConfigInput').value.trim();
            if (!jsonText) {
                showImportError('Please paste configuration JSON');
                return;
            }
            try {
                configData = JSON.parse(jsonText);
                validateAndPreviewConfig(configData);
            } catch (error) {
                showImportError('Invalid JSON: ' + error.message);
                return;
            }
        }

        if (!configData) {
            showImportError('No configuration data to import');
            return;
        }

        // Get import options
        const overwrite = document.getElementById('overwriteExisting').checked;
        const importFields = document.getElementById('importFields').checked;
        const importPrompts = document.getElementById('importPrompts').checked;

        if (!importFields && !importPrompts) {
            showImportError('Please select at least one import option');
            return;
        }

        // Apply imported configuration
        if (overwrite || !state.toolData.name) {
            state.toolData.name = configData.tool.name;
            state.toolData.description = configData.tool.description;
            state.toolData.category = configData.tool.category || '';
            state.toolData.icon = configData.tool.icon || '';

            document.getElementById('toolName').value = state.toolData.name;
            document.getElementById('toolDescription').value = state.toolData.description;
        }

        if (importFields) {
            // Import fields
            state.fields = configData.fields.map((field, index) => ({
                ...field,
                id: `imported_field_${index}`,
                selected: true
            }));

            // Re-render field list
            renderFieldList();
        }

        if (importPrompts && configData.prompts) {
            state.systemPrompt = configData.prompts.systemPrompt || '';
            state.executionTemplate = configData.prompts.executionTemplate || '';

            document.getElementById('systemPrompt').value = state.systemPrompt;
            document.getElementById('executionTemplate').value = state.executionTemplate;

            // Update highlighting
            highlightPromptVariables('systemPrompt');
            highlightPromptVariables('executionTemplate');

            // Reanalyze quality
            analyzePromptQuality();
        }

        closeImportModal();
        showToast('Configuration imported successfully!', 'success');

        // Log import event
        logAnalyticsEvent('import_config', {
            toolName: configData.tool.name,
            fieldCount: configData.fields?.length || 0,
            method: importState.method
        });

        // Update UI if we're not on step 1
        updateStepProgress();

    } catch (error) {
        console.error('Import error:', error);
        showImportError('Import failed: ' + error.message);
    }
}

/**
 * Log analytics event
 */
function logAnalyticsEvent(eventName, data) {
    // This would normally send to backend analytics endpoint
    console.log('Analytics Event:', eventName, data);

    // Could also send to backend
    if (state.projectId) {
        fetch(getApiUrl('/pe2/analytics/event'), {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({
                projectId: state.projectId,
                eventName,
                eventData: data,
                timestamp: new Date().toISOString()
            })
        }).catch(err => console.error('Failed to log analytics:', err));
    }
}

/**
 * Save PDF to user's My Files directory
 */
async function savePdfToMyFiles(filename, downloadUrl, fileSize) {
    showLoading('Saving PDF to My Files...');

    try {
        // Get file size from the result if not passed
        const size = fileSize || (await fetch(getApiUrl(downloadUrl), {
            method: 'HEAD',
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        }).then(r => parseInt(r.headers.get('content-length')) || 0));

        // Create database reference to the PE2 PDF
        const response = await fetch(getApiUrl('/storage/save-pe2-pdf'), {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({
                filename,
                projectId: state.projectId,
                projectName: state.toolData?.name || 'PE2 Tool',
                fileSize: size,
                source: 'pe2-test'
            })
        });

        const data = await response.json();

        hideLoading();

        if (data.success) {
            showToast('PDF saved to My Files successfully!', 'success');

            // Show notification with link to My Files
            const notification = document.createElement('div');
            notification.className = 'fixed bottom-4 right-4 bg-white border-2 border-purple-500 rounded-lg shadow-xl p-4 z-50 max-w-sm animate-slide-in';
            notification.innerHTML = `
                <div class="flex items-start gap-3">
                    <i class="fas fa-check-circle text-green-600 text-2xl"></i>
                    <div class="flex-1">
                        <p class="font-semibold text-gray-900">Saved to My Files!</p>
                        <p class="text-sm text-gray-600 mb-2">${filename}</p>
                        <a href="/my-files.html"
                           class="text-sm text-purple-600 hover:text-purple-700 font-semibold">
                            View in My Files →
                        </a>
                    </div>
                    <button onclick="this.parentElement.parentElement.remove()"
                            class="text-gray-400 hover:text-gray-600">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
            `;
            document.body.appendChild(notification);

            // Auto-remove after 5 seconds
            setTimeout(() => {
                if (notification.parentElement) {
                    notification.remove();
                }
            }, 5000);

        } else {
            showToast('Failed to save PDF: ' + (data.message || 'Unknown error'), 'error');
        }

    } catch (error) {
        console.error('Save PDF error:', error);
        hideLoading();
        showToast('Failed to save PDF: ' + error.message, 'error');
    }
}

// ========================================
// Deployment Prompt Functions
// ========================================

/**
 * Show deployment prompt after tool creation
 */
function showDeploymentPrompt(project) {
    const modal = document.createElement('div');
    modal.id = 'deploymentPromptModal';
    modal.className = 'fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4';

    const suggestedSubdomain = generateSubdomainSuggestion(project.name);

    modal.innerHTML = `
        <div class="bg-white rounded-2xl p-8 max-w-lg w-full shadow-2xl transform">
            <div class="text-center mb-6">
                <div class="w-20 h-20 mx-auto mb-4 bg-gradient-to-br from-green-400 to-emerald-500 rounded-full flex items-center justify-center">
                    <i class="fas fa-check text-4xl text-white"></i>
                </div>
                <h2 class="text-3xl font-bold text-gray-900 mb-2">
                    🎉 Tool Created Successfully!
                </h2>
                <p class="text-gray-600">
                    <strong>${project.name}</strong> is ready to deploy
                </p>
            </div>

            <div class="bg-gradient-to-r from-purple-50 to-indigo-50 border-2 border-purple-200 rounded-xl p-6 mb-6">
                <h3 class="font-bold text-gray-900 mb-3 flex items-center">
                    <i class="fas fa-rocket text-purple-600 mr-2"></i>
                    Deploy Your Tool Now
                </h3>
                <p class="text-sm text-gray-700 mb-4">
                    Make your AI tool accessible on a custom subdomain in seconds!
                </p>

                <label class="block text-sm font-semibold text-gray-700 mb-2">Choose Your Subdomain:</label>
                <div class="flex items-center mb-2">
                    <input type="text" id="deploySubdomainInput"
                           placeholder="${suggestedSubdomain}"
                           value="${suggestedSubdomain}"
                           class="flex-1 px-4 py-3 border-2 border-purple-300 rounded-l-lg focus:outline-none focus:ring-2 focus:ring-purple-500 font-mono"
                           pattern="[a-z0-9\\-]+"
                           onkeyup="validateDeploySubdomain()">
                    <div class="bg-gray-100 px-4 py-3 border-2 border-l-0 border-purple-300 rounded-r-lg text-sm text-gray-600 font-mono">
                        .tool.prompt-machine.com
                    </div>
                </div>
                <p id="deploySubdomainValidation" class="text-xs mt-2"></p>

                <div class="mt-4 p-3 bg-blue-50 rounded-lg text-xs text-blue-800">
                    <i class="fas fa-info-circle mr-1"></i>
                    Your tool will be accessible at: <strong class="font-mono">https://<span id="previewSubdomain">${suggestedSubdomain}</span>.tool.prompt-machine.com</strong>
                </div>
            </div>

            <div class="flex gap-3">
                <button onclick="skipDeployment()"
                        class="flex-1 px-6 py-3 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition font-semibold">
                    <i class="fas fa-times mr-2"></i>Deploy Later
                </button>
                <button onclick="deployNow(${project.id})"
                        id="deployNowBtn"
                        class="flex-1 px-6 py-3 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-lg hover:from-purple-700 hover:to-indigo-700 transition font-semibold shadow-lg">
                    <i class="fas fa-rocket mr-2"></i>Deploy Now!
                </button>
            </div>
        </div>
    `;

    document.body.appendChild(modal);
    setTimeout(() => document.getElementById('deploySubdomainInput')?.select(), 100);
}

function generateSubdomainSuggestion(toolName) {
    return toolName
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
        .substring(0, 50);
}

function validateDeploySubdomain() {
    const input = document.getElementById('deploySubdomainInput');
    const validation = document.getElementById('deploySubdomainValidation');
    const preview = document.getElementById('previewSubdomain');
    const deployBtn = document.getElementById('deployNowBtn');

    if (!input || !validation || !preview || !deployBtn) return;

    const subdomain = input.value.toLowerCase();
    input.value = subdomain;
    preview.textContent = subdomain;

    const regex = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

    if (!subdomain) {
        validation.innerHTML = '<span class="text-gray-500"><i class="fas fa-exclamation-circle mr-1"></i>Please enter a subdomain</span>';
        deployBtn.disabled = true;
        return;
    }

    if (!regex.test(subdomain)) {
        validation.innerHTML = '<span class="text-red-600"><i class="fas fa-times-circle mr-1"></i>Invalid format. Use lowercase letters, numbers, and hyphens only.</span>';
        deployBtn.disabled = true;
        return;
    }

    if (subdomain.length < 3) {
        validation.innerHTML = '<span class="text-red-600"><i class="fas fa-times-circle mr-1"></i>Subdomain must be at least 3 characters</span>';
        deployBtn.disabled = true;
        return;
    }

    validation.innerHTML = '<span class="text-green-600"><i class="fas fa-check-circle mr-1"></i>Subdomain available!</span>';
    deployBtn.disabled = false;
}

async function deployNow(projectId) {
    const subdomain = document.getElementById('deploySubdomainInput').value.toLowerCase();
    const deployBtn = document.getElementById('deployNowBtn');

    if (!subdomain) {
        showToast('Please enter a subdomain', 'error');
        return;
    }

    deployBtn.disabled = true;
    deployBtn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Deploying...';

    try {
        const response = await fetch(getApiUrl(`/pe2/projects/${projectId}/deploy`), {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({ subdomain })
        });

        const data = await response.json();

        if (!data.success) {
            throw new Error(data.message || 'Deployment failed');
        }

        showDeploymentSuccess(data.data);

    } catch (error) {
        console.error('Deployment error:', error);
        showToast('Deployment failed: ' + error.message, 'error');
        deployBtn.disabled = false;
        deployBtn.innerHTML = '<i class="fas fa-rocket mr-2"></i>Deploy Now!';
    }
}

function showDeploymentSuccess(deploymentData) {
    const modal = document.getElementById('deploymentPromptModal');
    if (modal) modal.remove();

    const successModal = document.createElement('div');
    successModal.className = 'fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4';
    successModal.innerHTML = `
        <div class="bg-white rounded-2xl p-8 max-w-lg w-full shadow-2xl">
            <div class="text-center mb-6">
                <div class="w-20 h-20 mx-auto mb-4 bg-gradient-to-br from-green-400 to-emerald-500 rounded-full flex items-center justify-center animate-pulse">
                    <i class="fas fa-rocket text-4xl text-white"></i>
                </div>
                <h2 class="text-3xl font-bold text-gray-900 mb-2">
                    🎉 Deployment Successful!
                </h2>
                <p class="text-gray-600">Your AI tool is now live and accessible</p>
            </div>

            <div class="bg-gradient-to-r from-green-50 to-emerald-50 border-2 border-green-300 rounded-xl p-6 mb-6">
                <h3 class="font-bold text-gray-900 mb-3 flex items-center">
                    <i class="fas fa-link text-green-600 mr-2"></i>
                    Your Tool URL
                </h3>
                <div class="flex items-center gap-2 mb-4">
                    <input type="text" id="deployedUrl" readonly
                           value="${deploymentData.url}"
                           class="flex-1 px-4 py-3 border-2 border-green-300 rounded-lg bg-white font-mono text-sm">
                    <button onclick="copyDeploymentUrl()"
                            class="px-4 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition">
                        <i class="fas fa-copy"></i>
                    </button>
                </div>
                <div class="flex gap-2">
                    <a href="${deploymentData.url}" target="_blank"
                       class="flex-1 text-center bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 transition font-semibold">
                        <i class="fas fa-external-link-alt mr-2"></i>Open Tool
                    </a>
                    <button onclick="shareDeployedTool('${deploymentData.url}')"
                            class="flex-1 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition font-semibold">
                        <i class="fas fa-share-alt mr-2"></i>Share
                    </button>
                </div>
            </div>

            <div class="text-center">
                <button onclick="closeSuccessAndRedirect()"
                        class="px-8 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition font-semibold">
                    <i class="fas fa-check mr-2"></i>Done - Go to Manager
                </button>
            </div>
        </div>
    `;

    document.body.appendChild(successModal);
    setTimeout(() => document.getElementById('deployedUrl')?.select(), 100);
}

function copyDeploymentUrl() {
    const urlInput = document.getElementById('deployedUrl');
    if (urlInput) {
        urlInput.select();
        document.execCommand('copy');
        showToast('URL copied to clipboard!', 'success');
    }
}

function shareDeployedTool(url) {
    if (navigator.share) {
        navigator.share({
            title: 'Check out my AI tool!',
            text: 'I just created this AI tool with Prompt Machine',
            url: url
        }).catch(err => console.log('Share failed:', err));
    } else {
        copyDeploymentUrl();
        showToast('URL copied! Share it with your audience.', 'success');
    }
}

function skipDeployment() {
    const modal = document.getElementById('deploymentPromptModal');
    if (modal) modal.remove();
    window.location.href = '/pe2/manager.html';
}

function closeSuccessAndRedirect() {
    window.location.href = '/pe2/manager.html';
}
