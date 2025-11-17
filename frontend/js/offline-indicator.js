/**
 * Offline Indicator
 *
 * Shows a notification banner when the user goes offline
 * Automatically dismisses when back online
 */

class OfflineIndicator {
    constructor() {
        this.indicator = null;
        this.isOnline = navigator.onLine;
        this.retryInterval = null;
        this.init();
    }

    init() {
        // Create indicator element
        this.createIndicator();

        // Listen for online/offline events
        window.addEventListener('online', () => this.handleOnline());
        window.addEventListener('offline', () => this.handleOffline());

        // IMPORTANT: Don't check offline state immediately on init
        // Wait for service worker and page resources to fully load
        // This prevents false positives during initial page load

        // Only show offline indicator if we detect offline AFTER page is ready
        // The online/offline event listeners will handle actual connectivity changes

        console.log('[Offline Indicator] Initialized (waiting for connectivity verification)');

        // Perform delayed connectivity check (after SW registration completes)
        // DISABLED: This was causing false positives on page load
        // setTimeout(() => {
        //     this.verifyConnectivity();
        // }, 2000); // Wait 2 seconds for SW and initial requests to complete
    }

    /**
     * Verify connectivity with actual network request
     * This prevents false positives from navigator.onLine
     */
    async verifyConnectivity() {
        // If browser says offline, trust it
        if (!navigator.onLine) {
            console.log('[Offline Indicator] Browser reports offline');
            this.isOnline = false;
            this.show();
            return;
        }

        // Browser says online, verify with actual request
        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 second timeout

            const response = await fetch('/frontend-config.js', {
                method: 'HEAD',
                cache: 'no-cache',
                signal: controller.signal
            });

            clearTimeout(timeoutId);

            if (response.ok) {
                // Actually online
                this.isOnline = true;
                console.log('[Offline Indicator] Connectivity verified: ONLINE');
            } else {
                // Request failed
                this.isOnline = false;
                this.show();
                console.log('[Offline Indicator] Connectivity check failed');
            }
        } catch (error) {
            // Network error or timeout - might be offline
            console.log('[Offline Indicator] Connectivity check error:', error.message);

            // Only show offline if it's a real network error (not abort/timeout during page load)
            if (error.name !== 'AbortError') {
                this.isOnline = false;
                this.show();
            }
        }
    }

    createIndicator() {
        // Don't create if already exists
        if (document.getElementById('offline-indicator')) {
            this.indicator = document.getElementById('offline-indicator');
            return;
        }

        this.indicator = document.createElement('div');
        this.indicator.id = 'offline-indicator';
        this.indicator.className = 'offline-indicator hide'; // Start hidden
        this.indicator.innerHTML = `
            <div class="offline-indicator-content">
                <div class="offline-indicator-icon">
                    <i class="fas fa-wifi-slash"></i>
                </div>
                <div class="offline-indicator-text">
                    <div class="offline-indicator-title">You're Offline</div>
                    <div class="offline-indicator-message">
                        Some features may not work. Showing cached data.
                    </div>
                </div>
                <button class="offline-indicator-retry" onclick="window.offlineIndicator.retry()">
                    <i class="fas fa-sync-alt"></i> Retry
                </button>
                <button class="offline-indicator-close" onclick="window.offlineIndicator.hide()">
                    <i class="fas fa-times"></i>
                </button>
            </div>
        `;

        // Add styles
        this.addStyles();

        // Add to body
        document.body.appendChild(this.indicator);
    }

    addStyles() {
        if (document.getElementById('offline-indicator-styles')) {
            return;
        }

        const style = document.createElement('style');
        style.id = 'offline-indicator-styles';
        style.textContent = `
            .offline-indicator {
                position: fixed;
                top: 0;
                left: 0;
                right: 0;
                background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%);
                color: white;
                padding: 1rem;
                box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
                z-index: 10000;
                transform: translateY(-100%);
                transition: transform 0.3s ease-in-out;
                display: none; /* Hide by default */
            }

            .offline-indicator.show {
                display: block;
                animation: slideDown 0.3s ease-out forwards;
                transform: translateY(0);
            }

            .offline-indicator.hide {
                animation: slideUp 0.3s ease-in forwards;
            }

            .offline-indicator-content {
                max-width: 1200px;
                margin: 0 auto;
                display: flex;
                align-items: center;
                gap: 1rem;
            }

            .offline-indicator-icon {
                font-size: 1.5rem;
                flex-shrink: 0;
            }

            .offline-indicator-text {
                flex: 1;
            }

            .offline-indicator-title {
                font-weight: 700;
                font-size: 1.125rem;
                margin-bottom: 0.25rem;
            }

            .offline-indicator-message {
                font-size: 0.875rem;
                opacity: 0.9;
            }

            .offline-indicator-retry,
            .offline-indicator-close {
                background: rgba(255, 255, 255, 0.2);
                border: none;
                color: white;
                padding: 0.5rem 1rem;
                border-radius: 0.375rem;
                cursor: pointer;
                font-size: 0.875rem;
                font-weight: 600;
                transition: background 0.2s;
                flex-shrink: 0;
            }

            .offline-indicator-retry:hover,
            .offline-indicator-close:hover {
                background: rgba(255, 255, 255, 0.3);
            }

            .offline-indicator-retry i {
                margin-right: 0.5rem;
            }

            @keyframes slideDown {
                from {
                    transform: translateY(-100%);
                }
                to {
                    transform: translateY(0);
                }
            }

            @keyframes slideUp {
                from {
                    transform: translateY(0);
                }
                to {
                    transform: translateY(-100%);
                }
            }

            /* Success variant for when back online */
            .offline-indicator.online {
                background: linear-gradient(135deg, #10b981 0%, #059669 100%);
            }

            /* Mobile responsive */
            @media (max-width: 640px) {
                .offline-indicator {
                    padding: 0.75rem;
                }

                .offline-indicator-content {
                    flex-wrap: wrap;
                }

                .offline-indicator-title {
                    font-size: 1rem;
                }

                .offline-indicator-message {
                    font-size: 0.75rem;
                }

                .offline-indicator-retry,
                .offline-indicator-close {
                    padding: 0.375rem 0.75rem;
                    font-size: 0.75rem;
                }
            }
        `;

        document.head.appendChild(style);
    }

    show() {
        if (!this.indicator) this.createIndicator();

        this.indicator.classList.remove('hide', 'online');
        this.indicator.classList.add('show');

        // Start checking connection periodically
        this.startRetryCheck();
    }

    hide() {
        if (!this.indicator) return;

        this.indicator.classList.remove('show');
        this.indicator.classList.add('hide');

        // Stop retry checks
        this.stopRetryCheck();

        // Hide after animation completes
        setTimeout(() => {
            if (this.indicator && this.indicator.classList.contains('hide')) {
                this.indicator.style.display = 'none';
                this.indicator.classList.remove('hide');
            }
        }, 300);
    }

    async handleOffline() {
        console.log('[Offline Indicator] Browser reports offline, verifying...');

        // Verify with actual network request before showing banner
        // This prevents false positives from unreliable navigator.onLine
        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 3000);

            const response = await fetch('/frontend-config.js', {
                method: 'HEAD',
                cache: 'no-cache',
                signal: controller.signal
            });

            clearTimeout(timeoutId);

            if (response.ok) {
                // Actually still online, ignore the offline event
                console.log('[Offline Indicator] Verified still online, ignoring offline event');
                return;
            }
        } catch (error) {
            // Truly offline
            console.log('[Offline Indicator] Verified offline, showing indicator');
        }

        this.isOnline = false;
        this.show();

        // Dispatch custom event for other components
        window.dispatchEvent(new CustomEvent('app-offline'));
    }

    handleOnline() {
        console.log('[Offline Indicator] Connection restored');
        this.isOnline = true;

        // Show success message briefly
        this.showOnlineMessage();

        // Dispatch custom event for other components
        window.dispatchEvent(new CustomEvent('app-online'));

        // Hide after delay
        setTimeout(() => {
            this.hide();
        }, 3000);
    }

    showOnlineMessage() {
        if (!this.indicator) this.createIndicator();

        this.indicator.classList.add('online');
        this.indicator.querySelector('.offline-indicator-title').textContent = "You're Back Online";
        this.indicator.querySelector('.offline-indicator-message').textContent = 'Connection restored. All features available.';
        this.indicator.querySelector('.offline-indicator-icon i').className = 'fas fa-wifi';

        // Hide retry button
        this.indicator.querySelector('.offline-indicator-retry').style.display = 'none';
    }

    async retry() {
        console.log('[Offline Indicator] Manual retry triggered');

        // Try to fetch a small resource
        try {
            const response = await fetch('/frontend-config.js', {
                method: 'HEAD',
                cache: 'no-cache'
            });

            if (response.ok) {
                // Online!
                this.handleOnline();
            } else {
                // Still offline
                this.showRetryFailed();
            }
        } catch (error) {
            // Still offline
            this.showRetryFailed();
        }
    }

    showRetryFailed() {
        const message = this.indicator.querySelector('.offline-indicator-message');
        const originalText = message.textContent;

        message.textContent = 'Still offline. Please check your connection.';

        setTimeout(() => {
            message.textContent = originalText;
        }, 3000);
    }

    startRetryCheck() {
        // Check connection every 30 seconds
        if (this.retryInterval) return;

        this.retryInterval = setInterval(async () => {
            if (navigator.onLine) {
                // Browser thinks we're online, verify with actual request
                await this.retry();
            }
        }, 30000);
    }

    stopRetryCheck() {
        if (this.retryInterval) {
            clearInterval(this.retryInterval);
            this.retryInterval = null;
        }
    }

    /**
     * Check if currently offline
     */
    isOffline() {
        return !this.isOnline;
    }

    /**
     * Get connection status
     */
    getStatus() {
        return {
            online: this.isOnline,
            effectiveType: navigator.connection?.effectiveType,
            downlink: navigator.connection?.downlink,
            rtt: navigator.connection?.rtt
        };
    }
}

// Auto-initialize
if (typeof window !== 'undefined') {
    // Wait for DOM to be ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            window.offlineIndicator = new OfflineIndicator();
        });
    } else {
        window.offlineIndicator = new OfflineIndicator();
    }
}

// Export for module systems
if (typeof module !== 'undefined' && module.exports) {
    module.exports = OfflineIndicator;
}
