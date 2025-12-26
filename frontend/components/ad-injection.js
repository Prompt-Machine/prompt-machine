/**
 * Ad Injection Helper for Deployed Tools
 * Automatically injects advertisements based on configuration
 *
 * Usage: Include in deployed tool HTML
 * <script src="/components/ad-injection.js"></script>
 */

(function() {
    'use strict';

    /**
     * Ad configuration - loaded from deployment metadata
     * This will be replaced during deployment with actual config
     */
    const AD_CONFIG = window.AD_CONFIG || {
        enabled: false,
        provider: null,
        publisher_id: null,
        placements: {}
    };

    /**
     * Create AdSense ad unit
     */
    function createAdSenseAd(placement, config) {
        const container = document.createElement('div');
        container.className = `ad-container ad-${placement}`;
        container.style.cssText = 'margin: 20px 0; text-align: center; min-height: 90px;';

        // Add label for transparency
        const label = document.createElement('div');
        label.className = 'ad-label';
        label.style.cssText = 'font-size: 10px; color: #999; margin-bottom: 5px; text-transform: uppercase; letter-spacing: 0.5px;';
        label.textContent = 'Advertisement';
        container.appendChild(label);

        // Create AdSense ins element
        const ins = document.createElement('ins');
        ins.className = 'adsbygoogle';
        ins.style.cssText = 'display:block';
        ins.setAttribute('data-ad-client', config.publisher_id || '');
        ins.setAttribute('data-ad-slot', config.slot_id || '');

        // Set ad format based on placement
        switch (placement) {
            case 'header':
                ins.setAttribute('data-ad-format', 'auto');
                ins.setAttribute('data-full-width-responsive', 'true');
                break;
            case 'footer':
                ins.setAttribute('data-ad-format', 'auto');
                ins.setAttribute('data-full-width-responsive', 'true');
                break;
            case 'sidebar':
                ins.setAttribute('data-ad-format', 'vertical');
                break;
            case 'content':
            case 'inline':
                ins.setAttribute('data-ad-format', 'fluid');
                ins.setAttribute('data-ad-layout-key', '-6t+ed+2i-1n-4w');
                break;
            default:
                ins.setAttribute('data-ad-format', 'auto');
        }

        container.appendChild(ins);

        // Push ad
        try {
            (window.adsbygoogle = window.adsbygoogle || []).push({});
        } catch (e) {
            console.error('AdSense push error:', e);
        }

        return container;
    }

    /**
     * Create custom ad unit
     */
    function createCustomAd(placement, config) {
        const container = document.createElement('div');
        container.className = `ad-container ad-${placement}`;
        container.style.cssText = 'margin: 20px 0; text-align: center;';

        if (config.custom_code) {
            container.innerHTML = config.custom_code;
        }

        return container;
    }

    /**
     * Create demo ad placeholder
     */
    function createDemoAd(placement, config) {
        const container = document.createElement('div');
        container.className = `ad-container ad-${placement}`;
        container.style.cssText = 'margin: 20px 0;';

        const placeholder = document.createElement('div');
        placeholder.className = 'ad-placeholder';
        placeholder.style.cssText = `
            background: linear-gradient(135deg, #667eea 0%, #764ba2 50%, #f093fb 100%);
            padding: 20px;
            text-align: center;
            border-radius: 8px;
            box-shadow: 0 4px 6px rgba(0,0,0,0.1);
        `;

        const text = document.createElement('div');
        text.className = 'ad-placeholder-text';
        text.style.cssText = 'color: white; font-weight: bold; font-size: 16px;';
        text.textContent = `📢 Advertisement Placeholder`;

        const size = document.createElement('div');
        size.className = 'ad-placeholder-size';
        size.style.cssText = 'color: rgba(255,255,255,0.8); font-size: 12px; margin-top: 4px;';

        // Set size based on placement
        switch (placement) {
            case 'header':
            case 'footer':
                size.textContent = '728x90 Banner';
                placeholder.style.minHeight = '90px';
                break;
            case 'sidebar':
                size.textContent = '300x250 Rectangle';
                placeholder.style.minHeight = '250px';
                break;
            case 'content':
            case 'inline':
                size.textContent = 'Responsive';
                placeholder.style.minHeight = '100px';
                break;
            default:
                size.textContent = 'Demo Ad';
        }

        placeholder.appendChild(text);
        placeholder.appendChild(size);
        container.appendChild(placeholder);

        return container;
    }

    /**
     * Inject ad at specific placement
     */
    function injectAd(placement) {
        if (!AD_CONFIG.enabled || !AD_CONFIG.placements[placement]?.enabled) {
            return;
        }

        const config = AD_CONFIG.placements[placement];
        let adElement;

        // Create ad based on provider
        const provider = AD_CONFIG.provider || '';
        if (provider === 'google-adsense' || provider === 'adsense') {
            adElement = createAdSenseAd(placement, config);
        } else if (provider === 'demo' || provider.startsWith('demo-')) {
            // Handle all demo providers: demo, demo-adsense, demo-amazon, demo-native, etc.
            adElement = createDemoAd(placement, config);
        } else if (provider === 'custom') {
            adElement = createCustomAd(placement, config);
        } else {
            console.warn(`Unknown ad provider: ${provider}`);
            return;
        }

        // Find injection point
        let targetElement;

        switch (placement) {
            case 'header':
                // Insert after header or at top of main content
                targetElement = document.querySelector('header') || document.querySelector('main');
                if (targetElement) {
                    if (targetElement.tagName === 'HEADER') {
                        targetElement.after(adElement);
                    } else {
                        targetElement.prepend(adElement);
                    }
                }
                break;

            case 'footer':
                // Insert before footer or at end of main content
                targetElement = document.querySelector('footer') || document.querySelector('main');
                if (targetElement) {
                    if (targetElement.tagName === 'FOOTER') {
                        targetElement.before(adElement);
                    } else {
                        targetElement.append(adElement);
                    }
                }
                break;

            case 'sidebar':
                // Insert into sidebar if exists
                targetElement = document.querySelector('.sidebar, aside');
                if (targetElement) {
                    targetElement.appendChild(adElement);
                }
                break;

            case 'content':
            case 'inline':
                // Insert in middle of main content
                targetElement = document.querySelector('main, .content');
                if (targetElement) {
                    const children = targetElement.children;
                    const middleIndex = Math.floor(children.length / 2);
                    if (children[middleIndex]) {
                        children[middleIndex].after(adElement);
                    } else {
                        targetElement.appendChild(adElement);
                    }
                }
                break;

            default:
                // Try to find element with data-ad-placement attribute
                targetElement = document.querySelector(`[data-ad-placement="${placement}"]`);
                if (targetElement) {
                    targetElement.appendChild(adElement);
                }
        }

        // Track ad impression
        if (adElement && window.fetch) {
            trackAdEvent('impression', placement);
        }
    }

    /**
     * Track advertising events
     */
    function trackAdEvent(eventType, placement) {
        try {
            // Don't track if no tracking endpoint configured
            if (!window.AD_TRACKING_URL) return;

            // Get tool ID from deployed tool config
            const toolId = window.DEPLOYED_TOOL_CONFIG?.toolId || null;
            if (!toolId) {
                console.debug('Ad tracking skipped: no tool ID');
                return;
            }

            fetch(window.AD_TRACKING_URL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    tool_id: toolId,
                    event_type: eventType, // 'impression', 'click', 'conversion'
                    placement: placement,
                    provider_slug: AD_CONFIG.provider || null,
                    session_id: getSessionId(),
                    metadata: {
                        url: window.location.href,
                        timestamp: new Date().toISOString()
                    }
                })
            }).catch(err => {
                // Silent fail for tracking
                console.debug('Ad tracking failed:', err);
            });
        } catch (e) {
            // Silent fail
        }
    }

    /**
     * Get or create session ID for tracking
     */
    function getSessionId() {
        let sessionId = sessionStorage.getItem('ad_session_id');
        if (!sessionId) {
            sessionId = 'sess_' + Math.random().toString(36).substr(2, 9) + Date.now().toString(36);
            sessionStorage.setItem('ad_session_id', sessionId);
        }
        return sessionId;
    }

    /**
     * Load AdSense script
     */
    function loadAdSenseScript() {
        if (!AD_CONFIG.publisher_id) return;

        const script = document.createElement('script');
        script.async = true;
        script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${AD_CONFIG.publisher_id}`;
        script.crossOrigin = 'anonymous';

        // Add error handling
        script.onerror = function() {
            console.warn('Failed to load AdSense script');
        };

        document.head.appendChild(script);
    }

    /**
     * Initialize ad injection
     */
    function init() {
        // Don't inject if ads not enabled
        if (!AD_CONFIG.enabled) {
            console.debug('Ads disabled for this deployment');
            return;
        }

        // Load provider script
        if (AD_CONFIG.provider === 'google-adsense' || AD_CONFIG.provider === 'adsense') {
            loadAdSenseScript();
        }

        // Wait for DOM to be ready
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => {
                setTimeout(injectAds, 500); // Small delay to ensure layout is stable
            });
        } else {
            setTimeout(injectAds, 500);
        }
    }

    /**
     * Inject all configured ad placements
     */
    function injectAds() {
        const placements = Object.keys(AD_CONFIG.placements || {});
        placements.forEach(placement => {
            injectAd(placement);
        });

        console.debug(`Injected ${placements.length} ad placements`);
    }

    // Expose API
    window.AdInjection = {
        inject: injectAd,
        injectAll: injectAds,
        config: AD_CONFIG,
        track: trackAdEvent
    };

    // Auto-initialize
    init();

})();
