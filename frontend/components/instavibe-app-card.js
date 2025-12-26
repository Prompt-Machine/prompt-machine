/**
 * InstaVibe App Card Widget Component
 * Standardized app card for displaying InstaVibe apps
 * Matches PE2 tool-card.js styling for consistency
 * Usage: Include this script and call renderInstaVibeAppCard(app, currentUser)
 */

function renderInstaVibeAppCard(app, currentUser = null) {
    const isDeployed = app.deployment_status === 'active';
    const deploymentBadge = isDeployed
        ? '<span class="text-green-600 text-xs"><i class="fas fa-check-circle mr-1"></i>Deployed</span>'
        : '<span class="text-gray-400 text-xs"><i class="fas fa-circle mr-1"></i>Not deployed</span>';

    const statusBadge = app.status === 'completed'
        ? '<span class="bg-green-100 text-green-800 px-3 py-1 rounded-full text-xs font-semibold">Completed</span>'
        : app.status === 'generating'
        ? '<span class="bg-blue-100 text-blue-800 px-3 py-1 rounded-full text-xs font-semibold">Generating...</span>'
        : '<span class="bg-gray-100 text-gray-800 px-3 py-1 rounded-full text-xs font-semibold">Draft</span>';

    // Check if app is disabled
    const isDisabled = app.is_disabled || false;
    const disabledBadge = isDisabled
        ? '<span class="bg-red-100 text-red-800 px-2 py-1 rounded text-xs ml-2"><i class="fas fa-ban mr-1"></i>Disabled</span>'
        : '';

    // Check if current user is viewing someone else's app
    const isOwnApp = currentUser && app.user_id === currentUser.userId;
    const showCreatorInfo = currentUser && (currentUser.userRole === 'superadmin' || currentUser.userRole === 'admin');

    // Creator badge for admin/superadmin viewing others' apps
    const creatorBadge = (!isOwnApp && showCreatorInfo && (app.creator_name || app.creator_email))
        ? `<div class="mb-2"><span class="bg-blue-100 text-blue-800 px-2 py-1 rounded text-xs"><i class="fas fa-user mr-1"></i>${escapeHtml(app.creator_name || app.creator_email || 'Unknown User')}</span></div>`
        : '';

    // Border color for visual distinction
    const borderColor = isOwnApp ? 'border-gray-200' : 'border-blue-300';

    // Helper function for HTML escaping
    function escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    // Format date helper
    function formatDate(dateString) {
        if (!dateString) return 'N/A';
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    }

    return `
        <div class="tool-card app-card bg-white rounded-lg shadow-md border-2 ${borderColor} overflow-hidden hover:shadow-xl transition-shadow duration-200">
            <!-- Header -->
            <div class="p-6 border-b border-gray-100">
                ${creatorBadge}
                <div class="flex items-start justify-between mb-3">
                    <div class="flex-1">
                        <h3 class="font-bold text-gray-900 text-lg mb-1">${escapeHtml(app.name || 'Untitled App')}</h3>
                        <p class="text-xs text-gray-500">${deploymentBadge}${disabledBadge}</p>
                    </div>
                    ${statusBadge}
                </div>
                <p class="text-sm text-gray-600 line-clamp-2">${escapeHtml(app.description || 'No description')}</p>
            </div>

            <!-- Info -->
            <div class="p-4 bg-gray-50 border-b border-gray-100">
                <div class="grid grid-cols-2 gap-3 text-xs">
                    <div>
                        <span class="text-gray-500">Views:</span>
                        <span class="font-semibold text-gray-900 ml-1">${app.views_count || 0}</span>
                    </div>
                    <div>
                        <span class="text-gray-500">Interactions:</span>
                        <span class="font-semibold text-gray-900 ml-1">${app.interactions_count || 0}</span>
                    </div>
                    <div>
                        <span class="text-gray-500">Version:</span>
                        <span class="font-semibold text-gray-900 ml-1">${app.version || '1.0'}</span>
                    </div>
                    <div>
                        <span class="text-gray-500">Created:</span>
                        <span class="font-semibold text-gray-900 ml-1">${formatDate(app.created_at)}</span>
                    </div>
                </div>
            </div>

            <!-- Actions -->
            <div class="p-4 space-y-2">
                <div class="grid grid-cols-2 gap-2">
                    ${isDeployed ? `
                        <button data-action="view" data-app-id="${app.id}" data-subdomain="${app.subdomain || ''}"
                                class="px-3 py-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition text-sm font-semibold">
                            <i class="fas fa-external-link-alt mr-1"></i>View Live
                        </button>
                        <button data-action="redeploy" data-app-id="${app.id}" data-subdomain="${app.subdomain || ''}"
                                class="px-3 py-2 bg-orange-50 text-orange-600 rounded-lg hover:bg-orange-100 transition text-sm font-semibold"
                                title="Redeploy to upgrade to latest template">
                            <i class="fas fa-redo mr-1"></i>Redeploy
                        </button>
                    ` : `
                        <button data-action="preview" data-app-id="${app.id}"
                                class="px-3 py-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition text-sm font-semibold">
                            <i class="fas fa-eye mr-1"></i>Preview
                        </button>
                        <button data-action="deploy" data-app-id="${app.id}"
                                class="px-3 py-2 bg-green-50 text-green-600 rounded-lg hover:bg-green-100 transition text-sm font-semibold">
                            <i class="fas fa-rocket mr-1"></i>Deploy
                        </button>
                    `}
                </div>
                <div class="grid grid-cols-2 gap-2">
                    <button data-action="edit" data-app-id="${app.id}"
                            class="px-3 py-2 bg-purple-50 text-purple-600 rounded-lg hover:bg-purple-100 transition text-sm font-semibold">
                        <i class="fas fa-edit mr-1"></i>Edit App
                    </button>
                    <button data-action="toggle-disable" data-app-id="${app.id}" data-disabled="${isDisabled}"
                            class="px-3 py-2 ${isDisabled ? 'bg-green-50 text-green-600 hover:bg-green-100' : 'bg-yellow-50 text-yellow-600 hover:bg-yellow-100'} rounded-lg transition text-sm font-semibold">
                        <i class="fas fa-${isDisabled ? 'check-circle' : 'ban'} mr-1"></i>${isDisabled ? 'Enable' : 'Disable'}
                    </button>
                </div>
                <div class="grid grid-cols-2 gap-2">
                    <button data-action="ai-settings" data-app-id="${app.id}" data-app-name="${escapeHtml(app.name || 'Untitled App')}"
                            class="px-3 py-2 bg-cyan-50 text-cyan-600 rounded-lg hover:bg-cyan-100 transition text-sm font-semibold">
                        <i class="fas fa-cog mr-1"></i>AI Settings
                    </button>
                    <button data-action="analytics" data-app-id="${app.id}"
                            class="px-3 py-2 bg-indigo-50 text-indigo-600 rounded-lg hover:bg-indigo-100 transition text-sm font-semibold">
                        <i class="fas fa-chart-line mr-1"></i>Analytics
                    </button>
                </div>
                <button data-action="regenerate" data-app-id="${app.id}" data-app-name="${escapeHtml(app.name || 'Untitled App')}" data-is-deployed="${isDeployed}"
                        class="w-full px-3 py-2 bg-pink-50 text-pink-600 rounded-lg hover:bg-pink-100 transition text-sm font-semibold"
                        title="Regenerate code with updated AI prompts and templates">
                    <i class="fas fa-sync-alt mr-1"></i>Regenerate Code
                </button>
                <button data-action="advertising" data-app-id="${app.id}" data-app-name="${escapeHtml(app.name || 'Untitled App')}"
                        class="w-full px-3 py-2 bg-teal-50 text-teal-600 rounded-lg hover:bg-teal-100 transition text-sm font-semibold">
                    <i class="fas fa-ad mr-1"></i>Manage Advertising
                </button>
                <button data-action="delete" data-app-id="${app.id}" data-app-name="${escapeHtml(app.name || 'Untitled App')}"
                        class="w-full px-3 py-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition text-sm font-semibold">
                    <i class="fas fa-trash mr-1"></i>Delete
                </button>
            </div>
        </div>
    `;
}

// Export for use in modules if needed
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { renderInstaVibeAppCard };
}
