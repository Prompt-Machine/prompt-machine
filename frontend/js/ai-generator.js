class AIGenerator {
    constructor() {
        this.apiBase = '/api/prompt-engineer/v2';
        this.currentAnalysis = null;
        this.currentGeneration = null;
    }

    async analyzeToolRequest(toolData) {
        try {
            const token = localStorage.getItem('token');
            if (!token) {
                throw new Error('Authentication required');
            }

            this.showProgress('Analyzing your tool request...', 0);

            // Get CSRF token
            const csrfToken = await getCSRFToken();

            const response = await fetch(`${this.apiBase}/analyze`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                    'x-csrf-token': csrfToken
                },
                credentials: 'include',
                body: JSON.stringify({
                    description: toolData.description,
                    toolType: toolData.toolType || 'auto-detect',
                    targetAudience: toolData.targetAudience || 'general',
                    complexity: toolData.complexity || 'auto',
                    features: toolData.features || []
                })
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.message || 'Analysis failed');
            }

            const result = await response.json();
            this.currentAnalysis = result.data;
            
            this.showProgress('Analysis complete!', 100);
            
            return result.data;

        } catch (error) {
            this.hideProgress();
            throw error;
        }
    }

    async generateTool(toolConfig) {
        try {
            const token = localStorage.getItem('token');
            if (!token) {
                throw new Error('Authentication required');
            }

            this.showProgress('Generating your AI tool...', 20);

            // Get CSRF token
            const csrfToken = await getCSRFToken();

            const response = await fetch(`${this.apiBase}/generate`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                    'x-csrf-token': csrfToken
                },
                credentials: 'include',
                body: JSON.stringify({
                    name: toolConfig.name,
                    description: toolConfig.description,
                    toolType: toolConfig.toolType,
                    templateId: toolConfig.templateId,
                    enableCalculations: toolConfig.enableCalculations || false,
                    accessLevel: toolConfig.accessLevel || 'public',
                    fields: toolConfig.fields || [],
                    systemPrompt: toolConfig.systemPrompt || ''
                })
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.message || 'Generation failed');
            }

            const result = await response.json();
            this.currentGeneration = result.data;
            
            this.showProgress('Tool generated successfully!', 100);
            
            setTimeout(() => this.hideProgress(), 1000);
            
            return result.data;

        } catch (error) {
            this.hideProgress();
            throw error;
        }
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

            const url = `${this.apiBase}/templates${params.toString() ? '?' + params.toString() : ''}`;
            
            const response = await fetch(url, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.message || 'Failed to load templates');
            }

            const result = await response.json();
            return result.data;

        } catch (error) {
            console.error('Template loading error:', error);
            throw error;
        }
    }

    async calculateResults(projectId, responses, includeUpgradePrompts = false) {
        try {
            const token = localStorage.getItem('token');

            // Get CSRF token
            const csrfToken = await getCSRFToken();

            const response = await fetch(`${this.apiBase}/calculate`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': token ? `Bearer ${token}` : undefined,
                    'x-csrf-token': csrfToken
                },
                credentials: 'include',
                body: JSON.stringify({
                    projectId,
                    responses,
                    includeUpgradePrompts
                })
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.message || 'Calculation failed');
            }

            const result = await response.json();
            return result.data;

        } catch (error) {
            console.error('Calculation error:', error);
            throw error;
        }
    }

    async getFieldPermissions(projectId) {
        try {
            const token = localStorage.getItem('token');

            const response = await fetch(`${this.apiBase}/field-permissions?projectId=${projectId}`, {
                headers: {
                    'Authorization': token ? `Bearer ${token}` : undefined
                }
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.message || 'Failed to get permissions');
            }

            const result = await response.json();
            return result.data;

        } catch (error) {
            console.error('Permission loading error:', error);
            throw error;
        }
    }

    showProgress(message, percentage) {
        let progressContainer = document.getElementById('aiProgressContainer');
        
        if (!progressContainer) {
            progressContainer = document.createElement('div');
            progressContainer.id = 'aiProgressContainer';
            progressContainer.className = 'fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50';
            progressContainer.innerHTML = `
                <div class="bg-white rounded-lg p-8 max-w-md w-full mx-4">
                    <div class="flex items-center mb-4">
                        <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600 mr-4"></div>
                        <div class="flex-1">
                            <p id="aiProgressMessage" class="font-semibold text-gray-900"></p>
                            <p class="text-sm text-gray-500 mt-1">This may take 10-30 seconds</p>
                        </div>
                    </div>
                    <div class="w-full bg-gray-200 rounded-full h-2.5">
                        <div id="aiProgressBar" class="bg-gradient-to-r from-purple-600 to-blue-600 h-2.5 rounded-full transition-all duration-500" style="width: 0%"></div>
                    </div>
                </div>
            `;
            document.body.appendChild(progressContainer);
        }

        const messageEl = document.getElementById('aiProgressMessage');
        const barEl = document.getElementById('aiProgressBar');
        
        if (messageEl) messageEl.textContent = message;
        if (barEl) barEl.style.width = `${percentage}%`;
    }

    hideProgress() {
        const progressContainer = document.getElementById('aiProgressContainer');
        if (progressContainer) {
            progressContainer.remove();
        }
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

    formatCategory(category) {
        const categories = {
            assessment: 'Assessment Tool',
            creative: 'Creative Tool',
            utility: 'Utility Application',
            business: 'Business Tool',
            educational: 'Educational Tool'
        };
        return categories[category] || category;
    }

    formatCalculationType(type) {
        const types = {
            weighted: 'Weighted Scoring',
            scoring: 'Point-based Scoring',
            probability: 'Probability Calculation',
            decision_tree: 'Decision Tree Logic',
            none: 'No Calculations'
        };
        return types[type] || type;
    }
}

if (typeof window !== 'undefined') {
    window.AIGenerator = AIGenerator;
}
