// InstaVibe Template Gallery Component
// Displays available templates with filtering and search

class TemplateGallery {
    constructor() {
        this.templates = [];
        this.filteredTemplates = [];
        this.selectedCategory = 'all';
        this.searchQuery = '';
    }

    async init() {
        await this.loadTemplates();
        this.render();
        this.attachEventListeners();
    }

    async loadTemplates() {
        try {
            // Use fetch directly since smartFetch may not be available
            const token = localStorage.getItem('token');
            const response = await fetch(`${getApiUrl()}/instavibe/templates`, {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }

            const data = await response.json();

            if (data.success) {
                this.templates = data.templates || [];
                this.filteredTemplates = this.templates;
                return true;
            }
        } catch (error) {
            console.error('Failed to load templates:', error);
            // Don't show notification if function doesn't exist, just log error
            if (typeof showNotification === 'function') {
                showNotification('Failed to load templates', 'error');
            }
        }
        return false;
    }

    filterTemplates() {
        this.filteredTemplates = this.templates.filter(template => {
            const matchesCategory = this.selectedCategory === 'all' ||
                                   template.category === this.selectedCategory;

            const matchesSearch = !this.searchQuery ||
                                 template.name.toLowerCase().includes(this.searchQuery.toLowerCase()) ||
                                 template.description?.toLowerCase().includes(this.searchQuery.toLowerCase()) ||
                                 (template.tags && template.tags.some(tag =>
                                     tag.toLowerCase().includes(this.searchQuery.toLowerCase())
                                 ));

            return matchesCategory && matchesSearch;
        });

        this.renderTemplates();
    }

    getCategories() {
        const categories = new Set(this.templates.map(t => t.category).filter(Boolean));
        return ['all', ...Array.from(categories)];
    }

    getCategoryIcon(category) {
        const icons = {
            'productivity': 'fas fa-tasks',
            'calculator': 'fas fa-calculator',
            'utilities': 'fas fa-tools',
            'finance': 'fas fa-dollar-sign',
            'health': 'fas fa-heartbeat',
            'security': 'fas fa-lock',
            'design': 'fas fa-palette',
            'writing': 'fas fa-pen',
            'math': 'fas fa-square-root-alt',
            'game': 'fas fa-gamepad',
            'creative': 'fas fa-paint-brush',
            'visualization': 'fas fa-chart-line'
        };
        return icons[category] || 'fas fa-cube';
    }

    getDifficultyColor(difficulty) {
        const colors = {
            'easy': 'bg-green-100 text-green-800',
            'medium': 'bg-yellow-100 text-yellow-800',
            'hard': 'bg-red-100 text-red-800'
        };
        return colors[difficulty] || 'bg-gray-100 text-gray-800';
    }

    render() {
        const container = document.getElementById('template-gallery-container');
        if (!container) return;

        const categories = this.getCategories();

        container.innerHTML = `
            <div class="bg-white rounded-lg shadow-lg p-6">
                <!-- Header -->
                <div class="flex items-center justify-between mb-6">
                    <div>
                        <h2 class="text-2xl font-bold text-gray-900">
                            <i class="fas fa-th-large text-purple-600 mr-2"></i>
                            Template Gallery
                        </h2>
                        <p class="text-gray-600 text-sm mt-1">
                            Choose from ${this.templates.length} pre-built templates to get started quickly
                        </p>
                    </div>
                    <button onclick="templateGallery.close()" class="text-gray-400 hover:text-gray-600">
                        <i class="fas fa-times text-2xl"></i>
                    </button>
                </div>

                <!-- Search and Filter -->
                <div class="mb-6 space-y-4">
                    <!-- Search Bar -->
                    <div class="relative">
                        <input
                            type="text"
                            id="template-search"
                            placeholder="Search templates..."
                            class="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                        />
                        <i class="fas fa-search absolute left-3 top-3 text-gray-400"></i>
                    </div>

                    <!-- Category Filter -->
                    <div class="flex flex-wrap gap-2">
                        ${categories.map(cat => `
                            <button
                                onclick="templateGallery.selectCategory('${cat}')"
                                class="px-4 py-2 rounded-lg transition-all ${
                                    this.selectedCategory === cat
                                        ? 'bg-purple-600 text-white'
                                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                                }"
                            >
                                ${cat === 'all' ? 'All Templates' : cat.charAt(0).toUpperCase() + cat.slice(1)}
                            </button>
                        `).join('')}
                    </div>
                </div>

                <!-- Templates Grid -->
                <div id="templates-grid" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    ${this.renderTemplatesHTML()}
                </div>

                ${this.filteredTemplates.length === 0 ? `
                    <div class="text-center py-12">
                        <i class="fas fa-search text-gray-300 text-5xl mb-4"></i>
                        <p class="text-gray-500">No templates found matching your criteria</p>
                    </div>
                ` : ''}
            </div>
        `;
    }

    renderTemplates() {
        const grid = document.getElementById('templates-grid');
        if (grid) {
            grid.innerHTML = this.renderTemplatesHTML();
        }
    }

    renderTemplatesHTML() {
        if (this.filteredTemplates.length === 0) return '';

        return this.filteredTemplates.map(template => `
            <div class="border border-gray-200 rounded-lg p-4 hover:shadow-lg transition-shadow cursor-pointer"
                 onclick="templateGallery.selectTemplate('${template.id}')">
                <!-- Header -->
                <div class="flex items-start justify-between mb-3">
                    <div class="flex items-center">
                        <div class="w-10 h-10 bg-gradient-to-br from-purple-500 to-indigo-500 rounded-lg flex items-center justify-center text-white mr-3">
                            <i class="${this.getCategoryIcon(template.category)}"></i>
                        </div>
                        <div>
                            <h3 class="font-semibold text-gray-900">${template.name}</h3>
                            ${template.difficulty_level ? `
                                <span class="text-xs px-2 py-1 rounded ${this.getDifficultyColor(template.difficulty_level)}">
                                    ${template.difficulty_level}
                                </span>
                            ` : ''}
                        </div>
                    </div>
                    ${template.is_featured ? '<i class="fas fa-star text-yellow-500"></i>' : ''}
                </div>

                <!-- Description -->
                <p class="text-sm text-gray-600 mb-3 line-clamp-2">
                    ${template.description || 'No description available'}
                </p>

                <!-- Tags -->
                ${template.tags && template.tags.length > 0 ? `
                    <div class="flex flex-wrap gap-1 mb-3">
                        ${template.tags.slice(0, 3).map(tag => `
                            <span class="text-xs px-2 py-1 bg-gray-100 text-gray-600 rounded">
                                ${tag}
                            </span>
                        `).join('')}
                        ${template.tags.length > 3 ? `
                            <span class="text-xs px-2 py-1 bg-gray-100 text-gray-600 rounded">
                                +${template.tags.length - 3}
                            </span>
                        ` : ''}
                    </div>
                ` : ''}

                <!-- Stats -->
                <div class="flex items-center justify-between text-xs text-gray-500 pt-3 border-t">
                    <span>
                        <i class="fas fa-users mr-1"></i>
                        ${template.usage_count || 0} uses
                    </span>
                    ${template.estimated_time ? `
                        <span>
                            <i class="fas fa-clock mr-1"></i>
                            ${template.estimated_time} min
                        </span>
                    ` : ''}
                </div>

                <!-- Hover Effect -->
                <div class="mt-3 text-center opacity-0 hover:opacity-100 transition-opacity">
                    <div class="bg-gradient-to-r from-purple-600 to-indigo-600 text-white py-2 rounded-lg text-sm font-semibold">
                        <i class="fas fa-rocket mr-2"></i>Use Template
                    </div>
                </div>
            </div>
        `).join('');
    }

    attachEventListeners() {
        const searchInput = document.getElementById('template-search');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                this.searchQuery = e.target.value;
                this.filterTemplates();
            });
        }
    }

    selectCategory(category) {
        this.selectedCategory = category;
        this.filterTemplates();
        this.render();
    }

    async selectTemplate(templateId) {
        const template = this.templates.find(t => t.id === templateId);
        if (!template) return;

        // Increment usage count
        try {
            await smartFetch(`${getApiUrl()}/instavibe/templates/${templateId}/use`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${getAuthToken()}`
                }
            });
        } catch (error) {
            console.log('Failed to track template usage');
        }

        // Fill in the initial request with template's conversation starter
        const initialRequest = document.getElementById('initial-request');
        if (initialRequest && template.conversation_starter) {
            initialRequest.value = template.conversation_starter;
        }

        this.close();

        // Show notification
        showNotification(`Template "${template.name}" loaded! Click "Start Building" to begin.`, 'success');
    }

    open() {
        const modal = document.getElementById('template-gallery-modal');
        if (modal) {
            modal.classList.remove('hidden');
            document.body.style.overflow = 'hidden';
        }
    }

    close() {
        const modal = document.getElementById('template-gallery-modal');
        if (modal) {
            modal.classList.add('hidden');
            document.body.style.overflow = 'auto';
        }
    }
}

// Initialize global instance
const templateGallery = new TemplateGallery();

// Load template suggestions on page load
document.addEventListener('DOMContentLoaded', async () => {
    // Load quick template suggestions
    await templateGallery.loadTemplates();

    // Display 4 featured templates in suggestions area
    const suggestionsContainer = document.getElementById('template-suggestions');
    if (suggestionsContainer && templateGallery.templates.length > 0) {
        const featured = templateGallery.templates
            .filter(t => t.is_featured)
            .slice(0, 4);

        suggestionsContainer.innerHTML = featured.map(template => `
            <button
                onclick="templateGallery.selectTemplate('${template.id}')"
                class="text-left p-3 border border-gray-200 rounded-lg hover:border-purple-500 hover:bg-purple-50 transition-all"
            >
                <div class="flex items-center mb-1">
                    <i class="${templateGallery.getCategoryIcon(template.category)} text-purple-600 mr-2 text-sm"></i>
                    <span class="font-medium text-sm">${template.name}</span>
                </div>
                <p class="text-xs text-gray-500 line-clamp-1">${template.description || ''}</p>
            </button>
        `).join('');

        // Add "View All Templates" button
        const viewAllBtn = document.createElement('button');
        viewAllBtn.className = 'col-span-2 p-3 border-2 border-dashed border-gray-300 rounded-lg hover:border-purple-500 hover:bg-purple-50 transition-all text-center text-sm font-medium text-gray-600 hover:text-purple-600';
        viewAllBtn.innerHTML = '<i class="fas fa-th mr-2"></i>View All Templates';
        viewAllBtn.onclick = () => templateGallery.open();
        suggestionsContainer.appendChild(viewAllBtn);
    }
});
