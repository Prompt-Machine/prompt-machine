/**
 * Permission UI Helpers
 * Dynamically show/hide and enable/disable UI elements based on permissions
 */

/**
 * Apply permission-based UI visibility
 * Elements with data-requires-permission will be shown/hidden based on permission
 */
function applyPermissionUI() {
    if (!window.permissionContext || !window.permissionContext.isLoaded()) {
        console.warn('Permission context not loaded, skipping UI application');
        return;
    }

    // Handle elements that should be hidden without permission
    document.querySelectorAll('[data-requires-permission]').forEach(element => {
        const required = element.dataset.requiresPermission;
        const hasPermission = window.permissionContext.has(required);

        if (hasPermission) {
            element.style.display = '';
            element.classList.remove('permission-locked');
            element.removeAttribute('data-permission-locked');
        } else {
            element.style.display = 'none';
            element.classList.add('permission-locked');
            element.setAttribute('data-permission-locked', 'true');
        }
    });

    // Handle elements that show upgrade prompt instead of hiding
    document.querySelectorAll('[data-requires-permission-show-upgrade]').forEach(element => {
        const required = element.dataset.requiresPermissionShowUpgrade;
        const hasPermission = window.permissionContext.has(required);

        // Clear existing upgrade prompts
        const existingPrompt = element.querySelector('.permission-upgrade-prompt');
        if (existingPrompt) {
            existingPrompt.remove();
        }

        if (!hasPermission) {
            // Add upgrade prompt
            const upgradePrompt = document.createElement('div');
            upgradePrompt.className = 'permission-upgrade-prompt';
            upgradePrompt.style.cssText = 'margin-top: 0.5rem; padding: 0.5rem; background-color: #FEF3C7; border-radius: 0.375rem; border: 1px solid #FCD34D;';
            upgradePrompt.innerHTML = `
                <div class="flex items-center justify-between">
                    <span class="text-sm text-gray-700">
                        🔒 <strong>Upgrade to unlock this feature</strong>
                    </span>
                    <a href="/pricing" class="text-blue-600 hover:text-blue-800 text-sm font-medium ml-2">
                        View Plans →
                    </a>
                </div>
            `;
            element.appendChild(upgradePrompt);

            // Make element appear locked
            element.style.opacity = '0.6';
            element.style.pointerEvents = 'none';
            element.classList.add('permission-locked');
        } else {
            // Remove locked state
            element.style.opacity = '';
            element.style.pointerEvents = '';
            element.classList.remove('permission-locked');
        }
    });

    console.log('Permission UI applied');
}

/**
 * Filter select options based on permissions
 * Options with data-requires-permission will be disabled if permission not granted
 */
function filterPermissionOptions() {
    if (!window.permissionContext || !window.permissionContext.isLoaded()) {
        return;
    }

    document.querySelectorAll('select').forEach(select => {
        Array.from(select.options).forEach(option => {
            if (option.dataset.requiresPermission) {
                const hasPermission = window.permissionContext.has(option.dataset.requiresPermission);

                if (!hasPermission) {
                    option.disabled = true;

                    // Add lock icon if not already present
                    if (!option.text.includes('🔒')) {
                        option.text = option.text + ' 🔒 (Upgrade required)';
                    }

                    // If this option is currently selected, change to a default option
                    if (option.selected && select.options[0]) {
                        select.value = select.options[0].value;
                    }
                } else {
                    option.disabled = false;
                    // Remove lock icon if present
                    option.text = option.text.replace(' 🔒 (Upgrade required)', '').replace(' 🔒', '');
                }
            }
        });
    });

    console.log('Permission options filtered');
}

/**
 * Apply permission-based button states
 * Buttons with data-requires-permission will be disabled if permission not granted
 */
function applyPermissionButtons() {
    if (!window.permissionContext || !window.permissionContext.isLoaded()) {
        return;
    }

    document.querySelectorAll('button[data-requires-permission], input[type="submit"][data-requires-permission]').forEach(button => {
        const required = button.dataset.requiresPermission;
        const hasPermission = window.permissionContext.has(required);

        if (!hasPermission) {
            button.disabled = true;
            button.title = 'Upgrade required to use this feature';

            // Add visual indication
            if (!button.querySelector('.permission-lock-icon')) {
                const lockIcon = document.createElement('span');
                lockIcon.className = 'permission-lock-icon';
                lockIcon.textContent = ' 🔒';
                button.appendChild(lockIcon);
            }
        } else {
            button.disabled = false;
            button.title = '';

            // Remove lock icon
            const lockIcon = button.querySelector('.permission-lock-icon');
            if (lockIcon) {
                lockIcon.remove();
            }
        }
    });

    console.log('Permission buttons applied');
}

/**
 * Show tier badge
 * Display user's current tier in a badge element
 */
function showTierBadge(targetElement) {
    if (!window.permissionContext || !window.permissionContext.isLoaded()) {
        return;
    }

    const tier = window.permissionContext.getTier();
    if (!tier || !targetElement) {
        return;
    }

    const tierColors = {
        free: 'bg-gray-100 text-gray-800 border-gray-300',
        pro: 'bg-blue-100 text-blue-800 border-blue-300',
        enterprise: 'bg-purple-100 text-purple-800 border-purple-300',
        admin: 'bg-red-100 text-red-800 border-red-300'
    };

    const colorClass = tierColors[tier.name] || 'bg-gray-100 text-gray-800 border-gray-300';

    targetElement.innerHTML = `
        <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${colorClass}">
            ${tier.display_name}
        </span>
    `;
}

// Flag to prevent re-entrant calls during DOM mutations
let isApplyingPermissionUI = false;

/**
 * Apply all permission-based UI changes
 */
function applyAllPermissionUI() {
    // Prevent re-entrant calls (avoid infinite loop with MutationObserver)
    if (isApplyingPermissionUI) {
        return;
    }

    isApplyingPermissionUI = true;
    try {
        applyPermissionUI();
        filterPermissionOptions();
        applyPermissionButtons();
    } finally {
        isApplyingPermissionUI = false;
    }
}

/**
 * Initialize permission UI system
 */
async function initPermissionUI() {
    // Wait for permissions to load
    if (!window.permissionContext.isLoaded()) {
        await window.permissionContext.load();
    }

    // Apply all UI changes
    if (window.permissionContext.isLoaded()) {
        applyAllPermissionUI();
    }
}

// Auto-apply on permissions loaded
window.addEventListener('permissionsLoaded', () => {
    applyAllPermissionUI();
});

// Re-apply on DOM changes (for dynamically added content)
if (typeof MutationObserver !== 'undefined') {
    const observer = new MutationObserver((mutations) => {
        // Debounce to avoid too many calls
        clearTimeout(window.permissionUIDebounce);
        window.permissionUIDebounce = setTimeout(() => {
            if (window.permissionContext && window.permissionContext.isLoaded()) {
                applyAllPermissionUI();
            }
        }, 100);
    });

    // Start observing after DOM is ready
    document.addEventListener('DOMContentLoaded', () => {
        observer.observe(document.body, {
            childList: true,
            subtree: true
        });
    });
}

// Export functions for manual use
window.permissionUI = {
    apply: applyPermissionUI,
    filterOptions: filterPermissionOptions,
    applyButtons: applyPermissionButtons,
    showTierBadge: showTierBadge,
    applyAll: applyAllPermissionUI,
    init: initPermissionUI
};
