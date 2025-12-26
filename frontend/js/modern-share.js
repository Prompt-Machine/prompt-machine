/**
 * Modern Share Utility
 *
 * Uses Web Share API when available (native sharing on mobile/desktop),
 * with intelligent fallbacks for browsers that don't support it.
 *
 * NO POPUPS - Everything happens inline or via native OS sharing.
 */

const ModernShare = {
    /**
     * Check if Web Share API is available
     */
    isWebShareSupported() {
        return navigator.share !== undefined;
    },

    /**
     * Check if Web Share API supports sharing files
     */
    canShareFiles() {
        return navigator.canShare !== undefined;
    },

    /**
     * Primary share method - uses native share when available
     * @param {Object} options - Share options
     * @param {string} options.title - Title of the content
     * @param {string} options.text - Text/description to share
     * @param {string} options.url - URL to share
     * @param {Function} options.onFallback - Called when fallback UI is needed
     * @returns {Promise<{success: boolean, method: string}>}
     */
    async share({ title, text, url, onFallback }) {
        // Try native Web Share API first
        if (this.isWebShareSupported()) {
            try {
                await navigator.share({
                    title: title || document.title,
                    text: text || '',
                    url: url || window.location.href
                });
                return { success: true, method: 'native' };
            } catch (err) {
                // User cancelled or share failed
                if (err.name === 'AbortError') {
                    return { success: false, method: 'cancelled' };
                }
                // Fall through to fallback
                console.log('Native share failed, using fallback:', err.message);
            }
        }

        // Fallback: Show inline share options or copy to clipboard
        if (onFallback) {
            onFallback({ title, text, url });
            return { success: true, method: 'fallback' };
        }

        // Ultimate fallback: Copy to clipboard
        return this.copyToClipboard(url || text || title);
    },

    /**
     * Copy text to clipboard with user feedback
     * @param {string} text - Text to copy
     * @returns {Promise<{success: boolean, method: string}>}
     */
    async copyToClipboard(text) {
        try {
            await navigator.clipboard.writeText(text);
            this.showToast('Link copied to clipboard!', 'success');
            return { success: true, method: 'clipboard' };
        } catch (err) {
            // Fallback for older browsers
            const textarea = document.createElement('textarea');
            textarea.value = text;
            textarea.style.position = 'fixed';
            textarea.style.opacity = '0';
            document.body.appendChild(textarea);
            textarea.select();

            try {
                document.execCommand('copy');
                this.showToast('Link copied to clipboard!', 'success');
                return { success: true, method: 'clipboard-legacy' };
            } catch (e) {
                this.showToast('Failed to copy. Please copy manually.', 'error');
                return { success: false, method: 'failed' };
            } finally {
                document.body.removeChild(textarea);
            }
        }
    },

    /**
     * Share to a specific platform using URL schemes (no popups)
     * Opens in same tab or uses native app intent
     * @param {string} platform - Platform name
     * @param {Object} options - Share options
     */
    shareToplatform(platform, { title, text, url }) {
        const encodedUrl = encodeURIComponent(url || window.location.href);
        const encodedText = encodeURIComponent(text || title || '');
        const fullText = encodeURIComponent(`${text || ''} ${url || ''}`);

        const platformUrls = {
            twitter: `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`,
            facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
            linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
            reddit: `https://reddit.com/submit?url=${encodedUrl}&title=${encodedText}`,
            whatsapp: this.getWhatsAppUrl(text, url),
            email: `mailto:?subject=${encodedText}&body=${fullText}`,
            telegram: `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`,
            pinterest: `https://pinterest.com/pin/create/button/?url=${encodedUrl}&description=${encodedText}`
        };

        const shareUrl = platformUrls[platform.toLowerCase()];
        if (shareUrl) {
            // Navigate in same window - no popup
            window.location.href = shareUrl;
        }
    },

    /**
     * Get WhatsApp URL with mobile detection
     */
    getWhatsAppUrl(text, url) {
        const message = encodeURIComponent(`${text || ''} ${url || ''}`);
        // Use wa.me which works on both mobile and desktop
        return `https://wa.me/?text=${message}`;
    },

    /**
     * Show inline share panel instead of popup
     * @param {HTMLElement} container - Container to show panel in
     * @param {Object} options - Share options
     */
    showInlineSharePanel(container, { title, text, url, onClose }) {
        const panelId = 'modern-share-panel-' + Date.now();

        const panel = document.createElement('div');
        panel.id = panelId;
        panel.className = 'modern-share-panel';
        panel.innerHTML = `
            <div class="modern-share-panel-content">
                <div class="modern-share-header">
                    <span class="modern-share-title">Share</span>
                    <button class="modern-share-close" aria-label="Close">&times;</button>
                </div>
                <div class="modern-share-buttons">
                    <button class="modern-share-btn" data-platform="native" title="Share">
                        <i class="fas fa-share-alt"></i>
                        <span>Share</span>
                    </button>
                    <button class="modern-share-btn" data-platform="copy" title="Copy Link">
                        <i class="fas fa-link"></i>
                        <span>Copy</span>
                    </button>
                    <button class="modern-share-btn" data-platform="twitter" title="Twitter/X">
                        <i class="fab fa-x-twitter"></i>
                        <span>X</span>
                    </button>
                    <button class="modern-share-btn" data-platform="facebook" title="Facebook">
                        <i class="fab fa-facebook-f"></i>
                        <span>Facebook</span>
                    </button>
                    <button class="modern-share-btn" data-platform="linkedin" title="LinkedIn">
                        <i class="fab fa-linkedin-in"></i>
                        <span>LinkedIn</span>
                    </button>
                    <button class="modern-share-btn" data-platform="whatsapp" title="WhatsApp">
                        <i class="fab fa-whatsapp"></i>
                        <span>WhatsApp</span>
                    </button>
                    <button class="modern-share-btn" data-platform="reddit" title="Reddit">
                        <i class="fab fa-reddit-alien"></i>
                        <span>Reddit</span>
                    </button>
                    <button class="modern-share-btn" data-platform="email" title="Email">
                        <i class="fas fa-envelope"></i>
                        <span>Email</span>
                    </button>
                </div>
            </div>
        `;

        // Add styles if not already present
        this.ensureStyles();

        // Handle close
        const closePanel = () => {
            panel.classList.add('closing');
            setTimeout(() => {
                panel.remove();
                if (onClose) onClose();
            }, 200);
        };

        panel.querySelector('.modern-share-close').addEventListener('click', closePanel);

        // Handle share button clicks
        panel.querySelectorAll('.modern-share-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const platform = btn.dataset.platform;

                if (platform === 'native') {
                    const result = await this.share({ title, text, url });
                    if (result.success) closePanel();
                } else if (platform === 'copy') {
                    await this.copyToClipboard(url || window.location.href);
                    closePanel();
                } else {
                    // For social platforms, navigate in new tab (not popup)
                    const shareUrl = this.getPlatformUrl(platform, { title, text, url });
                    if (shareUrl) {
                        // Use window.open with _blank but no size constraints (opens as tab, not popup)
                        const newTab = window.open(shareUrl, '_blank', 'noopener,noreferrer');
                        if (!newTab) {
                            // Popup blocked, navigate directly
                            window.location.href = shareUrl;
                        }
                    }
                    closePanel();
                }
            });
        });

        // Close on outside click
        panel.addEventListener('click', (e) => {
            if (e.target === panel) closePanel();
        });

        // Close on escape
        const escHandler = (e) => {
            if (e.key === 'Escape') {
                closePanel();
                document.removeEventListener('keydown', escHandler);
            }
        };
        document.addEventListener('keydown', escHandler);

        container.appendChild(panel);

        // Trigger animation
        requestAnimationFrame(() => {
            panel.classList.add('active');
        });

        return panel;
    },

    /**
     * Get platform-specific share URL
     */
    getPlatformUrl(platform, { title, text, url }) {
        const encodedUrl = encodeURIComponent(url || window.location.href);
        const encodedText = encodeURIComponent(text || title || '');
        const fullText = encodeURIComponent(`${text || ''} ${url || ''}`);

        const urls = {
            twitter: `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`,
            facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
            linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
            reddit: `https://reddit.com/submit?url=${encodedUrl}&title=${encodedText}`,
            whatsapp: `https://wa.me/?text=${fullText}`,
            email: `mailto:?subject=${encodedText}&body=${fullText}`,
            telegram: `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`
        };

        return urls[platform];
    },

    /**
     * Show a toast notification
     */
    showToast(message, type = 'info') {
        // Check if there's an existing toast function on the page
        if (typeof window.showToast === 'function') {
            window.showToast(message, type);
            return;
        }

        // Create our own toast
        const existingToast = document.querySelector('.modern-share-toast');
        if (existingToast) existingToast.remove();

        const toast = document.createElement('div');
        toast.className = `modern-share-toast ${type}`;
        toast.textContent = message;
        document.body.appendChild(toast);

        requestAnimationFrame(() => {
            toast.classList.add('visible');
        });

        setTimeout(() => {
            toast.classList.remove('visible');
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    },

    /**
     * Ensure CSS styles are loaded
     */
    ensureStyles() {
        if (document.getElementById('modern-share-styles')) return;

        const styles = document.createElement('style');
        styles.id = 'modern-share-styles';
        styles.textContent = `
            .modern-share-panel {
                position: fixed;
                inset: 0;
                background: rgba(0, 0, 0, 0.5);
                display: flex;
                align-items: flex-end;
                justify-content: center;
                z-index: 10000;
                opacity: 0;
                transition: opacity 0.2s ease;
            }
            .modern-share-panel.active {
                opacity: 1;
            }
            .modern-share-panel.closing {
                opacity: 0;
            }
            .modern-share-panel-content {
                background: white;
                border-radius: 16px 16px 0 0;
                padding: 20px;
                width: 100%;
                max-width: 400px;
                transform: translateY(100%);
                transition: transform 0.3s ease;
            }
            .modern-share-panel.active .modern-share-panel-content {
                transform: translateY(0);
            }
            .modern-share-panel.closing .modern-share-panel-content {
                transform: translateY(100%);
            }
            @media (min-width: 640px) {
                .modern-share-panel {
                    align-items: center;
                }
                .modern-share-panel-content {
                    border-radius: 16px;
                    transform: scale(0.9);
                }
                .modern-share-panel.active .modern-share-panel-content {
                    transform: scale(1);
                }
                .modern-share-panel.closing .modern-share-panel-content {
                    transform: scale(0.9);
                }
            }
            .modern-share-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-bottom: 16px;
                padding-bottom: 12px;
                border-bottom: 1px solid #e5e7eb;
            }
            .modern-share-title {
                font-size: 18px;
                font-weight: 600;
                color: #1f2937;
            }
            .modern-share-close {
                background: none;
                border: none;
                font-size: 24px;
                color: #6b7280;
                cursor: pointer;
                padding: 4px 8px;
                line-height: 1;
            }
            .modern-share-close:hover {
                color: #1f2937;
            }
            .modern-share-buttons {
                display: grid;
                grid-template-columns: repeat(4, 1fr);
                gap: 12px;
            }
            .modern-share-btn {
                display: flex;
                flex-direction: column;
                align-items: center;
                gap: 6px;
                padding: 12px 8px;
                border: none;
                background: #f3f4f6;
                border-radius: 12px;
                cursor: pointer;
                transition: all 0.2s ease;
            }
            .modern-share-btn:hover {
                background: #e5e7eb;
                transform: translateY(-2px);
            }
            .modern-share-btn:active {
                transform: translateY(0);
            }
            .modern-share-btn i {
                font-size: 20px;
                color: #4b5563;
            }
            .modern-share-btn span {
                font-size: 11px;
                color: #6b7280;
                font-weight: 500;
            }
            .modern-share-btn[data-platform="twitter"] i { color: #000; }
            .modern-share-btn[data-platform="facebook"] i { color: #1877f2; }
            .modern-share-btn[data-platform="linkedin"] i { color: #0a66c2; }
            .modern-share-btn[data-platform="whatsapp"] i { color: #25d366; }
            .modern-share-btn[data-platform="reddit"] i { color: #ff4500; }
            .modern-share-btn[data-platform="email"] i { color: #6b7280; }
            .modern-share-btn[data-platform="native"] i { color: #9333ea; }
            .modern-share-btn[data-platform="copy"] i { color: #9333ea; }

            .modern-share-toast {
                position: fixed;
                bottom: 20px;
                left: 50%;
                transform: translateX(-50%) translateY(100px);
                background: #1f2937;
                color: white;
                padding: 12px 24px;
                border-radius: 8px;
                font-size: 14px;
                z-index: 10001;
                opacity: 0;
                transition: all 0.3s ease;
            }
            .modern-share-toast.visible {
                transform: translateX(-50%) translateY(0);
                opacity: 1;
            }
            .modern-share-toast.success {
                background: #059669;
            }
            .modern-share-toast.error {
                background: #dc2626;
            }
        `;
        document.head.appendChild(styles);
    },

    /**
     * Quick share - tries native first, shows panel as fallback
     * This is the recommended method to use
     */
    async quickShare({ title, text, url, container }) {
        // Try native share first
        if (this.isWebShareSupported()) {
            try {
                await navigator.share({
                    title: title || document.title,
                    text: text || '',
                    url: url || window.location.href
                });
                return { success: true, method: 'native' };
            } catch (err) {
                if (err.name === 'AbortError') {
                    return { success: false, method: 'cancelled' };
                }
                // Fall through to inline panel
            }
        }

        // Show inline share panel as fallback
        return new Promise((resolve) => {
            this.showInlineSharePanel(container || document.body, {
                title,
                text,
                url,
                onClose: () => resolve({ success: true, method: 'panel' })
            });
        });
    }
};

// Make available globally
window.ModernShare = ModernShare;

// Auto-initialize styles
document.addEventListener('DOMContentLoaded', () => {
    ModernShare.ensureStyles();
});
