/**
 * Deployed App Disable Check
 * Checks if the InstaVibe app is disabled and shows a message instead of the tool
 * Runs on deployed InstaVibe applications to allow disabling without undeploying
 */

(function() {
    // Get app configuration from window object
    const config = window.DEPLOYED_APP_CONFIG || {};
    const appId = config.appId;
    const apiUrl = config.platformUrl || 'https://prompt-machine.com';

    // Only run if we have an app ID
    if (!appId) {
        console.warn('Disable check: No app ID found in DEPLOYED_APP_CONFIG');
        return;
    }

    // Function to show disabled message
    function showDisabledMessage(message) {
        // Hide all main content
        const mainContent = document.querySelector('main, .container, #app, [role="main"]');
        if (mainContent) {
            mainContent.style.display = 'none';
        }

        // Create disabled message container
        const disabledDiv = document.createElement('div');
        disabledDiv.id = 'app-disabled-message';
        disabledDiv.style.cssText = `
            min-height: 60vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 40px 20px;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        `;

        disabledDiv.innerHTML = `
            <div style="
                background: white;
                border-radius: 16px;
                padding: 48px 32px;
                max-width: 600px;
                text-align: center;
                box-shadow: 0 20px 60px rgba(0,0,0,0.3);
            ">
                <div style="
                    width: 80px;
                    height: 80px;
                    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                    border-radius: 50%;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    margin: 0 auto 24px;
                ">
                    <i class="fas fa-pause-circle" style="font-size: 40px; color: white;"></i>
                </div>
                <h1 style="
                    font-size: 28px;
                    font-weight: 700;
                    color: #1a202c;
                    margin-bottom: 16px;
                ">App Temporarily Unavailable</h1>
                <p style="
                    font-size: 16px;
                    color: #4a5568;
                    line-height: 1.6;
                    margin-bottom: 32px;
                ">${escapeHtml(message)}</p>
                <a href="${config.platformUrl || 'https://prompt-machine.com'}"
                   style="
                       display: inline-block;
                       padding: 12px 32px;
                       background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                       color: white;
                       text-decoration: none;
                       border-radius: 8px;
                       font-weight: 600;
                       transition: transform 0.2s, box-shadow 0.2s;
                   "
                   onmouseover="this.style.transform='translateY(-2px)'; this.style.boxShadow='0 8px 20px rgba(102,126,234,0.4)'"
                   onmouseout="this.style.transform='translateY(0)'; this.style.boxShadow='none'">
                    <i class="fas fa-home" style="margin-right: 8px;"></i>Return to Prompt Machine
                </a>
            </div>
        `;

        // Insert after header or at start of body
        const header = document.querySelector('header, #pm-app-header');
        if (header && header.nextSibling) {
            header.parentNode.insertBefore(disabledDiv, header.nextSibling);
        } else {
            document.body.insertBefore(disabledDiv, document.body.firstChild);
        }
    }

    // Helper function for HTML escaping
    function escapeHtml(text) {
        if (!text) return 'This app is currently unavailable. Please check back later.';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    // Check disable status
    async function checkDisableStatus() {
        try {
            const response = await fetch(`${apiUrl}/api/instavibe/projects/${appId}/disable-status`, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json'
                }
            });

            if (response.ok) {
                const data = await response.json();

                if (data.is_disabled) {
                    showDisabledMessage(data.disabled_message);
                }
            } else {
                // If check fails, allow app to load normally
                console.warn('Disable check failed:', response.status);
            }
        } catch (error) {
            // If check fails, allow app to load normally
            console.warn('Disable check error:', error);
        }
    }

    // Run check when DOM is ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', checkDisableStatus);
    } else {
        checkDisableStatus();
    }
})();
