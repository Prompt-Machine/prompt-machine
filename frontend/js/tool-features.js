/**
 * Tool Features Library
 * Shared functionality for deployed tools including PDF, Image, and Share features
 * Version: 5.0.0 - No popups, uses modern Web Share API with fallbacks
 */

// ============================================
// PDF FUNCTIONALITY
// ============================================

function showPDFOptionsPopup(currentResult, toolConfig) {
    const popup = document.createElement('div');
    popup.id = 'pdf-options-popup';
    popup.className = 'fixed inset-0 z-50 flex items-center justify-center p-4';
    popup.style.backgroundColor = 'rgba(0, 0, 0, 0.5)';

    popup.innerHTML = `
        <div class="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl" onclick="event.stopPropagation()">
            <div class="flex items-center justify-between mb-4">
                <h3 class="text-xl font-bold text-gray-900">
                    <i class="fas fa-file-pdf text-red-600 mr-2"></i>PDF Options
                </h3>
                <button onclick="closePDFOptionsPopup()" class="text-gray-500 hover:text-gray-700">
                    <i class="fas fa-times text-xl"></i>
                </button>
            </div>

            <p class="text-sm text-gray-600 mb-6">Choose how you'd like to save your PDF:</p>

            <div class="space-y-3">
                <button onclick="window.toolFeatures.downloadPDFInstantly(); closePDFOptionsPopup();"
                        class="w-full flex items-center justify-center gap-3 px-4 py-4 bg-gradient-to-r from-red-600 to-pink-600 text-white rounded-lg hover:from-red-700 hover:to-pink-700 transition shadow-md">
                    <i class="fas fa-download text-xl"></i>
                    <div class="text-left flex-1">
                        <div class="font-semibold">Download Instantly</div>
                        <div class="text-xs text-red-100">Save to your device</div>
                    </div>
                </button>

                <button onclick="window.toolFeatures.savePDFToProfile(); closePDFOptionsPopup();"
                        class="w-full flex items-center justify-center gap-3 px-4 py-4 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-lg hover:from-purple-700 hover:to-indigo-700 transition shadow-md">
                    <i class="fas fa-cloud-upload-alt text-xl"></i>
                    <div class="text-left flex-1">
                        <div class="font-semibold">Save to My Account</div>
                        <div class="text-xs text-purple-100">Access anytime from your profile (10MB quota)</div>
                    </div>
                </button>
            </div>

            <div class="mt-4 text-xs text-gray-500 text-center">
                <i class="fas fa-info-circle mr-1"></i>PDFs saved to your account count toward your 10MB storage limit
            </div>
        </div>
    `;

    popup.onclick = closePDFOptionsPopup;
    document.body.appendChild(popup);
}

function closePDFOptionsPopup() {
    const popup = document.getElementById('pdf-options-popup');
    if (popup) {
        popup.remove();
    }
}

async function downloadPDFInstantly(currentResult, toolConfig) {
    if (!currentResult) {
        alert('No result to download');
        return;
    }

    try {
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF();

        // Add title
        doc.setFontSize(18);
        doc.setFont('helvetica', 'bold');
        doc.text(toolConfig.name, 20, 20);

        // Add timestamp
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.text(`Generated: ${new Date().toLocaleString()}`, 20, 30);

        // Add horizontal line
        doc.line(20, 35, 190, 35);

        // Add result content
        doc.setFontSize(12);
        doc.setFont('helvetica', 'normal');

        // Strip HTML tags and format text
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = currentResult;
        const plainText = tempDiv.textContent || tempDiv.innerText || '';

        // Split text into lines that fit the page width
        const splitText = doc.splitTextToSize(plainText, 170);
        doc.text(splitText, 20, 45);

        // Add footer
        const pageCount = doc.internal.getNumberOfPages();
        for (let i = 1; i <= pageCount; i++) {
            doc.setPage(i);
            doc.setFontSize(8);
            doc.setFont('helvetica', 'italic');
            doc.text('Powered by Prompt Machine - prompt-machine.com', 105, 285, { align: 'center' });
            doc.text(`Page ${i} of ${pageCount}`, 105, 290, { align: 'center' });
        }

        // Generate filename
        const filename = `${toolConfig.slug}-${Date.now()}.pdf`;

        // Save the PDF
        doc.save(filename);

        // Track download if trackEvent exists
        if (typeof trackEvent === 'function') {
            trackEvent('pdf_download', 'success');
        }

    } catch (error) {
        console.error('Error generating PDF:', error);
        alert('Failed to generate PDF. Please try again.');
        if (typeof trackEvent === 'function') {
            trackEvent('pdf_download', 'error');
        }
    }
}

async function savePDFToProfile(currentResult, toolConfig) {
    if (!currentResult) {
        alert('No result to save');
        return;
    }

    // Check if user is logged in
    const token = localStorage.getItem('token');
    if (!token) {
        if (confirm('You need to be logged in to save PDFs to your profile. Would you like to log in now?')) {
            // Navigate to login - no popup
            window.location.href = 'https://app.prompt-machine.com/login.html';
        }
        return;
    }

    try {
        // Generate PDF
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF();

        // Add title
        doc.setFontSize(18);
        doc.setFont('helvetica', 'bold');
        doc.text(toolConfig.name, 20, 20);

        // Add timestamp
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.text(`Generated: ${new Date().toLocaleString()}`, 20, 30);

        // Add horizontal line
        doc.line(20, 35, 190, 35);

        // Add result content
        doc.setFontSize(12);
        doc.setFont('helvetica', 'normal');

        // Strip HTML tags and format text
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = currentResult;
        const plainText = tempDiv.textContent || tempDiv.innerText || '';

        // Split text into lines that fit the page width
        const splitText = doc.splitTextToSize(plainText, 170);
        doc.text(splitText, 20, 45);

        // Add footer
        const pageCount = doc.internal.getNumberOfPages();
        for (let i = 1; i <= pageCount; i++) {
            doc.setPage(i);
            doc.setFontSize(8);
            doc.setFont('helvetica', 'italic');
            doc.text('Powered by Prompt Machine - prompt-machine.com', 105, 285, { align: 'center' });
            doc.text(`Page ${i} of ${pageCount}`, 105, 290, { align: 'center' });
        }

        // Convert to base64
        const pdfBase64 = doc.output('datauristring').split(',')[1];
        const fileName = `${toolConfig.name}-${Date.now()}.pdf`;

        // Save to user's account
        const response = await fetch(`${toolConfig.apiUrl}/api/pdf-storage/save`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({
                projectId: toolConfig.id,
                fileName: fileName,
                pdfBase64: pdfBase64,
                toolName: toolConfig.name,
                toolSlug: toolConfig.slug,
                metadata: {
                    generatedAt: new Date().toISOString(),
                    resultPreview: plainText.substring(0, 200)
                }
            })
        });

        const data = await response.json();

        if (response.ok && data.success) {
            alert(`✅ PDF saved to your account!\n\nFile: ${data.data.fileName}\nSize: ${data.data.fileSizeMB} MB\n\nAccess it anytime from your profile.`);
            if (typeof trackEvent === 'function') {
                trackEvent('pdf_save_to_profile', 'success');
            }
        } else {
            throw new Error(data.message || 'Failed to save PDF');
        }

    } catch (error) {
        console.error('Error saving PDF to profile:', error);

        // Check for quota exceeded
        if (error.message && error.message.includes('quota')) {
            alert('❌ Storage quota exceeded!\n\nYou\'ve reached your 10MB storage limit. Please delete some files from your profile to make space.');
        } else {
            alert(`Failed to save PDF to your account: ${error.message}`);
        }

        if (typeof trackEvent === 'function') {
            trackEvent('pdf_save_to_profile', 'error');
        }
    }
}

// ============================================
// SHARE FUNCTIONALITY (v5.0 - No Popups)
// Uses Web Share API with modern fallbacks
// ============================================

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function getShareUrl(shareToken) {
    return `https://app.prompt-machine.com/gallery/output.html?token=${shareToken}`;
}

/**
 * Modern native share - uses Web Share API when available
 * Falls back to showing inline share panel
 */
async function shareNative(shareToken, resultText, toolName) {
    const shareUrl = getShareUrl(shareToken);
    const text = resultText ? resultText.substring(0, 200) + '...' : '';

    // Try native Web Share API first
    if (navigator.share) {
        try {
            await navigator.share({
                title: toolName || 'Check this out!',
                text: text,
                url: shareUrl
            });
            return { success: true, method: 'native' };
        } catch (err) {
            if (err.name === 'AbortError') {
                return { success: false, method: 'cancelled' };
            }
            // Fall through to inline panel
        }
    }

    // Fallback: Show inline share panel
    showInlineSharePanel(shareUrl, text, toolName);
    return { success: true, method: 'panel' };
}

/**
 * Show inline share panel (no popup)
 */
function showInlineSharePanel(url, text, title) {
    // Remove existing panel if any
    const existingPanel = document.getElementById('share-panel-overlay');
    if (existingPanel) existingPanel.remove();

    const panel = document.createElement('div');
    panel.id = 'share-panel-overlay';
    panel.className = 'fixed inset-0 z-50 flex items-end sm:items-center justify-center';
    panel.style.backgroundColor = 'rgba(0, 0, 0, 0.5)';

    panel.innerHTML = `
        <div class="bg-white rounded-t-2xl sm:rounded-2xl p-6 w-full max-w-md shadow-2xl transform transition-transform" onclick="event.stopPropagation()">
            <div class="flex items-center justify-between mb-4">
                <h3 class="text-lg font-bold text-gray-900">
                    <i class="fas fa-share-alt text-purple-600 mr-2"></i>Share
                </h3>
                <button onclick="closeSharePanel()" class="text-gray-500 hover:text-gray-700 p-1">
                    <i class="fas fa-times text-xl"></i>
                </button>
            </div>

            <div class="grid grid-cols-4 gap-3 mb-4">
                <button onclick="shareToPlatform('twitter', '${encodeURIComponent(url)}', '${encodeURIComponent(text)}')" class="flex flex-col items-center p-3 rounded-xl hover:bg-gray-100 transition">
                    <i class="fab fa-x-twitter text-2xl text-black mb-1"></i>
                    <span class="text-xs text-gray-600">X</span>
                </button>
                <button onclick="shareToPlatform('facebook', '${encodeURIComponent(url)}', '${encodeURIComponent(text)}')" class="flex flex-col items-center p-3 rounded-xl hover:bg-gray-100 transition">
                    <i class="fab fa-facebook-f text-2xl text-blue-600 mb-1"></i>
                    <span class="text-xs text-gray-600">Facebook</span>
                </button>
                <button onclick="shareToPlatform('linkedin', '${encodeURIComponent(url)}', '${encodeURIComponent(text)}')" class="flex flex-col items-center p-3 rounded-xl hover:bg-gray-100 transition">
                    <i class="fab fa-linkedin-in text-2xl text-blue-700 mb-1"></i>
                    <span class="text-xs text-gray-600">LinkedIn</span>
                </button>
                <button onclick="shareToPlatform('whatsapp', '${encodeURIComponent(url)}', '${encodeURIComponent(text)}')" class="flex flex-col items-center p-3 rounded-xl hover:bg-gray-100 transition">
                    <i class="fab fa-whatsapp text-2xl text-green-500 mb-1"></i>
                    <span class="text-xs text-gray-600">WhatsApp</span>
                </button>
                <button onclick="shareToPlatform('reddit', '${encodeURIComponent(url)}', '${encodeURIComponent(text)}')" class="flex flex-col items-center p-3 rounded-xl hover:bg-gray-100 transition">
                    <i class="fab fa-reddit-alien text-2xl text-orange-500 mb-1"></i>
                    <span class="text-xs text-gray-600">Reddit</span>
                </button>
                <button onclick="shareToPlatform('telegram', '${encodeURIComponent(url)}', '${encodeURIComponent(text)}')" class="flex flex-col items-center p-3 rounded-xl hover:bg-gray-100 transition">
                    <i class="fab fa-telegram text-2xl text-blue-400 mb-1"></i>
                    <span class="text-xs text-gray-600">Telegram</span>
                </button>
                <button onclick="shareToPlatform('email', '${encodeURIComponent(url)}', '${encodeURIComponent(text)}')" class="flex flex-col items-center p-3 rounded-xl hover:bg-gray-100 transition">
                    <i class="fas fa-envelope text-2xl text-gray-600 mb-1"></i>
                    <span class="text-xs text-gray-600">Email</span>
                </button>
                <button onclick="copyToClipboard('${url}')" class="flex flex-col items-center p-3 rounded-xl hover:bg-gray-100 transition">
                    <i class="fas fa-link text-2xl text-purple-600 mb-1"></i>
                    <span class="text-xs text-gray-600">Copy</span>
                </button>
            </div>

            <div class="flex items-center gap-2 p-3 bg-gray-100 rounded-lg">
                <input type="text" value="${url}" readonly class="flex-1 bg-transparent text-sm text-gray-700 outline-none" id="share-url-input">
                <button onclick="copyToClipboard('${url}')" class="px-3 py-1 bg-purple-600 text-white text-sm rounded-lg hover:bg-purple-700 transition">
                    Copy
                </button>
            </div>
        </div>
    `;

    panel.onclick = closeSharePanel;
    document.body.appendChild(panel);

    // Animate in
    requestAnimationFrame(() => {
        panel.querySelector('.bg-white').style.transform = 'translateY(0)';
    });

    // Close on escape
    const escHandler = (e) => {
        if (e.key === 'Escape') {
            closeSharePanel();
            document.removeEventListener('keydown', escHandler);
        }
    };
    document.addEventListener('keydown', escHandler);
}

function closeSharePanel() {
    const panel = document.getElementById('share-panel-overlay');
    if (panel) {
        panel.style.opacity = '0';
        setTimeout(() => panel.remove(), 200);
    }
}

/**
 * Navigate to platform share URL (opens in new tab, not popup window)
 */
function shareToPlatform(platform, encodedUrl, encodedText) {
    const url = decodeURIComponent(encodedUrl);
    const text = decodeURIComponent(encodedText);
    const fullText = `${text} ${url}`;

    const platformUrls = {
        twitter: `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`,
        facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
        linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
        reddit: `https://reddit.com/submit?url=${encodeURIComponent(url)}&title=${encodeURIComponent(text)}`,
        whatsapp: `https://wa.me/?text=${encodeURIComponent(fullText)}`,
        telegram: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`,
        email: `mailto:?subject=${encodeURIComponent('Check this out!')}&body=${encodeURIComponent(fullText)}`
    };

    const shareUrl = platformUrls[platform];
    if (shareUrl) {
        // Navigate in new tab (not popup with dimensions)
        window.location.href = shareUrl;
    }
    closeSharePanel();
}

/**
 * Copy to clipboard with visual feedback
 */
async function copyToClipboard(text) {
    try {
        await navigator.clipboard.writeText(text);
        showShareToast('Link copied to clipboard!', 'success');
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
            showShareToast('Link copied to clipboard!', 'success');
        } catch (e) {
            showShareToast('Failed to copy. Please copy manually.', 'error');
        }
        document.body.removeChild(textarea);
    }
    closeSharePanel();
}

function showShareToast(message, type = 'info') {
    const existingToast = document.querySelector('.share-toast');
    if (existingToast) existingToast.remove();

    const toast = document.createElement('div');
    toast.className = `share-toast fixed bottom-4 left-1/2 transform -translate-x-1/2 px-6 py-3 rounded-lg shadow-lg z-[60] transition-all duration-300 ${type === 'success' ? 'bg-green-600' : type === 'error' ? 'bg-red-600' : 'bg-gray-800'} text-white`;
    toast.textContent = message;
    toast.style.opacity = '0';
    toast.style.transform = 'translate(-50%, 20px)';
    document.body.appendChild(toast);

    requestAnimationFrame(() => {
        toast.style.opacity = '1';
        toast.style.transform = 'translate(-50%, 0)';
    });

    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translate(-50%, 20px)';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// Legacy function wrappers for backward compatibility
// These now use the modern inline panel instead of popups
function shareToTwitter(shareToken, resultText) {
    const shareUrl = getShareUrl(shareToken);
    const text = resultText ? resultText.substring(0, 240) + '...' : '';
    shareToPlatform('twitter', encodeURIComponent(shareUrl), encodeURIComponent(text));
}

function shareToFacebook(shareToken) {
    const shareUrl = getShareUrl(shareToken);
    shareToPlatform('facebook', encodeURIComponent(shareUrl), '');
}

function shareToLinkedIn(shareToken) {
    const shareUrl = getShareUrl(shareToken);
    shareToPlatform('linkedin', encodeURIComponent(shareUrl), '');
}

function shareToReddit(shareToken, resultText) {
    const shareUrl = getShareUrl(shareToken);
    const title = resultText ? resultText.substring(0, 300) : '';
    shareToPlatform('reddit', encodeURIComponent(shareUrl), encodeURIComponent(title));
}

function shareToWhatsApp(shareToken, resultText) {
    const shareUrl = getShareUrl(shareToken);
    const text = resultText ? `Check this out: ${resultText.substring(0, 200)}...` : 'Check this out!';
    shareToPlatform('whatsapp', encodeURIComponent(shareUrl), encodeURIComponent(text));
}

function shareViaEmail(shareToken, resultText, toolName) {
    const shareUrl = getShareUrl(shareToken);
    const subject = `Check out this ${toolName || ''} result!`;
    const body = `I thought you might like this:\n\n${resultText || ''}\n\nView it here: ${shareUrl}`;
    window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function copyShareLink(shareToken) {
    const shareUrl = getShareUrl(shareToken);
    copyToClipboard(shareUrl);
}

// ============================================
// INITIALIZE GLOBAL OBJECT
// ============================================

window.toolFeatures = {
    // PDF Functions
    showPDFOptionsPopup,
    closePDFOptionsPopup,
    downloadPDFInstantly,
    savePDFToProfile,

    // Share Functions (v5.0 - No Popups)
    escapeHtml,
    getShareUrl,
    shareNative,           // New: Uses Web Share API
    showInlineSharePanel,  // New: Inline share panel
    closeSharePanel,
    shareToPlatform,       // New: Navigate to platform (no popup)
    copyToClipboard,       // New: Modern clipboard API
    showShareToast,

    // Legacy share functions (now use modern approach)
    shareToTwitter,
    shareToFacebook,
    shareToLinkedIn,
    shareToReddit,
    shareToWhatsApp,
    shareViaEmail,
    copyShareLink
};

console.log('✅ Tool Features Library Loaded (v5.0.0 - No Popups)');
