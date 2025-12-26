/**
 * Share Modal Component
 * Provides social sharing functionality with platform-specific formatting
 * Version 2.0 - No popups, uses Web Share API with inline fallbacks
 */

(function() {
    'use strict';

    const ShareModal = {
        currentUrl: '',
        currentText: '',
        isOpen: false,

        /**
         * Open the share modal
         * @param {string} url - URL to share
         * @param {string} text - Text description for the share
         * @param {boolean} tryNativeFirst - Try native Web Share API first
         */
        open: async function(url, text = '', tryNativeFirst = true) {
            this.currentUrl = url;
            this.currentText = text;

            // Try native share first on mobile devices
            if (tryNativeFirst && navigator.share) {
                const nativeWorked = await this.shareNative();
                if (nativeWorked) return;
            }

            // Fall back to modal
            this.isOpen = true;
            this.render();
            this.show();
        },

        /**
         * Close the share modal
         */
        close: function() {
            this.isOpen = false;
            this.hide();
        },

        /**
         * Render the modal HTML
         */
        render: function() {
            const container = document.getElementById('share-modal-container');
            if (!container) {
                console.error('Share modal container not found');
                return;
            }

            const encodedUrl = encodeURIComponent(this.currentUrl);
            const encodedText = encodeURIComponent(this.currentText);

            container.innerHTML = `
                <div id="share-modal-overlay" class="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4 transition-opacity">
                    <div class="bg-white rounded-lg shadow-2xl max-w-md w-full transform transition-all">
                        <!-- Header -->
                        <div class="flex items-center justify-between p-6 border-b">
                            <h3 class="text-xl font-bold text-gray-800">Share this output</h3>
                            <button id="btn-close-share-modal" class="p-2 hover:bg-gray-100 rounded-lg transition-all">
                                <i class="fas fa-times text-gray-600"></i>
                            </button>
                        </div>

                        <!-- Share Buttons -->
                        <div class="p-6 space-y-3">
                            <!-- Native Share (shown only when supported) -->
                            ${navigator.share ? `
                            <button class="share-btn w-full flex items-center space-x-4 p-4 bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-600 hover:to-indigo-700 text-white rounded-lg transition-all shadow-md"
                                    data-platform="native">
                                <i class="fas fa-share-alt text-2xl"></i>
                                <span class="font-semibold">Share (Native)</span>
                            </button>
                            ` : ''}

                            <!-- Twitter/X -->
                            <button class="share-btn w-full flex items-center space-x-4 p-4 bg-gradient-to-r from-gray-800 to-black hover:from-black hover:to-gray-900 text-white rounded-lg transition-all shadow-md"
                                    data-platform="twitter">
                                <i class="fab fa-x-twitter text-2xl"></i>
                                <span class="font-semibold">Share on X</span>
                            </button>

                            <!-- Facebook -->
                            <button class="share-btn w-full flex items-center space-x-4 p-4 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white rounded-lg transition-all shadow-md"
                                    data-platform="facebook">
                                <i class="fab fa-facebook-f text-2xl"></i>
                                <span class="font-semibold">Share on Facebook</span>
                            </button>

                            <!-- LinkedIn -->
                            <button class="share-btn w-full flex items-center space-x-4 p-4 bg-gradient-to-r from-blue-700 to-blue-800 hover:from-blue-800 hover:to-blue-900 text-white rounded-lg transition-all shadow-md"
                                    data-platform="linkedin">
                                <i class="fab fa-linkedin-in text-2xl"></i>
                                <span class="font-semibold">Share on LinkedIn</span>
                            </button>

                            <!-- Reddit -->
                            <button class="share-btn w-full flex items-center space-x-4 p-4 bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white rounded-lg transition-all shadow-md"
                                    data-platform="reddit">
                                <i class="fab fa-reddit-alien text-2xl"></i>
                                <span class="font-semibold">Share on Reddit</span>
                            </button>

                            <!-- WhatsApp -->
                            <button class="share-btn w-full flex items-center space-x-4 p-4 bg-gradient-to-r from-green-500 to-green-600 hover:from-green-600 hover:to-green-700 text-white rounded-lg transition-all shadow-md"
                                    data-platform="whatsapp">
                                <i class="fab fa-whatsapp text-2xl"></i>
                                <span class="font-semibold">Share on WhatsApp</span>
                            </button>

                            <!-- Email -->
                            <button class="share-btn w-full flex items-center space-x-4 p-4 bg-gradient-to-r from-gray-600 to-gray-700 hover:from-gray-700 hover:to-gray-800 text-white rounded-lg transition-all shadow-md"
                                    data-platform="email">
                                <i class="fas fa-envelope text-2xl"></i>
                                <span class="font-semibold">Share via Email</span>
                            </button>
                        </div>

                        <!-- Copy Link Section -->
                        <div class="p-6 border-t bg-gray-50">
                            <p class="text-sm text-gray-600 mb-2">Or copy link</p>
                            <div class="flex items-center space-x-2">
                                <input type="text" id="share-url-input" value="${this.currentUrl}"
                                       readonly class="flex-1 px-4 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-purple-500">
                                <button id="btn-copy-link" class="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg transition-all font-semibold">
                                    <i class="fas fa-copy mr-2"></i>Copy
                                </button>
                            </div>
                            <p id="copy-success" class="hidden mt-2 text-sm text-green-600">
                                <i class="fas fa-check-circle mr-1"></i>Link copied!
                            </p>
                        </div>

                        <!-- QR Code Section (optional, can be expanded later) -->
                        <div class="p-6 border-t text-center hidden" id="qr-section">
                            <button id="btn-show-qr" class="text-purple-600 hover:text-purple-700 font-semibold">
                                <i class="fas fa-qrcode mr-2"></i>Show QR Code
                            </button>
                            <div id="qr-code-container" class="hidden mt-4"></div>
                        </div>
                    </div>
                </div>
            `;

            // Attach event listeners
            this.attachEventListeners();
        },

        /**
         * Attach event listeners to modal elements
         */
        attachEventListeners: function() {
            const self = this;

            // Close button
            document.getElementById('btn-close-share-modal').addEventListener('click', () => {
                this.close();
            });

            // Overlay click to close
            document.getElementById('share-modal-overlay').addEventListener('click', (e) => {
                if (e.target.id === 'share-modal-overlay') {
                    this.close();
                }
            });

            // Share buttons
            document.querySelectorAll('.share-btn').forEach(btn => {
                btn.addEventListener('click', async function() {
                    const platform = this.dataset.platform;
                    if (platform === 'native') {
                        await self.shareNative();
                    } else {
                        self.shareOn(platform);
                    }
                });
            });

            // Copy link button
            document.getElementById('btn-copy-link').addEventListener('click', () => {
                this.copyLink();
            });

            // ESC key to close
            document.addEventListener('keydown', function escHandler(e) {
                if (e.key === 'Escape' && self.isOpen) {
                    self.close();
                    document.removeEventListener('keydown', escHandler);
                }
            });
        },

        /**
         * Share on specific platform (no popup - uses navigation)
         * @param {string} platform - Platform name
         */
        shareOn: function(platform) {
            const encodedUrl = encodeURIComponent(this.currentUrl);
            const encodedText = encodeURIComponent(this.currentText);
            let shareUrl = '';

            switch (platform) {
                case 'twitter':
                    shareUrl = `https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodedText}`;
                    break;
                case 'facebook':
                    shareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`;
                    break;
                case 'linkedin':
                    shareUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`;
                    break;
                case 'reddit':
                    shareUrl = `https://reddit.com/submit?url=${encodedUrl}&title=${encodedText}`;
                    break;
                case 'whatsapp':
                    shareUrl = `https://wa.me/?text=${encodedText}%20${encodedUrl}`;
                    break;
                case 'email':
                    shareUrl = `mailto:?subject=${encodedText}&body=${encodedText}%0A%0A${encodedUrl}`;
                    break;
                default:
                    console.error('Unknown platform:', platform);
                    return;
            }

            // Track share event
            this.trackShare(platform);

            // Navigate to share URL (no popup - uses same tab navigation)
            // This works better on mobile and doesn't trigger popup blockers
            window.location.href = shareUrl;
        },

        /**
         * Try native Web Share API first (for mobile)
         */
        shareNative: async function() {
            if (navigator.share) {
                try {
                    await navigator.share({
                        title: 'Check this out!',
                        text: this.currentText,
                        url: this.currentUrl
                    });
                    this.trackShare('native');
                    this.close();
                    return true;
                } catch (err) {
                    if (err.name === 'AbortError') {
                        return false; // User cancelled
                    }
                    // Fall through to show modal
                }
            }
            return false;
        },

        /**
         * Copy link to clipboard
         */
        copyLink: function() {
            const input = document.getElementById('share-url-input');
            input.select();
            input.setSelectionRange(0, 99999); // For mobile

            try {
                navigator.clipboard.writeText(this.currentUrl);

                // Show success message
                const successMsg = document.getElementById('copy-success');
                successMsg.classList.remove('hidden');

                // Change button text temporarily
                const btn = document.getElementById('btn-copy-link');
                const originalHtml = btn.innerHTML;
                btn.innerHTML = '<i class="fas fa-check mr-2"></i>Copied!';

                setTimeout(() => {
                    successMsg.classList.add('hidden');
                    btn.innerHTML = originalHtml;
                }, 2000);

                // Track copy event
                this.trackShare('copy_link');
            } catch (error) {
                console.error('Failed to copy:', error);
                alert('Failed to copy link. Please select and copy manually.');
            }
        },

        /**
         * Track share event via API
         * @param {string} platform - Platform name
         */
        trackShare: function(platform) {
            // Extract output ID from URL if possible
            const match = this.currentUrl.match(/\/o\/([a-zA-Z0-9]+)/);
            if (!match) return;

            const shareToken = match[1];

            // Call tracking API (fire and forget)
            fetch(getApiUrl(`/output-gallery/share/${shareToken}`), {
                method: 'POST',
                credentials: 'include',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ platform: platform })
            }).catch(err => {
                console.error('Share tracking failed:', err);
            });
        },

        /**
         * Show the modal with animation
         */
        show: function() {
            const overlay = document.getElementById('share-modal-overlay');
            if (overlay) {
                overlay.style.display = 'flex';
                // Trigger reflow for animation
                overlay.offsetHeight;
                overlay.style.opacity = '1';
            }
        },

        /**
         * Hide the modal with animation
         */
        hide: function() {
            const overlay = document.getElementById('share-modal-overlay');
            if (overlay) {
                overlay.style.opacity = '0';
                setTimeout(() => {
                    overlay.style.display = 'none';
                }, 300);
            }
        }
    };

    // Expose to global scope
    window.ShareModal = ShareModal;

    // Auto-initialize container if not exists
    document.addEventListener('DOMContentLoaded', () => {
        if (!document.getElementById('share-modal-container')) {
            const container = document.createElement('div');
            container.id = 'share-modal-container';
            document.body.appendChild(container);
        }
    });
})();
