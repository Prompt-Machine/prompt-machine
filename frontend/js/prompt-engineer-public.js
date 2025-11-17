// Prompt Engineer Public Page JavaScript
// Handles tool loading, gallery preview, authentication, and interactivity

// State
const state = {
    tools: [],
    galleryOutputs: [],
    currentCategory: 'all',
    searchTerm: '',
    authMode: null // 'login' or 'register'
};

// Initialize page
document.addEventListener('DOMContentLoaded', () => {
    loadPublicTools();
    loadGalleryPreview();
    setupMobileMenu();
    setupSearch();
    setupScrollAnimations();
    setupSmoothScroll();
    setupNewsletterForm();
});

// Load public tools
async function loadPublicTools() {
    try {
        const response = await fetch(`${getApiUrl('/tools/public')}`, {
            credentials: 'include'
        });

        if (!response.ok) {
            throw new Error('Failed to load tools');
        }

        const data = await response.json();
        state.tools = data.projects || [];

        renderTools();
        updateToolCount();

    } catch (error) {
        console.error('Error loading tools:', error);
        document.getElementById('toolsGrid').innerHTML = `
            <div class="col-span-full text-center py-12">
                <i class="fas fa-exclamation-triangle text-4xl text-red-500 mb-4"></i>
                <p class="text-gray-600">Failed to load tools. Please try again later.</p>
            </div>
        `;
    }
}

// Load gallery preview
async function loadGalleryPreview() {
    const preview = document.getElementById('galleryPreview');

    try {
        const response = await fetch(`${getApiUrl('/output-gallery/feed?limit=8')}`, {
            credentials: 'include'
        });

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: Failed to load gallery`);
        }

        const data = await response.json();
        state.galleryOutputs = data.outputs || [];

        renderGalleryPreview();

    } catch (error) {
        console.error('Error loading gallery:', error);
        preview.innerHTML = `
            <div class="col-span-full text-center py-12">
                <i class="fas fa-exclamation-triangle text-4xl text-yellow-500 mb-4"></i>
                <p class="text-gray-600 mb-4">Unable to load gallery preview</p>
                <button onclick="loadGalleryPreview()" class="px-6 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition">
                    <i class="fas fa-redo mr-2"></i>Try Again
                </button>
            </div>
        `;
    }
}

// Render tools
function renderTools() {
    const grid = document.getElementById('toolsGrid');

    if (state.tools.length === 0) {
        grid.innerHTML = `
            <div class="col-span-full text-center py-12">
                <i class="fas fa-tools text-6xl text-gray-300 mb-4"></i>
                <p class="text-gray-600 text-lg">No tools available yet. Check back soon!</p>
            </div>
        `;
        return;
    }

    // Filter tools by category
    let filtered = state.tools;
    if (state.currentCategory !== 'all') {
        filtered = state.tools.filter(tool => {
            if (state.currentCategory === 'free') {
                return !tool.is_premium;
            }
            return tool.category === state.currentCategory;
        });
    }

    // Filter by search term
    if (state.searchTerm) {
        const searchLower = state.searchTerm.toLowerCase();
        filtered = filtered.filter(tool => {
            const name = (tool.name || '').toLowerCase();
            const description = (tool.description || '').toLowerCase();
            const publicDesc = (tool.metadata?.publicDescription || '').toLowerCase();
            return name.includes(searchLower) || description.includes(searchLower) || publicDesc.includes(searchLower);
        });
    }

    // Take first 6 tools for homepage
    const toolsToShow = filtered.slice(0, 6);

    // Better empty state for filters
    if (toolsToShow.length === 0) {
        const categoryNames = {
            'all': 'in any category',
            'free': 'free tools',
            'content': 'content creation tools',
            'productivity': 'productivity tools',
            'fun': 'fun & creative tools'
        };
        const categoryName = categoryNames[state.currentCategory] || 'this category';

        grid.innerHTML = `
            <div class="col-span-full text-center py-16">
                <div class="max-w-md mx-auto">
                    <i class="fas fa-search text-6xl text-gray-300 mb-6"></i>
                    <h3 class="text-2xl font-bold text-gray-900 mb-3">No Tools Found</h3>
                    <p class="text-gray-600 mb-6">
                        We couldn't find any ${categoryName}. Try browsing all tools or check back later!
                    </p>
                    <button onclick="setCategory('all')" class="px-6 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition font-semibold">
                        <i class="fas fa-th mr-2"></i>View All Tools
                    </button>
                </div>
            </div>
        `;
        return;
    }

    grid.innerHTML = toolsToShow.map(tool => {
        const publicDesc = tool.metadata?.publicDescription || tool.description;
        const isPremium = tool.metadata?.isPremium || false;

        // Check if tool has active deployment
        const hasDeployment = tool.deployments && Array.isArray(tool.deployments) && tool.deployments.length > 0;
        const toolUrl = hasDeployment
            ? `https://${tool.deployments[0].subdomain}.tool.prompt-machine.com`
            : null;

        // Category badge colors
        const categoryColors = {
            'content': 'bg-blue-100 text-blue-800',
            'productivity': 'bg-green-100 text-green-800',
            'fun': 'bg-pink-100 text-pink-800',
            'business': 'bg-orange-100 text-orange-800',
            'education': 'bg-purple-100 text-purple-800',
            'default': 'bg-gray-100 text-gray-800'
        };
        const categoryColor = categoryColors[tool.category] || categoryColors.default;

        return `
            <div class="tool-card bg-white rounded-xl shadow-md overflow-hidden">
                <div class="p-6">
                    <!-- Tool Header -->
                    <div class="flex items-start justify-between mb-4">
                        <div class="w-12 h-12 bg-gradient-to-br from-purple-600 to-indigo-600 rounded-lg flex items-center justify-center">
                            <i class="${tool.icon_url || 'fas fa-magic'} text-white text-xl"></i>
                        </div>
                        ${isPremium ? `
                            <span class="px-3 py-1 bg-yellow-100 text-yellow-800 text-xs font-semibold rounded-full">
                                <i class="fas fa-crown mr-1"></i>Pro
                            </span>
                        ` : `
                            <span class="px-3 py-1 bg-green-100 text-green-800 text-xs font-semibold rounded-full">
                                <i class="fas fa-gift mr-1"></i>Free
                            </span>
                        `}
                    </div>

                    <!-- Tool Info -->
                    <h3 class="text-xl font-bold text-gray-900 mb-2">${escapeHtml(tool.name)}</h3>
                    <p class="text-gray-600 text-sm mb-4 line-clamp-2">${escapeHtml(publicDesc)}</p>

                    <!-- Tool Stats -->
                    <div class="flex items-center gap-2 text-xs mb-4 flex-wrap">
                        ${tool.category ? `
                            <span class="px-2 py-1 ${categoryColor} rounded-full font-medium">
                                <i class="fas fa-tag mr-1"></i>${tool.category}
                            </span>
                        ` : ''}
                        ${tool.usage_count ? `
                            <span class="px-2 py-1 bg-gray-100 text-gray-700 rounded-full font-medium">
                                <i class="fas fa-chart-line mr-1"></i>${formatNumber(tool.usage_count)} uses
                            </span>
                        ` : ''}
                    </div>

                    <!-- CTA Button -->
                    ${toolUrl ? `
                        <a href="${toolUrl}"
                           onclick="trackEvent('tool_click', { tool_id: '${tool.id}', tool_name: '${escapeHtml(tool.name)}' })"
                           class="block w-full text-center px-6 py-3 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-lg hover:from-purple-700 hover:to-indigo-700 transition font-semibold">
                            <i class="fas fa-play mr-2"></i>
                            Try Now
                        </a>
                    ` : `
                        <button onclick="showAuthModal('register'); trackEvent('tool_coming_soon_click', { tool_name: '${escapeHtml(tool.name)}' })"
                                class="block w-full text-center px-6 py-3 bg-gradient-to-r from-gray-400 to-gray-500 text-white rounded-lg hover:from-gray-500 hover:to-gray-600 transition font-semibold">
                            <i class="fas fa-lock mr-2"></i>
                            Coming Soon
                        </button>
                    `}
                </div>
            </div>
        `;
    }).join('');
}

// Render gallery preview
function renderGalleryPreview() {
    const preview = document.getElementById('galleryPreview');

    if (state.galleryOutputs.length === 0) {
        preview.innerHTML = `
            <div class="col-span-full text-center py-12 text-gray-500">
                <i class="fas fa-images text-4xl mb-3"></i>
                <p>No gallery items yet. Be the first to create something!</p>
            </div>
        `;
        return;
    }

    preview.innerHTML = state.galleryOutputs.map(output => {
        const previewText = String(output.output || '').substring(0, 150) + '...';
        return `
            <a href="/o/${output.share_token}"
               class="block bg-white rounded-lg shadow-md overflow-hidden hover:shadow-xl transition">
                <div class="p-4">
                    <div class="flex items-center mb-3">
                        <div class="w-8 h-8 bg-purple-100 rounded-full flex items-center justify-center mr-2">
                            <i class="${output.tool_icon || 'fas fa-magic'} text-purple-600"></i>
                        </div>
                        <div class="text-sm font-semibold text-gray-900 truncate">
                            ${escapeHtml(output.tool_name)}
                        </div>
                    </div>
                    <p class="text-xs text-gray-600 line-clamp-4">${escapeHtml(previewText)}</p>
                    <div class="flex items-center gap-3 mt-3 text-xs text-gray-500">
                        <span><i class="fas fa-heart mr-1"></i>${output.vote_count || 0}</span>
                        <span><i class="fas fa-eye mr-1"></i>${output.view_count || 0}</span>
                    </div>
                </div>
            </a>
        `;
    }).join('');
}

// Setup mobile menu toggle
function setupMobileMenu() {
    const mobileMenuBtn = document.getElementById('mobileMenuBtn');
    const mobileMenu = document.getElementById('mobileMenu');
    const mobileMenuIcon = document.getElementById('mobileMenuIcon');

    if (mobileMenuBtn) {
        mobileMenuBtn.addEventListener('click', () => {
            const isHidden = mobileMenu.classList.contains('hidden');

            if (isHidden) {
                mobileMenu.classList.remove('hidden');
                mobileMenuIcon.classList.remove('fa-bars');
                mobileMenuIcon.classList.add('fa-times');
                mobileMenuBtn.setAttribute('aria-expanded', 'true');
            } else {
                mobileMenu.classList.add('hidden');
                mobileMenuIcon.classList.remove('fa-times');
                mobileMenuIcon.classList.add('fa-bars');
                mobileMenuBtn.setAttribute('aria-expanded', 'false');
            }
        });

        // Close menu when clicking outside
        document.addEventListener('click', (e) => {
            if (!mobileMenu.contains(e.target) && !mobileMenuBtn.contains(e.target)) {
                if (!mobileMenu.classList.contains('hidden')) {
                    mobileMenu.classList.add('hidden');
                    mobileMenuIcon.classList.remove('fa-times');
                    mobileMenuIcon.classList.add('fa-bars');
                    mobileMenuBtn.setAttribute('aria-expanded', 'false');
                }
            }
        });

        // Close menu on escape key
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !mobileMenu.classList.contains('hidden')) {
                mobileMenu.classList.add('hidden');
                mobileMenuIcon.classList.remove('fa-times');
                mobileMenuIcon.classList.add('fa-bars');
                mobileMenuBtn.setAttribute('aria-expanded', 'false');
                mobileMenuBtn.focus(); // Return focus to button
            }
        });
    }
}

// Set active category and filter tools
function setCategory(category) {
    // Update active state
    state.currentCategory = category;

    // Track category change
    trackEvent('category_filter', { category });

    // Update button styles
    document.querySelectorAll('.category-btn').forEach(btn => {
        const btnCategory = btn.dataset.category;
        if (btnCategory === category) {
            btn.classList.remove('bg-gray-100', 'text-gray-700', 'hover:bg-gray-200');
            btn.classList.add('bg-purple-600', 'text-white');
        } else {
            btn.classList.remove('bg-purple-600', 'text-white');
            btn.classList.add('bg-gray-100', 'text-gray-700', 'hover:bg-gray-200');
        }
    });

    // Re-render tools with filter
    renderTools();
}


// Show authentication modal
function showAuthModal(mode) {
    state.authMode = mode;
    trackEvent('auth_modal_open', { mode });

    const modal = document.getElementById('authModal');
    const content = document.getElementById('authModalContent');

    if (mode === 'login') {
        content.innerHTML = `
            <div class="text-center mb-6">
                <h2 class="text-2xl font-bold text-gray-900">Welcome Back!</h2>
                <p class="text-gray-600 mt-2">Sign in to access your tools</p>
            </div>

            <form id="loginForm" class="space-y-4">
                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-2">Email</label>
                    <input type="email" name="email" required
                           class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                           placeholder="you@example.com">
                </div>

                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-2">Password</label>
                    <input type="password" name="password" required
                           class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                           placeholder="••••••••">
                </div>

                <div class="flex items-center justify-between">
                    <label class="flex items-center">
                        <input type="checkbox" class="mr-2 rounded">
                        <span class="text-sm text-gray-600">Remember me</span>
                    </label>
                    <a href="/forgot-password.html" class="text-sm text-purple-600 hover:text-purple-700">
                        Forgot password?
                    </a>
                </div>

                <button type="submit"
                        class="w-full px-6 py-3 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-lg hover:from-purple-700 hover:to-indigo-700 transition font-semibold">
                    Sign In
                </button>
            </form>

            <div class="mt-6 text-center">
                <p class="text-sm text-gray-600">
                    Don't have an account?
                    <button onclick="showAuthModal('register')" class="text-purple-600 hover:text-purple-700 font-semibold">
                        Sign up free
                    </button>
                </p>
            </div>

            <button onclick="hideAuthModal()"
                    class="absolute top-4 right-4 text-gray-400 hover:text-gray-600">
                <i class="fas fa-times text-xl"></i>
            </button>
        `;

        // Setup login form handler
        document.getElementById('loginForm').addEventListener('submit', handleLogin);

    } else if (mode === 'register') {
        content.innerHTML = `
            <div class="text-center mb-6">
                <h2 class="text-2xl font-bold text-gray-900">Get Started Free</h2>
                <p class="text-gray-600 mt-2">Create your account in seconds</p>
            </div>

            <form id="registerForm" class="space-y-4">
                <div class="grid grid-cols-2 gap-4">
                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-2">First Name</label>
                        <input type="text" name="first_name" required
                               class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                               placeholder="John">
                    </div>
                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-2">Last Name</label>
                        <input type="text" name="last_name" required
                               class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                               placeholder="Doe">
                    </div>
                </div>

                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-2">Email</label>
                    <input type="email" name="email" required
                           class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                           placeholder="you@example.com">
                </div>

                <div>
                    <label class="block text-sm font-medium text-gray-700 mb-2">Password</label>
                    <input type="password" name="password" required
                           class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                           placeholder="••••••••">
                    <p class="text-xs text-gray-500 mt-1">At least 8 characters</p>
                </div>

                <div>
                    <label class="flex items-start">
                        <input type="checkbox" required class="mr-2 mt-1 rounded">
                        <span class="text-sm text-gray-600">
                            I agree to the <a href="/terms" class="text-purple-600 hover:text-purple-700">Terms of Service</a>
                            and <a href="/privacy" class="text-purple-600 hover:text-purple-700">Privacy Policy</a>
                        </span>
                    </label>
                </div>

                <button type="submit"
                        class="w-full px-6 py-3 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-lg hover:from-purple-700 hover:to-indigo-700 transition font-semibold">
                    Create Account
                </button>
            </form>

            <div class="mt-6 text-center">
                <p class="text-sm text-gray-600">
                    Already have an account?
                    <button onclick="showAuthModal('login')" class="text-purple-600 hover:text-purple-700 font-semibold">
                        Sign in
                    </button>
                </p>
            </div>

            <button onclick="hideAuthModal()"
                    class="absolute top-4 right-4 text-gray-400 hover:text-gray-600">
                <i class="fas fa-times text-xl"></i>
            </button>
        `;

        // Setup register form handler
        document.getElementById('registerForm').addEventListener('submit', handleRegister);
    }

    modal.classList.remove('hidden');
}

// Hide authentication modal
function hideAuthModal() {
    const modal = document.getElementById('authModal');
    modal.classList.add('hidden');
    state.authMode = null;
}

// Handle login
async function handleLogin(e) {
    e.preventDefault();
    const form = e.target;
    const btn = form.querySelector('button[type="submit"]');
    const originalText = btn.innerHTML;

    try {
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Signing in...';

        const formData = new FormData(form);
        const data = {
            email: formData.get('email'),
            password: formData.get('password')
        };

        const response = await fetch(`${getApiUrl('/auth/login')}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            credentials: 'include',
            body: JSON.stringify(data)
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message || 'Login failed');
        }

        // Success - redirect to dashboard
        window.location.href = '/dashboard.html';

    } catch (error) {
        console.error('Login error:', error);
        alert(error.message || 'Failed to sign in. Please try again.');
        btn.disabled = false;
        btn.innerHTML = originalText;
    }
}

// Handle registration
async function handleRegister(e) {
    e.preventDefault();
    const form = e.target;
    const btn = form.querySelector('button[type="submit"]');
    const originalText = btn.innerHTML;

    try {
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Creating account...';

        const formData = new FormData(form);
        const data = {
            first_name: formData.get('first_name'),
            last_name: formData.get('last_name'),
            email: formData.get('email'),
            password: formData.get('password')
        };

        const response = await fetch(`${getApiUrl('/auth/register')}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            credentials: 'include',
            body: JSON.stringify(data)
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message || 'Registration failed');
        }

        // Success - redirect to dashboard
        window.location.href = '/dashboard.html';

    } catch (error) {
        console.error('Registration error:', error);
        alert(error.message || 'Failed to create account. Please try again.');
        btn.disabled = false;
        btn.innerHTML = originalText;
    }
}

// Update tool count
function updateToolCount() {
    const count = state.tools.length;
    const el = document.getElementById('toolCount');
    if (el) {
        // Show actual count, or "New!" if zero
        el.textContent = count > 0 ? `${count}+` : 'New!';
    }
}

// Setup search functionality with debounce
function setupSearch() {
    const searchInput = document.getElementById('toolSearch');
    if (!searchInput) return;

    let debounceTimer;
    searchInput.addEventListener('input', (e) => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
            const searchTerm = e.target.value.toLowerCase().trim();
            state.searchTerm = searchTerm;

            // Track search if there's a term
            if (searchTerm) {
                trackEvent('tool_search', { query: searchTerm });
            }

            renderTools();

            // Update count to reflect filtered results
            updateToolCount();
        }, 300); // 300ms debounce delay
    });
}

// Toggle FAQ accordion
function toggleFAQ(id) {
    const content = document.getElementById(`faq-content-${id}`);
    const icon = document.getElementById(`faq-icon-${id}`);

    if (!content || !icon) return;

    if (content.classList.contains('hidden')) {
        content.classList.remove('hidden');
        icon.classList.add('rotate-180');
    } else {
        content.classList.add('hidden');
        icon.classList.remove('rotate-180');
    }
}

// Utility functions
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function formatNumber(num) {
    if (num >= 1000000) {
        return (num / 1000000).toFixed(1) + 'M';
    }
    if (num >= 1000) {
        return (num / 1000).toFixed(1) + 'K';
    }
    return num.toString();
}

// Setup scroll-based animations with Intersection Observer
function setupScrollAnimations() {
    const observerOptions = {
        root: null,
        rootMargin: '0px',
        threshold: 0.1
    };

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('visible');
                // Optional: stop observing after animation
                observer.unobserve(entry.target);
            }
        });
    }, observerOptions);

    // Observe all elements with scroll-animate class
    document.querySelectorAll('.scroll-animate').forEach(el => {
        observer.observe(el);
    });
}

// Setup smooth scroll for anchor links
function setupSmoothScroll() {
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function (e) {
            const href = this.getAttribute('href');
            if (href === '#') return; // Skip empty anchors

            const target = document.querySelector(href);
            if (target) {
                e.preventDefault();
                target.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start'
                });
            }
        });
    });
}

// Track analytics events (placeholder for future implementation)
function trackEvent(eventName, eventData = {}) {
    // This will be connected to analytics service later
    console.log('Analytics Event:', eventName, eventData);

    // Example: Google Analytics 4
    // if (window.gtag) {
    //     gtag('event', eventName, eventData);
    // }

    // Example: Custom analytics endpoint
    // fetch(`${getApiUrl()}/api/analytics/track`, {
    //     method: 'POST',
    //     headers: { 'Content-Type': 'application/json' },
    //     credentials: 'include',
    //     body: JSON.stringify({ event: eventName, data: eventData })
    // }).catch(err => console.error('Analytics error:', err));
}

// Setup newsletter form
function setupNewsletterForm() {
    const form = document.getElementById('newsletterForm');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const emailInput = form.querySelector('input[name="email"]');
        const submitBtn = form.querySelector('button[type="submit"]');
        const messageDiv = document.getElementById('newsletter-message');
        const email = emailInput.value.trim();

        // Track newsletter signup attempt
        trackEvent('newsletter_signup_attempt', { email });

        // Disable form during submission
        submitBtn.disabled = true;
        const originalBtnText = submitBtn.innerHTML;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Subscribing...';

        try {
            // TODO: Replace with actual newsletter API endpoint
            // For now, simulate API call
            await new Promise(resolve => setTimeout(resolve, 1000));

            // Simulate success (replace with actual API call)
            const simulateSuccess = Math.random() > 0.1; // 90% success rate for demo

            if (simulateSuccess) {
                // Success
                messageDiv.className = 'mt-4 text-center p-4 bg-white/20 rounded-lg';
                messageDiv.innerHTML = `
                    <i class="fas fa-check-circle text-green-300 text-2xl mb-2"></i>
                    <p class="font-semibold">Successfully subscribed!</p>
                    <p class="text-sm text-purple-100 mt-1">Check your inbox for a confirmation email.</p>
                `;
                messageDiv.classList.remove('hidden');

                // Track success
                trackEvent('newsletter_signup_success', { email });

                // Reset form
                form.reset();

                // Hide success message after 5 seconds
                setTimeout(() => {
                    messageDiv.classList.add('hidden');
                }, 5000);
            } else {
                throw new Error('Subscription failed');
            }

        } catch (error) {
            console.error('Newsletter signup error:', error);

            // Error message
            messageDiv.className = 'mt-4 text-center p-4 bg-red-500/20 border border-red-300/50 rounded-lg';
            messageDiv.innerHTML = `
                <i class="fas fa-exclamation-triangle text-red-300 text-2xl mb-2"></i>
                <p class="font-semibold">Subscription failed</p>
                <p class="text-sm text-purple-100 mt-1">Please try again later or contact support.</p>
            `;
            messageDiv.classList.remove('hidden');

            // Track error
            trackEvent('newsletter_signup_error', { email, error: error.message });

            // Hide error message after 5 seconds
            setTimeout(() => {
                messageDiv.classList.add('hidden');
            }, 5000);
        } finally {
            // Re-enable form
            submitBtn.disabled = false;
            submitBtn.innerHTML = originalBtnText;
        }
    });
}

// Make functions global for onclick handlers
window.showAuthModal = showAuthModal;
window.hideAuthModal = hideAuthModal;
window.setCategory = setCategory;
window.toggleFAQ = toggleFAQ;
window.loadGalleryPreview = loadGalleryPreview;
window.trackEvent = trackEvent;
