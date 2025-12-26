/**
 * Analytics Dashboard
 * Comprehensive analytics modules for super admins
 */

class AnalyticsDashboard {
    constructor() {
        this.userData = null;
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
        this.userData = userData;

        // Check if user has admin privileges
        if (this.userData.userRole !== 'superadmin' && this.userData.userRole !== 'admin') {
            alert('Access denied. This page is only available to administrators.');
            window.location.href = '/dashboard.html';
            return;
        }

        // Load analytics modules
        await this.loadModules();

        // Show content
        document.getElementById('loadingState').style.display = 'none';
        document.getElementById('analyticsContent').style.display = 'block';
    }

    async loadModules() {
        const isSuperAdmin = this.userData.userRole === 'superadmin';

        // AI & Cost Analytics Modules
        const aiAnalyticsModules = [
            {
                id: 'ai-cost-monitor',
                title: 'AI Cost Monitor',
                description: 'Real-time monitoring of LLM usage and costs across all clients, users, and projects',
                icon: 'fa-chart-line',
                gradient: 'from-purple-500 to-purple-700',
                url: '/ai-cost-monitor.html',
                status: 'active',
                badge: 'NEW',
                superAdminOnly: true,
                stats: await this.getAICostStats()
            },
            {
                id: 'model-performance',
                title: 'Model Performance',
                description: 'Compare performance metrics, latency, and success rates across different AI models',
                icon: 'fa-tachometer-alt',
                gradient: 'from-indigo-500 to-indigo-700',
                url: '#',
                status: 'coming_soon',
                superAdminOnly: true
            },
            {
                id: 'token-usage',
                title: 'Token Usage Trends',
                description: 'Analyze token consumption patterns and optimize your prompts for cost efficiency',
                icon: 'fa-coins',
                gradient: 'from-violet-500 to-violet-700',
                url: '#',
                status: 'coming_soon',
                superAdminOnly: true
            }
        ];

        // Platform Analytics Modules
        const platformAnalyticsModules = [
            {
                id: 'system-health',
                title: 'System Health',
                description: 'Monitor API response times, error rates, uptime, and system resource usage',
                icon: 'fa-heartbeat',
                gradient: 'from-blue-500 to-blue-700',
                url: '#',
                status: 'coming_soon',
                stats: null
            },
            {
                id: 'api-usage',
                title: 'API Usage',
                description: 'Track API endpoint usage, rate limits, and integration health',
                icon: 'fa-plug',
                gradient: 'from-cyan-500 to-cyan-700',
                url: '#',
                status: 'coming_soon'
            },
            {
                id: 'deployment-analytics',
                title: 'Deployment Analytics',
                description: 'Monitor tool deployments, success rates, and deployment performance',
                icon: 'fa-rocket',
                gradient: 'from-sky-500 to-sky-700',
                url: '#',
                status: 'coming_soon'
            }
        ];

        // User & Engagement Analytics Modules
        const userAnalyticsModules = [
            {
                id: 'user-activity',
                title: 'User Activity',
                description: 'Track active users, session duration, feature adoption, and engagement metrics',
                icon: 'fa-user-chart',
                gradient: 'from-green-500 to-green-700',
                url: '#',
                status: 'coming_soon'
            },
            {
                id: 'client-analytics',
                title: 'Client Analytics',
                description: 'Analyze client organizations, user distribution, and enterprise usage patterns',
                icon: 'fa-building',
                gradient: 'from-emerald-500 to-emerald-700',
                url: '#',
                status: 'coming_soon'
            },
            {
                id: 'feature-adoption',
                title: 'Feature Adoption',
                description: 'Monitor which features are most used and identify underutilized capabilities',
                icon: 'fa-star',
                gradient: 'from-teal-500 to-teal-700',
                url: '#',
                status: 'coming_soon'
            }
        ];

        // Business Analytics Modules
        const businessAnalyticsModules = [
            {
                id: 'revenue-analytics',
                title: 'Revenue Analytics',
                description: 'Track subscription revenue, upgrades, downgrades, and MRR/ARR metrics',
                icon: 'fa-dollar-sign',
                gradient: 'from-yellow-500 to-yellow-700',
                url: '#',
                status: 'coming_soon',
                superAdminOnly: true
            },
            {
                id: 'advertising-performance',
                title: 'Advertising Performance',
                description: 'Monitor ad impressions, clicks, revenue, and ROI from Google AdSense',
                icon: 'fa-ad',
                gradient: 'from-orange-500 to-orange-700',
                url: '#',
                status: 'coming_soon'
            },
            {
                id: 'marketplace-analytics',
                title: 'Marketplace Analytics',
                description: 'Analyze tool sales, popular categories, and marketplace engagement',
                icon: 'fa-shop',
                gradient: 'from-amber-500 to-amber-700',
                url: '#',
                status: 'coming_soon'
            }
        ];

        // Filter modules based on permissions
        const filterBySuperAdmin = (modules) =>
            modules.filter(m => !m.superAdminOnly || isSuperAdmin);

        // Render modules
        this.renderModuleGrid('aiAnalyticsGrid', filterBySuperAdmin(aiAnalyticsModules));
        this.renderModuleGrid('platformAnalyticsGrid', platformAnalyticsModules);
        this.renderModuleGrid('userAnalyticsGrid', userAnalyticsModules);
        this.renderModuleGrid('businessAnalyticsGrid', filterBySuperAdmin(businessAnalyticsModules));
    }

    renderModuleGrid(gridId, modules) {
        const grid = document.getElementById(gridId);
        if (!grid) return;

        grid.innerHTML = modules.map(module => this.createModuleCard(module)).join('');

        // Add click handlers
        modules.forEach(module => {
            if (module.status === 'active') {
                const card = document.getElementById(`module-${module.id}`);
                if (card) {
                    card.addEventListener('click', () => {
                        window.location.href = module.url;
                    });
                }
            }
        });
    }

    createModuleCard(module) {
        const statusBadge = module.status === 'active' && module.badge
            ? `<span class="badge badge-new">${module.badge}</span>`
            : module.status === 'coming_soon'
            ? `<span class="badge badge-coming-soon">Coming Soon</span>`
            : '';

        const statsHTML = module.stats ? `
            <div class="module-stats">
                ${Object.entries(module.stats).map(([key, value]) => `
                    <div class="stat-item">
                        <div class="stat-value">${value.value}</div>
                        <div class="stat-label">${value.label}</div>
                    </div>
                `).join('')}
            </div>
        ` : '';

        const cursorClass = module.status === 'active' ? 'cursor-pointer' : 'cursor-not-allowed opacity-75';

        return `
            <div id="module-${module.id}"
                 class="analytics-module ${cursorClass} bg-gradient-to-br ${module.gradient} text-white">
                <div class="flex justify-between items-start mb-4">
                    <div class="module-icon bg-white/20 backdrop-blur-sm">
                        <i class="fas ${module.icon}"></i>
                    </div>
                    ${statusBadge}
                </div>
                <div class="module-title">${module.title}</div>
                <div class="module-description">${module.description}</div>
                ${statsHTML}
            </div>
        `;
    }

    async getAICostStats() {
        // Try to fetch real stats, fallback to defaults
        try {
            const token = localStorage.getItem('token');
            const response = await fetch(getApiUrl('/api/ai-analytics/dashboard'), {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                credentials: 'include'
            });

            if (response.ok) {
                const data = await response.json();
                return {
                    cost: {
                        value: `$${parseFloat(data.dashboard?.cost_dollars_24h || 0).toFixed(2)}`,
                        label: '24h Cost'
                    },
                    requests: {
                        value: (data.dashboard?.requests_24h || 0).toLocaleString(),
                        label: 'Requests'
                    }
                };
            }
        } catch (error) {
            console.error('Error fetching AI cost stats:', error);
        }

        // Fallback to default stats
        return {
            cost: {
                value: '$0.00',
                label: '24h Cost'
            },
            requests: {
                value: '0',
                label: 'Requests'
            }
        };
    }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    new AnalyticsDashboard();
});
