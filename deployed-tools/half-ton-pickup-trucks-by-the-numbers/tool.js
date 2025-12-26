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
