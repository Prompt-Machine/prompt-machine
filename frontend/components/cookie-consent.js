/**
 * GDPR Cookie Consent Banner Component
 * Compliant with GDPR, CCPA, and Google AdSense requirements
 *
 * Usage: Include this script on any page that uses cookies
 * <script src="/components/cookie-consent.js"></script>
 */

(function() {
    'use strict';

    const COOKIE_CONSENT_NAME = 'pm_cookie_consent';
    const COOKIE_EXPIRY_DAYS = 365;

    // Cookie consent state
    let consentState = {
        necessary: true, // Always true - required for functionality
        functional: false,
        analytics: false,
        advertising: false,
        timestamp: null
    };

    /**
     * Get cookie value by name
     */
    function getCookie(name) {
        const value = `; ${document.cookie}`;
        const parts = value.split(`; ${name}=`);
        if (parts.length === 2) return parts.pop().split(';').shift();
        return null;
    }

    /**
     * Set cookie with expiry
     */
    function setCookie(name, value, days) {
        const expires = new Date();
        expires.setTime(expires.getTime() + days * 24 * 60 * 60 * 1000);
        document.cookie = `${name}=${value};expires=${expires.toUTCString()};path=/;SameSite=Lax`;
    }

    /**
     * Load consent state from cookie
     */
    function loadConsentState() {
        const consentCookie = getCookie(COOKIE_CONSENT_NAME);
        if (consentCookie) {
            try {
                consentState = JSON.parse(decodeURIComponent(consentCookie));
                return true;
            } catch (e) {
                console.error('Failed to parse cookie consent:', e);
            }
        }
        return false;
    }

    /**
     * Save consent state to cookie
     */
    function saveConsentState() {
        consentState.timestamp = new Date().toISOString();
        const value = encodeURIComponent(JSON.stringify(consentState));
        setCookie(COOKIE_CONSENT_NAME, value, COOKIE_EXPIRY_DAYS);
    }

    /**
     * Apply consent settings (enable/disable tracking)
     */
    function applyConsent() {
        // Google Analytics
        if (window.gtag) {
            window.gtag('consent', 'update', {
                'analytics_storage': consentState.analytics ? 'granted' : 'denied',
                'ad_storage': consentState.advertising ? 'granted' : 'denied',
                'ad_user_data': consentState.advertising ? 'granted' : 'denied',
                'ad_personalization': consentState.advertising ? 'granted' : 'denied'
            });
        }

        // Google AdSense - disable personalized ads if not consented
        if (!consentState.advertising && window.adsbygoogle) {
            window.adsbygoogle = window.adsbygoogle || [];
            window.adsbygoogle.requestNonPersonalizedAds = 1;
        }

        // Fire custom event for other scripts to listen to
        window.dispatchEvent(new CustomEvent('cookieConsentUpdated', {
            detail: consentState
        }));
    }

    /**
     * Accept all cookies
     */
    function acceptAll() {
        consentState.functional = true;
        consentState.analytics = true;
        consentState.advertising = true;
        saveConsentState();
        applyConsent();
        hideBanner();
    }

    /**
     * Reject non-essential cookies
     */
    function rejectNonEssential() {
        consentState.functional = false;
        consentState.analytics = false;
        consentState.advertising = false;
        saveConsentState();
        applyConsent();
        hideBanner();
    }

    /**
     * Save custom preferences
     */
    function savePreferences() {
        consentState.functional = document.getElementById('cookie-functional')?.checked || false;
        consentState.analytics = document.getElementById('cookie-analytics')?.checked || false;
        consentState.advertising = document.getElementById('cookie-advertising')?.checked || false;
        saveConsentState();
        applyConsent();
        hideBanner();
    }

    /**
     * Show preferences modal
     */
    function showPreferences() {
        const banner = document.getElementById('cookieConsentBanner');
        const modal = document.getElementById('cookiePreferencesModal');
        if (banner) banner.style.display = 'none';
        if (modal) modal.style.display = 'block';

        // Set checkbox states
        document.getElementById('cookie-functional').checked = consentState.functional;
        document.getElementById('cookie-analytics').checked = consentState.analytics;
        document.getElementById('cookie-advertising').checked = consentState.advertising;
    }

    /**
     * Hide banner
     */
    function hideBanner() {
        const banner = document.getElementById('cookieConsentBanner');
        const modal = document.getElementById('cookiePreferencesModal');
        if (banner) {
            banner.style.animation = 'slideOut 0.3s ease-out';
            setTimeout(() => banner.remove(), 300);
        }
        if (modal) modal.remove();
    }

    /**
     * Create and show cookie consent banner
     */
    function showBanner() {
        // Don't show if already consented
        if (loadConsentState()) {
            applyConsent();
            return;
        }

        // Create banner HTML
        const bannerHTML = `
            <div id="cookieConsentBanner" style="position: fixed; bottom: 0; left: 0; right: 0; background: white; box-shadow: 0 -4px 6px -1px rgba(0, 0, 0, 0.1); z-index: 10000; animation: slideIn 0.3s ease-out;">
                <div style="max-width: 1200px; margin: 0 auto; padding: 20px;">
                    <div style="display: flex; align-items: center; gap: 20px; flex-wrap: wrap;">
                        <div style="flex: 1; min-width: 300px;">
                            <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 8px;">
                                <i class="fas fa-cookie-bite" style="color: #7c3aed; font-size: 24px;"></i>
                                <h3 style="margin: 0; font-size: 18px; font-weight: 600; color: #1f2937;">We Value Your Privacy</h3>
                            </div>
                            <p style="margin: 0; color: #6b7280; font-size: 14px; line-height: 1.5;">
                                We use cookies and similar technologies to enhance your experience, analyze site traffic, and deliver personalized content and advertising.
                                By clicking "Accept All", you consent to our use of cookies.
                                <a href="/legal/cookie-policy.html" style="color: #7c3aed; text-decoration: underline;">Learn more</a>
                            </p>
                        </div>
                        <div style="display: flex; gap: 10px; flex-wrap: wrap;">
                            <button onclick="window.cookieConsent.rejectNonEssential()" style="padding: 10px 20px; background: #e5e7eb; color: #374151; border: none; border-radius: 8px; font-weight: 600; cursor: pointer; font-size: 14px; transition: background 0.2s;">
                                Reject Non-Essential
                            </button>
                            <button onclick="window.cookieConsent.showPreferences()" style="padding: 10px 20px; background: #6366f1; color: white; border: none; border-radius: 8px; font-weight: 600; cursor: pointer; font-size: 14px; transition: background 0.2s;">
                                Customize
                            </button>
                            <button onclick="window.cookieConsent.acceptAll()" style="padding: 10px 20px; background: linear-gradient(135deg, #7c3aed 0%, #6366f1 100%); color: white; border: none; border-radius: 8px; font-weight: 600; cursor: pointer; font-size: 14px; transition: transform 0.2s; box-shadow: 0 2px 4px rgba(124, 58, 237, 0.4);">
                                Accept All
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <div id="cookiePreferencesModal" style="display: none; position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0, 0, 0, 0.5); z-index: 10001; padding: 20px; overflow-y: auto;">
                <div style="max-width: 600px; margin: 40px auto; background: white; border-radius: 16px; box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1);">
                    <div style="padding: 24px; border-bottom: 1px solid #e5e7eb;">
                        <h2 style="margin: 0; font-size: 24px; font-weight: 700; color: #1f2937;">
                            <i class="fas fa-cog" style="color: #7c3aed; margin-right: 10px;"></i>
                            Cookie Preferences
                        </h2>
                        <p style="margin: 8px 0 0 0; color: #6b7280; font-size: 14px;">
                            Customize which types of cookies you want to allow. Note that blocking some types of cookies may impact your experience.
                        </p>
                    </div>

                    <div style="padding: 24px;">
                        <!-- Necessary Cookies (Always On) -->
                        <div style="padding: 16px; border: 2px solid #e5e7eb; border-radius: 8px; margin-bottom: 16px; background: #f9fafb;">
                            <div style="display: flex; justify-content: between; align-items: center; margin-bottom: 8px;">
                                <div style="flex: 1;">
                                    <h4 style="margin: 0; font-size: 16px; font-weight: 600; color: #1f2937;">
                                        <i class="fas fa-check-circle" style="color: #10b981; margin-right: 8px;"></i>
                                        Strictly Necessary Cookies
                                    </h4>
                                    <span style="background: #10b981; color: white; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 600; margin-left: 28px;">Always Active</span>
                                </div>
                            </div>
                            <p style="margin: 8px 0 0 0; color: #6b7280; font-size: 13px;">
                                These cookies are essential for the website to function and cannot be disabled. They are usually only set in response to actions made by you such as setting your privacy preferences, logging in or filling in forms.
                            </p>
                        </div>

                        <!-- Functional Cookies -->
                        <div style="padding: 16px; border: 2px solid #e5e7eb; border-radius: 8px; margin-bottom: 16px;">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                <h4 style="margin: 0; font-size: 16px; font-weight: 600; color: #1f2937;">
                                    <i class="fas fa-sliders-h" style="color: #3b82f6; margin-right: 8px;"></i>
                                    Functional Cookies
                                </h4>
                                <label style="position: relative; display: inline-block; width: 50px; height: 24px;">
                                    <input type="checkbox" id="cookie-functional" style="opacity: 0; width: 0; height: 0;">
                                    <span style="position: absolute; cursor: pointer; top: 0; left: 0; right: 0; bottom: 0; background-color: #cbd5e1; transition: .4s; border-radius: 24px;"></span>
                                    <span style="position: absolute; content: ''; height: 18px; width: 18px; left: 3px; bottom: 3px; background-color: white; transition: .4s; border-radius: 50%;"></span>
                                </label>
                            </div>
                            <p style="margin: 8px 0 0 0; color: #6b7280; font-size: 13px;">
                                These cookies enable enhanced functionality and personalization, such as remembering your preferences and settings. If you do not allow these cookies, some features may not work properly.
                            </p>
                        </div>

                        <!-- Analytics Cookies -->
                        <div style="padding: 16px; border: 2px solid #e5e7eb; border-radius: 8px; margin-bottom: 16px;">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                <h4 style="margin: 0; font-size: 16px; font-weight: 600; color: #1f2937;">
                                    <i class="fas fa-chart-line" style="color: #8b5cf6; margin-right: 8px;"></i>
                                    Analytics Cookies
                                </h4>
                                <label style="position: relative; display: inline-block; width: 50px; height: 24px;">
                                    <input type="checkbox" id="cookie-analytics" style="opacity: 0; width: 0; height: 0;">
                                    <span style="position: absolute; cursor: pointer; top: 0; left: 0; right: 0; bottom: 0; background-color: #cbd5e1; transition: .4s; border-radius: 24px;"></span>
                                    <span style="position: absolute; content: ''; height: 18px; width: 18px; left: 3px; bottom: 3px; background-color: white; transition: .4s; border-radius: 50%;"></span>
                                </label>
                            </div>
                            <p style="margin: 8px 0 0 0; color: #6b7280; font-size: 13px;">
                                These cookies help us understand how visitors interact with our website by collecting and reporting information anonymously. This helps us improve our services and your experience.
                            </p>
                        </div>

                        <!-- Advertising Cookies -->
                        <div style="padding: 16px; border: 2px solid #e5e7eb; border-radius: 8px; margin-bottom: 16px;">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                                <h4 style="margin: 0; font-size: 16px; font-weight: 600; color: #1f2937;">
                                    <i class="fas fa-ad" style="color: #f59e0b; margin-right: 8px;"></i>
                                    Advertising Cookies
                                </h4>
                                <label style="position: relative; display: inline-block; width: 50px; height: 24px;">
                                    <input type="checkbox" id="cookie-advertising" style="opacity: 0; width: 0; height: 0;">
                                    <span style="position: absolute; cursor: pointer; top: 0; left: 0; right: 0; bottom: 0; background-color: #cbd5e1; transition: .4s; border-radius: 24px;"></span>
                                    <span style="position: absolute; content: ''; height: 18px; width: 18px; left: 3px; bottom: 3px; background-color: white; transition: .4s; border-radius: 50%;"></span>
                                </label>
                            </div>
                            <p style="margin: 8px 0 0 0; color: #6b7280; font-size: 13px;">
                                These cookies are used by advertising partners (including Google AdSense) to deliver personalized advertisements based on your interests. They may also be used to limit the number of times you see an advertisement and measure the effectiveness of advertising campaigns.
                            </p>
                        </div>

                        <div style="background: #fef3c7; border: 1px solid #fbbf24; border-radius: 8px; padding: 12px; margin-bottom: 16px;">
                            <p style="margin: 0; color: #92400e; font-size: 13px;">
                                <i class="fas fa-info-circle" style="margin-right: 8px;"></i>
                                <strong>Note:</strong> Blocking advertising cookies will not stop ads from appearing, but they will be less relevant to you. For more details, see our <a href="/legal/cookie-policy.html" style="color: #7c3aed; text-decoration: underline;">Cookie Policy</a> and <a href="/legal/privacy-policy.html" style="color: #7c3aed; text-decoration: underline;">Privacy Policy</a>.
                            </p>
                        </div>
                    </div>

                    <div style="padding: 24px; border-top: 1px solid #e5e7eb; display: flex; gap: 12px; justify-content: flex-end;">
                        <button onclick="window.cookieConsent.hideBanner()" style="padding: 10px 20px; background: #e5e7eb; color: #374151; border: none; border-radius: 8px; font-weight: 600; cursor: pointer; font-size: 14px;">
                            Cancel
                        </button>
                        <button onclick="window.cookieConsent.savePreferences()" style="padding: 10px 20px; background: linear-gradient(135deg, #7c3aed 0%, #6366f1 100%); color: white; border: none; border-radius: 8px; font-weight: 600; cursor: pointer; font-size: 14px;">
                            Save Preferences
                        </button>
                    </div>
                </div>
            </div>

            <style>
                @keyframes slideIn {
                    from {
                        transform: translateY(100%);
                        opacity: 0;
                    }
                    to {
                        transform: translateY(0);
                        opacity: 1;
                    }
                }
                @keyframes slideOut {
                    from {
                        transform: translateY(0);
                        opacity: 1;
                    }
                    to {
                        transform: translateY(100%);
                        opacity: 0;
                    }
                }

                /* Toggle Switch Styles */
                input[type="checkbox"]:checked + span {
                    background-color: #7c3aed !important;
                }
                input[type="checkbox"]:checked + span + span {
                    transform: translateX(26px) !important;
                }
            </style>
        `;

        // Insert banner into page
        document.body.insertAdjacentHTML('beforeend', bannerHTML);
    }

    /**
     * Initialize cookie consent
     */
    function init() {
        // Check if consent already given
        if (loadConsentState()) {
            applyConsent();
        } else {
            // Show banner after a short delay for better UX
            setTimeout(showBanner, 1000);
        }

        // Expose API for external use
        window.cookieConsent = {
            acceptAll,
            rejectNonEssential,
            savePreferences,
            showPreferences,
            hideBanner,
            getState: () => ({ ...consentState }),
            updateConsent: (updates) => {
                Object.assign(consentState, updates);
                saveConsentState();
                applyConsent();
            }
        };
    }

    // Auto-initialize when DOM is ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
