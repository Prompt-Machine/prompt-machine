// PE2 Tool JavaScript
// Handles form submission and AI interaction

let currentResult = null;
let currentInputs = null;
let currentStats = null;
let currentGeneratedImage = null;
let currentStep = 1;
const totalSteps = 1;
let isAuthenticated = false;

document.addEventListener('DOMContentLoaded', function() {
    const form = document.getElementById('pe2Form');
    const submitBtn = document.getElementById('submitBtn');
    const loading = document.getElementById('loading');
    const resultContainer = document.getElementById('resultContainer');
    const result = document.getElementById('result');
    const errorContainer = document.getElementById('errorContainer');
    const errorMessage = document.getElementById('errorMessage');

    // Check authentication status
    checkAuthentication();

    // Multi-step navigation
    if (window.pe2Config.isMultiStep) {
        const prevBtn = document.getElementById('prevBtn');
        const nextBtn = document.getElementById('nextBtn');

        prevBtn?.addEventListener('click', () => navigateStep(-1));
        nextBtn?.addEventListener('click', () => navigateStep(1));
    }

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
            // Send to PE2 runtime API
            const response = await fetch(`${window.pe2Config.apiUrl}/api/pe2-runtime/execute`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    tool_id: window.pe2Config.id,
                    inputs: inputs,
                    subdomain: window.pe2Config.subdomain
                })
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.message || 'Failed to generate result');
            }

            const data = await response.json();

            if (!data.success) {
                throw new Error(data.message || 'Generation failed');
            }

            // Store result and metadata for export/save
            currentResult = data.result;
            currentInputs = inputs;
            currentStats = {
                execution_time_ms: data.execution_time_ms,
                tokens_used: data.tokens_used,
                cost_incurred: data.cost_incurred
            };

            // Display result
            result.innerHTML = formatResult(data.result);
            resultContainer.classList.remove('hidden');

            // Show auth notice if user is not logged in
            if (!isAuthenticated) {
                document.getElementById('authNotice')?.classList.remove('hidden');
            }

            // Track event
            trackEvent('pe2_tool_execution', 'success');

        } catch (error) {
            console.error('Error:', error);
            errorMessage.textContent = error.message || 'An error occurred. Please try again.';
            errorContainer.classList.remove('hidden');

            // Track error
            trackEvent('pe2_tool_execution', 'error');

        } finally {
            // Hide loading
            loading.classList.add('hidden');
            submitBtn.disabled = false;
            submitBtn.innerHTML = '<i class="fas fa-magic mr-2"></i>Generate Result';
        }
    });

    // Load gallery if enabled
    if (window.pe2Config.enableGallery) {
        loadGallery();
    }
});

function navigateStep(direction) {
    const steps = document.querySelectorAll('.step-content');
    const indicators = document.querySelectorAll('.step-indicator');
    const prevBtn = document.getElementById('prevBtn');
    const nextBtn = document.getElementById('nextBtn');
    const submitBtn = document.getElementById('submitBtn');
    const stepTitle = document.getElementById('step-title');

    // Hide current step
    steps[currentStep - 1].classList.add('hidden');
    indicators[currentStep - 1].classList.remove('active');

    // Update step number
    currentStep += direction;

    // Show new step
    steps[currentStep - 1].classList.remove('hidden');
    indicators[currentStep - 1].classList.add('active');

    // Update step title
    const stepLabel = steps[currentStep - 1].querySelector('[data-step-label]')?.dataset.stepLabel || `Step ${currentStep}`;
    stepTitle.textContent = stepLabel;

    // Update buttons
    prevBtn.classList.toggle('hidden', currentStep === 1);
    nextBtn.classList.toggle('hidden', currentStep === totalSteps);
    submitBtn.classList.toggle('hidden', currentStep !== totalSteps);
}

function updateSliderValue(fieldName) {
    const slider = document.getElementById(fieldName);
    const display = document.getElementById(fieldName + '-value');
    if (display) {
        display.textContent = slider.value;
    }
}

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
        // For PE2, we'll use the gallery save endpoint
        const response = await fetch(`${window.pe2Config.apiUrl}/api/output-gallery/save`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                tool_id: window.pe2Config.slug, // Use slug for gallery
                tool_slug: window.pe2Config.slug,
                output: currentResult,
                source: 'pe2'
            })
        });

        if (!response.ok) {
            throw new Error('Failed to save output');
        }

        const data = await response.json();

        if (data.success && data.output) {
            showSharePopup(data.output);
        }

    } catch (error) {
        console.error('Error sharing result:', error);
        alert('Failed to prepare sharing. Please try again.');
    } finally {
        btn.disabled = false;
        btn.innerHTML = originalHTML;
    }
}

// ========================================
// Export and File Management Functions
// ========================================

async function checkAuthentication() {
    try {
        const response = await fetch(`${window.pe2Config.apiUrl}/api/auth/check`, {
            credentials: 'include'
        });
        const data = await response.json();
        isAuthenticated = data.authenticated || false;

        // Show/hide save buttons based on auth status
        if (isAuthenticated) {
            document.getElementById('savePdfBtn')?.classList.remove('hidden');
            document.getElementById('saveImageBtn')?.classList.remove('hidden');
            document.getElementById('authNotice')?.classList.add('hidden');
        }
    } catch (error) {
        console.error('Auth check error:', error);
        isAuthenticated = false;
    }
}

async function exportToPDF() {
    if (!currentResult) {
        alert('No result to export');
        return;
    }

    try {
        const btn = event.target;
        const originalHTML = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Generating PDF...';

        const response = await fetch(`${window.pe2Config.apiUrl}/api/pe2-runtime/generate-pdf`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            credentials: 'include',
            body: JSON.stringify({
                project_id: window.pe2Config.id,
                project_name: window.pe2Config.name,
                inputs: currentInputs || {},
                output: currentResult,
                stats: currentStats || {},
                generated_image_path: currentGeneratedImage,
                save_to_files: false
            })
        });

        if (!response.ok) {
            throw new Error('Failed to generate PDF');
        }

        const data = await response.json();

        // Download the PDF
        const downloadUrl = `${window.pe2Config.apiUrl}${data.pdf.downloadUrl}`;
        const a = document.createElement('a');
        a.href = downloadUrl;
        a.download = data.pdf.filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);

        // Show success message
        showNotification('PDF downloaded successfully!', 'success');

        btn.disabled = false;
        btn.innerHTML = originalHTML;

    } catch (error) {
        console.error('PDF export error:', error);
        showNotification('Failed to export PDF. Please try again.', 'error');
        event.target.disabled = false;
        event.target.innerHTML = '<i class="fas fa-file-pdf mr-2"></i>Download PDF';
    }
}

async function savePDFToFiles() {
    if (!currentResult) {
        alert('No result to save');
        return;
    }

    if (!isAuthenticated) {
        if (confirm('You must be logged in to save files. Would you like to log in now?')) {
            window.location.href = `${window.pe2Config.apiUrl.replace('/api', '')}/login?redirect=${window.location.href}`;
        }
        return;
    }

    try {
        const btn = event.target;
        const originalHTML = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Saving...';

        const response = await fetch(`${window.pe2Config.apiUrl}/api/pe2-runtime/generate-pdf`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            credentials: 'include',
            body: JSON.stringify({
                project_id: window.pe2Config.id,
                project_name: window.pe2Config.name,
                inputs: currentInputs || {},
                output: currentResult,
                stats: currentStats || {},
                generated_image_path: currentGeneratedImage,
                save_to_files: true
            })
        });

        if (!response.ok) {
            throw new Error('Failed to save PDF');
        }

        const data = await response.json();

        if (data.pdf.savedToFiles) {
            showNotification('PDF saved to your files successfully!', 'success');
        } else {
            throw new Error('PDF was not saved');
        }

        btn.disabled = false;
        btn.innerHTML = originalHTML;

    } catch (error) {
        console.error('PDF save error:', error);
        showNotification('Failed to save PDF. Please try again.', 'error');
        event.target.disabled = false;
        event.target.innerHTML = '<i class="fas fa-save mr-2"></i>Save PDF to Files';
    }
}

async function generateImage() {
    if (!currentResult) {
        alert('Generate a result first before creating an image');
        return;
    }

    if (!isAuthenticated) {
        if (confirm('You must be logged in to generate images. Would you like to log in now?')) {
            window.location.href = `${window.pe2Config.apiUrl.replace('/api', '')}/login?redirect=${window.location.href}`;
        }
        return;
    }

    try {
        const btn = document.getElementById('generateImageBtn');
        const originalHTML = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Generating Image...';

        const response = await fetch(`${window.pe2Config.apiUrl}/api/pe2-runtime/generate-image`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            credentials: 'include',
            body: JSON.stringify({
                project_id: window.pe2Config.id,
                project_name: window.pe2Config.name,
                tool_output: currentResult,
                inputs: currentInputs || {},
                save_to_files: false
            })
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.message || 'Failed to generate image');
        }

        const data = await response.json();

        // Store image path for PDF export
        currentGeneratedImage = data.image.filename;

        // Display image
        const imageUrl = `${window.pe2Config.apiUrl}${data.image.imageUrl}`;
        document.getElementById('generatedImage').src = imageUrl;
        document.getElementById('generatedImageContainer').classList.remove('hidden');

        showNotification('Image generated successfully!', 'success');

        btn.disabled = false;
        btn.innerHTML = originalHTML;

    } catch (error) {
        console.error('Image generation error:', error);
        showNotification(error.message || 'Failed to generate image. Please try again.', 'error');
        const btn = document.getElementById('generateImageBtn');
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-magic mr-2"></i>Generate Image';
        }
    }
}

async function downloadImage() {
    const img = document.getElementById('generatedImage');
    if (!img.src) {
        alert('No image to download');
        return;
    }

    const a = document.createElement('a');
    a.href = img.src;
    a.download = `${window.pe2Config.slug}-image-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    showNotification('Image downloaded!', 'success');
}

async function saveImageToFiles() {
    if (!currentGeneratedImage) {
        alert('No image to save');
        return;
    }

    if (!isAuthenticated) {
        if (confirm('You must be logged in to save files. Would you like to log in now?')) {
            window.location.href = `${window.pe2Config.apiUrl.replace('/api', '')}/login?redirect=${window.location.href}`;
        }
        return;
    }

    try {
        const btn = document.getElementById('saveImageBtn');
        const originalHTML = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Saving...';

        // Re-generate with save_to_files = true
        const response = await fetch(`${window.pe2Config.apiUrl}/api/pe2-runtime/generate-image`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            credentials: 'include',
            body: JSON.stringify({
                project_id: window.pe2Config.id,
                project_name: window.pe2Config.name,
                tool_output: currentResult,
                inputs: currentInputs || {},
                save_to_files: true
            })
        });

        if (!response.ok) {
            throw new Error('Failed to save image');
        }

        const data = await response.json();

        if (data.image.savedToFiles) {
            showNotification('Image saved to your files successfully!', 'success');
        } else {
            throw new Error('Image was not saved');
        }

        btn.disabled = false;
        btn.innerHTML = originalHTML;

    } catch (error) {
        console.error('Image save error:', error);
        showNotification('Failed to save image. Please try again.', 'error');
        const btn = document.getElementById('saveImageBtn');
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-save mr-2"></i>Save to My Files';
        }
    }
}

function showNotification(message, type = 'info') {
    const colors = {
        success: 'bg-green-500',
        error: 'bg-red-500',
        info: 'bg-blue-500'
    };

    const notification = document.createElement('div');
    notification.className = `fixed top-4 right-4 ${colors[type]} text-white px-6 py-3 rounded-lg shadow-lg z-50 transform transition-all duration-300`;
    notification.innerHTML = `
        <div class="flex items-center">
            <i class="fas fa-${type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : 'info-circle'} mr-2"></i>
            <span>${message}</span>
        </div>
    `;

    document.body.appendChild(notification);

    setTimeout(() => {
        notification.style.opacity = '0';
        setTimeout(() => {
            document.body.removeChild(notification);
        }, 300);
    }, 3000);
}

function showSharePopup(output) {
    // Implementation for share popup
    const shareUrl = `https://app.prompt-machine.com/o/${output.share_token}`;

    // Simple implementation - you can enhance this with a modal
    if (navigator.share) {
        navigator.share({
            title: window.pe2Config.name,
            text: 'Check out this AI-generated content!',
            url: shareUrl
        });
    } else {
        // Copy to clipboard
        navigator.clipboard.writeText(shareUrl).then(() => {
            alert('Share link copied to clipboard!');
        });
    }
}

function resetForm() {
    document.getElementById('pe2Form').reset();
    document.getElementById('resultContainer').classList.add('hidden');
    document.getElementById('errorContainer').classList.add('hidden');

    // Reset to first step if multi-step
    if (window.pe2Config.isMultiStep && currentStep !== 1) {
        navigateStep(1 - currentStep);
    }

    window.scrollTo(0, 0);
}

function trackEvent(action, status) {
    // Send analytics event
    fetch(`${window.pe2Config.apiUrl}/api/analytics/track`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            tool_id: window.pe2Config.id,
            tool_type: 'pe2',
            subdomain: window.pe2Config.subdomain,
            event_type: action,
            event_category: 'pe2_tool',
            event_action: status,
            metadata: {
                timestamp: new Date().toISOString()
            }
        })
    }).catch(err => console.error('Analytics error:', err));
}

async function loadGallery() {
    // Implementation for loading gallery items
    try {
        const response = await fetch(`${window.pe2Config.apiUrl}/api/output-gallery/tool/${window.pe2Config.slug}?limit=6`);

        if (response.ok) {
            const data = await response.json();
            displayGalleryItems(data.outputs || []);
        }
    } catch (error) {
        console.error('Gallery load error:', error);
    }
}

function displayGalleryItems(outputs) {
    const grid = document.getElementById('galleryGrid');
    const empty = document.getElementById('galleryEmpty');
    const loading = document.getElementById('galleryLoading');

    loading?.classList.add('hidden');

    if (outputs.length === 0) {
        empty?.classList.remove('hidden');
        return;
    }

    grid.innerHTML = outputs.map(output => `
        <div class="bg-gray-50 border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow cursor-pointer">
            <p class="text-gray-800 text-sm leading-relaxed line-clamp-3">${escapeHtml(output.output)}</p>
            <div class="flex items-center justify-between text-xs text-gray-500 mt-3 pt-3 border-t">
                <span><i class="fas fa-clock"></i> ${formatDate(output.created_at)}</span>
                <span><i class="fas fa-eye"></i> ${output.view_count || 0}</span>
            </div>
        </div>
    `).join('');
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function formatDate(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);

    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffMins < 1440) return `${Math.floor(diffMins / 60)}h ago`;
    return date.toLocaleDateString();
}