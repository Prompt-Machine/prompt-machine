/**
 * Prompt Machine Freemium SDK
 * JavaScript SDK for integrating freemium features into deployed tools
 *
 * @version 1.0.0
 * @date 2025-11-16
 * @license MIT
 *
 * Usage:
 *   <script src="https://api.prompt-machine.com/sdk/freemium-sdk.js"></script>
 *   <script>
 *     const freemium = new PromptMachineFreemium({
 *       toolId: 'your-tool-uuid',
 *       apiUrl: 'https://api.prompt-machine.com'
 *     });
 *   </script>
 */

(function(window) {
    'use strict';

    /**
     * Main SDK Class
     */
    class PromptMachineFreemium {

        constructor(config = {}) {
            // Configuration
            this.toolId = config.toolId;
            this.apiUrl = config.apiUrl || 'https://api.prompt-machine.com';
            this.debug = config.debug || false;

            // State
            this.sessionId = null;
            this.userId = null;
            this.userTier = 'free';
            this.limits = {};
            this.features = {};

            // Initialize
            this._init();
        }

        /**
         * Initialize SDK
         * @private
         */
        _init() {
            // Get or create session ID
            this.sessionId = this._getOrCreateSessionId();

            // Load tool configuration
            this.loadConfig();

            // Log initialization
            if (this.debug) {
                console.log('[Freemium SDK] Initialized', {
                    toolId: this.toolId,
                    sessionId: this.sessionId,
                    apiUrl: this.apiUrl
                });
            }
        }

        /**
         * Get or create session ID from localStorage
         * @private
         */
        _getOrCreateSessionId() {
            const storageKey = `pm_session_${this.toolId}`;
            let sessionId = localStorage.getItem(storageKey);

            if (!sessionId) {
                // Generate cryptographically random session ID
                sessionId = this._generateSessionId();
                localStorage.setItem(storageKey, sessionId);
            }

            return sessionId;
        }

        /**
         * Generate random session ID
         * @private
         */
        _generateSessionId() {
            const array = new Uint8Array(32);
            crypto.getRandomValues(array);
            return Array.from(array, byte => byte.toString(16).padStart(2, '0')).join('');
        }

        /**
         * Make API request
         * @private
         */
        async _request(endpoint, method = 'GET', data = null) {
            const url = `${this.apiUrl}/api/freemium${endpoint}`;

            const options = {
                method,
                headers: {
                    'Content-Type': 'application/json',
                    'x-session-id': this.sessionId
                }
            };

            if (data && (method === 'POST' || method === 'PUT')) {
                options.body = JSON.stringify(data);
            }

            try {
                const response = await fetch(url, options);
                const result = await response.json();

                if (this.debug) {
                    console.log(`[Freemium SDK] ${method} ${endpoint}`, result);
                }

                return result;
            } catch (error) {
                console.error(`[Freemium SDK] Request failed:`, error);
                throw error;
            }
        }

        /**
         * Load tool configuration (features and limits)
         */
        async loadConfig() {
            try {
                const config = await this._request(`/tool/${this.toolId}/config`);

                if (config.success) {
                    this.userTier = config.tier;
                    this.features = this._indexBy(config.features, 'feature_key');
                    this.limits = this._indexBy(config.limits, 'limit_key');

                    if (this.debug) {
                        console.log('[Freemium SDK] Config loaded', {
                            tier: this.userTier,
                            features: Object.keys(this.features).length,
                            limits: Object.keys(this.limits).length
                        });
                    }
                }

                return config;
            } catch (error) {
                console.error('[Freemium SDK] Failed to load config:', error);
                return null;
            }
        }

        /**
         * Index array by key
         * @private
         */
        _indexBy(array, key) {
            const indexed = {};
            array.forEach(item => {
                indexed[item[key]] = item;
            });
            return indexed;
        }

        /**
         * Check if user has access to a feature
         */
        async checkFeature(featureKey) {
            // Check local cache first
            if (this.features[featureKey]) {
                return {
                    allowed: this.features[featureKey].enabled,
                    value: this.features[featureKey].value,
                    cached: true
                };
            }

            // Make API request
            const result = await this._request('/check-feature', 'POST', {
                tool_id: this.toolId,
                feature_key: featureKey
            });

            return result;
        }

        /**
         * Check if user can perform action (check limit)
         */
        async checkLimit(limitKey, requestedAmount = 1) {
            const result = await this._request('/check-limit', 'POST', {
                tool_id: this.toolId,
                limit_key: limitKey,
                requested_amount: requestedAmount
            });

            return result;
        }

        /**
         * Track usage (manual tracking)
         */
        async trackUsage(limitKey, usageValue = 1) {
            const result = await this._request('/track-usage', 'POST', {
                tool_id: this.toolId,
                limit_key: limitKey,
                usage_value: usageValue
            });

            return result;
        }

        /**
         * ATOMIC: Check limit and track usage in one operation
         * RECOMMENDED: Use this to prevent race conditions
         */
        async useFeature(limitKey, requestedAmount = 1) {
            const result = await this._request('/atomic-check-track', 'POST', {
                tool_id: this.toolId,
                limit_key: limitKey,
                requested_amount: requestedAmount
            });

            // If limit exceeded, show upgrade prompt
            if (!result.allowed && result.reason === 'limit_exceeded') {
                this.showUpgradePrompt(limitKey, result);

                // Track conversion event
                await this.trackConversion('limit_reached', limitKey);
            }

            return result;
        }

        /**
         * Track conversion event
         */
        async trackConversion(eventType, triggerLimitKey = null) {
            const result = await this._request('/track-conversion', 'POST', {
                tool_id: this.toolId,
                event_type: eventType,
                trigger_limit_key: triggerLimitKey,
                current_tier: this.userTier,
                target_tier: this.userTier === 'free' ? 'pro' : 'enterprise'
            });

            return result;
        }

        /**
         * Show upgrade prompt to user
         */
        showUpgradePrompt(limitKey, limitInfo) {
            const limitConfig = this.limits[limitKey];

            const message = limitConfig?.limit_reached_message ||
                `You've reached your ${limitKey} limit (${limitInfo.current_usage}/${limitInfo.limit}).`;

            const upgradeMessage = limitConfig?.upgrade_message ||
                'Upgrade to Pro for unlimited access!';

            // Create modal
            const modal = this._createUpgradeModal(message, upgradeMessage, limitKey);
            document.body.appendChild(modal);

            // Track that prompt was shown
            this.trackConversion('upgrade_prompt_shown', limitKey);
        }

        /**
         * Create upgrade modal
         * @private
         */
        _createUpgradeModal(message, upgradeMessage, limitKey) {
            const modal = document.createElement('div');
            modal.className = 'pm-freemium-modal';
            modal.innerHTML = `
                <div class="pm-freemium-overlay"></div>
                <div class="pm-freemium-dialog">
                    <button class="pm-freemium-close">&times;</button>
                    <div class="pm-freemium-icon">🚀</div>
                    <h2 class="pm-freemium-title">Upgrade to Unlock More</h2>
                    <p class="pm-freemium-message">${message}</p>
                    <p class="pm-freemium-upgrade">${upgradeMessage}</p>
                    <div class="pm-freemium-buttons">
                        <button class="pm-freemium-btn pm-freemium-btn-primary" id="pm-upgrade-btn">
                            Upgrade Now
                        </button>
                        <button class="pm-freemium-btn pm-freemium-btn-secondary" id="pm-close-btn">
                            Maybe Later
                        </button>
                    </div>
                </div>
            `;

            // Add styles
            if (!document.getElementById('pm-freemium-styles')) {
                this._injectStyles();
            }

            // Add event listeners
            modal.querySelector('#pm-upgrade-btn').addEventListener('click', () => {
                this.trackConversion('upgrade_clicked', limitKey);
                window.location.href = `${this.apiUrl}/upgrade?tool=${this.toolId}`;
            });

            const closeButtons = [
                modal.querySelector('#pm-close-btn'),
                modal.querySelector('.pm-freemium-close'),
                modal.querySelector('.pm-freemium-overlay')
            ];

            closeButtons.forEach(btn => {
                btn.addEventListener('click', () => {
                    modal.remove();
                });
            });

            return modal;
        }

        /**
         * Inject CSS styles
         * @private
         */
        _injectStyles() {
            const styles = document.createElement('style');
            styles.id = 'pm-freemium-styles';
            styles.textContent = `
                .pm-freemium-modal {
                    position: fixed;
                    top: 0;
                    left: 0;
                    right: 0;
                    bottom: 0;
                    z-index: 999999;
                    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                }

                .pm-freemium-overlay {
                    position: absolute;
                    top: 0;
                    left: 0;
                    right: 0;
                    bottom: 0;
                    background: rgba(0, 0, 0, 0.7);
                    backdrop-filter: blur(4px);
                }

                .pm-freemium-dialog {
                    position: absolute;
                    top: 50%;
                    left: 50%;
                    transform: translate(-50%, -50%);
                    background: white;
                    border-radius: 16px;
                    padding: 32px;
                    max-width: 500px;
                    width: 90%;
                    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
                    text-align: center;
                }

                .pm-freemium-close {
                    position: absolute;
                    top: 16px;
                    right: 16px;
                    background: none;
                    border: none;
                    font-size: 32px;
                    line-height: 1;
                    color: #999;
                    cursor: pointer;
                    padding: 0;
                    width: 32px;
                    height: 32px;
                }

                .pm-freemium-close:hover {
                    color: #333;
                }

                .pm-freemium-icon {
                    font-size: 64px;
                    margin-bottom: 16px;
                }

                .pm-freemium-title {
                    font-size: 28px;
                    font-weight: 700;
                    margin: 0 0 16px 0;
                    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                    -webkit-background-clip: text;
                    -webkit-text-fill-color: transparent;
                    background-clip: text;
                }

                .pm-freemium-message {
                    font-size: 16px;
                    color: #666;
                    margin: 0 0 12px 0;
                    line-height: 1.5;
                }

                .pm-freemium-upgrade {
                    font-size: 18px;
                    font-weight: 600;
                    color: #333;
                    margin: 0 0 24px 0;
                }

                .pm-freemium-buttons {
                    display: flex;
                    gap: 12px;
                    justify-content: center;
                }

                .pm-freemium-btn {
                    padding: 14px 28px;
                    border-radius: 8px;
                    font-size: 16px;
                    font-weight: 600;
                    cursor: pointer;
                    border: none;
                    transition: all 0.2s;
                }

                .pm-freemium-btn-primary {
                    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                    color: white;
                }

                .pm-freemium-btn-primary:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
                }

                .pm-freemium-btn-secondary {
                    background: #f5f5f5;
                    color: #666;
                }

                .pm-freemium-btn-secondary:hover {
                    background: #e0e0e0;
                }
            `;
            document.head.appendChild(styles);
        }

        /**
         * Get usage statistics for a limit
         */
        getUsageStats(limitKey) {
            const limit = this.limits[limitKey];
            if (!limit) {
                return null;
            }

            return {
                current: limit.current_usage || 0,
                limit: limit.limit,
                remaining: limit.remaining || 0,
                percentage: limit.limit > 0 ? (limit.current_usage / limit.limit * 100).toFixed(0) : 0,
                unlimited: limit.limit === -1
            };
        }

        /**
         * Show usage badge on page
         */
        showUsageBadge(limitKey, containerId) {
            const stats = this.getUsageStats(limitKey);
            if (!stats) return;

            const container = document.getElementById(containerId);
            if (!container) return;

            const badge = document.createElement('div');
            badge.className = 'pm-usage-badge';

            if (stats.unlimited) {
                badge.innerHTML = `
                    <div class="pm-usage-label">${limitKey}</div>
                    <div class="pm-usage-value">Unlimited ∞</div>
                `;
            } else {
                badge.innerHTML = `
                    <div class="pm-usage-label">${limitKey}</div>
                    <div class="pm-usage-progress">
                        <div class="pm-usage-bar" style="width: ${stats.percentage}%"></div>
                    </div>
                    <div class="pm-usage-value">${stats.current} / ${stats.limit}</div>
                `;
            }

            container.appendChild(badge);
        }

        /**
         * Feature-gated content
         * Hide/show content based on feature access
         */
        async gateFeature(featureKey, elementId, options = {}) {
            const element = document.getElementById(elementId);
            if (!element) return;

            const result = await this.checkFeature(featureKey);

            if (result.allowed) {
                element.style.display = options.displayWhenAllowed || 'block';
            } else {
                element.style.display = 'none';

                if (options.showUpgradeButton) {
                    const upgradeBtn = document.createElement('button');
                    upgradeBtn.textContent = options.upgradeButtonText || 'Unlock This Feature';
                    upgradeBtn.className = 'pm-unlock-btn';
                    upgradeBtn.onclick = () => {
                        this.showUpgradePrompt(featureKey, result);
                    };
                    element.parentNode.insertBefore(upgradeBtn, element);
                }
            }
        }
    }

    // Export to window
    window.PromptMachineFreemium = PromptMachineFreemium;

    // AMD/CommonJS support
    if (typeof define === 'function' && define.amd) {
        define([], function() { return PromptMachineFreemium; });
    } else if (typeof module !== 'undefined' && module.exports) {
        module.exports = PromptMachineFreemium;
    }

})(typeof window !== 'undefined' ? window : this);
