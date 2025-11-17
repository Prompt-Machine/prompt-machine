/**
 * AI Model Selector Component
 * Reusable component for selecting AI models in tools
 * Shows cost, speed, and quality tradeoffs
 */

class ModelSelector {
    constructor(options = {}) {
        this.containerId = options.containerId || 'modelSelector';
        this.onSelect = options.onSelect || (() => {});
        this.defaultModel = options.defaultModel || null;
        this.useCase = options.useCase || 'balanced';
        this.showCostEstimate = options.showCostEstimate !== false;
        this.estimatedTokens = options.estimatedTokens || { input: 1000, output: 500 };
        this.projectId = options.projectId || null;

        this.models = [];
        this.selectedModel = null;
        this.recommendations = null;
    }

    async init() {
        await this.loadModels();
        await this.loadRecommendations();
        this.render();
    }

    async loadModels() {
        try {
            const token = localStorage.getItem('token');
            const response = await fetch(getApiUrl('/ai-models/available'), {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });

            const data = await response.json();
            if (data.success) {
                this.models = data.models;
            }
        } catch (error) {
            console.error('Failed to load models:', error);
            this.models = [];
        }
    }

    async loadRecommendations() {
        try {
            const token = localStorage.getItem('token');
            const params = new URLSearchParams({
                useCase: this.useCase,
                ...(this.projectId && { projectId: this.projectId })
            });

            const response = await fetch(getApiUrl(`/ai-models/recommendations?${params}`), {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });

            const data = await response.json();
            if (data.success) {
                this.recommendations = data.recommendations;
            }
        } catch (error) {
            console.error('Failed to load recommendations:', error);
        }
    }

    render() {
        const container = document.getElementById(this.containerId);
        if (!container) return;

        // Group models by speed tier
        const modelsByTier = {
            fast: this.models.filter(m => m.speed_tier === 'fast'),
            balanced: this.models.filter(m => m.speed_tier === 'balanced'),
            best: this.models.filter(m => m.speed_tier === 'best')
        };

        let html = `
            <div class="model-selector-container">
                <div class="mb-4">
                    <h3 class="text-lg font-semibold text-gray-900 mb-2">
                        <i class="fas fa-brain text-purple-600 mr-2"></i>
                        Choose AI Model for Your Tool
                    </h3>
                    <p class="text-sm text-gray-600">
                        Select the model that best fits your needs. Consider the tradeoffs between speed, quality, and cost.
                    </p>
                </div>

                ${this.recommendations ? `
                    <div class="mb-4 p-3 bg-blue-50 rounded-lg">
                        <p class="text-sm text-blue-800">
                            <i class="fas fa-lightbulb mr-2"></i>
                            <strong>Recommended:</strong> ${this.recommendations.reason}
                        </p>
                    </div>
                ` : ''}

                <div class="space-y-4">
                    ${this.renderTier('fast', modelsByTier.fast, 'Fast & Affordable', 'green', 'fa-bolt')}
                    ${this.renderTier('balanced', modelsByTier.balanced, 'Balanced Performance', 'blue', 'fa-balance-scale')}
                    ${this.renderTier('best', modelsByTier.best, 'Maximum Quality', 'purple', 'fa-crown')}
                </div>

                ${this.showCostEstimate ? `
                    <div class="mt-4 p-3 bg-gray-50 rounded-lg">
                        <p class="text-xs text-gray-600">
                            <i class="fas fa-info-circle mr-1"></i>
                            Cost estimates based on ${this.estimatedTokens.input} input and ${this.estimatedTokens.output} output tokens per request
                        </p>
                    </div>
                ` : ''}
            </div>
        `;

        container.innerHTML = html;

        // Add event listeners
        this.attachEventListeners();

        // Select default model if provided
        if (this.defaultModel) {
            this.selectModel(this.defaultModel);
        } else if (this.recommendations?.primary) {
            this.selectModel(this.recommendations.primary);
        }
    }

    renderTier(tierName, models, tierLabel, color, icon) {
        if (models.length === 0) return '';

        return `
            <div class="border rounded-lg p-4">
                <h4 class="font-semibold text-gray-900 mb-3 flex items-center">
                    <i class="fas ${icon} text-${color}-600 mr-2"></i>
                    ${tierLabel}
                </h4>
                <div class="space-y-2">
                    ${models.map(model => this.renderModelOption(model)).join('')}
                </div>
            </div>
        `;
    }

    renderModelOption(model) {
        const isRecommended = this.recommendations?.primary === model.model_name;
        const isFallback = this.recommendations?.fallback === model.model_name;
        const totalCost = parseFloat(model.cost_per_1k_input_tokens) + parseFloat(model.cost_per_1k_output_tokens);

        // Calculate estimated cost for this specific use case
        const estimatedCost = this.calculateEstimatedCost(model);

        return `
            <label class="model-option flex items-start p-3 rounded-lg border cursor-pointer hover:bg-gray-50 transition-colors"
                   data-model="${model.model_name}">
                <input type="radio" name="modelSelection" value="${model.model_name}"
                       class="mt-1 mr-3" ${isRecommended ? 'checked' : ''}>
                <div class="flex-1">
                    <div class="flex items-start justify-between">
                        <div>
                            <div class="font-medium text-gray-900">
                                ${model.display_name}
                                ${isRecommended ? '<span class="ml-2 px-2 py-1 bg-green-100 text-green-700 text-xs rounded-full">Recommended</span>' : ''}
                                ${isFallback ? '<span class="ml-2 px-2 py-1 bg-blue-100 text-blue-700 text-xs rounded-full">Alternative</span>' : ''}
                            </div>
                            <p class="text-sm text-gray-600 mt-1">${model.description}</p>
                        </div>
                    </div>

                    <div class="mt-2 grid grid-cols-3 gap-3 text-xs">
                        <div class="flex items-center">
                            <span class="text-gray-500">Speed:</span>
                            <div class="ml-2 flex">
                                ${this.renderRating(model.speed_tier === 'fast' ? 5 : model.speed_tier === 'balanced' ? 3 : 2, 5, 'fa-bolt', 'text-green-500')}
                            </div>
                        </div>
                        <div class="flex items-center">
                            <span class="text-gray-500">Quality:</span>
                            <div class="ml-2 flex">
                                ${this.renderRating(Math.round(model.quality_score / 2), 5, 'fa-star', 'text-yellow-500')}
                            </div>
                        </div>
                        <div class="flex items-center">
                            <span class="text-gray-500">Cost:</span>
                            <span class="ml-2 font-mono text-gray-700">$${totalCost.toFixed(4)}/1k</span>
                        </div>
                    </div>

                    ${this.showCostEstimate ? `
                        <div class="mt-2 p-2 bg-gray-50 rounded text-xs">
                            <span class="text-gray-600">Estimated cost per request:</span>
                            <span class="font-mono text-gray-900 ml-1">$${estimatedCost.toFixed(5)}</span>
                            ${estimatedCost < 0.001 ? '<span class="ml-1 text-green-600">(very low)</span>' : ''}
                            ${estimatedCost > 0.01 ? '<span class="ml-1 text-orange-600">(higher cost)</span>' : ''}
                        </div>
                    ` : ''}

                    <div class="mt-2 flex flex-wrap gap-1">
                        ${model.supports_vision ? '<span class="px-2 py-1 bg-blue-50 text-blue-600 text-xs rounded">Vision</span>' : ''}
                        ${model.supports_tools ? '<span class="px-2 py-1 bg-green-50 text-green-600 text-xs rounded">Tools</span>' : ''}
                        <span class="px-2 py-1 bg-gray-50 text-gray-600 text-xs rounded">${this.formatNumber(model.context_window)} context</span>
                    </div>
                </div>
            </label>
        `;
    }

    renderRating(filled, total, icon, color) {
        let stars = '';
        for (let i = 0; i < filled; i++) {
            stars += `<i class="fas ${icon} ${color}"></i>`;
        }
        for (let i = filled; i < total; i++) {
            stars += `<i class="far ${icon} text-gray-300"></i>`;
        }
        return stars;
    }

    calculateEstimatedCost(model) {
        const inputCost = (this.estimatedTokens.input / 1000) * parseFloat(model.cost_per_1k_input_tokens);
        const outputCost = (this.estimatedTokens.output / 1000) * parseFloat(model.cost_per_1k_output_tokens);
        return inputCost + outputCost;
    }

    formatNumber(num) {
        if (num >= 1000000) {
            return (num / 1000000).toFixed(1) + 'M';
        } else if (num >= 1000) {
            return (num / 1000).toFixed(0) + 'k';
        }
        return num.toString();
    }

    attachEventListeners() {
        const container = document.getElementById(this.containerId);
        const radioButtons = container.querySelectorAll('input[name="modelSelection"]');

        radioButtons.forEach(radio => {
            radio.addEventListener('change', (e) => {
                this.selectModel(e.target.value);
            });
        });

        // Also handle clicking on the label
        const labels = container.querySelectorAll('.model-option');
        labels.forEach(label => {
            label.addEventListener('click', (e) => {
                if (e.target.tagName !== 'INPUT') {
                    const radio = label.querySelector('input[type="radio"]');
                    if (radio) {
                        radio.checked = true;
                        this.selectModel(radio.value);
                    }
                }
            });
        });
    }

    selectModel(modelName) {
        this.selectedModel = this.models.find(m => m.model_name === modelName);

        // Update UI
        const container = document.getElementById(this.containerId);
        const options = container.querySelectorAll('.model-option');
        options.forEach(option => {
            if (option.dataset.model === modelName) {
                option.classList.add('border-purple-500', 'bg-purple-50');
                option.classList.remove('border-gray-200');
            } else {
                option.classList.remove('border-purple-500', 'bg-purple-50');
                option.classList.add('border-gray-200');
            }
        });

        // Call callback
        if (this.selectedModel) {
            this.onSelect(this.selectedModel);
        }
    }

    getSelectedModel() {
        return this.selectedModel;
    }

    async estimateCostForPrompt(promptLength) {
        if (!this.selectedModel) return null;

        try {
            const token = localStorage.getItem('token');
            const response = await fetch(getApiUrl('/ai-models/estimate-cost'), {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    modelName: this.selectedModel.model_name,
                    promptLength,
                    expectedOutputLength: this.estimatedTokens.output
                })
            });

            const data = await response.json();
            if (data.success) {
                return data.estimate;
            }
        } catch (error) {
            console.error('Failed to estimate cost:', error);
        }

        return null;
    }

    updateEstimatedTokens(input, output) {
        this.estimatedTokens = { input, output };
        this.render(); // Re-render with new estimates
    }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = ModelSelector;
}