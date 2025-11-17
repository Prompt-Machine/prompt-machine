/**
 * Debounce Utilities
 *
 * Provides various debouncing and throttling utilities to reduce
 * unnecessary API calls and improve performance
 */

/**
 * Debounce function - delays execution until after wait time
 * @param {Function} func - Function to debounce
 * @param {number} wait - Wait time in milliseconds
 * @param {boolean} immediate - Execute on leading edge
 * @returns {Function} Debounced function
 */
function debounce(func, wait = 300, immediate = false) {
    let timeout;

    const debounced = function(...args) {
        const context = this;

        const later = function() {
            timeout = null;
            if (!immediate) func.apply(context, args);
        };

        const callNow = immediate && !timeout;

        clearTimeout(timeout);
        timeout = setTimeout(later, wait);

        if (callNow) func.apply(context, args);
    };

    // Add cancel method
    debounced.cancel = function() {
        clearTimeout(timeout);
        timeout = null;
    };

    return debounced;
}

/**
 * Throttle function - ensures function is called at most once per interval
 * @param {Function} func - Function to throttle
 * @param {number} limit - Time limit in milliseconds
 * @returns {Function} Throttled function
 */
function throttle(func, limit = 300) {
    let inThrottle;

    return function(...args) {
        const context = this;

        if (!inThrottle) {
            func.apply(context, args);
            inThrottle = true;

            setTimeout(() => {
                inThrottle = false;
            }, limit);
        }
    };
}

/**
 * Debounced Input Handler
 *
 * Automatically debounces input events for search fields, form inputs, etc.
 */
class DebouncedInput {
    constructor(inputElement, callback, options = {}) {
        this.input = typeof inputElement === 'string'
            ? document.querySelector(inputElement)
            : inputElement;

        if (!this.input) {
            throw new Error('Input element not found');
        }

        this.callback = callback;
        this.delay = options.delay || 300;
        this.minLength = options.minLength || 0;
        this.immediate = options.immediate || false;

        this.debouncedHandler = debounce(this.handleInput.bind(this), this.delay, this.immediate);

        this.init();
    }

    init() {
        // Listen to input event
        this.input.addEventListener('input', this.debouncedHandler);

        // Also listen to paste event
        this.input.addEventListener('paste', this.debouncedHandler);

        console.log('[DebouncedInput] Initialized for:', this.input.id || this.input.name);
    }

    handleInput(event) {
        const value = event.target.value;

        // Check minimum length
        if (value.length < this.minLength) {
            return;
        }

        // Call the callback
        this.callback(value, event);
    }

    destroy() {
        this.input.removeEventListener('input', this.debouncedHandler);
        this.input.removeEventListener('paste', this.debouncedHandler);
        this.debouncedHandler.cancel();
    }
}

/**
 * Search Debouncer
 *
 * Specialized debouncer for search functionality with loading states
 */
class SearchDebouncer {
    constructor(searchInput, searchCallback, options = {}) {
        this.input = typeof searchInput === 'string'
            ? document.querySelector(searchInput)
            : searchInput;

        if (!this.input) {
            throw new Error('Search input not found');
        }

        this.callback = searchCallback;
        this.delay = options.delay || 300;
        this.minLength = options.minLength || 2;
        this.loadingClass = options.loadingClass || 'searching';
        this.resultsContainer = options.resultsContainer;

        this.debouncedSearch = debounce(this.performSearch.bind(this), this.delay);

        this.init();
    }

    init() {
        this.input.addEventListener('input', (e) => {
            const query = e.target.value.trim();

            // Clear results if below minimum length
            if (query.length < this.minLength) {
                this.clearResults();
                return;
            }

            // Show loading state
            this.showLoading();

            // Perform debounced search
            this.debouncedSearch(query);
        });

        console.log('[SearchDebouncer] Initialized for search input');
    }

    async performSearch(query) {
        try {
            // Call the search callback
            const results = await this.callback(query);

            // Hide loading state
            this.hideLoading();

            // Display results if container provided
            if (this.resultsContainer) {
                this.displayResults(results);
            }
        } catch (error) {
            console.error('[SearchDebouncer] Search failed:', error);
            this.hideLoading();

            if (this.resultsContainer) {
                this.displayError(error.message);
            }
        }
    }

    showLoading() {
        this.input.classList.add(this.loadingClass);

        if (this.resultsContainer) {
            const container = typeof this.resultsContainer === 'string'
                ? document.querySelector(this.resultsContainer)
                : this.resultsContainer;

            if (container) {
                container.innerHTML = '<div class="searching-indicator">Searching...</div>';
            }
        }
    }

    hideLoading() {
        this.input.classList.remove(this.loadingClass);
    }

    clearResults() {
        if (this.resultsContainer) {
            const container = typeof this.resultsContainer === 'string'
                ? document.querySelector(this.resultsContainer)
                : this.resultsContainer;

            if (container) {
                container.innerHTML = '';
            }
        }

        this.hideLoading();
    }

    displayResults(results) {
        const container = typeof this.resultsContainer === 'string'
            ? document.querySelector(this.resultsContainer)
            : this.resultsContainer;

        if (!container) return;

        // Allow callback to return HTML or results array
        if (typeof results === 'string') {
            container.innerHTML = results;
        } else if (Array.isArray(results)) {
            if (results.length === 0) {
                container.innerHTML = '<div class="no-results">No results found</div>';
            } else {
                // Simple default rendering
                container.innerHTML = results.map(result =>
                    `<div class="search-result">${result.title || result.name || result}</div>`
                ).join('');
            }
        }
    }

    displayError(message) {
        const container = typeof this.resultsContainer === 'string'
            ? document.querySelector(this.resultsContainer)
            : this.resultsContainer;

        if (container) {
            container.innerHTML = `<div class="search-error">Error: ${message}</div>`;
        }
    }

    destroy() {
        this.debouncedSearch.cancel();
        this.clearResults();
    }
}

/**
 * Form Validator with Debouncing
 *
 * Validates form fields with debounced API calls
 */
class DebouncedValidator {
    constructor(formElement, options = {}) {
        this.form = typeof formElement === 'string'
            ? document.querySelector(formElement)
            : formElement;

        if (!this.form) {
            throw new Error('Form element not found');
        }

        this.delay = options.delay || 500;
        this.validators = new Map();

        console.log('[DebouncedValidator] Initialized');
    }

    /**
     * Add a field validator
     * @param {string} fieldName - Name/ID of field
     * @param {Function} validatorFn - Async validation function
     * @param {Object} options - Validation options
     */
    addField(fieldName, validatorFn, options = {}) {
        const field = this.form.querySelector(`[name="${fieldName}"], #${fieldName}`);

        if (!field) {
            console.warn('[DebouncedValidator] Field not found:', fieldName);
            return;
        }

        const debouncedFn = debounce(async (value) => {
            try {
                // Show validating state
                this.setFieldState(field, 'validating');

                // Run validator
                const result = await validatorFn(value);

                // Show result
                if (result.valid) {
                    this.setFieldState(field, 'valid', result.message);
                } else {
                    this.setFieldState(field, 'invalid', result.message);
                }
            } catch (error) {
                this.setFieldState(field, 'error', error.message);
            }
        }, options.delay || this.delay);

        // Listen to input
        field.addEventListener('input', (e) => {
            const value = e.target.value;

            // Check minimum length if specified
            if (options.minLength && value.length < options.minLength) {
                this.clearFieldState(field);
                return;
            }

            debouncedFn(value);
        });

        this.validators.set(fieldName, debouncedFn);

        console.log('[DebouncedValidator] Added validator for:', fieldName);
    }

    setFieldState(field, state, message = '') {
        // Remove all state classes
        field.classList.remove('validating', 'valid', 'invalid', 'error');

        // Add new state
        field.classList.add(state);

        // Update message if exists
        const messageEl = field.parentElement.querySelector('.validation-message');
        if (messageEl) {
            messageEl.textContent = message;
            messageEl.className = `validation-message ${state}`;
        }
    }

    clearFieldState(field) {
        field.classList.remove('validating', 'valid', 'invalid', 'error');

        const messageEl = field.parentElement.querySelector('.validation-message');
        if (messageEl) {
            messageEl.textContent = '';
        }
    }

    /**
     * Cancel all pending validations
     */
    cancelAll() {
        this.validators.forEach(validator => {
            if (validator.cancel) validator.cancel();
        });
    }
}

// Make available globally
window.debounce = debounce;
window.throttle = throttle;
window.DebouncedInput = DebouncedInput;
window.SearchDebouncer = SearchDebouncer;
window.DebouncedValidator = DebouncedValidator;

// Export for module systems
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        debounce,
        throttle,
        DebouncedInput,
        SearchDebouncer,
        DebouncedValidator
    };
}

console.log('[Debounce Utils] Loaded successfully');
