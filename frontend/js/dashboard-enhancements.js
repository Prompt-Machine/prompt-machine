/**
 * Dashboard Enhancements
 *
 * Adds quick actions, recent activity, analytics widgets,
 * and notification settings to the user dashboard
 */

class DashboardEnhancements {
    constructor() {
        this.user = null;
        this.stats = {};
        this.recentActivity = [];
    }

    /**
     * Initialize dashboard enhancements
     */
    async init() {
        try {
            // Get user info
            this.user = await this.getCurrentUser();

            if (!this.user) {
                console.log('[Dashboard] No user logged in');
                return;
            }

            // Load dashboard data
            await Promise.all([
                this.loadStats(),
                this.loadRecentActivity()
            ]);

            // Inject enhancements
            this.injectQuickActions();
            this.injectRecentActivity();
            this.injectAnalyticsWidgets();
            this.injectNotificationSettings();
            this.injectOfflineIndicator();

            console.log('[Dashboard] Enhancements loaded successfully');
        } catch (error) {
            console.error('[Dashboard] Failed to load enhancements:', error);
        }
    }

    /**
     * Get current user
     */
    async getCurrentUser() {
        try {
            const response = await fetch(getApiUrl('/auth/me'), {
                credentials: 'include'
            });

            if (!response.ok) return null;

            const data = await response.json();
            return data.user;
        } catch (error) {
            console.error('[Dashboard] Failed to get user:', error);
            return null;
        }
    }

    /**
     * Load dashboard statistics
     */
    async loadStats() {
        try {
            const response = await fetch(getApiUrl('/dashboard/stats'), {
                credentials: 'include'
            });

            if (response.ok) {
                const data = await response.json();
                this.stats = data.stats || {};
            }
        } catch (error) {
            console.error('[Dashboard] Failed to load stats:', error);
            this.stats = {
                totalTools: 0,
                toolsUsedToday: 0,
                totalGenerations: 0,
                successRate: 0
            };
        }
    }

    /**
     * Load recent activity
     */
    async loadRecentActivity() {
        try {
            const response = await fetch(getApiUrl('/dashboard/activity?limit=10'), {
                credentials: 'include'
            });

            if (response.ok) {
                const data = await response.json();
                this.recentActivity = data.activity || [];
            }
        } catch (error) {
            console.error('[Dashboard] Failed to load activity:', error);
            this.recentActivity = [];
        }
    }

    /**
     * Inject quick actions panel
     */
    injectQuickActions() {
        const mainContent = document.querySelector('main');
        if (!mainContent) return;

        const quickActionsHTML = `
            <div class="bg-gradient-to-r from-purple-600 to-indigo-600 rounded-xl shadow-lg p-6 mb-8 text-white">
                <div class="flex items-center justify-between mb-6">
                    <h2 class="text-2xl font-bold">
                        <i class="fas fa-bolt mr-2"></i>
                        Quick Actions
                    </h2>
                    <div class="flex items-center space-x-2">
                        <span class="text-sm bg-white/20 px-3 py-1 rounded-full">
                            <i class="fas fa-clock mr-1"></i>
                            <span id="currentTime"></span>
                        </span>
                    </div>
                </div>

                <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <button onclick="navigateTo('/ai-prompt-engineer/')" class="quick-action-btn bg-white/10 hover:bg-white/20 backdrop-blur rounded-lg p-4 transition-all transform hover:scale-105">
                        <i class="fas fa-magic text-3xl mb-2"></i>
                        <div class="font-semibold">Create Tool</div>
                        <div class="text-xs opacity-75">Build with AI</div>
                    </button>

                    <button onclick="navigateTo('/tool-management.html')" class="quick-action-btn bg-white/10 hover:bg-white/20 backdrop-blur rounded-lg p-4 transition-all transform hover:scale-105">
                        <i class="fas fa-folder text-3xl mb-2"></i>
                        <div class="font-semibold">My Tools</div>
                        <div class="text-xs opacity-75">${this.stats.totalTools || 0} tools</div>
                    </button>

                    <button onclick="navigateTo('/marketplace')" class="quick-action-btn bg-white/10 hover:bg-white/20 backdrop-blur rounded-lg p-4 transition-all transform hover:scale-105">
                        <i class="fas fa-store text-3xl mb-2"></i>
                        <div class="font-semibold">Marketplace</div>
                        <div class="text-xs opacity-75">Explore</div>
                    </button>

                    <button onclick="navigateTo('/gallery')" class="quick-action-btn bg-white/10 hover:bg-white/20 backdrop-blur rounded-lg p-4 transition-all transform hover:scale-105">
                        <i class="fas fa-images text-3xl mb-2"></i>
                        <div class="font-semibold">Gallery</div>
                        <div class="text-xs opacity-75">Inspiration</div>
                    </button>
                </div>
            </div>
        `;

        // Insert after the welcome message
        const statsContainer = document.getElementById('statsContainer');
        if (statsContainer && statsContainer.previousElementSibling) {
            statsContainer.previousElementSibling.insertAdjacentHTML('afterend', quickActionsHTML);

            // Update time
            this.updateCurrentTime();
            setInterval(() => this.updateCurrentTime(), 60000); // Update every minute
        }
    }

    /**
     * Update current time display
     */
    updateCurrentTime() {
        const timeEl = document.getElementById('currentTime');
        if (!timeEl) return;

        const now = new Date();
        const hours = now.getHours();
        const minutes = now.getMinutes().toString().padStart(2, '0');
        const ampm = hours >= 12 ? 'PM' : 'AM';
        const hour12 = hours % 12 || 12;

        timeEl.textContent = `${hour12}:${minutes} ${ampm}`;
    }

    /**
     * Inject recent activity widget
     */
    injectRecentActivity() {
        const modulesSection = document.querySelector('#modulesGrid');
        if (!modulesSection) return;

        const activityHTML = `
            <div class="bg-white rounded-xl shadow-md p-6 mb-8">
                <div class="flex items-center justify-between mb-6">
                    <h2 class="text-2xl font-bold text-gray-900">
                        <i class="fas fa-history text-purple-600 mr-2"></i>
                        Recent Activity
                    </h2>
                    <button onclick="window.dashboardEnhancements.refreshActivity()" class="text-purple-600 hover:text-purple-700">
                        <i class="fas fa-sync-alt"></i>
                    </button>
                </div>

                <div id="activityFeed" class="space-y-4">
                    ${this.renderActivityItems()}
                </div>
            </div>
        `;

        modulesSection.insertAdjacentHTML('beforebegin', activityHTML);
    }

    /**
     * Render activity items
     */
    renderActivityItems() {
        if (!this.recentActivity || this.recentActivity.length === 0) {
            return `
                <div class="text-center py-8 text-gray-500">
                    <i class="fas fa-clock text-4xl mb-3"></i>
                    <p>No recent activity</p>
                    <p class="text-sm">Start using tools to see your activity here</p>
                </div>
            `;
        }

        return this.recentActivity.slice(0, 5).map(item => {
            const icon = this.getActivityIcon(item.type);
            const timeAgo = this.getTimeAgo(item.timestamp);

            return `
                <div class="flex items-start space-x-3 p-3 hover:bg-gray-50 rounded-lg transition">
                    <div class="flex-shrink-0 w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center">
                        <i class="${icon} text-purple-600"></i>
                    </div>
                    <div class="flex-1 min-w-0">
                        <p class="text-sm text-gray-900 font-medium">${this.escapeHtml(item.description)}</p>
                        <p class="text-xs text-gray-500">${timeAgo}</p>
                    </div>
                    ${item.link ? `
                        <a href="${item.link}" class="text-purple-600 hover:text-purple-700 text-sm">
                            <i class="fas fa-arrow-right"></i>
                        </a>
                    ` : ''}
                </div>
            `;
        }).join('');
    }

    /**
     * Get icon for activity type
     */
    getActivityIcon(type) {
        const icons = {
            tool_created: 'fas fa-plus-circle',
            tool_used: 'fas fa-play-circle',
            tool_deployed: 'fas fa-rocket',
            tool_shared: 'fas fa-share-alt',
            subscription_upgraded: 'fas fa-arrow-up',
            default: 'fas fa-circle'
        };

        return icons[type] || icons.default;
    }

    /**
     * Get time ago string
     */
    getTimeAgo(timestamp) {
        const now = new Date();
        const then = new Date(timestamp);
        const seconds = Math.floor((now - then) / 1000);

        if (seconds < 60) return 'Just now';
        if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
        if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
        if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
        return then.toLocaleDateString();
    }

    /**
     * Inject analytics widgets
     */
    injectAnalyticsWidgets() {
        const statsContainer = document.getElementById('statsContainer');
        if (!statsContainer) return;

        const widgetsHTML = `
            <!-- Usage Chart Widget -->
            <div class="bg-white rounded-xl shadow-md p-6 col-span-full lg:col-span-2 mb-8">
                <h3 class="text-lg font-semibold text-gray-900 mb-4">
                    <i class="fas fa-chart-line text-purple-600 mr-2"></i>
                    Usage This Week
                </h3>
                <div class="h-48 flex items-end justify-between space-x-2">
                    ${this.generateWeeklyChart()}
                </div>
                <div class="flex justify-between mt-4 text-sm text-gray-600">
                    <span>Mon</span>
                    <span>Tue</span>
                    <span>Wed</span>
                    <span>Thu</span>
                    <span>Fri</span>
                    <span>Sat</span>
                    <span>Sun</span>
                </div>
            </div>

            <!-- Performance Widget -->
            <div class="bg-white rounded-xl shadow-md p-6">
                <h3 class="text-lg font-semibold text-gray-900 mb-4">
                    <i class="fas fa-tachometer-alt text-green-600 mr-2"></i>
                    Performance
                </h3>
                <div class="space-y-4">
                    <div>
                        <div class="flex justify-between text-sm mb-1">
                            <span class="text-gray-600">Success Rate</span>
                            <span class="font-semibold">${this.stats.successRate || 0}%</span>
                        </div>
                        <div class="w-full bg-gray-200 rounded-full h-2">
                            <div class="bg-green-500 h-2 rounded-full" style="width: ${this.stats.successRate || 0}%"></div>
                        </div>
                    </div>
                    <div>
                        <div class="flex justify-between text-sm mb-1">
                            <span class="text-gray-600">Avg Response Time</span>
                            <span class="font-semibold">${this.stats.avgResponseTime || '0.5'}s</span>
                        </div>
                        <div class="w-full bg-gray-200 rounded-full h-2">
                            <div class="bg-blue-500 h-2 rounded-full" style="width: 75%"></div>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Quick Stats Widget -->
            <div class="bg-white rounded-xl shadow-md p-6">
                <h3 class="text-lg font-semibold text-gray-900 mb-4">
                    <i class="fas fa-fire text-orange-600 mr-2"></i>
                    Today's Stats
                </h3>
                <div class="space-y-3">
                    <div class="flex items-center justify-between">
                        <span class="text-gray-600 text-sm">Tools Used</span>
                        <span class="text-2xl font-bold text-purple-600">${this.stats.toolsUsedToday || 0}</span>
                    </div>
                    <div class="flex items-center justify-between">
                        <span class="text-gray-600 text-sm">Generations</span>
                        <span class="text-2xl font-bold text-indigo-600">${this.stats.totalGenerations || 0}</span>
                    </div>
                    <div class="flex items-center justify-between">
                        <span class="text-gray-600 text-sm">Time Saved</span>
                        <span class="text-2xl font-bold text-green-600">${this.stats.timeSaved || '2.5'}h</span>
                    </div>
                </div>
            </div>
        `;

        statsContainer.insertAdjacentHTML('afterend', widgetsHTML);
    }

    /**
     * Generate weekly usage chart
     */
    generateWeeklyChart() {
        // Simulated data - replace with real data from API
        const weeklyData = [45, 62, 58, 71, 55, 48, 39]; // Percentage values
        const maxValue = Math.max(...weeklyData);

        return weeklyData.map(value => {
            const height = (value / maxValue) * 100;
            return `
                <div class="flex-1 flex flex-col justify-end items-center">
                    <div class="text-xs font-semibold text-gray-600 mb-1">${value}</div>
                    <div class="w-full bg-gradient-to-t from-purple-600 to-indigo-600 rounded-t" style="height: ${height}%"></div>
                </div>
            `;
        }).join('');
    }

    /**
     * Inject notification settings link
     */
    injectNotificationSettings() {
        const adminSections = document.getElementById('adminSections');
        const insertPoint = adminSections || document.querySelector('main');
        if (!insertPoint) return;

        const settingsHTML = `
            <div class="bg-white rounded-xl shadow-md p-6 mb-8">
                <div class="flex items-center justify-between">
                    <div class="flex items-center">
                        <div class="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center mr-4">
                            <i class="fas fa-bell text-purple-600 text-xl"></i>
                        </div>
                        <div>
                            <h3 class="text-lg font-semibold text-gray-900">Notifications</h3>
                            <p class="text-sm text-gray-600">Manage your notification preferences</p>
                        </div>
                    </div>
                    <button onclick="navigateTo('/settings.html')" class="px-6 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition font-semibold">
                        Configure
                    </button>
                </div>
            </div>
        `;

        insertPoint.insertAdjacentHTML('beforeend', settingsHTML);
    }

    /**
     * Inject offline indicator
     */
    injectOfflineIndicator() {
        const indicatorHTML = `
            <div id="offlineIndicator" class="hidden fixed bottom-4 left-4 bg-red-500 text-white px-4 py-2 rounded-lg shadow-lg z-50">
                <i class="fas fa-wifi-slash mr-2"></i>
                You're offline
            </div>
        `;

        document.body.insertAdjacentHTML('beforeend', indicatorHTML);

        // Listen for online/offline events
        window.addEventListener('offline', () => {
            document.getElementById('offlineIndicator').classList.remove('hidden');
        });

        window.addEventListener('online', () => {
            document.getElementById('offlineIndicator').classList.add('hidden');
        });
    }

    /**
     * Refresh activity feed
     */
    async refreshActivity() {
        await this.loadRecentActivity();
        const feed = document.getElementById('activityFeed');
        if (feed) {
            feed.innerHTML = this.renderActivityItems();
        }
    }

    /**
     * Escape HTML
     */
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}

// Initialize on DOM ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        window.dashboardEnhancements = new DashboardEnhancements();
        window.dashboardEnhancements.init();
    });
} else {
    window.dashboardEnhancements = new DashboardEnhancements();
    window.dashboardEnhancements.init();
}

// Export
window.DashboardEnhancements = DashboardEnhancements;
