class ToolPreview {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        this.toolData = null;
        this.viewMode = 'desktop';
        this.sampleData = {};
    }

    init() {
        if (!this.container) {
            console.error('Tool preview container not found');
            return;
        }
        this.render();
    }

    setToolData(toolData) {
        this.toolData = toolData;
        this.render();
    }

    render() {
        if (!this.container) return;

        this.container.innerHTML = `
            <div class="bg-white rounded-lg border border-gray-200 overflow-hidden">
                <div class="border-b border-gray-200 px-4 py-3 flex items-center justify-between bg-gray-50">
                    <h3 class="font-semibold text-gray-900">Live Preview</h3>
                    <div class="flex items-center space-x-2">
                        <button onclick="toolPreview.setViewMode('mobile')" class="px-3 py-1 text-sm ${this.viewMode === 'mobile' ? 'bg-purple-100 text-purple-700' : 'text-gray-600 hover:bg-gray-100'} rounded">
                            <i class="fas fa-mobile-alt"></i>
                        </button>
                        <button onclick="toolPreview.setViewMode('desktop')" class="px-3 py-1 text-sm ${this.viewMode === 'desktop' ? 'bg-purple-100 text-purple-700' : 'text-gray-600 hover:bg-gray-100'} rounded">
                            <i class="fas fa-desktop"></i>
                        </button>
                        <button onclick="toolPreview.testWithSampleData()" class="px-3 py-1 text-sm bg-green-100 text-green-700 rounded hover:bg-green-200">
                            <i class="fas fa-play mr-1"></i>Test
                        </button>
                    </div>
                </div>
                
                <div class="p-4 ${this.viewMode === 'mobile' ? 'max-w-sm mx-auto' : ''}">
                    ${this.renderPreview()}
                </div>
            </div>
        `;
    }

    renderPreview() {
        if (!this.toolData || !this.toolData.fields || this.toolData.fields.length === 0) {
            return `
                <div class="text-center py-12">
                    <i class="fas fa-eye-slash text-4xl text-gray-300 mb-3"></i>
                    <p class="text-gray-500">No fields to preview yet</p>
                    <p class="text-sm text-gray-400 mt-1">Add some fields to see the preview</p>
                </div>
            `;
        }

        return `
            <div class="space-y-4">
                <div class="mb-6">
                    <h2 class="text-2xl font-bold text-gray-900">${this.toolData.name || 'Tool Preview'}</h2>
                    ${this.toolData.description ? `<p class="text-gray-600 mt-2">${this.toolData.description}</p>` : ''}
                </div>

                ${this.toolData.fields.map(field => this.renderField(field)).join('')}

                ${this.toolData.enableCalculations ? `
                    <div class="border-t pt-4 mt-6">
                        <button onclick="toolPreview.calculateResults()" class="w-full px-6 py-3 bg-gradient-to-r from-purple-600 to-blue-600 text-white font-semibold rounded-lg hover:shadow-lg transition">
                            <i class="fas fa-calculator mr-2"></i>Calculate Results
                        </button>
                    </div>
                ` : `
                    <div class="border-t pt-4 mt-6">
                        <button onclick="toolPreview.submitForm()" class="w-full px-6 py-3 bg-gradient-to-r from-purple-600 to-blue-600 text-white font-semibold rounded-lg hover:shadow-lg transition">
                            <i class="fas fa-paper-plane mr-2"></i>Submit
                        </button>
                    </div>
                `}

                <div id="previewResults" class="hidden mt-6"></div>
            </div>
        `;
    }

    renderField(field) {
        const fieldId = `preview_${field.id}`;
        const isLocked = field.isPremium && !this.hasAccess(field);

        if (isLocked) {
            return `
                <div class="relative">
                    <div class="opacity-50 pointer-events-none">
                        ${this.renderFieldInput(field, fieldId)}
                    </div>
                    <div class="absolute inset-0 flex items-center justify-center bg-white bg-opacity-90">
                        <div class="text-center p-4">
                            <i class="fas fa-lock text-3xl text-purple-600 mb-2"></i>
                            <p class="font-semibold text-gray-900">Premium Field</p>
                            <p class="text-sm text-gray-600 mt-1">Upgrade to access this field</p>
                            <button class="mt-3 px-4 py-2 bg-purple-600 text-white rounded-lg text-sm hover:bg-purple-700">
                                Upgrade Now
                            </button>
                        </div>
                    </div>
                </div>
            `;
        }

        return this.renderFieldInput(field, fieldId);
    }

    renderFieldInput(field, fieldId) {
        const required = field.required ? '<span class="text-red-500">*</span>' : '';
        
        let inputHtml = '';
        
        switch (field.type) {
            case 'text':
                inputHtml = `<input type="text" id="${fieldId}" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500" placeholder="${field.placeholder || ''}" ${field.required ? 'required' : ''}>`;
                break;
            
            case 'textarea':
                inputHtml = `<textarea id="${fieldId}" rows="4" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500" placeholder="${field.placeholder || ''}" ${field.required ? 'required' : ''}></textarea>`;
                break;
            
            case 'number':
                inputHtml = `<input type="number" id="${fieldId}" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500" placeholder="${field.placeholder || ''}" ${field.required ? 'required' : ''}>`;
                break;
            
            case 'select':
                inputHtml = `
                    <select id="${fieldId}" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500" ${field.required ? 'required' : ''}>
                        <option value="">Select an option</option>
                        ${(field.choices || []).map(choice => `<option value="${choice.value}">${choice.label}</option>`).join('')}
                    </select>
                `;
                break;
            
            case 'multiselect':
                inputHtml = `
                    <select id="${fieldId}" multiple class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500" ${field.required ? 'required' : ''}>
                        ${(field.choices || []).map(choice => `<option value="${choice.value}">${choice.label}</option>`).join('')}
                    </select>
                `;
                break;
            
            case 'checkbox':
                inputHtml = `
                    <div class="space-y-2">
                        ${(field.choices || []).map((choice, i) => `
                            <label class="flex items-center">
                                <input type="checkbox" id="${fieldId}_${i}" value="${choice.value}" class="mr-2">
                                <span>${choice.label}</span>
                            </label>
                        `).join('')}
                    </div>
                `;
                break;
            
            case 'radio':
                inputHtml = `
                    <div class="space-y-2">
                        ${(field.choices || []).map((choice, i) => `
                            <label class="flex items-center">
                                <input type="radio" name="${fieldId}" id="${fieldId}_${i}" value="${choice.value}" class="mr-2" ${field.required && i === 0 ? 'required' : ''}>
                                <span>${choice.label}</span>
                            </label>
                        `).join('')}
                    </div>
                `;
                break;
            
            case 'date':
                inputHtml = `<input type="date" id="${fieldId}" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500" ${field.required ? 'required' : ''}>`;
                break;
            
            case 'scale':
                inputHtml = `
                    <div class="flex items-center space-x-2">
                        <span class="text-sm text-gray-600">1</span>
                        <input type="range" id="${fieldId}" min="1" max="10" step="1" class="flex-1" ${field.required ? 'required' : ''}>
                        <span class="text-sm text-gray-600">10</span>
                        <span id="${fieldId}_value" class="ml-2 w-8 text-center font-semibold text-purple-600">5</span>
                    </div>
                `;
                break;
            
            default:
                inputHtml = `<input type="text" id="${fieldId}" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500" placeholder="${field.placeholder || ''}">`;
        }

        return `
            <div class="mb-4">
                <label class="block text-sm font-medium text-gray-700 mb-2">
                    ${field.label} ${required}
                    ${field.isPremium ? '<span class="ml-2 text-xs bg-purple-100 text-purple-700 px-2 py-1 rounded">Premium</span>' : ''}
                </label>
                ${inputHtml}
                ${field.helpText ? `<p class="mt-1 text-sm text-gray-500">${field.helpText}</p>` : ''}
            </div>
        `;
    }

    setViewMode(mode) {
        this.viewMode = mode;
        this.render();
    }

    testWithSampleData() {
        if (!this.toolData || !this.toolData.fields) return;

        this.toolData.fields.forEach(field => {
            const fieldId = `preview_${field.id}`;
            const element = document.getElementById(fieldId);
            
            if (!element) return;

            switch (field.type) {
                case 'text':
                    element.value = 'Sample text input';
                    break;
                case 'textarea':
                    element.value = 'This is a sample textarea content for testing purposes.';
                    break;
                case 'number':
                    element.value = '42';
                    break;
                case 'select':
                    if (field.choices && field.choices.length > 0) {
                        element.value = field.choices[0].value;
                    }
                    break;
                case 'date':
                    element.value = new Date().toISOString().split('T')[0];
                    break;
                case 'scale':
                    element.value = '7';
                    break;
            }
        });

        this.showNotification('Sample data loaded!', 'success');
    }

    async calculateResults() {
        const responses = this.collectFormData();
        
        if (!responses || Object.keys(responses).length === 0) {
            this.showNotification('Please fill in the form', 'warning');
            return;
        }

        const resultsDiv = document.getElementById('previewResults');
        if (resultsDiv) {
            resultsDiv.innerHTML = `
                <div class="bg-gradient-to-r from-purple-50 to-blue-50 rounded-lg p-6">
                    <h3 class="font-bold text-lg mb-4">Calculation Results</h3>
                    <div class="grid grid-cols-2 gap-4">
                        <div class="text-center">
                            <div class="text-3xl font-bold text-purple-600">75</div>
                            <div class="text-sm text-gray-600">Score</div>
                        </div>
                        <div class="text-center">
                            <div class="text-3xl font-bold text-blue-600">High</div>
                            <div class="text-sm text-gray-600">Level</div>
                        </div>
                    </div>
                    <p class="mt-4 text-sm text-gray-600">
                        <i class="fas fa-info-circle mr-1"></i>
                        This is a preview calculation. Actual results will be computed by the AI engine.
                    </p>
                </div>
            `;
            resultsDiv.classList.remove('hidden');
        }
    }

    submitForm() {
        const responses = this.collectFormData();
        
        if (!responses || Object.keys(responses).length === 0) {
            this.showNotification('Please fill in the form', 'warning');
            return;
        }

        this.showNotification('Form submitted successfully (Preview Mode)', 'success');
        
        const resultsDiv = document.getElementById('previewResults');
        if (resultsDiv) {
            resultsDiv.innerHTML = `
                <div class="bg-green-50 border border-green-200 rounded-lg p-6">
                    <div class="flex items-start">
                        <i class="fas fa-check-circle text-green-500 text-2xl mr-3"></i>
                        <div>
                            <h3 class="font-bold text-green-900">Success!</h3>
                            <p class="text-green-700 mt-1">Your form has been submitted successfully.</p>
                            <p class="text-sm text-green-600 mt-2">In the live version, AI will process your inputs and generate a response.</p>
                        </div>
                    </div>
                </div>
            `;
            resultsDiv.classList.remove('hidden');
        }
    }

    collectFormData() {
        const data = {};
        
        if (!this.toolData || !this.toolData.fields) return data;

        this.toolData.fields.forEach(field => {
            const fieldId = `preview_${field.id}`;
            const element = document.getElementById(fieldId);
            
            if (element) {
                if (field.type === 'checkbox') {
                    const checkboxes = document.querySelectorAll(`input[id^="${fieldId}_"]:checked`);
                    data[field.name] = Array.from(checkboxes).map(cb => cb.value);
                } else if (field.type === 'multiselect') {
                    const selectedOptions = Array.from(element.selectedOptions);
                    data[field.name] = selectedOptions.map(opt => opt.value);
                } else {
                    data[field.name] = element.value;
                }
            }
        });

        return data;
    }

    hasAccess(field) {
        return !field.isPremium;
    }

    showNotification(message, type = 'info') {
        const notification = document.createElement('div');
        notification.className = `fixed top-4 right-4 z-50 max-w-sm p-4 rounded-lg shadow-lg transition-all duration-300 ${
            type === 'success' ? 'bg-green-50 border border-green-200 text-green-800' :
            type === 'error' ? 'bg-red-50 border border-red-200 text-red-800' :
            type === 'warning' ? 'bg-yellow-50 border border-yellow-200 text-yellow-800' :
            'bg-blue-50 border border-blue-200 text-blue-800'
        }`;
        
        notification.innerHTML = `
            <div class="flex items-start">
                <i class="fas fa-${type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : type === 'warning' ? 'exclamation-triangle' : 'info-circle'} mt-0.5 mr-3"></i>
                <div class="flex-1">
                    <p class="font-medium">${message}</p>
                </div>
                <button onclick="this.parentElement.parentElement.remove()" class="ml-4 text-gray-400 hover:text-gray-600">
                    <i class="fas fa-times"></i>
                </button>
            </div>
        `;
        
        document.body.appendChild(notification);
        
        setTimeout(() => {
            notification.style.opacity = '0';
            setTimeout(() => notification.remove(), 300);
        }, 5000);
    }
}

if (typeof window !== 'undefined') {
    window.ToolPreview = ToolPreview;
}
