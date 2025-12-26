/**
 * AI Cost Monitor Dashboard
 * Real-time monitoring of LLM usage and costs
 */

class AICostMonitor {
    constructor() {
        this.currentFilters = {
            startDate: null,
            endDate: null,
            moduleSlug: null
        };
        this.autoRefreshInterval = null;
        this.init();
    }

    async init() {
        // Check if auto-init already completed
        if (window.promptMachine && window.promptMachine.userData) {
            await this.handleUserData(window.promptMachine.userData);
        } else {
            // Wait for auto-init to complete and provide user data
            document.addEventListener('promptMachineInitialized', async (event) => {
                await this.handleUserData(event.detail.userData);
            });
        }
    }

    async handleUserData(userData) {
        // Check if user is super admin
        if (userData.userRole !== 'superadmin') {
            alert('Access denied. This page is only available to super administrators.');
            window.location.href = '/analytics.html';
            return;
        }

        // Set up tab switching
        this.setupTabs();

        // Set default date range (last 30 days)
        this.setDefaultDateRange();

        // Load initial data
        await this.loadDashboard();
        await this.loadHierarchy();

        // Start auto-refresh
        this.startAutoRefresh();
    }

    setupTabs() {
        const tabs = document.querySelectorAll('.tab');
        tabs.forEach(tab => {
            tab.addEventListener('click', () => {
                // Remove active class from all tabs and contents
                document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
                document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

                // Add active class to clicked tab
                tab.classList.add('active');
                const tabName = tab.dataset.tab;
                document.getElementById(`tab-${tabName}`).classList.add('active');

                // Load data for the tab if not already loaded
                this.loadTabData(tabName);
            });
        });
    }

    setDefaultDateRange() {
        const endDate = new Date();
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - 30);

        document.getElementById('filter-start-date').value = startDate.toISOString().split('T')[0];
        document.getElementById('filter-end-date').value = endDate.toISOString().split('T')[0];

        this.currentFilters.startDate = startDate.toISOString().split('T')[0];
        this.currentFilters.endDate = endDate.toISOString().split('T')[0];
    }

    startAutoRefresh() {
        // Refresh dashboard stats every 30 seconds
        this.autoRefreshInterval = setInterval(() => {
            this.loadDashboard();
        }, 30000);
    }

    stopAutoRefresh() {
        if (this.autoRefreshInterval) {
            clearInterval(this.autoRefreshInterval);
        }
    }

    async loadDashboard() {
        try {
            const token = localStorage.getItem('token');
            const response = await fetch(getApiUrl('/api/ai-analytics/dashboard'), {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                credentials: 'include'
            });

            if (!response.ok) {
                throw new Error('Failed to load dashboard');
            }

            const data = await response.json();
            this.updateDashboardStats(data.dashboard);
        } catch (error) {
            console.error('Error loading dashboard:', error);
        }
    }

    updateDashboardStats(dashboard) {
        document.getElementById('stat-cost').textContent = dashboard.cost_dollars_24h_formatted || '$0.0000';
        document.getElementById('stat-requests').textContent = (dashboard.requests_24h || 0).toLocaleString();
        document.getElementById('stat-users').textContent = (dashboard.active_users_24h || 0).toLocaleString();
        document.getElementById('stat-clients').textContent = (dashboard.active_clients_24h || 0).toLocaleString();
    }

    async loadHierarchy() {
        const loading = document.getElementById('hierarchy-loading');
        const content = document.getElementById('hierarchy-content');
        const empty = document.getElementById('hierarchy-empty');

        loading.style.display = 'block';
        content.style.display = 'none';
        empty.style.display = 'none';

        try {
            const params = new URLSearchParams();
            if (this.currentFilters.startDate) params.append('start_date', this.currentFilters.startDate);
            if (this.currentFilters.endDate) params.append('end_date', this.currentFilters.endDate);
            if (this.currentFilters.moduleSlug) params.append('module_slug', this.currentFilters.moduleSlug);

            const token = localStorage.getItem('token');
            const response = await fetch(getApiUrl(`/api/ai-analytics/hierarchy?${params.toString()}`), {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                credentials: 'include'
            });

            if (!response.ok) {
                throw new Error('Failed to load hierarchy');
            }

            const data = await response.json();
            this.renderHierarchy(data.hierarchy);

            loading.style.display = 'none';
            if (data.hierarchy.length === 0) {
                empty.style.display = 'block';
            } else {
                content.style.display = 'block';
            }
        } catch (error) {
            console.error('Error loading hierarchy:', error);
            loading.style.display = 'none';
            empty.style.display = 'block';
        }
    }

    renderHierarchy(hierarchy) {
        const tbody = document.getElementById('hierarchy-table-body');
        tbody.innerHTML = '';

        hierarchy.forEach(client => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>
                    <div class="client-name">${this.escapeHtml(client.client_name || 'N/A')}</div>
                </td>
                <td>
                    <div>${this.escapeHtml(client.client_owner_name || 'N/A')}</div>
                    <div class="owner-info">${this.escapeHtml(client.client_owner_email || '')}</div>
                    <span class="badge ${client.client_owner_role}">${client.client_owner_role || 'user'}</span>
                </td>
                <td>${(client.unique_users || 0).toLocaleString()}</td>
                <td>${(client.unique_projects || 0).toLocaleString()}</td>
                <td>${(client.total_requests || 0).toLocaleString()}</td>
                <td class="token-count">${this.formatTokens(client.total_tokens || 0)}</td>
                <td class="cost-value">$${parseFloat(client.total_cost_dollars || 0).toFixed(4)}</td>
            `;
            tbody.appendChild(row);
        });
    }

    async loadUsers() {
        const loading = document.getElementById('users-loading');
        const content = document.getElementById('users-content');
        const empty = document.getElementById('users-empty');

        loading.style.display = 'block';
        content.style.display = 'none';
        empty.style.display = 'none';

        try {
            const params = new URLSearchParams();
            if (this.currentFilters.startDate) params.append('start_date', this.currentFilters.startDate);
            if (this.currentFilters.endDate) params.append('end_date', this.currentFilters.endDate);

            const token = localStorage.getItem('token');
            const response = await fetch(getApiUrl(`/api/ai-analytics/users?${params.toString()}`), {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                credentials: 'include'
            });

            if (!response.ok) {
                throw new Error('Failed to load users');
            }

            const data = await response.json();
            this.renderUsers(data.users);

            loading.style.display = 'none';
            if (data.users.length === 0) {
                empty.style.display = 'block';
            } else {
                content.style.display = 'block';
            }
        } catch (error) {
            console.error('Error loading users:', error);
            loading.style.display = 'none';
            empty.style.display = 'block';
        }
    }

    renderUsers(users) {
        const tbody = document.getElementById('users-table-body');
        tbody.innerHTML = '';

        users.forEach(user => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>
                    <div>${this.escapeHtml(user.full_name || 'N/A')}</div>
                    <div class="owner-info">${this.escapeHtml(user.email || '')}</div>
                </td>
                <td><span class="badge ${user.role}">${user.role || 'user'}</span></td>
                <td>${this.escapeHtml(user.client_name || 'N/A')}</td>
                <td>${(user.total_requests || 0).toLocaleString()}</td>
                <td class="token-count">${this.formatTokens(user.total_tokens || 0)}</td>
                <td>${Math.round(user.avg_latency_ms || 0)}ms</td>
                <td class="cost-value">$${parseFloat(user.total_cost_dollars || 0).toFixed(4)}</td>
            `;
            tbody.appendChild(row);
        });
    }

    async loadModules() {
        const loading = document.getElementById('modules-loading');
        const content = document.getElementById('modules-content');
        const empty = document.getElementById('modules-empty');

        loading.style.display = 'block';
        content.style.display = 'none';
        empty.style.display = 'none';

        try {
            const token = localStorage.getItem('token');
            const response = await fetch(getApiUrl('/api/ai-analytics/modules'), {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                credentials: 'include'
            });

            if (!response.ok) {
                throw new Error('Failed to load modules');
            }

            const data = await response.json();
            this.renderModules(data.modules);

            loading.style.display = 'none';
            if (data.modules.length === 0) {
                empty.style.display = 'block';
            } else {
                content.style.display = 'block';
            }
        } catch (error) {
            console.error('Error loading modules:', error);
            loading.style.display = 'none';
            empty.style.display = 'block';
        }
    }

    renderModules(modules) {
        const tbody = document.getElementById('modules-table-body');
        tbody.innerHTML = '';

        modules.forEach(module => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>
                    <div><strong>${this.escapeHtml(module.module_name || module.module_slug || 'N/A')}</strong></div>
                    <div class="owner-info">${this.escapeHtml(module.module_slug || '')}</div>
                </td>
                <td>${(module.unique_users || 0).toLocaleString()}</td>
                <td>${(module.unique_clients || 0).toLocaleString()}</td>
                <td>${(module.unique_projects || 0).toLocaleString()}</td>
                <td>${(module.total_requests || 0).toLocaleString()}</td>
                <td class="token-count">${this.formatTokens(module.total_tokens || 0)}</td>
                <td>${(module.cache_hits || 0).toLocaleString()}</td>
                <td class="cost-value">$${parseFloat(module.total_cost_dollars || 0).toFixed(4)}</td>
            `;
            tbody.appendChild(row);
        });
    }

    async loadModels() {
        const loading = document.getElementById('models-loading');
        const content = document.getElementById('models-content');
        const empty = document.getElementById('models-empty');

        loading.style.display = 'block';
        content.style.display = 'none';
        empty.style.display = 'none';

        try {
            const token = localStorage.getItem('token');
            const response = await fetch(getApiUrl('/api/ai-analytics/models'), {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                credentials: 'include'
            });

            if (!response.ok) {
                throw new Error('Failed to load models');
            }

            const data = await response.json();
            this.renderModels(data.models);

            loading.style.display = 'none';
            if (data.models.length === 0) {
                empty.style.display = 'block';
            } else {
                content.style.display = 'block';
            }
        } catch (error) {
            console.error('Error loading models:', error);
            loading.style.display = 'none';
            empty.style.display = 'block';
        }
    }

    renderModels(models) {
        const tbody = document.getElementById('models-table-body');
        tbody.innerHTML = '';

        models.forEach(model => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>${this.escapeHtml(model.model_name || 'N/A')}</td>
                <td>${this.escapeHtml(model.provider || 'N/A')}</td>
                <td>${(model.unique_users || 0).toLocaleString()}</td>
                <td>${(model.total_requests || 0).toLocaleString()}</td>
                <td class="token-count">${this.formatTokens(model.total_tokens || 0)}</td>
                <td>${Math.round(model.avg_latency_ms || 0)}ms</td>
                <td>${(model.cache_hits || 0).toLocaleString()}</td>
                <td class="cost-value">$${parseFloat(model.total_cost_dollars || 0).toFixed(4)}</td>
            `;
            tbody.appendChild(row);
        });
    }

    async loadTopConsumers() {
        const loading = document.getElementById('top-consumers-loading');
        const content = document.getElementById('top-consumers-content');
        const empty = document.getElementById('top-consumers-empty');

        loading.style.display = 'block';
        content.style.display = 'none';
        empty.style.display = 'none';

        try {
            const token = localStorage.getItem('token');
            const response = await fetch(getApiUrl('/api/ai-analytics/top-consumers?limit=50'), {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                credentials: 'include'
            });

            if (!response.ok) {
                throw new Error('Failed to load top consumers');
            }

            const data = await response.json();
            this.renderTopConsumers(data.top_consumers);

            loading.style.display = 'none';
            if (data.top_consumers.length === 0) {
                empty.style.display = 'block';
            } else {
                content.style.display = 'block';
            }
        } catch (error) {
            console.error('Error loading top consumers:', error);
            loading.style.display = 'none';
            empty.style.display = 'block';
        }
    }

    renderTopConsumers(consumers) {
        const tbody = document.getElementById('top-consumers-table-body');
        tbody.innerHTML = '';

        consumers.forEach(consumer => {
            const row = document.createElement('tr');
            const typeIcon = {
                'client': '🏢',
                'user': '👤',
                'project': '📁'
            }[consumer.entity_type] || '📊';

            row.innerHTML = `
                <td>${typeIcon} ${this.escapeHtml(consumer.entity_type)}</td>
                <td>${this.escapeHtml(consumer.entity_name || 'N/A')}</td>
                <td>${(consumer.total_requests || 0).toLocaleString()}</td>
                <td class="token-count">${this.formatTokens(consumer.total_tokens || 0)}</td>
                <td class="cost-value">$${parseFloat(consumer.total_cost_dollars || 0).toFixed(4)}</td>
            `;
            tbody.appendChild(row);
        });
    }

    async loadTabData(tabName) {
        switch (tabName) {
            case 'hierarchy':
                // Already loaded on init
                break;
            case 'users':
                await this.loadUsers();
                break;
            case 'modules':
                await this.loadModules();
                break;
            case 'models':
                await this.loadModels();
                break;
            case 'top-consumers':
                await this.loadTopConsumers();
                break;
        }
    }

    applyFilters() {
        this.currentFilters.startDate = document.getElementById('filter-start-date').value;
        this.currentFilters.endDate = document.getElementById('filter-end-date').value;
        this.currentFilters.moduleSlug = document.getElementById('filter-module').value || null;

        this.loadHierarchy();
    }

    async refreshData() {
        await this.loadDashboard();
        await this.loadHierarchy();
    }

    exportData(type) {
        alert(`Export functionality for ${type} will be implemented soon.`);
        // TODO: Implement CSV export
    }

    formatTokens(tokens) {
        if (tokens >= 1000000) {
            return `${(tokens / 1000000).toFixed(2)}M`;
        } else if (tokens >= 1000) {
            return `${(tokens / 1000).toFixed(1)}K`;
        }
        return tokens.toLocaleString();
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}

// Initialize the monitor when page loads
let aiCostMonitor;
document.addEventListener('DOMContentLoaded', () => {
    aiCostMonitor = new AICostMonitor();
});

// Clean up on page unload
window.addEventListener('beforeunload', () => {
    if (aiCostMonitor) {
        aiCostMonitor.stopAutoRefresh();
    }
});
