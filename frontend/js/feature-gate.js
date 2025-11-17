/**
 * Feature Gating System for Deployed Apps
 * Handles tier-based feature access control and upgrade prompts
 */

(function() {
    'use strict';

    class FeatureGate {
        constructor() {
            this.tierInfo = null;
            this.features = {};
            this.initialized = false;
        }

        /**
         * Initialize feature gating system
         */
        async init() {
            if (this.initialized) {
                return;
            }

            try {
                // Load user's tier information
                await this.loadTierInfo();

                // Process all feature-gated elements
                this.processGatedElements();

                this.initialized = true;
                console.log('[FeatureGate] Initialized with tier:', this.tierInfo?.tier);

            } catch (error) {
                console.error('[FeatureGate] Initialization error:', error);
            }
        }

        /**
         * Load user's tier information from API
         */
        async loadTierInfo() {
            try {
                // Check if window.TIER_INFO is already provided (server-side injection)
                if (window.TIER_INFO) {
                    this.tierInfo = window.TIER_INFO;
                    this.features = window.TIER_INFO.features || {};
                    return;
                }

                // Otherwise fetch from API
                const response = await fetch('/api/auth/tier-info', {
                    method: 'GET',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    credentials: 'include'
                });

                if (!response.ok) {
                    throw new Error('Failed to load tier info');
                }

                const data = await response.json();
                this.tierInfo = data.tierInfo || { tier: 'free', features: {} };
                this.features = this.tierInfo.features || {};

            } catch (error) {
                console.error('[FeatureGate] Error loading tier info:', error);
                // Default to free tier
                this.tierInfo = { tier: 'free', features: {} };
                this.features = {};
            }
        }

        /**
         * Check if user has access to a feature
         * @param {string} featureSlug - Feature slug (e.g., 'advanced_code_generation')
         * @returns {boolean}
         */
        hasFeature(featureSlug) {
            if (!this.features || Object.keys(this.features).length === 0) {
                return false;
            }

            const featureValue = this.features[featureSlug];

            if (featureValue === null || featureValue === undefined) {
                return false;
            }

            // Handle boolean features
            if (typeof featureValue === 'boolean') {
                return featureValue;
            }

            // Handle "true"/"false" values
            if (featureValue === true || featureValue === 'true') {
                return true;
            }

            return false;
        }

        /**
         * Process all elements with data-feature attribute
         */
        processGatedElements() {
            const gatedElements = document.querySelectorAll('[data-feature]');

            gatedElements.forEach(element => {
                const requiredFeature = element.getAttribute('data-feature');
                const hasAccess = this.hasFeature(requiredFeature);

                if (!hasAccess) {
                    // Hide the feature or show upgrade prompt
                    const gateMode = element.getAttribute('data-gate-mode') || 'hide';

                    switch (gateMode) {
                        case 'hide':
                            element.style.display = 'none';
                            break;

                        case 'disable':
                            element.disabled = true;
                            element.classList.add('feature-locked');
                            element.title = 'This feature requires a premium plan';
                            break;

                        case 'blur':
                            element.classList.add('feature-blurred');
                            element.style.filter = 'blur(5px)';
                            element.style.pointerEvents = 'none';
                            break;

                        case 'overlay':
                            this.addUpgradeOverlay(element, requiredFeature);
                            break;

                        default:
                            element.style.display = 'none';
                    }

                    // Add click handler for upgrade prompt
                    if (gateMode !== 'hide') {
                        element.addEventListener('click', (e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            this.showUpgradePrompt(requiredFeature);
                        });
                    }
                } else {
                    // User has access - ensure element is visible
                    element.classList.remove('feature-locked', 'feature-blurred');
                    element.style.filter = '';
                    element.style.pointerEvents = '';
                }
            });
        }

        /**
         * Add upgrade overlay to element
         */
        addUpgradeOverlay(element, featureSlug) {
            const wrapper = document.createElement('div');
            wrapper.style.cssText = 'position: relative;';

            element.parentNode.insertBefore(wrapper, element);
            wrapper.appendChild(element);

            const overlay = document.createElement('div');
            overlay.className = 'feature-gate-overlay';
            overlay.style.cssText = `
                position: absolute;
                top: 0;
                left: 0;
                right: 0;
                bottom: 0;
                background: rgba(102, 126, 234, 0.95);
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                z-index: 1000;
                border-radius: 8px;
                cursor: pointer;
            `;

            overlay.innerHTML = `
                <div style="text-align: center; color: white; padding: 20px;">
                    <i class="fas fa-lock" style="font-size: 2rem; margin-bottom: 10px;"></i>
                    <h3 style="margin: 10px 0;">Premium Feature</h3>
                    <p style="margin: 10px 0;">Upgrade to unlock this feature</p>
                    <button class="btn btn-primary" style="margin-top: 10px; background: white; color: #667eea; border: none; padding: 10px 20px; border-radius: 6px; cursor: pointer; font-weight: 600;">
                        Upgrade Now
                    </button>
                </div>
            `;

            overlay.addEventListener('click', () => {
                this.showUpgradePrompt(featureSlug);
            });

            wrapper.appendChild(overlay);
        }

        /**
         * Show upgrade prompt modal
         */
        showUpgradePrompt(featureSlug) {
            const featureName = this.getFeatureName(featureSlug);
            const currentTier = this.tierInfo?.tier || 'free';

            // Create modal
            const modal = document.createElement('div');
            modal.className = 'feature-gate-modal';
            modal.style.cssText = `
                position: fixed;
                top: 0;
                left: 0;
                right: 0;
                bottom: 0;
                background: rgba(0, 0, 0, 0.8);
                display: flex;
                align-items: center;
                justify-content: center;
                z-index: 10000;
            `;

            modal.innerHTML = `
                <div style="background: white; border-radius: 12px; padding: 30px; max-width: 500px; width: 90%; box-shadow: 0 10px 40px rgba(0,0,0,0.3);">
                    <div style="text-align: center;">
                        <i class="fas fa-crown" style="font-size: 3rem; color: #667eea; margin-bottom: 20px;"></i>
                        <h2 style="margin: 0 0 10px 0; color: #333;">Upgrade Required</h2>
                        <p style="color: #666; margin: 0 0 20px 0;">
                            The feature <strong>${featureName}</strong> requires a premium plan.
                        </p>
                        <p style="color: #666; margin: 0 0 30px 0;">
                            You're currently on the <strong>${currentTier}</strong> plan.
                        </p>
                        <div style="display: flex; gap: 10px; justify-content: center;">
                            <button class="btn-upgrade" style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; border: none; padding: 12px 30px; border-radius: 8px; cursor: pointer; font-weight: 600; font-size: 16px;">
                                View Plans
                            </button>
                            <button class="btn-close" style="background: #e5e7eb; color: #666; border: none; padding: 12px 30px; border-radius: 8px; cursor: pointer; font-weight: 600; font-size: 16px;">
                                Maybe Later
                            </button>
                        </div>
                    </div>
                </div>
            `;

            document.body.appendChild(modal);

            // Add event listeners
            modal.querySelector('.btn-upgrade').addEventListener('click', () => {
                window.location.href = 'https://prompt-machine.com/packages/';
            });

            modal.querySelector('.btn-close').addEventListener('click', () => {
                document.body.removeChild(modal);
            });

            modal.addEventListener('click', (e) => {
                if (e.target === modal) {
                    document.body.removeChild(modal);
                }
            });
        }

        /**
         * Get human-readable feature name
         */
        getFeatureName(featureSlug) {
            const featureNames = {
                'advanced_code_generation': 'Advanced Code Generation',
                'seo_optimization': 'SEO Optimization',
                'premium_templates': 'Premium Templates',
                'analytics_tracking': 'Analytics Tracking',
                'custom_domain': 'Custom Domain',
                'white_label': 'White Label Branding'
            };

            return featureNames[featureSlug] || featureSlug.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
        }
    }

    // Create global instance
    window.FeatureGate = new FeatureGate();

    // Auto-initialize on DOM ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            window.FeatureGate.init();
        });
    } else {
        window.FeatureGate.init();
    }

})();
