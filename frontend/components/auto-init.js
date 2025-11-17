/**
 * Auto-initialization script for Prompt Machine
 * Automatically loads header and breadcrumbs on every page
 *
 * Usage:
 * 1. Add this script to your page: <script src="/components/auto-init.js"></script>
 * 2. Add data attribute to body: <body data-page-type="user-dashboard">
 * 3. Add container divs with IDs: headerContainer and breadcrumbContainer
 *
 * That's it! Header and breadcrumbs will load automatically.
 */

(function() {
    'use strict';

    // Get user data from JWT token
    function getUserDataFromToken() {
        const token = localStorage.getItem('token');
        if (!token) return null;

        try {
            const payload = JSON.parse(atob(token.split('.')[1]));

            // Check token expiration
            if (payload.exp && payload.exp * 1000 < Date.now()) {
                localStorage.removeItem('token');
                return null;
            }

            return {
                userName: payload.name || 'User',
                userEmail: payload.email || '',
                userRole: payload.role || 'user',
                firstName: payload.first_name || payload.name?.split(' ')[0] || 'User'
            };
        } catch (error) {
            console.error('Error decoding token:', error);
            return null;
        }
    }

    // Check if authentication is required for this page
    function isAuthRequired() {
        const body = document.body;
        return body.getAttribute('data-auth-required') !== 'false';
    }

    // Get page type from body data attribute
    function getPageType() {
        const body = document.body;
        return body.getAttribute('data-page-type') || '';
    }

    // Initialize header and breadcrumbs
    async function autoInitialize() {
        // Check authentication
        if (isAuthRequired()) {
            const userData = getUserDataFromToken();

            if (!userData) {
                // Redirect to login if auth required but no valid token
                window.location.href = '/login.html';
                return;
            }

            // Load header
            const headerContainer = document.getElementById('headerContainer');
            if (headerContainer && typeof createHeader === 'function') {
                try {
                    const headerHTML = await createHeader(
                        userData.userName,
                        userData.userEmail,
                        userData.userRole
                    );
                    headerContainer.innerHTML = headerHTML;

                    // Initialize header interactions
                    if (typeof initHeader === 'function') {
                        initHeader();
                    }
                } catch (error) {
                    console.error('Error loading header:', error);
                }
            }

            // Load breadcrumbs
            const breadcrumbContainer = document.getElementById('breadcrumbContainer');
            const pageType = getPageType();

            if (breadcrumbContainer && pageType && typeof createBreadcrumb === 'function') {
                try {
                    const breadcrumbHTML = createBreadcrumb(pageType, userData.userRole);
                    breadcrumbContainer.innerHTML = breadcrumbHTML;
                } catch (error) {
                    console.error('Error loading breadcrumbs:', error);
                }
            }

            // Store user data globally for other scripts to use
            window.promptMachine = window.promptMachine || {};
            window.promptMachine.userData = userData;

            // Dispatch custom event to notify page that init is complete
            document.dispatchEvent(new CustomEvent('promptMachineInitialized', {
                detail: { userData }
            }));
        }
    }

    // Wait for DOM and dependencies to load
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', autoInitialize);
    } else {
        autoInitialize();
    }
})();
