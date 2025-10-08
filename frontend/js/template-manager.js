class TemplateManager {
    constructor() {
        this.templates = [];
        this.selectedTemplate = null;
        this.onTemplateSelect = null;
        this.filters = {
            category: null,
            complexity: null,
            premium: null
        };
    }

    async loadTemplates(filters = {}) {
        try {
            const token = localStorage.getItem('token');
            if (!token) {
                throw new Error('Authentication required');
            }

            const params = new URLSearchParams();
            if (filters.category) params.append('category', filters.category);
            if (filters.complexity) params.append('complexity', filters.complexity);
            if (filters.premium !== undefined) params.append('premium', filters.premium);

            const url = `/api/prompt-engineer/v2/templates${params.toString() ? '?' + params.toString() : ''}`;
            
            const response = await fetch(url, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (!response.ok) {
                throw new Error('Failed to load templates');
            }

            const result = await response.json();
            this.templates = result.data.templates || [];
            
            return result.data;

        } catch (error) {
            console.error('Template loading error:', error);
            throw error;
        }
    }

    renderTemplateGrid(containerId, templates = null) {
        const container = document.getElementById(containerId);
        if (!container) return;

        const templatesToRender = templates || this.templates;

        if (templatesToRender.length === 0) {
            container.innerHTML = `
                <div class="text-center py-12">
                    <i class="fas fa-folder-open text-4xl text-gray-300 mb-3"></i>
                    <p class="text-gray-500">No templates found</p>
                    <p class="text-sm text-gray-400 mt-1">Try adjusting your filters</p>
                </div>
            `;
            return;
        }

        container.innerHTML = `
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                ${templatesToRender.map(template => this.renderTemplateCard(template)).join('')}
            </div>
        `;
    }

    renderTemplateCard(template) {
        const categoryIcons = {
            assessment: 'fa-clipboard-check',
            creative: 'fa-pen-fancy',
            utility: 'fa-tools',
            business: 'fa-briefcase',
            educational: 'fa-graduation-cap'
        };

        const categoryColors = {
            assessment: 'purple',
            creative: 'blue',
            utility: 'green',
            business: 'indigo',
            educational: 'yellow'
        };

        const icon = categoryIcons[template.category] || 'fa-file';
        const color = categoryColors[template.category] || 'gray';

        return `
            <div class="bg-white rounded-lg border border-gray-200 hover:shadow-lg transition-all duration-200 overflow-hidden cursor-pointer" 
                 onclick="templateManager.selectTemplate('${template.id}')">
                <div class="p-6">
                    <div class="flex items-start justify-between mb-4">
                        <div class="flex items-center">
                            <div class="w-12 h-12 bg-${color}-100 rounded-lg flex items-center justify-center mr-3">
                                <i class="fas ${icon} text-${color}-600 text-xl"></i>
                            </div>
                            <div>
                                <h3 class="font-semibold text-gray-900">${template.name}</h3>
                                <p class="text-xs text-${color}-600 capitalize">${template.category}</p>
                            </div>
                        </div>
                        ${template.is_premium ? '<span class="text-xs bg-purple-100 text-purple-700 px-2 py-1 rounded">Premium</span>' : ''}
                    </div>
                    
                    <p class="text-sm text-gray-600 mb-4 line-clamp-2">${template.description || 'No description available'}</p>
                    
                    <div class="flex items-center justify-between text-xs text-gray-500 mb-4">
                        <span class="flex items-center">
                            <i class="fas fa-layer-group mr-1"></i>
                            Level ${template.complexity_level}
                        </span>
                        <span class="flex items-center">
                            <i class="fas fa-users mr-1"></i>
                            ${template.usage_count || 0} uses
                        </span>
                    </div>
                    
                    <button onclick="event.stopPropagation(); templateManager.useTemplate('${template.id}')" 
                            class="w-full px-4 py-2 bg-${color}-600 text-white rounded-lg hover:bg-${color}-700 transition">
                        <i class="fas fa-magic mr-2"></i>Use Template
                    </button>
                </div>
            </div>
        `;
    }

    renderTemplateFilters(containerId) {
        const container = document.getElementById(containerId);
        if (!container) return;

        container.innerHTML = `
            <div class="bg-white rounded-lg border border-gray-200 p-4">
                <h3 class="font-semibold text-gray-900 mb-4">Filter Templates</h3>
                
                <div class="space-y-4">
                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-2">Category</label>
                        <select id="templateCategoryFilter" class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500" onchange="templateManager.applyFilters()">
                            <option value="">All Categories</option>
                            <option value="assessment">Assessment</option>
                            <option value="creative">Creative</option>
                            <option value="utility">Utility</option>
                            <option value="business">Business</option>
                            <option value="educational">Educational</option>
                        </select>
                    </div>
                    
                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-2">Max Complexity</label>
                        <select id="templateComplexityFilter" class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500" onchange="templateManager.applyFilters()">
                            <option value="">Any Level</option>
                            <option value="1">Level 1 (Simple)</option>
                            <option value="2">Level 2</option>
                            <option value="3">Level 3</option>
                            <option value="4">Level 4</option>
                            <option value="5">Level 5 (Complex)</option>
                        </select>
                    </div>
                    
                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-2">Access</label>
                        <select id="templatePremiumFilter" class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500" onchange="templateManager.applyFilters()">
                            <option value="">All Templates</option>
                            <option value="false">Free Only</option>
                            <option value="true">Premium Only</option>
                        </select>
                    </div>
                    
                    <button onclick="templateManager.resetFilters()" class="w-full px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition">
                        <i class="fas fa-undo mr-2"></i>Reset Filters
                    </button>
                </div>
            </div>
        `;
    }

    async applyFilters() {
        const category = document.getElementById('templateCategoryFilter')?.value || null;
        const complexity = document.getElementById('templateComplexityFilter')?.value || null;
        const premium = document.getElementById('templatePremiumFilter')?.value || null;

        this.filters = {
            category: category || null,
            complexity: complexity || null,
            premium: premium || null
        };

        const data = await this.loadTemplates(this.filters);
        this.renderTemplateGrid('templatesContainer', data.templates);
    }

    resetFilters() {
        document.getElementById('templateCategoryFilter').value = '';
        document.getElementById('templateComplexityFilter').value = '';
        document.getElementById('templatePremiumFilter').value = '';
        
        this.filters = {
            category: null,
            complexity: null,
            premium: null
        };

        this.applyFilters();
    }

    selectTemplate(templateId) {
        this.selectedTemplate = this.templates.find(t => t.id === templateId);
        
        if (this.onTemplateSelect && this.selectedTemplate) {
            this.onTemplateSelect(this.selectedTemplate);
        }
    }

    async useTemplate(templateId) {
        const template = this.templates.find(t => t.id === templateId);
        
        if (!template) {
            this.showNotification('Template not found', 'error');
            return;
        }

        if (template.is_premium && !this.hasAccess()) {
            this.showUpgradePrompt(template);
            return;
        }

        this.selectTemplate(templateId);
        this.showNotification(`Applied template: ${template.name}`, 'success');

        if (this.onTemplateSelect) {
            this.onTemplateSelect(template);
        }
    }

    hasAccess() {
        return true;
    }

    showUpgradePrompt(template) {
        const modal = document.createElement('div');
        modal.className = 'fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4';
        modal.innerHTML = `
            <div class="bg-white rounded-lg max-w-md w-full p-6">
                <div class="text-center">
                    <div class="w-16 h-16 bg-purple-100 rounded-full flex items-center justify-center mx-auto mb-4">
                        <i class="fas fa-crown text-purple-600 text-2xl"></i>
                    </div>
                    <h3 class="text-xl font-bold text-gray-900 mb-2">Premium Template</h3>
                    <p class="text-gray-600 mb-6">${template.name} is a premium template. Upgrade your plan to access advanced templates and features.</p>
                    
                    <div class="space-y-3">
                        <a href="/user/billing.html" class="block w-full px-6 py-3 bg-gradient-to-r from-purple-600 to-blue-600 text-white font-semibold rounded-lg hover:shadow-lg transition">
                            <i class="fas fa-arrow-up mr-2"></i>Upgrade Now
                        </a>
                        <button onclick="this.closest('.fixed').remove()" class="w-full px-6 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">
                            Maybe Later
                        </button>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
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

    getTemplatesByCategory(category) {
        return this.templates.filter(t => t.category === category);
    }

    getTemplate(templateId) {
        return this.templates.find(t => t.id === templateId);
    }
}

if (typeof window !== 'undefined') {
    window.TemplateManager = TemplateManager;
}
