// Tool JavaScript
// Handles form submission and AI interaction

let currentResult = null; // Store the current result for sharing

document.addEventListener('DOMContentLoaded', function() {
    const form = document.getElementById('toolForm');
    const submitBtn = document.getElementById('submitBtn');
    const loading = document.getElementById('loading');
    const resultContainer = document.getElementById('resultContainer');
    const result = document.getElementById('result');
    const errorContainer = document.getElementById('errorContainer');
    const errorMessage = document.getElementById('errorMessage');

    form.addEventListener('submit', async function(e) {
        e.preventDefault();
        
        // Hide previous results/errors
        resultContainer.classList.add('hidden');
        errorContainer.classList.add('hidden');
        
        // Show loading
        loading.classList.remove('hidden');
        submitBtn.disabled = true;
        submitBtn.textContent = 'Generating...';
        
        // Collect form data
        const formData = new FormData(form);
        const inputs = {};
        
        for (let [key, value] of formData.entries()) {
            if (inputs[key]) {
                // Handle multiple values (checkboxes)
                if (Array.isArray(inputs[key])) {
                    inputs[key].push(value);
                } else {
                    inputs[key] = [inputs[key], value];
                }
            } else {
                inputs[key] = value;
            }
        }
        
        try {
            // Send to API
            const response = await fetch(`${window.toolConfig.apiUrl}/api/tools/execute`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    tool_id: window.toolConfig.id,
                    inputs: inputs,
                    subdomain: window.toolConfig.subdomain
                })
            });
            
            if (!response.ok) {
                throw new Error('Failed to generate result');
            }
            
            const data = await response.json();

            // Store result for sharing
            currentResult = data.result;

            // Display result
            result.innerHTML = formatResult(data.result);
            resultContainer.classList.remove('hidden');

            // Track event
            trackEvent('tool_execution', 'success');
            
        } catch (error) {
            console.error('Error:', error);
            errorMessage.textContent = error.message || 'An error occurred. Please try again.';
            errorContainer.classList.remove('hidden');
            
            // Track error
            trackEvent('tool_execution', 'error');
            
        } finally {
            // Hide loading
            loading.classList.add('hidden');
            submitBtn.disabled = false;
            submitBtn.textContent = 'Generate Result';
        }
    });
});

function formatResult(text) {
    // Convert markdown-style formatting to HTML
    let formatted = text
        .replace(/\n\n/g, '</p><p>')
        .replace(/\n/g, '<br>')
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.+?)\*/g, '<em>$1</em>')
        .replace(/`(.+?)`/g, '<code>$1</code>');
    
    // Wrap in paragraphs
    if (!formatted.startsWith('<p>')) {
        formatted = '<p>' + formatted + '</p>';
    }
    
    return formatted;
}

async function shareResult() {
    if (!currentResult) {
        alert('No result to share');
        return;
    }

    const btn = document.getElementById('shareResultBtn');
    const originalHTML = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Preparing...';

    try {
        // Save to gallery first
        const response = await fetch(`${window.toolConfig.apiUrl}/api/output-gallery/save`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                tool_id: window.toolConfig.id,
                tool_slug: window.toolConfig.slug,
                output: currentResult
            })
        });

        if (!response.ok) {
            throw new Error('Failed to save output');
        }

        const data = await response.json();

        if (data.success && data.output) {
            // Create a temporary output object for the share popup
            const outputForSharing = {
                id: data.output.id,
                output: currentResult,
                share_token: data.output.share_token,
                created_at: new Date().toISOString()
            };

            // Show share popup with inline style
            showSharePopupForResult(outputForSharing);
        }

    } catch (error) {
        console.error('Error sharing result:', error);
        alert('Failed to prepare sharing. Please try again.');
    } finally {
        btn.disabled = false;
        btn.innerHTML = originalHTML;
    }
}

function showSharePopupForResult(output) {
    const popup = document.createElement('div');
    popup.id = 'share-popup';
    popup.className = 'fixed inset-0 z-50 flex items-center justify-center p-4';
    popup.style.backgroundColor = 'rgba(0, 0, 0, 0.5)';

    const shareUrl = getShareUrl(output.share_token);
    const outputText = String(output.output || '');
    const preview = outputText.substring(0, 200) + (outputText.length > 200 ? '...' : '');

    popup.innerHTML = `
        <div class="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl" onclick="event.stopPropagation()">
            <div class="flex items-center justify-between mb-4">
                <h3 class="text-xl font-bold text-gray-900">
                    <i class="fas fa-share-alt text-blue-600 mr-2"></i>Share Your Result
                </h3>
                <button onclick="closeSharePopup()" class="text-gray-500 hover:text-gray-700">
                    <i class="fas fa-times text-xl"></i>
                </button>
            </div>

            <div class="bg-gray-50 rounded-lg p-4 mb-4">
                <p class="text-sm text-gray-700 line-clamp-3">${escapeHtml(preview)}</p>
            </div>

            <div class="grid grid-cols-2 gap-3">
                <button onclick="shareToTwitter('${output.id}', '${output.share_token}'); closeSharePopup();"
                        class="flex items-center justify-center gap-2 px-4 py-3 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition">
                    <i class="fab fa-twitter text-lg"></i>
                    <span class="font-medium">Twitter</span>
                </button>

                <button onclick="shareToFacebook('${output.share_token}'); closeSharePopup();"
                        class="flex items-center justify-center gap-2 px-4 py-3 bg-blue-700 text-white rounded-lg hover:bg-blue-800 transition">
                    <i class="fab fa-facebook text-lg"></i>
                    <span class="font-medium">Facebook</span>
                </button>

                <button onclick="shareToLinkedIn('${output.id}', '${output.share_token}'); closeSharePopup();"
                        class="flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition">
                    <i class="fab fa-linkedin text-lg"></i>
                    <span class="font-medium">LinkedIn</span>
                </button>

                <button onclick="shareToReddit('${output.id}', '${output.share_token}'); closeSharePopup();"
                        class="flex items-center justify-center gap-2 px-4 py-3 bg-orange-50 text-orange-600 rounded-lg hover:bg-orange-100 transition">
                    <i class="fab fa-reddit text-lg"></i>
                    <span class="font-medium">Reddit</span>
                </button>

                <button onclick="shareToWhatsApp('${output.share_token}'); closeSharePopup();"
                        class="flex items-center justify-center gap-2 px-4 py-3 bg-green-50 text-green-600 rounded-lg hover:bg-green-100 transition">
                    <i class="fab fa-whatsapp text-lg"></i>
                    <span class="font-medium">WhatsApp</span>
                </button>

                <button onclick="shareViaEmail('${output.id}', '${output.share_token}'); closeSharePopup();"
                        class="flex items-center justify-center gap-2 px-4 py-3 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition">
                    <i class="fas fa-envelope text-lg"></i>
                    <span class="font-medium">Email</span>
                </button>
            </div>

            <button onclick="copyShareLink('${output.share_token}'); closeSharePopup();"
                    class="w-full mt-3 px-4 py-3 bg-purple-50 text-purple-600 rounded-lg hover:bg-purple-100 transition font-medium">
                <i class="fas fa-link mr-2"></i>Copy Link
            </button>
        </div>
    `;

    popup.onclick = closeSharePopup;
    document.body.appendChild(popup);
}

function closeSharePopup() {
    const popup = document.getElementById('share-popup');
    if (popup) {
        popup.remove();
    }
}

function resetForm() {
    document.getElementById('toolForm').reset();
    document.getElementById('resultContainer').classList.add('hidden');
    document.getElementById('errorContainer').classList.add('hidden');
    window.scrollTo(0, 0);
}

function trackEvent(action, status) {
    // Send analytics event
    fetch(`${window.toolConfig.apiUrl}/api/analytics/track`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            tool_id: window.toolConfig.id,
            subdomain: window.toolConfig.subdomain,
            event_type: action,
            event_category: 'tool',
            event_action: status,
            metadata: {
                timestamp: new Date().toISOString()
            }
        })
    }).catch(err => console.error('Analytics error:', err));
}

// Load gallery if enabled

// Load gallery for this tool
async function loadGallery() {
    try {
        const gallerySection = document.getElementById('gallerySection');
        if (!gallerySection) return;

        gallerySection.classList.remove('hidden');
        document.getElementById('galleryLoading').classList.remove('hidden');
        document.getElementById('galleryGrid').innerHTML = '';
        document.getElementById('galleryEmpty').classList.add('hidden');

        const galleryUrl = `${window.toolConfig.apiUrl}/api/output-gallery/tool/${window.toolConfig.slug}?limit=6`;
        const response = await fetch(galleryUrl);

        if (!response.ok) {
            throw new Error(`Failed to load gallery: ${response.status}`);
        }

        const data = await response.json();
        document.getElementById('galleryLoading').classList.add('hidden');

        if (data.outputs && data.outputs.length > 0) {
            displayGalleryItems(data.outputs);
        } else {
            document.getElementById('galleryEmpty').classList.remove('hidden');
        }
    } catch (error) {
        console.error('Error loading gallery:', error);
        document.getElementById('galleryLoading').classList.add('hidden');
        document.getElementById('galleryEmpty').classList.remove('hidden');
    }
}

// Display gallery items
function displayGalleryItems(outputs) {
    const container = document.getElementById('galleryGrid');
    container.innerHTML = '';

    // Store outputs for sharing functions
    currentOutputs = outputs;

    outputs.forEach(output => {
        const card = document.createElement('div');
        card.className = 'bg-gray-50 border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow cursor-pointer';
        card.onclick = () => viewOutput(output);

        // Truncate output text
        const outputText = output.output.length > 150
            ? output.output.substring(0, 150) + '...'
            : output.output;

        card.innerHTML = `
            <div class="mb-3">
                <p class="text-gray-800 text-sm leading-relaxed">${escapeHtml(outputText)}</p>
            </div>

            <div class="flex items-center justify-between text-xs text-gray-500 mt-2 pt-2 border-t border-gray-200">
                <div class="flex items-center gap-3">
                    <span class="flex items-center gap-1">
                        <i class="fas fa-heart text-red-500"></i>
                        ${output.vote_count || 0}
                    </span>
                    <span class="flex items-center gap-1">
                        <i class="fas fa-eye text-blue-500"></i>
                        ${output.view_count || 0}
                    </span>
                </div>
                <button onclick="showSharePopup(event, '${output.id}', '${escapeHtml(output.share_token)}')"
                        class="flex items-center gap-1 px-2 py-1 text-blue-600 hover:bg-blue-50 rounded transition"
                        title="Share this content">
                    <i class="fas fa-share-alt"></i>
                    <span>Share</span>
                </button>
            </div>
        `;

        container.appendChild(card);
    });
}

// View full output in modal
function viewOutput(output) {
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50';
    modal.onclick = (e) => {
        if (e.target === modal) {
            modal.remove();
        }
    };

    const content = document.createElement('div');
    content.className = 'bg-white rounded-xl p-6 max-w-2xl w-full max-h-[80vh] overflow-y-auto';

    content.innerHTML = `
        <div class="flex justify-between items-start mb-4">
            <h3 class="text-xl font-semibold text-gray-900">
                <i class="fas fa-sparkles text-yellow-500 mr-2"></i>
                Generated Output
            </h3>
            <button onclick="this.closest('.fixed').remove()" class="text-gray-500 hover:text-gray-700">
                <i class="fas fa-times text-xl"></i>
            </button>
        </div>

        <div class="bg-gray-50 rounded-lg p-4 mb-4">
            <pre class="whitespace-pre-wrap text-gray-800 text-sm leading-relaxed" id="output-text-${output.id}">${escapeHtml(output.output)}</pre>
        </div>

        <div class="flex items-center justify-between text-sm text-gray-600 mb-4">
            <div class="flex items-center gap-4">
                <button onclick="voteOutput('${output.id}')" class="flex items-center gap-2 px-3 py-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition">
                    <i class="fas fa-heart"></i>
                    <span id="vote-count-${output.id}">${output.vote_count || 0}</span>
                </button>
                <button onclick="copyOutputText('${output.id}')" class="flex items-center gap-2 px-3 py-2 bg-purple-50 text-purple-600 rounded-lg hover:bg-purple-100 transition" id="copy-btn-${output.id}">
                    <i class="fas fa-copy"></i>
                    Copy
                </button>
            </div>
            <span class="text-gray-500">${formatDate(output.created_at)}</span>
        </div>

        <div class="border-t border-gray-200 pt-4">
            <p class="text-sm font-semibold text-gray-700 mb-3">
                <i class="fas fa-share-alt text-blue-600 mr-2"></i>Share this content:
            </p>
            <div class="flex flex-wrap gap-2">
                <button onclick="shareToTwitter('${output.id}', '${escapeHtml(output.share_token)}')" class="flex items-center gap-2 px-3 py-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition text-xs">
                    <i class="fab fa-twitter"></i>
                    Twitter
                </button>
                <button onclick="shareToFacebook('${escapeHtml(output.share_token)}')" class="flex items-center gap-2 px-3 py-2 bg-blue-700 text-white rounded-lg hover:bg-blue-800 transition text-xs">
                    <i class="fab fa-facebook"></i>
                    Facebook
                </button>
                <button onclick="shareToLinkedIn('${output.id}', '${escapeHtml(output.share_token)}')" class="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition text-xs">
                    <i class="fab fa-linkedin"></i>
                    LinkedIn
                </button>
                <button onclick="shareToReddit('${output.id}', '${escapeHtml(output.share_token)}')" class="flex items-center gap-2 px-3 py-2 bg-orange-50 text-orange-600 rounded-lg hover:bg-orange-100 transition text-xs">
                    <i class="fab fa-reddit"></i>
                    Reddit
                </button>
                <button onclick="shareToWhatsApp('${output.id}', '${escapeHtml(output.share_token)}')" class="flex items-center gap-2 px-3 py-2 bg-green-50 text-green-600 rounded-lg hover:bg-green-100 transition text-xs">
                    <i class="fab fa-whatsapp"></i>
                    WhatsApp
                </button>
                <button onclick="shareViaEmail('${output.id}', '${escapeHtml(output.share_token)}')" class="flex items-center gap-2 px-3 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition text-xs">
                    <i class="fas fa-envelope"></i>
                    Email
                </button>
                <button onclick="copyShareLink('${escapeHtml(output.share_token)}')" class="flex items-center gap-2 px-3 py-2 bg-purple-50 text-purple-600 rounded-lg hover:bg-purple-100 transition text-xs" id="share-link-btn-${output.id}">
                    <i class="fas fa-link"></i>
                    Copy Link
                </button>
            </div>
        </div>
    `;

    modal.appendChild(content);
    document.body.appendChild(modal);
}

// Vote on an output
async function voteOutput(outputId) {
    try {
        const response = await fetch(`${window.toolConfig.apiUrl}/api/output-gallery/vote/${outputId}`, {
            method: 'POST'
        });

        if (response.ok) {
            const data = await response.json();
            const countEl = document.getElementById(`vote-count-${outputId}`);
            if (countEl) {
                countEl.textContent = data.vote_count || 0;
            }
            // Reload gallery to update counts
            loadGallery();
        }
    } catch (error) {
        console.error('Error voting:', error);
    }
}

// Copy output text to clipboard
function copyOutputText(outputId) {
    const pre = document.getElementById(`output-text-${outputId}`);
    const text = pre.textContent;

    navigator.clipboard.writeText(text).then(() => {
        // Show success feedback
        const btn = document.getElementById(`copy-btn-${outputId}`);
        const originalHTML = btn.innerHTML;
        btn.innerHTML = '<i class="fas fa-check mr-2"></i>Copied!';
        btn.classList.add('bg-green-50', 'text-green-600');
        btn.classList.remove('bg-purple-50', 'text-purple-600');

        setTimeout(() => {
            btn.innerHTML = originalHTML;
            btn.classList.remove('bg-green-50', 'text-green-600');
            btn.classList.add('bg-purple-50', 'text-purple-600');
        }, 2000);
    }).catch(err => {
        console.error('Failed to copy:', err);
        alert('Failed to copy to clipboard');
    });
}

// Format date helper
function formatDate(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;

    return date.toLocaleDateString();
}

// Escape HTML helper
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Social Sharing Functions
let currentOutputs = []; // Store outputs for sharing

function getShareUrl(shareToken) {
    return `https://app.prompt-machine.com/gallery/output.html?token=${shareToken}`;
}

function getOutputById(outputId) {
    return currentOutputs.find(o => o.id === outputId);
}

// Show inline share popup
function showSharePopup(event, outputId, shareToken) {
    event.stopPropagation(); // Prevent card click

    // Close any existing popups
    closeSharePopup();

    const output = getOutputById(outputId);
    if (!output) return;

    // Create popup
    const popup = document.createElement('div');
    popup.id = 'share-popup';
    popup.className = 'fixed inset-0 z-50 flex items-center justify-center p-4';

    // Backdrop
    const backdrop = document.createElement('div');
    backdrop.className = 'absolute inset-0 bg-black bg-opacity-50';
    backdrop.onclick = closeSharePopup;
    popup.appendChild(backdrop);

    // Popup content
    const content = document.createElement('div');
    content.className = 'relative bg-white rounded-xl shadow-2xl p-6 max-w-md w-full z-10';
    content.onclick = (e) => e.stopPropagation();

    content.innerHTML = `
        <div class="flex justify-between items-center mb-4">
            <h3 class="text-lg font-semibold text-gray-900">
                <i class="fas fa-share-alt text-blue-600 mr-2"></i>Share this content
            </h3>
            <button onclick="closeSharePopup()" class="text-gray-400 hover:text-gray-600 transition">
                <i class="fas fa-times text-xl"></i>
            </button>
        </div>

        <div class="mb-4 p-3 bg-gray-50 rounded-lg max-h-32 overflow-y-auto">
            <p class="text-sm text-gray-700">${escapeHtml(output.output.substring(0, 200))}${output.output.length > 200 ? '...' : ''}</p>
        </div>

        <div class="grid grid-cols-2 gap-3">
            <button onclick="shareToTwitter('${outputId}', '${escapeHtml(shareToken)}'); closeSharePopup();"
                    class="flex items-center justify-center gap-2 px-4 py-3 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition">
                <i class="fab fa-twitter text-lg"></i>
                <span class="font-medium">Twitter</span>
            </button>
            <button onclick="shareToFacebook('${escapeHtml(shareToken)}'); closeSharePopup();"
                    class="flex items-center justify-center gap-2 px-4 py-3 bg-blue-700 text-white rounded-lg hover:bg-blue-800 transition">
                <i class="fab fa-facebook text-lg"></i>
                <span class="font-medium">Facebook</span>
            </button>
            <button onclick="shareToLinkedIn('${outputId}', '${escapeHtml(shareToken)}'); closeSharePopup();"
                    class="flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition">
                <i class="fab fa-linkedin text-lg"></i>
                <span class="font-medium">LinkedIn</span>
            </button>
            <button onclick="shareToReddit('${outputId}', '${escapeHtml(shareToken)}'); closeSharePopup();"
                    class="flex items-center justify-center gap-2 px-4 py-3 bg-orange-50 text-orange-600 rounded-lg hover:bg-orange-100 transition">
                <i class="fab fa-reddit text-lg"></i>
                <span class="font-medium">Reddit</span>
            </button>
            <button onclick="shareToWhatsApp('${outputId}', '${escapeHtml(shareToken)}'); closeSharePopup();"
                    class="flex items-center justify-center gap-2 px-4 py-3 bg-green-50 text-green-600 rounded-lg hover:bg-green-100 transition">
                <i class="fab fa-whatsapp text-lg"></i>
                <span class="font-medium">WhatsApp</span>
            </button>
            <button onclick="shareViaEmail('${outputId}', '${escapeHtml(shareToken)}'); closeSharePopup();"
                    class="flex items-center justify-center gap-2 px-4 py-3 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition">
                <i class="fas fa-envelope text-lg"></i>
                <span class="font-medium">Email</span>
            </button>
        </div>

        <div class="mt-4 pt-4 border-t border-gray-200">
            <button onclick="copyShareLink('${escapeHtml(shareToken)}'); closeSharePopup();"
                    class="w-full flex items-center justify-center gap-2 px-4 py-3 bg-purple-50 text-purple-600 rounded-lg hover:bg-purple-100 transition">
                <i class="fas fa-link text-lg"></i>
                <span class="font-medium">Copy Link</span>
            </button>
        </div>
    `;

    popup.appendChild(content);
    document.body.appendChild(popup);
}

function closeSharePopup() {
    const popup = document.getElementById('share-popup');
    if (popup) {
        popup.remove();
    }
}

// Native share using Web Share API
async function shareNative(outputId, shareToken) {
    const output = getOutputById(outputId);
    if (!output) return false;

    const shareUrl = getShareUrl(shareToken);
    const text = output.output.substring(0, 200) + '...';

    if (navigator.share) {
        try {
            await navigator.share({
                title: window.toolConfig?.name || 'Check this out!',
                text: text,
                url: shareUrl
            });
            trackShare(outputId, 'native');
            return true;
        } catch (err) {
            if (err.name === 'AbortError') return false;
        }
    }
    return false;
}

function shareToTwitter(outputId, shareToken) {
    const output = getOutputById(outputId);
    if (!output) return;

    const shareUrl = getShareUrl(shareToken);
    const text = output.output.substring(0, 240) + '...';
    const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(shareUrl)}`;

    // Navigate directly - no popup
    window.location.href = twitterUrl;
    trackShare(outputId, 'twitter');
}

function shareToFacebook(shareToken) {
    const shareUrl = getShareUrl(shareToken);
    const facebookUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`;

    // Navigate directly - no popup
    window.location.href = facebookUrl;
}

function shareToLinkedIn(outputId, shareToken) {
    const output = getOutputById(outputId);
    if (!output) return;

    const shareUrl = getShareUrl(shareToken);
    const linkedInUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`;

    // Navigate directly - no popup
    window.location.href = linkedInUrl;
    trackShare(outputId, 'linkedin');
}

function shareToReddit(outputId, shareToken) {
    const output = getOutputById(outputId);
    if (!output) return;

    const shareUrl = getShareUrl(shareToken);
    const title = output.output.substring(0, 300);
    const redditUrl = `https://reddit.com/submit?url=${encodeURIComponent(shareUrl)}&title=${encodeURIComponent(title)}`;

    // Navigate directly - no popup
    window.location.href = redditUrl;
    trackShare(outputId, 'reddit');
}

function shareToWhatsApp(outputId, shareToken) {
    const output = getOutputById(outputId);
    if (!output) return;

    const shareUrl = getShareUrl(shareToken);
    const text = `Check this out: ${output.output.substring(0, 200)}... ${shareUrl}`;
    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;

    // Navigate directly - no popup
    window.location.href = whatsappUrl;
    trackShare(outputId, 'whatsapp');
}

function shareViaEmail(outputId, shareToken) {
    const output = getOutputById(outputId);
    if (!output) return;

    const shareUrl = getShareUrl(shareToken);
    const subject = `Check out this ${window.toolConfig.name} result!`;
    const body = `I thought you might like this:\n\n${output.output}\n\nView it here: ${shareUrl}`;
    const mailtoUrl = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

    window.location.href = mailtoUrl;
    trackShare(outputId, 'email');
}

function copyShareLink(shareToken) {
    const shareUrl = getShareUrl(shareToken);

    navigator.clipboard.writeText(shareUrl).then(() => {
        // Show success feedback
        const btn = document.getElementById(`share-link-btn-${shareToken}`);
        if (btn) {
            const originalHTML = btn.innerHTML;
            btn.innerHTML = '<i class="fas fa-check mr-2"></i>Copied!';
            btn.classList.add('bg-green-50', 'text-green-600');
            btn.classList.remove('bg-purple-50', 'text-purple-600');

            setTimeout(() => {
                btn.innerHTML = originalHTML;
                btn.classList.remove('bg-green-50', 'text-green-600');
                btn.classList.add('bg-purple-50', 'text-purple-600');
            }, 2000);
        }
    }).catch(err => {
        console.error('Failed to copy link:', err);
        alert('Failed to copy link to clipboard');
    });
}

function trackShare(outputId, platform) {
    // Track share event
    fetch(`${window.toolConfig.apiUrl}/api/output-gallery/share/${outputId}`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ platform })
    }).catch(err => console.error('Share tracking error:', err));
}

// Load gallery on page load
document.addEventListener('DOMContentLoaded', function() {
    loadGallery();
});
