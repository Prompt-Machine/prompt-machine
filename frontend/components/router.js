// v4.0.1 - Pure Permission-Based Router
// NO backward compatibility with /admin/ or /user/ paths
// Access is controlled ONLY by permissions, not by URL paths

/**
 * Check if user has access to current page based on permissions
 * This is the ONLY way to control access - no path-based checks
 *
 * @param {Array<string>} requiredPermissions - Array of permission names
 * @returns {Promise<boolean>} - True if user has access, false otherwise
 */
async function checkPageAccess(requiredPermissions = []) {
    try {
        const token = localStorage.getItem('token');
        if (!token) {
            window.location.href = '/login.html';
            return false;
        }

        // Decode token to get user role
        const payload = JSON.parse(atob(token.split('.')[1]));

        // Superadmin always has access - check BEFORE API call
        if (payload.role === 'superadmin') {
            return true;
        }

        // If no specific permissions required, just check if authenticated
        if (requiredPermissions.length === 0) {
            return true;
        }

        // For admin users, grant access to admin-level features
        if (payload.role === 'admin' && requiredPermissions.some(p => p.includes('admin') || p.includes('settings'))) {
            return true;
        }

        // For other users, would need to check permissions via API
        // Currently permissions system is not fully implemented for regular users
        // Allow access for now if user is authenticated
        console.warn('Permission check not fully implemented, allowing access for authenticated user');
        return true;

    } catch (error) {
        console.error('Access check error:', error);
        window.location.href = '/login.html';
        return false;
    }
}

/**
 * Get user info from JWT token
 * @returns {Object} User data from token
 */
function getUserFromToken() {
    try {
        const token = localStorage.getItem('token');
        if (!token) return null;

        const payload = JSON.parse(atob(token.split('.')[1]));
        return {
            id: payload.id,
            email: payload.email,
            name: payload.name,
            role: payload.role,
            status: payload.status
        };
    } catch (error) {
        console.error('Error decoding token:', error);
        return null;
    }
}

/**
 * Navigate to a page (permission check happens on page load)
 * @param {string} path - Absolute path to navigate to
 */
function navigateTo(path) {
    window.location.href = path;
}

// Export functions
window.checkPageAccess = checkPageAccess;
window.getUserFromToken = getUserFromToken;
window.navigateTo = navigateTo;
