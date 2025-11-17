/**
 * Notification Settings Component
 *
 * Provides UI for managing push notification preferences
 */

class NotificationSettings {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        if (!this.container) {
            console.error('[NotificationSettings] Container not found:', containerId);
            return;
        }

        this.preferences = this.loadPreferences();
        this.render();
        this.attachEventListeners();
    }

    /**
     * Load notification preferences from localStorage
     */
    loadPreferences() {
        try {
            const saved = localStorage.getItem('pm_notification_prefs');
            return saved ? JSON.parse(saved) : this.getDefaultPreferences();
        } catch (error) {
            return this.getDefaultPreferences();
        }
    }

    /**
     * Get default notification preferences
     */
    getDefaultPreferences() {
        return {
            enabled: false,
            categories: {
                newTools: true,
                toolUpdates: true,
                newsletter: true,
                promotions: false,
                systemUpdates: true
            },
            quiet_hours: {
                enabled: false,
                start: '22:00',
                end: '08:00'
            },
            sound: true,
            vibrate: true
        };
    }

    /**
     * Save preferences
     */
    savePreferences() {
        try {
            localStorage.setItem('pm_notification_prefs', JSON.stringify(this.preferences));
            console.log('[NotificationSettings] Preferences saved');
        } catch (error) {
            console.error('[NotificationSettings] Failed to save preferences:', error);
        }
    }

    /**
     * Render the settings UI
     */
    render() {
        const status = window.swManager ? window.swManager.getStatus() : {
            supported: false,
            pushSupported: false,
            pushPermission: 'unsupported'
        };

        this.container.innerHTML = `
            <div class="notification-settings">
                <!-- Header -->
                <div class="settings-header mb-6">
                    <h3 class="text-2xl font-bold text-gray-900 mb-2">
                        <i class="fas fa-bell mr-2 text-purple-600"></i>
                        Notification Settings
                    </h3>
                    <p class="text-gray-600">
                        Manage how and when you receive notifications from Prompt Engineer
                    </p>
                </div>

                <!-- Browser Support Check -->
                ${!status.pushSupported ? `
                    <div class="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6">
                        <div class="flex items-start">
                            <i class="fas fa-exclamation-triangle text-yellow-600 text-xl mr-3 mt-1"></i>
                            <div>
                                <h4 class="font-semibold text-yellow-800 mb-1">Push Notifications Not Supported</h4>
                                <p class="text-sm text-yellow-700">
                                    Your browser doesn't support push notifications. Please use a modern browser like Chrome, Firefox, or Edge.
                                </p>
                            </div>
                        </div>
                    </div>
                ` : ''}

                <!-- Master Toggle -->
                <div class="bg-white rounded-lg shadow-md p-6 mb-6">
                    <div class="flex items-center justify-between">
                        <div class="flex-1">
                            <h4 class="text-lg font-semibold text-gray-900 mb-1">
                                Enable Notifications
                            </h4>
                            <p class="text-sm text-gray-600">
                                ${status.pushPermission === 'granted' ? 'Notifications are enabled' :
                                  status.pushPermission === 'denied' ? 'Notifications are blocked by your browser' :
                                  'Get updates about new tools, features, and more'}
                            </p>
                        </div>
                        <div class="ml-4">
                            ${status.pushPermission === 'default' ? `
                                <button id="enable-notifications" class="px-6 py-3 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-lg hover:from-purple-700 hover:to-indigo-700 transition font-semibold shadow-md">
                                    <i class="fas fa-bell mr-2"></i>
                                    Enable
                                </button>
                            ` : status.pushPermission === 'granted' ? `
                                <div class="flex items-center space-x-2">
                                    <span class="flex items-center text-green-600 font-medium">
                                        <i class="fas fa-check-circle mr-2"></i>
                                        Enabled
                                    </span>
                                    <button id="disable-notifications" class="px-4 py-2 bg-red-100 text-red-600 rounded-lg hover:bg-red-200 transition font-medium text-sm">
                                        Disable
                                    </button>
                                </div>
                            ` : `
                                <div class="text-right">
                                    <span class="flex items-center text-red-600 font-medium mb-2">
                                        <i class="fas fa-times-circle mr-2"></i>
                                        Blocked
                                    </span>
                                    <p class="text-xs text-gray-500">
                                        Enable in browser settings
                                    </p>
                                </div>
                            `}
                        </div>
                    </div>
                </div>

                <!-- Notification Categories -->
                ${status.pushPermission === 'granted' ? `
                    <div class="bg-white rounded-lg shadow-md p-6 mb-6">
                        <h4 class="text-lg font-semibold text-gray-900 mb-4">
                            Notification Types
                        </h4>

                        <div class="space-y-4">
                            ${this.renderToggle('newTools', '🎉 New Tools', 'Get notified when new AI tools are launched')}
                            ${this.renderToggle('toolUpdates', '🔄 Tool Updates', 'Updates to tools you use frequently')}
                            ${this.renderToggle('newsletter', '📧 Newsletter', 'Weekly digest of tips and insights')}
                            ${this.renderToggle('promotions', '🎁 Promotions', 'Special offers and discounts')}
                            ${this.renderToggle('systemUpdates', '⚙️ System Updates', 'Important system announcements')}
                        </div>
                    </div>

                    <!-- Quiet Hours -->
                    <div class="bg-white rounded-lg shadow-md p-6 mb-6">
                        <div class="flex items-center justify-between mb-4">
                            <div>
                                <h4 class="text-lg font-semibold text-gray-900">
                                    🌙 Quiet Hours
                                </h4>
                                <p class="text-sm text-gray-600">
                                    Don't disturb me during these hours
                                </p>
                            </div>
                            <label class="relative inline-flex items-center cursor-pointer">
                                <input type="checkbox" id="quiet-hours-enabled" ${this.preferences.quiet_hours.enabled ? 'checked' : ''} class="sr-only peer">
                                <div class="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-purple-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-purple-600"></div>
                            </label>
                        </div>

                        <div id="quiet-hours-settings" class="${this.preferences.quiet_hours.enabled ? '' : 'hidden'} grid grid-cols-2 gap-4">
                            <div>
                                <label class="block text-sm font-medium text-gray-700 mb-2">Start Time</label>
                                <input type="time" id="quiet-hours-start" value="${this.preferences.quiet_hours.start}" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent">
                            </div>
                            <div>
                                <label class="block text-sm font-medium text-gray-700 mb-2">End Time</label>
                                <input type="time" id="quiet-hours-end" value="${this.preferences.quiet_hours.end}" class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent">
                            </div>
                        </div>
                    </div>

                    <!-- Notification Behavior -->
                    <div class="bg-white rounded-lg shadow-md p-6 mb-6">
                        <h4 class="text-lg font-semibold text-gray-900 mb-4">
                            Notification Behavior
                        </h4>

                        <div class="space-y-3">
                            <label class="flex items-center cursor-pointer">
                                <input type="checkbox" id="sound-enabled" ${this.preferences.sound ? 'checked' : ''} class="w-5 h-5 text-purple-600 border-gray-300 rounded focus:ring-purple-500">
                                <span class="ml-3 text-gray-700">
                                    <i class="fas fa-volume-up mr-2 text-purple-600"></i>
                                    Play sound
                                </span>
                            </label>

                            <label class="flex items-center cursor-pointer">
                                <input type="checkbox" id="vibrate-enabled" ${this.preferences.vibrate ? 'checked' : ''} class="w-5 h-5 text-purple-600 border-gray-300 rounded focus:ring-purple-500">
                                <span class="ml-3 text-gray-700">
                                    <i class="fas fa-mobile-alt mr-2 text-purple-600"></i>
                                    Vibrate (mobile)
                                </span>
                            </label>
                        </div>
                    </div>

                    <!-- Test Notification -->
                    <div class="bg-white rounded-lg shadow-md p-6">
                        <h4 class="text-lg font-semibold text-gray-900 mb-4">
                            Test Notifications
                        </h4>
                        <button id="test-notification" class="px-6 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition font-semibold">
                            <i class="fas fa-paper-plane mr-2"></i>
                            Send Test Notification
                        </button>
                        <p class="text-sm text-gray-600 mt-2">
                            Check if notifications are working correctly
                        </p>
                    </div>
                ` : ''}

                <!-- Info Footer -->
                <div class="mt-6 p-4 bg-gray-50 rounded-lg">
                    <p class="text-sm text-gray-600">
                        <i class="fas fa-info-circle mr-2 text-gray-400"></i>
                        Notification preferences are stored locally on your device and synced across sessions.
                    </p>
                </div>
            </div>
        `;

        this.attachEventListeners();
    }

    /**
     * Render a toggle switch for a category
     */
    renderToggle(key, label, description) {
        const checked = this.preferences.categories[key];
        return `
            <div class="flex items-center justify-between py-3 border-b border-gray-100 last:border-0">
                <div class="flex-1">
                    <div class="font-medium text-gray-900">${label}</div>
                    <div class="text-sm text-gray-600">${description}</div>
                </div>
                <label class="relative inline-flex items-center cursor-pointer ml-4">
                    <input type="checkbox" data-category="${key}" ${checked ? 'checked' : ''} class="category-toggle sr-only peer">
                    <div class="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-purple-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-purple-600"></div>
                </label>
            </div>
        `;
    }

    /**
     * Attach event listeners
     */
    attachEventListeners() {
        // Enable notifications button
        const enableBtn = this.container.querySelector('#enable-notifications');
        if (enableBtn) {
            enableBtn.addEventListener('click', () => this.enableNotifications());
        }

        // Disable notifications button
        const disableBtn = this.container.querySelector('#disable-notifications');
        if (disableBtn) {
            disableBtn.addEventListener('click', () => this.disableNotifications());
        }

        // Category toggles
        this.container.querySelectorAll('.category-toggle').forEach(toggle => {
            toggle.addEventListener('change', (e) => {
                const category = e.target.dataset.category;
                this.preferences.categories[category] = e.target.checked;
                this.savePreferences();
            });
        });

        // Quiet hours toggle
        const quietHoursToggle = this.container.querySelector('#quiet-hours-enabled');
        if (quietHoursToggle) {
            quietHoursToggle.addEventListener('change', (e) => {
                this.preferences.quiet_hours.enabled = e.target.checked;
                const settings = this.container.querySelector('#quiet-hours-settings');
                if (settings) {
                    settings.classList.toggle('hidden', !e.target.checked);
                }
                this.savePreferences();
            });
        }

        // Quiet hours times
        ['start', 'end'].forEach(type => {
            const input = this.container.querySelector(`#quiet-hours-${type}`);
            if (input) {
                input.addEventListener('change', (e) => {
                    this.preferences.quiet_hours[type] = e.target.value;
                    this.savePreferences();
                });
            }
        });

        // Sound and vibrate
        const soundToggle = this.container.querySelector('#sound-enabled');
        if (soundToggle) {
            soundToggle.addEventListener('change', (e) => {
                this.preferences.sound = e.target.checked;
                this.savePreferences();
            });
        }

        const vibrateToggle = this.container.querySelector('#vibrate-enabled');
        if (vibrateToggle) {
            vibrateToggle.addEventListener('change', (e) => {
                this.preferences.vibrate = e.target.checked;
                this.savePreferences();
            });
        }

        // Test notification
        const testBtn = this.container.querySelector('#test-notification');
        if (testBtn) {
            testBtn.addEventListener('click', () => this.sendTestNotification());
        }
    }

    /**
     * Enable notifications
     */
    async enableNotifications() {
        if (!window.swManager) {
            alert('Service worker not available');
            return;
        }

        const granted = await window.swManager.requestPermission();

        if (granted) {
            this.preferences.enabled = true;
            this.savePreferences();
            this.render();
        } else {
            alert('Notification permission was denied. Please check your browser settings.');
        }
    }

    /**
     * Disable notifications
     */
    async disableNotifications() {
        if (!window.swManager) return;

        const confirmed = confirm('Are you sure you want to disable notifications?');
        if (!confirmed) return;

        await window.swManager.unsubscribe();
        this.preferences.enabled = false;
        this.savePreferences();
        this.render();
    }

    /**
     * Send test notification
     */
    async sendTestNotification() {
        if (!window.swManager) {
            alert('Service worker not available');
            return;
        }

        await window.swManager.showNotification('Test Notification', {
            body: 'If you see this, notifications are working perfectly! 🎉',
            icon: '/images/icon-192.png',
            badge: '/images/badge-72.png',
            tag: 'test-notification',
            requireInteraction: false,
            vibrate: this.preferences.vibrate ? [200, 100, 200] : undefined,
            silent: !this.preferences.sound
        });
    }

    /**
     * Check if currently in quiet hours
     */
    isQuietHours() {
        if (!this.preferences.quiet_hours.enabled) return false;

        const now = new Date();
        const currentTime = now.getHours() * 60 + now.getMinutes();

        const [startHour, startMin] = this.preferences.quiet_hours.start.split(':').map(Number);
        const [endHour, endMin] = this.preferences.quiet_hours.end.split(':').map(Number);

        const startTime = startHour * 60 + startMin;
        const endTime = endHour * 60 + endMin;

        if (startTime < endTime) {
            return currentTime >= startTime && currentTime < endTime;
        } else {
            // Quiet hours span midnight
            return currentTime >= startTime || currentTime < endTime;
        }
    }

    /**
     * Get current preferences
     */
    getPreferences() {
        return { ...this.preferences };
    }
}

// Make available globally
window.NotificationSettings = NotificationSettings;

// Export for module systems
if (typeof module !== 'undefined' && module.exports) {
    module.exports = NotificationSettings;
}
