/**
 * Tool Card Widget Component
 * Standardized tool card for displaying AI tools across all manager pages
 * Usage: Include this script and call renderToolCard(tool, currentUser)
 */

function renderToolCard(tool, currentUser = null) {
    const isPublished = tool.is_published;
    const statusBadge = isPublished
        ? '<span class="bg-green-100 text-green-800 px-3 py-1 rounded-full text-xs font-semibold">Published</span>'
        : '<span class="bg-gray-100 text-gray-800 px-3 py-1 rounded-full text-xs font-semibold">Unpublished</span>';

    const isDeployed = tool.deployment_id && tool.deployment_subdomain;
    const deploymentBadge = isDeployed
        ? '<span class="text-green-600 text-xs"><i class="fas fa-check-circle mr-1"></i>Deployed</span>'
        : '<span class="text-gray-400 text-xs"><i class="fas fa-circle mr-1"></i>Not deployed</span>';

    // Check if current user is viewing someone else's tool
    const isOwnTool = currentUser && tool.user_id === currentUser.userId;
    const showCreatorInfo = currentUser && (currentUser.userRole === 'superadmin' || currentUser.userRole === 'admin');

    // Creator badge for admin/superadmin viewing others' tools
    const creatorBadge = (!isOwnTool && showCreatorInfo && (tool.creator_name || tool.creator_email))
        ? `<div class="mb-2"><span class="bg-blue-100 text-blue-800 px-2 py-1 rounded text-xs"><i class="fas fa-user mr-1"></i>${escapeHtml(tool.creator_name || tool.creator_email || 'Unknown User')}</span></div>`
        : '';

    // Border color for visual distinction
    const borderColor = isOwnTool ? 'border-gray-200' : 'border-blue-300';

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
        <div class="tool-card bg-white rounded-lg shadow-md border-2 ${borderColor} overflow-hidden hover:shadow-xl transition-shadow duration-200">
            <!-- Header -->
            <div class="p-6 border-b border-gray-100">
                ${creatorBadge}
                <div class="flex items-start justify-between mb-3">
                    <div class="flex-1">
                        <h3 class="font-bold text-gray-900 text-lg mb-1">${escapeHtml(tool.name)}</h3>
                        <p class="text-xs text-gray-500">${deploymentBadge}</p>
                    </div>
                    ${statusBadge}
                </div>
                <p class="text-sm text-gray-600 line-clamp-2">${escapeHtml(tool.description || 'No description')}</p>
            </div>

            <!-- Info -->
            <div class="p-4 bg-gray-50 border-b border-gray-100">
                <div class="grid grid-cols-2 gap-3 text-xs">
                    <div>
                        <span class="text-gray-500">Fields:</span>
                        <span class="font-semibold text-gray-900 ml-1">${tool.field_count || 0}</span>
                    </div>
                    <div>
                        <span class="text-gray-500">Usage:</span>
                        <span class="font-semibold text-gray-900 ml-1">${tool.usage_count || 0}</span>
                    </div>
                    <div>
                        <span class="text-gray-500">Category:</span>
                        <span class="font-semibold text-gray-900 ml-1 capitalize">${tool.category || 'N/A'}</span>
                    </div>
                    <div>
                        <span class="text-gray-500">Created:</span>
                        <span class="font-semibold text-gray-900 ml-1">${formatDate(tool.created_at)}</span>
                    </div>
                </div>
            </div>

            <!-- Actions -->
            <div class="p-4 space-y-2">
                <div class="grid grid-cols-2 gap-2">
                    <button data-action="view" data-tool-id="${tool.id}" data-deployed="${isDeployed}" data-subdomain="${tool.deployment_subdomain || ''}"
                            class="px-3 py-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition text-sm font-semibold">
                        <i class="fas fa-eye mr-1"></i>${isDeployed ? 'View Live' : 'Preview'}
                    </button>
                    <button data-action="edit" data-tool-id="${tool.id}"
                            class="px-3 py-2 bg-purple-50 text-purple-600 rounded-lg hover:bg-purple-100 transition text-sm font-semibold">
                        <i class="fas fa-magic mr-1"></i>Edit with AI
                    </button>
                </div>
                <div class="grid grid-cols-2 gap-2">
                    <button data-action="toggle" data-tool-id="${tool.id}" data-published="${isPublished}"
                            class="px-3 py-2 ${isPublished ? 'bg-yellow-50 text-yellow-600 hover:bg-yellow-100' : 'bg-green-50 text-green-600 hover:bg-green-100'} rounded-lg transition text-sm font-semibold">
                        <i class="fas fa-${isPublished ? 'ban' : 'check-circle'} mr-1"></i>${isPublished ? 'Disable' : 'Enable'}
                    </button>
                    <button data-action="deploy" data-tool-id="${tool.id}" data-deployed="${isDeployed}" data-subdomain="${tool.deployment_subdomain || ''}"
                            class="px-3 py-2 ${isDeployed ? 'bg-orange-50 text-orange-600 hover:bg-orange-100' : 'bg-green-50 text-green-600 hover:bg-green-100'} rounded-lg transition text-sm font-semibold">
                        <i class="fas fa-rocket mr-1"></i>${isDeployed ? 'Redeploy' : 'Deploy'}
                    </button>
                </div>
                <div class="grid grid-cols-2 gap-2">
                    <button data-action="optimize" data-tool-id="${tool.id}"
                            class="px-3 py-2 bg-indigo-50 text-indigo-600 rounded-lg hover:bg-indigo-100 transition text-sm font-semibold">
                        <i class="fas fa-tachometer-alt mr-1"></i>Optimize AI
                    </button>
                    <button data-action="ai-settings" data-tool-id="${tool.id}" data-tool-name="${escapeHtml(tool.name)}"
                            class="px-3 py-2 bg-cyan-50 text-cyan-600 rounded-lg hover:bg-cyan-100 transition text-sm font-semibold">
                        <i class="fas fa-cog mr-1"></i>AI Settings
                    </button>
                </div>
                <button data-action="advertising" data-tool-id="${tool.id}" data-tool-name="${escapeHtml(tool.name)}"
                        class="w-full px-3 py-2 bg-teal-50 text-teal-600 rounded-lg hover:bg-teal-100 transition text-sm font-semibold">
                    <i class="fas fa-ad mr-1"></i>Manage Advertising
                </button>
                <button data-action="delete" data-tool-id="${tool.id}" data-tool-name="${escapeHtml(tool.name)}"
                        class="w-full px-3 py-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 transition text-sm font-semibold">
                    <i class="fas fa-trash mr-1"></i>Delete
                </button>
            </div>
        </div>
    `;
}

// Export for use in modules if needed
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { renderToolCard };
}
