// Achievements Widget Component
// Display user achievements, badges, and leaderboard

class AchievementsWidget {
    constructor() {
        this.achievements = [];
        this.leaderboard = [];
        this.totalPoints = 0;
    }

    async init(containerId = 'achievements-widget') {
        this.containerId = containerId;
        await this.loadData();
        this.render();
    }

    async loadData() {
        try {
            // Load user achievements
            const achievementsResponse = await smartFetch(`${getApiUrl()}/instavibe/achievements`, {
                headers: {
                    'Authorization': `Bearer ${getAuthToken()}`
                }
            });

            if (achievementsResponse.success) {
                this.achievements = achievementsResponse.achievements || [];
                this.totalPoints = achievementsResponse.totalPoints || 0;
                this.totalAchievements = achievementsResponse.totalAchievements || 0;
                this.availableAchievements = achievementsResponse.availableAchievements || 0;
            }

            // Load leaderboard
            const leaderboardResponse = await smartFetch(`${getApiUrl()}/instavibe/leaderboard?limit=10`, {
                headers: {
                    'Authorization': `Bearer ${getAuthToken()}`
                }
            });

            if (leaderboardResponse.success) {
                this.leaderboard = leaderboardResponse.leaderboard || [];
            }

        } catch (error) {
            console.error('Failed to load achievements:', error);
        }
    }

    getTierColor(tier) {
        const colors = {
            'bronze': 'from-orange-400 to-orange-600',
            'silver': 'from-gray-400 to-gray-600',
            'gold': 'from-yellow-400 to-yellow-600',
            'platinum': 'from-purple-400 to-purple-600'
        };
        return colors[tier] || 'from-gray-400 to-gray-600';
    }

    getTierIcon(tier) {
        const icons = {
            'bronze': 'fas fa-medal',
            'silver': 'fas fa-trophy',
            'gold': 'fas fa-crown',
            'platinum': 'fas fa-gem'
        };
        return icons[tier] || 'fas fa-star';
    }

    render() {
        const container = document.getElementById(this.containerId);
        if (!container) return;

        const progressPercent = this.availableAchievements > 0
            ? (this.totalAchievements / this.availableAchievements * 100).toFixed(0)
            : 0;

        container.innerHTML = `
            <div class="bg-white rounded-lg shadow-lg overflow-hidden">
                <!-- Header -->
                <div class="bg-gradient-to-r from-purple-600 to-indigo-600 text-white p-6">
                    <div class="flex items-center justify-between">
                        <div>
                            <h2 class="text-2xl font-bold">
                                <i class="fas fa-trophy mr-2"></i>Your Achievements
                            </h2>
                            <p class="text-purple-100 mt-1">Keep building to unlock more!</p>
                        </div>
                        <div class="text-right">
                            <div class="text-4xl font-bold">${this.totalPoints}</div>
                            <div class="text-purple-200 text-sm">Points</div>
                        </div>
                    </div>

                    <!-- Progress -->
                    <div class="mt-4">
                        <div class="flex justify-between text-sm mb-2">
                            <span>${this.totalAchievements} / ${this.availableAchievements} Unlocked</span>
                            <span>${progressPercent}%</span>
                        </div>
                        <div class="w-full bg-purple-700 rounded-full h-3">
                            <div class="bg-white rounded-full h-3 transition-all duration-500" style="width: ${progressPercent}%"></div>
                        </div>
                    </div>
                </div>

                <!-- Tabs -->
                <div class="border-b border-gray-200">
                    <div class="flex">
                        <button onclick="achievementsWidget.showTab('achievements')"
                                class="flex-1 py-3 text-center font-medium transition-colors border-b-2 border-purple-600 text-purple-600"
                                id="tab-achievements">
                            <i class="fas fa-medal mr-2"></i>My Achievements
                        </button>
                        <button onclick="achievementsWidget.showTab('leaderboard')"
                                class="flex-1 py-3 text-center font-medium transition-colors border-b-2 border-transparent text-gray-600 hover:text-purple-600"
                                id="tab-leaderboard">
                            <i class="fas fa-chart-bar mr-2"></i>Leaderboard
                        </button>
                    </div>
                </div>

                <!-- Content -->
                <div class="p-6">
                    <!-- Achievements Tab -->
                    <div id="content-achievements">
                        ${this.renderAchievements()}
                    </div>

                    <!-- Leaderboard Tab -->
                    <div id="content-leaderboard" class="hidden">
                        ${this.renderLeaderboard()}
                    </div>
                </div>
            </div>
        `;
    }

    renderAchievements() {
        if (this.achievements.length === 0) {
            return `
                <div class="text-center py-12">
                    <div class="text-6xl mb-4">🎯</div>
                    <h3 class="text-xl font-semibold text-gray-900 mb-2">Start Your Journey!</h3>
                    <p class="text-gray-600">Create your first app to unlock achievements</p>
                </div>
            `;
        }

        // Group by tier
        const grouped = {
            platinum: [],
            gold: [],
            silver: [],
            bronze: []
        };

        this.achievements.forEach(achievement => {
            const tier = achievement.achievement_tier || 'bronze';
            if (grouped[tier]) {
                grouped[tier].push(achievement);
            }
        });

        let html = '<div class="space-y-6">';

        // Render each tier
        ['platinum', 'gold', 'silver', 'bronze'].forEach(tier => {
            if (grouped[tier].length > 0) {
                html += `
                    <div>
                        <h3 class="text-sm font-semibold text-gray-500 uppercase mb-3">
                            ${tier} Achievements (${grouped[tier].length})
                        </h3>
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                            ${grouped[tier].map(achievement => this.renderAchievementCard(achievement)).join('')}
                        </div>
                    </div>
                `;
            }
        });

        html += '</div>';
        return html;
    }

    renderAchievementCard(achievement) {
        const tierColor = this.getTierColor(achievement.achievement_tier);
        const tierIcon = this.getTierIcon(achievement.achievement_tier);
        const timeAgo = this.getTimeAgo(new Date(achievement.unlocked_at));

        return `
            <div class="border-2 border-gray-200 rounded-lg p-4 hover:border-purple-500 transition-all hover:shadow-md">
                <div class="flex items-start">
                    <div class="w-14 h-14 bg-gradient-to-br ${tierColor} rounded-lg flex items-center justify-center text-white text-2xl mr-4 flex-shrink-0">
                        ${achievement.achievement_icon || `<i class="${tierIcon}"></i>`}
                    </div>
                    <div class="flex-1">
                        <h4 class="font-semibold text-gray-900">${achievement.achievement_name}</h4>
                        <p class="text-sm text-gray-600 mt-1">${achievement.achievement_description}</p>
                        <div class="flex items-center justify-between mt-2">
                            <span class="text-xs font-medium text-purple-600">
                                +${achievement.points_awarded} points
                            </span>
                            <span class="text-xs text-gray-400">${timeAgo}</span>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    renderLeaderboard() {
        if (this.leaderboard.length === 0) {
            return `
                <div class="text-center py-12">
                    <i class="fas fa-users text-gray-300 text-5xl mb-4"></i>
                    <p class="text-gray-600">Leaderboard data not available</p>
                </div>
            `;
        }

        return `
            <div class="space-y-2">
                ${this.leaderboard.map((user, index) => this.renderLeaderboardEntry(user, index)).join('')}
            </div>
        `;
    }

    renderLeaderboardEntry(user, index) {
        const rank = index + 1;
        const rankColors = {
            1: 'bg-gradient-to-br from-yellow-400 to-yellow-600',
            2: 'bg-gradient-to-br from-gray-400 to-gray-600',
            3: 'bg-gradient-to-br from-orange-400 to-orange-600'
        };
        const rankColor = rankColors[rank] || 'bg-gray-200 text-gray-700';

        return `
            <div class="flex items-center p-4 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors">
                <div class="w-10 h-10 ${rankColor} rounded-full flex items-center justify-center text-white font-bold mr-4">
                    ${rank <= 3 ? '<i class="fas fa-trophy"></i>' : rank}
                </div>
                <div class="flex-1">
                    <div class="font-semibold text-gray-900">${user.username || 'Anonymous'}</div>
                    <div class="text-sm text-gray-600">
                        ${user.achievement_count} achievements unlocked
                    </div>
                </div>
                <div class="text-right">
                    <div class="text-xl font-bold text-purple-600">${user.total_points || 0}</div>
                    <div class="text-xs text-gray-500">points</div>
                </div>
            </div>
        `;
    }

    showTab(tabName) {
        // Update tab buttons
        const tabs = ['achievements', 'leaderboard'];
        tabs.forEach(tab => {
            const button = document.getElementById(`tab-${tab}`);
            const content = document.getElementById(`content-${tab}`);

            if (tab === tabName) {
                button.classList.add('border-purple-600', 'text-purple-600');
                button.classList.remove('border-transparent', 'text-gray-600');
                content.classList.remove('hidden');
            } else {
                button.classList.remove('border-purple-600', 'text-purple-600');
                button.classList.add('border-transparent', 'text-gray-600');
                content.classList.add('hidden');
            }
        });
    }

    getTimeAgo(date) {
        const seconds = Math.floor((new Date() - date) / 1000);
        if (seconds < 60) return 'just now';
        const minutes = Math.floor(seconds / 60);
        if (minutes < 60) return `${minutes}m ago`;
        const hours = Math.floor(minutes / 60);
        if (hours < 24) return `${hours}h ago`;
        const days = Math.floor(hours / 24);
        if (days < 30) return `${days}d ago`;
        const months = Math.floor(days / 30);
        return `${months}mo ago`;
    }

    async refresh() {
        await this.loadData();
        this.render();
    }
}

// Create global instance
const achievementsWidget = new AchievementsWidget();
