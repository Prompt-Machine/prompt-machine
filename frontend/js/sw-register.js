/**
 * Service Worker Registration & Push Notifications
 *
 * Handles:
 * - Service worker registration
 * - Push notification permissions
 * - Push subscription management
 * - Notification display
 */

class ServiceWorkerManager {
    constructor() {
        this.registration = null;
        this.pushSubscription = null;
        this.isSupported = 'serviceWorker' in navigator;
        this.pushSupported = 'PushManager' in window;
    }

    /**
     * Initialize service worker and push notifications
     */
    async init() {
        if (!this.isSupported) {
            console.log('[SW] Service Workers not supported');
            return false;
        }

        try {
            // Register service worker
            this.registration = await this.register();

            // Initialize push notifications if supported
            if (this.pushSupported) {
                await this.initPushNotifications();
            }

            // Listen for service worker updates
            this.listenForUpdates();

            return true;
        } catch (error) {
            console.error('[SW] Initialization failed:', error);
            return false;
        }
    }

    /**
     * Register service worker
     */
    async register() {
        try {
            const registration = await navigator.serviceWorker.register('/sw.js', {
                scope: '/'
            });

            console.log('[SW] Registered successfully:', registration.scope);

            // Check if there's a waiting service worker
            if (registration.waiting) {
                this.promptUpdate(registration);
            }

            return registration;
        } catch (error) {
            console.error('[SW] Registration failed:', error);
            throw error;
        }
    }

    /**
     * Listen for service worker updates
     */
    listenForUpdates() {
        if (!this.registration) return;

        this.registration.addEventListener('updatefound', () => {
            const newWorker = this.registration.installing;
            console.log('[SW] New service worker found');

            newWorker.addEventListener('statechange', () => {
                if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                    // New service worker available
                    this.promptUpdate(this.registration);
                }
            });
        });

        // Listen for controlling service worker change
        navigator.serviceWorker.addEventListener('controllerchange', () => {
            console.log('[SW] Controller changed, reloading page');
            window.location.reload();
        });
    }

    /**
     * Prompt user to update to new service worker
     */
    promptUpdate(registration) {
        // Show update notification
        this.showUpdateNotification(() => {
            if (registration.waiting) {
                registration.waiting.postMessage({ type: 'SKIP_WAITING' });
            }
        });
    }

    /**
     * Show update notification banner
     */
    showUpdateNotification(onUpdate) {
        // Check if banner already exists
        if (document.getElementById('sw-update-banner')) return;

        const banner = document.createElement('div');
        banner.id = 'sw-update-banner';
        banner.style.cssText = `
            position: fixed;
            bottom: 20px;
            right: 20px;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 20px;
            border-radius: 12px;
            box-shadow: 0 10px 25px rgba(0,0,0,0.2);
            z-index: 10000;
            max-width: 400px;
            animation: slideIn 0.3s ease-out;
        `;

        banner.innerHTML = `
            <style>
                @keyframes slideIn {
                    from { transform: translateX(100%); opacity: 0; }
                    to { transform: translateX(0); opacity: 1; }
                }
                #sw-update-banner button {
                    background: white;
                    color: #667eea;
                    border: none;
                    padding: 10px 20px;
                    border-radius: 6px;
                    font-weight: 600;
                    cursor: pointer;
                    margin-right: 10px;
                    transition: transform 0.2s;
                }
                #sw-update-banner button:hover {
                    transform: scale(1.05);
                }
                #sw-update-banner .dismiss {
                    background: transparent;
                    color: white;
                    border: 1px solid white;
                }
            </style>
            <div style="margin-bottom: 15px;">
                <strong style="font-size: 1.1rem;">Update Available!</strong>
                <p style="margin: 5px 0 0 0; opacity: 0.9;">A new version of Prompt Engineer is available.</p>
            </div>
            <div>
                <button onclick="this.closest('#sw-update-banner').updateNow()">Update Now</button>
                <button class="dismiss" onclick="this.closest('#sw-update-banner').remove()">Later</button>
            </div>
        `;

        banner.updateNow = () => {
            onUpdate();
            banner.remove();
        };

        document.body.appendChild(banner);
    }

    /**
     * Initialize push notifications
     */
    async initPushNotifications() {
        try {
            // Check current permission
            const permission = Notification.permission;
            console.log('[Push] Current permission:', permission);

            if (permission === 'granted') {
                await this.subscribeToPush();
            }

            // Set up message listener for push events
            navigator.serviceWorker.addEventListener('message', (event) => {
                if (event.data.type === 'PUSH_RECEIVED') {
                    console.log('[Push] Notification received:', event.data);
                }
            });

        } catch (error) {
            console.error('[Push] Initialization failed:', error);
        }
    }

    /**
     * Request push notification permission
     */
    async requestPermission() {
        if (!this.pushSupported) {
            console.log('[Push] Push notifications not supported');
            return false;
        }

        try {
            const permission = await Notification.requestPermission();
            console.log('[Push] Permission:', permission);

            if (permission === 'granted') {
                await this.subscribeToPush();
                return true;
            }

            return false;
        } catch (error) {
            console.error('[Push] Permission request failed:', error);
            return false;
        }
    }

    /**
     * Subscribe to push notifications
     */
    async subscribeToPush() {
        if (!this.registration) {
            console.error('[Push] No service worker registration');
            return null;
        }

        try {
            // Check for existing subscription
            let subscription = await this.registration.pushManager.getSubscription();

            if (!subscription) {
                // Create new subscription
                // NOTE: You'll need to generate VAPID keys and replace this
                const vapidPublicKey = 'YOUR_VAPID_PUBLIC_KEY_HERE';

                // For demo purposes, we'll skip actual subscription
                console.log('[Push] Would subscribe with VAPID key:', vapidPublicKey);

                // Actual subscription code (requires backend VAPID keys):
                /*
                subscription = await this.registration.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: this.urlBase64ToUint8Array(vapidPublicKey)
                });

                // Send subscription to server
                await this.sendSubscriptionToServer(subscription);
                */
            }

            this.pushSubscription = subscription;
            console.log('[Push] Subscription:', subscription);

            return subscription;
        } catch (error) {
            console.error('[Push] Subscription failed:', error);
            return null;
        }
    }

    /**
     * Unsubscribe from push notifications
     */
    async unsubscribe() {
        if (!this.pushSubscription) return false;

        try {
            await this.pushSubscription.unsubscribe();
            this.pushSubscription = null;

            // Notify server
            // await this.removeSubscriptionFromServer();

            console.log('[Push] Unsubscribed successfully');
            return true;
        } catch (error) {
            console.error('[Push] Unsubscribe failed:', error);
            return false;
        }
    }

    /**
     * Send subscription to server
     */
    async sendSubscriptionToServer(subscription) {
        try {
            const response = await fetch(getApiUrl('/push/subscribe'), {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                credentials: 'include',
                body: JSON.stringify({
                    subscription: subscription.toJSON()
                })
            });

            if (!response.ok) {
                throw new Error('Failed to save subscription');
            }

            console.log('[Push] Subscription saved to server');
        } catch (error) {
            console.error('[Push] Failed to save subscription:', error);
            throw error;
        }
    }

    /**
     * Show a local notification
     */
    async showNotification(title, options = {}) {
        if (!this.registration || Notification.permission !== 'granted') {
            console.log('[Push] Cannot show notification, permission not granted');
            return;
        }

        try {
            await this.registration.showNotification(title, {
                icon: '/images/icon-192.png',
                badge: '/images/badge-72.png',
                vibrate: [200, 100, 200],
                ...options
            });

            console.log('[Push] Notification shown:', title);
        } catch (error) {
            console.error('[Push] Failed to show notification:', error);
        }
    }

    /**
     * Get cache size
     */
    async getCacheSize() {
        if (!this.registration) return 0;

        try {
            const messageChannel = new MessageChannel();

            const sizePromise = new Promise((resolve) => {
                messageChannel.port1.onmessage = (event) => {
                    resolve(event.data.size);
                };
            });

            this.registration.active.postMessage(
                { type: 'GET_CACHE_SIZE' },
                [messageChannel.port2]
            );

            const size = await sizePromise;
            return this.formatBytes(size);
        } catch (error) {
            console.error('[SW] Failed to get cache size:', error);
            return '0 B';
        }
    }

    /**
     * Clear all caches
     */
    async clearCache() {
        if (!this.registration) return false;

        try {
            this.registration.active.postMessage({ type: 'CLEAR_CACHE' });
            console.log('[SW] Cache cleared');
            return true;
        } catch (error) {
            console.error('[SW] Failed to clear cache:', error);
            return false;
        }
    }

    /**
     * Convert VAPID key
     */
    urlBase64ToUint8Array(base64String) {
        const padding = '='.repeat((4 - base64String.length % 4) % 4);
        const base64 = (base64String + padding)
            .replace(/\-/g, '+')
            .replace(/_/g, '/');

        const rawData = window.atob(base64);
        const outputArray = new Uint8Array(rawData.length);

        for (let i = 0; i < rawData.length; ++i) {
            outputArray[i] = rawData.charCodeAt(i);
        }

        return outputArray;
    }

    /**
     * Format bytes to human readable
     */
    formatBytes(bytes) {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
    }

    /**
     * Get registration status
     */
    getStatus() {
        return {
            supported: this.isSupported,
            registered: !!this.registration,
            pushSupported: this.pushSupported,
            pushPermission: this.pushSupported ? Notification.permission : 'unsupported',
            subscribed: !!this.pushSubscription
        };
    }
}

// Create global instance
const swManager = new ServiceWorkerManager();

// Auto-initialize on load
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        swManager.init();
    });
} else {
    swManager.init();
}

// Make available globally
window.swManager = swManager;

// Export for module systems
if (typeof module !== 'undefined' && module.exports) {
    module.exports = swManager;
}

console.log('[SW Manager] Loaded and ready');
