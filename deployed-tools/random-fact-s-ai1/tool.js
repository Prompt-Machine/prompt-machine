// Tool JavaScript
// Handles form submission and AI interaction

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

function copyResult() {
    const resultText = document.getElementById('result').innerText;
    navigator.clipboard.writeText(resultText).then(() => {
        // Show confirmation
        const btn = event.target;
        const originalText = btn.textContent;
        btn.textContent = 'Copied!';
        btn.classList.add('bg-green-600');
        
        setTimeout(() => {
            btn.textContent = originalText;
            btn.classList.remove('bg-green-600');
        }, 2000);
    });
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