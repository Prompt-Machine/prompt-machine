/**
 * A/B Testing Framework for Prompt Engineer
 *
 * Simple, client-side A/B testing with localStorage persistence
 * and analytics integration.
 *
 * Usage:
 * const test = ABTest.create('hero-cta-test', {
 *   variants: ['control', 'variant-a', 'variant-b'],
 *   weights: [0.33, 0.33, 0.34]
 * });
 *
 * const variant = test.getVariant();
 * if (variant === 'variant-a') {
 *   // Show variant A
 * }
 */

class ABTestFramework {
    constructor() {
        this.storageKey = 'pm_ab_tests';
        this.tests = this.loadTests();
    }

    /**
     * Load all active tests from localStorage
     */
    loadTests() {
        try {
            const data = localStorage.getItem(this.storageKey);
            return data ? JSON.parse(data) : {};
        } catch (error) {
            console.error('AB Test: Failed to load tests', error);
            return {};
        }
    }

    /**
     * Save tests to localStorage
     */
    saveTests() {
        try {
            localStorage.setItem(this.storageKey, JSON.stringify(this.tests));
        } catch (error) {
            console.error('AB Test: Failed to save tests', error);
        }
    }

    /**
     * Create or retrieve an A/B test
     *
     * @param {string} testId - Unique identifier for the test
     * @param {Object} config - Test configuration
     * @param {Array<string>} config.variants - Array of variant names
     * @param {Array<number>} config.weights - Array of weights (must sum to 1.0)
     * @param {boolean} config.persistent - Whether to persist user's variant (default: true)
     * @returns {ABTest} Test instance
     */
    create(testId, config = {}) {
        const {
            variants = ['control', 'variant'],
            weights = null,
            persistent = true
        } = config;

        // Validate config
        if (!Array.isArray(variants) || variants.length < 2) {
            throw new Error('AB Test: Must provide at least 2 variants');
        }

        // Calculate weights if not provided
        const testWeights = weights || variants.map(() => 1 / variants.length);

        // Validate weights
        if (testWeights.length !== variants.length) {
            throw new Error('AB Test: Weights array must match variants array length');
        }

        const sum = testWeights.reduce((a, b) => a + b, 0);
        if (Math.abs(sum - 1.0) > 0.001) {
            throw new Error('AB Test: Weights must sum to 1.0');
        }

        return new ABTestInstance(this, testId, {
            variants,
            weights: testWeights,
            persistent
        });
    }

    /**
     * Get test data
     */
    getTest(testId) {
        return this.tests[testId];
    }

    /**
     * Set test data
     */
    setTest(testId, data) {
        this.tests[testId] = data;
        this.saveTests();
    }

    /**
     * End a test and clean up data
     */
    endTest(testId) {
        delete this.tests[testId];
        this.saveTests();
    }

    /**
     * Get all active tests
     */
    getActiveTests() {
        return Object.keys(this.tests).map(testId => ({
            testId,
            ...this.tests[testId]
        }));
    }

    /**
     * Clear all test data (useful for debugging)
     */
    clearAll() {
        this.tests = {};
        this.saveTests();
    }
}

class ABTestInstance {
    constructor(framework, testId, config) {
        this.framework = framework;
        this.testId = testId;
        this.variants = config.variants;
        this.weights = config.weights;
        this.persistent = config.persistent;

        // Load or assign variant
        this.variant = this.loadOrAssignVariant();
    }

    /**
     * Load existing variant or assign new one
     */
    loadOrAssignVariant() {
        const testData = this.framework.getTest(this.testId);

        if (testData && this.persistent) {
            // User already has a variant assigned
            return testData.variant;
        }

        // Assign new variant using weighted random selection
        const variant = this.weightedRandomSelection();

        // Save to storage
        this.framework.setTest(this.testId, {
            variant,
            assignedAt: new Date().toISOString(),
            interactions: 0,
            conversions: 0
        });

        // Track assignment in analytics
        this.trackEvent('test_assigned', { variant });

        return variant;
    }

    /**
     * Weighted random selection of variant
     */
    weightedRandomSelection() {
        const random = Math.random();
        let cumulative = 0;

        for (let i = 0; i < this.variants.length; i++) {
            cumulative += this.weights[i];
            if (random <= cumulative) {
                return this.variants[i];
            }
        }

        // Fallback to last variant (shouldn't reach here)
        return this.variants[this.variants.length - 1];
    }

    /**
     * Get the assigned variant
     */
    getVariant() {
        return this.variant;
    }

    /**
     * Check if current variant matches
     */
    isVariant(variantName) {
        return this.variant === variantName;
    }

    /**
     * Track an interaction with the variant
     */
    trackInteraction(eventName = 'interaction', metadata = {}) {
        const testData = this.framework.getTest(this.testId);
        if (testData) {
            testData.interactions = (testData.interactions || 0) + 1;
            this.framework.setTest(this.testId, testData);
        }

        this.trackEvent(eventName, {
            variant: this.variant,
            ...metadata
        });
    }

    /**
     * Track a conversion
     */
    trackConversion(eventName = 'conversion', metadata = {}) {
        const testData = this.framework.getTest(this.testId);
        if (testData) {
            testData.conversions = (testData.conversions || 0) + 1;
            this.framework.setTest(this.testId, testData);
        }

        this.trackEvent(eventName, {
            variant: this.variant,
            conversionValue: metadata.value || 1,
            ...metadata
        });
    }

    /**
     * Track event to analytics
     */
    trackEvent(eventName, data = {}) {
        const eventData = {
            testId: this.testId,
            variant: this.variant,
            timestamp: new Date().toISOString(),
            ...data
        };

        // Use global trackEvent if available
        if (typeof window.trackEvent === 'function') {
            window.trackEvent(`ab_${eventName}`, eventData);
        }

        // Also log to console in development
        if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
            console.log(`[AB Test] ${eventName}:`, eventData);
        }
    }

    /**
     * Get test statistics
     */
    getStats() {
        const testData = this.framework.getTest(this.testId);
        if (!testData) return null;

        return {
            testId: this.testId,
            variant: testData.variant,
            assignedAt: testData.assignedAt,
            interactions: testData.interactions || 0,
            conversions: testData.conversions || 0,
            conversionRate: testData.interactions > 0
                ? ((testData.conversions || 0) / testData.interactions * 100).toFixed(2) + '%'
                : '0%'
        };
    }

    /**
     * End this test
     */
    end() {
        this.framework.endTest(this.testId);
    }
}

// Create global instance
const ABTest = new ABTestFramework();

// Export for module systems
if (typeof module !== 'undefined' && module.exports) {
    module.exports = ABTest;
}

// Make available globally
window.ABTest = ABTest;

/**
 * Example Tests Configuration
 *
 * Uncomment and customize these to run A/B tests on your pages
 */

// Example 1: Test different CTA button text
/*
const ctaTest = ABTest.create('cta-button-text', {
    variants: ['control', 'variant-a', 'variant-b'],
    weights: [0.33, 0.33, 0.34]
});

const ctaButton = document.getElementById('cta-button');
if (ctaButton) {
    switch(ctaTest.getVariant()) {
        case 'control':
            ctaButton.textContent = 'Get Started Free';
            break;
        case 'variant-a':
            ctaButton.textContent = 'Try It Now - Free';
            break;
        case 'variant-b':
            ctaButton.textContent = 'Start Creating Today';
            break;
    }

    // Track clicks
    ctaButton.addEventListener('click', () => {
        ctaTest.trackConversion('cta_click');
    });
}
*/

// Example 2: Test pricing display
/*
const pricingTest = ABTest.create('pricing-display', {
    variants: ['monthly-first', 'annual-first'],
    weights: [0.5, 0.5]
});

if (pricingTest.isVariant('annual-first')) {
    // Show annual pricing first
    document.querySelector('.annual-pricing').style.order = '1';
    document.querySelector('.monthly-pricing').style.order = '2';
}
*/

// Example 3: Test hero image vs video
/*
const heroTest = ABTest.create('hero-media', {
    variants: ['image', 'video'],
    persistent: true
});

const heroContainer = document.getElementById('hero-media');
if (heroContainer) {
    if (heroTest.isVariant('video')) {
        heroContainer.innerHTML = '<video autoplay loop muted><source src="/video.mp4"></video>';
    } else {
        heroContainer.innerHTML = '<img src="/hero.jpg" alt="Hero">';
    }
}
*/

console.log('[AB Test Framework] Initialized. Active tests:', ABTest.getActiveTests().length);
