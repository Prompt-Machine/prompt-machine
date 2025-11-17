// Email Capture Service
// Manage email subscriptions and list building

const { query } = require('../config/database');
const { logger } = require('../utils/logger');
const crypto = require('crypto');

/**
 * Generate email capture widget code
 */
function generateEmailCaptureWidget(appName, projectId, position = 'bottom') {
    return `
<!-- Email Capture Widget -->
<div id="email-capture-widget" class="email-capture-widget email-capture-${position}">
    <div class="email-capture-content">
        <button class="email-capture-close" onclick="emailCapture.close()">&times;</button>
        <div class="email-capture-icon">📧</div>
        <h3 class="email-capture-title">Love this tool?</h3>
        <p class="email-capture-description">Get updates when we launch new tools like this!</p>
        <form id="email-capture-form" class="email-capture-form">
            <input
                type="email"
                id="email-capture-input"
                placeholder="Enter your email"
                required
                class="email-capture-input"
            />
            <button type="submit" class="email-capture-button">
                <span class="email-capture-button-text">Notify Me</span>
                <span class="email-capture-button-loading" style="display: none;">...</span>
            </button>
        </form>
        <p class="email-capture-privacy">We respect your privacy. Unsubscribe anytime.</p>
        <div id="email-capture-success" class="email-capture-success" style="display: none;">
            ✓ Thanks! Check your email to confirm.
        </div>
        <div id="email-capture-error" class="email-capture-error" style="display: none;">
            Something went wrong. Please try again.
        </div>
    </div>
</div>

<style>
.email-capture-widget {
    position: fixed;
    background: white;
    border-radius: 12px;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.15);
    padding: 24px;
    max-width: 400px;
    width: 90%;
    z-index: 9999;
    animation: emailCaptureSlideIn 0.3s ease-out;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
}

.email-capture-bottom {
    bottom: 20px;
    right: 20px;
}

.email-capture-top {
    top: 20px;
    right: 20px;
}

.email-capture-center {
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
}

@keyframes emailCaptureSlideIn {
    from {
        opacity: 0;
        transform: translateY(20px);
    }
    to {
        opacity: 1;
        transform: translateY(0);
    }
}

.email-capture-content {
    text-align: center;
    position: relative;
}

.email-capture-close {
    position: absolute;
    top: -12px;
    right: -12px;
    background: #f3f4f6;
    border: none;
    border-radius: 50%;
    width: 32px;
    height: 32px;
    font-size: 24px;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.2s;
    color: #6b7280;
}

.email-capture-close:hover {
    background: #e5e7eb;
    color: #374151;
}

.email-capture-icon {
    font-size: 48px;
    margin-bottom: 12px;
}

.email-capture-title {
    font-size: 24px;
    font-weight: 700;
    margin: 0 0 8px 0;
    color: #111827;
}

.email-capture-description {
    font-size: 14px;
    color: #6b7280;
    margin: 0 0 20px 0;
}

.email-capture-form {
    display: flex;
    gap: 8px;
    margin-bottom: 12px;
}

.email-capture-input {
    flex: 1;
    padding: 12px 16px;
    border: 2px solid #e5e7eb;
    border-radius: 8px;
    font-size: 14px;
    transition: border-color 0.2s;
}

.email-capture-input:focus {
    outline: none;
    border-color: #6366f1;
}

.email-capture-button {
    padding: 12px 24px;
    background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%);
    color: white;
    border: none;
    border-radius: 8px;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    transition: transform 0.2s, box-shadow 0.2s;
    white-space: nowrap;
}

.email-capture-button:hover {
    transform: translateY(-1px);
    box-shadow: 0 4px 12px rgba(99, 102, 241, 0.3);
}

.email-capture-button:active {
    transform: translateY(0);
}

.email-capture-button:disabled {
    opacity: 0.6;
    cursor: not-allowed;
}

.email-capture-privacy {
    font-size: 11px;
    color: #9ca3af;
    margin: 0;
}

.email-capture-success {
    padding: 12px;
    background: #d1fae5;
    color: #065f46;
    border-radius: 8px;
    font-size: 14px;
    font-weight: 500;
}

.email-capture-error {
    padding: 12px;
    background: #fee2e2;
    color: #991b1b;
    border-radius: 8px;
    font-size: 14px;
}

.email-capture-hidden {
    display: none !important;
}

@media (max-width: 640px) {
    .email-capture-widget {
        bottom: 0;
        right: 0;
        left: 0;
        max-width: 100%;
        width: 100%;
        border-radius: 12px 12px 0 0;
    }

    .email-capture-form {
        flex-direction: column;
    }
}
</style>

<script>
const emailCapture = {
    widget: null,
    projectId: '${projectId}',
    shown: false,
    submitted: false,

    init() {
        this.widget = document.getElementById('email-capture-widget');

        // Check if already submitted or dismissed
        const dismissed = localStorage.getItem('emailCaptureDismissed_${projectId}');
        const submitted = localStorage.getItem('emailCaptureSubmitted_${projectId}');

        if (submitted) {
            this.submitted = true;
            this.widget.style.display = 'none';
            return;
        }

        if (dismissed) {
            const dismissedTime = parseInt(dismissed);
            const hoursSinceDismissed = (Date.now() - dismissedTime) / (1000 * 60 * 60);
            if (hoursSinceDismissed < 24) {
                this.widget.style.display = 'none';
                return;
            }
        }

        // Show after delay or on exit intent
        setTimeout(() => this.show(), 15000); // Show after 15 seconds
        document.addEventListener('mouseleave', (e) => {
            if (e.clientY < 0 && !this.shown && !this.submitted) {
                this.show();
            }
        });

        // Handle form submission
        const form = document.getElementById('email-capture-form');
        form.addEventListener('submit', (e) => this.handleSubmit(e));
    },

    show() {
        if (this.shown || this.submitted) return;
        this.widget.style.display = 'block';
        this.shown = true;
    },

    close() {
        this.widget.style.display = 'none';
        localStorage.setItem('emailCaptureDismissed_${projectId}', Date.now().toString());
    },

    async handleSubmit(e) {
        e.preventDefault();

        const input = document.getElementById('email-capture-input');
        const button = e.target.querySelector('.email-capture-button');
        const buttonText = button.querySelector('.email-capture-button-text');
        const buttonLoading = button.querySelector('.email-capture-button-loading');
        const successMsg = document.getElementById('email-capture-success');
        const errorMsg = document.getElementById('email-capture-error');

        const email = input.value.trim();

        if (!email) return;

        // Show loading state
        button.disabled = true;
        buttonText.style.display = 'none';
        buttonLoading.style.display = 'inline';

        try {
            const response = await fetch('/api/instavibe/email-subscribe', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email: email,
                    project_id: this.projectId,
                    source: 'app_widget',
                    url: window.location.href
                })
            });

            const data = await response.json();

            if (data.success) {
                successMsg.style.display = 'block';
                input.style.display = 'none';
                button.style.display = 'none';
                localStorage.setItem('emailCaptureSubmitted_${projectId}', Date.now().toString());
                this.submitted = true;

                // Track conversion
                if (typeof socialSharing !== 'undefined') {
                    socialSharing.trackShare('email_subscribe');
                }

                // Hide after 5 seconds
                setTimeout(() => this.close(), 5000);
            } else {
                errorMsg.textContent = data.message || 'Something went wrong. Please try again.';
                errorMsg.style.display = 'block';
                setTimeout(() => errorMsg.style.display = 'none', 5000);
            }
        } catch (error) {
            console.error('Email capture error:', error);
            errorMsg.style.display = 'block';
            setTimeout(() => errorMsg.style.display = 'none', 5000);
        } finally {
            button.disabled = false;
            buttonText.style.display = 'inline';
            buttonLoading.style.display = 'none';
        }
    }
};

// Initialize on page load
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => emailCapture.init());
} else {
    emailCapture.init();
}
</script>
`;
}

/**
 * Subscribe email
 */
async function subscribeEmail(email, projectId, source = 'app_widget', metadata = {}) {
    try {
        // Validate email format
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            return { success: false, error: 'Invalid email format' };
        }

        // Generate confirmation token
        const confirmationToken = crypto.randomBytes(32).toString('hex');

        // Check if already subscribed
        const existing = await query(
            `SELECT id, status FROM email_subscriptions
             WHERE email = $1 AND project_id = $2`,
            [email, projectId]
        );

        if (existing.rows.length > 0) {
            const sub = existing.rows[0];
            if (sub.status === 'confirmed') {
                return { success: true, alreadySubscribed: true, message: 'Already subscribed!' };
            } else if (sub.status === 'pending') {
                return { success: true, alreadyPending: true, message: 'Please check your email to confirm.' };
            }
        }

        // Insert subscription
        const result = await query(`
            INSERT INTO email_subscriptions (
                email, project_id, source, status, confirmation_token, metadata
            ) VALUES ($1, $2, $3, 'pending', $4, $5)
            ON CONFLICT (email, project_id)
            DO UPDATE SET
                confirmation_token = $4,
                metadata = $5,
                created_at = CURRENT_TIMESTAMP
            RETURNING *
        `, [
            email,
            projectId,
            source,
            confirmationToken,
            JSON.stringify({ ...metadata, subscribed_at: new Date().toISOString() })
        ]);

        // TODO: Send confirmation email (implement when email service is ready)
        logger.info(`Email subscription created: ${email} for project ${projectId}`);

        return {
            success: true,
            subscription: result.rows[0],
            message: 'Thanks! Check your email to confirm.'
        };

    } catch (error) {
        logger.error('Error subscribing email:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Get subscription statistics
 */
async function getSubscriptionStats(userId, projectId = null) {
    try {
        let sql = `
            SELECT
                COUNT(*) as total_subscribers,
                COUNT(CASE WHEN status = 'confirmed' THEN 1 END) as confirmed_subscribers,
                COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending_subscribers,
                COUNT(CASE WHEN status = 'unsubscribed' THEN 1 END) as unsubscribed
            FROM email_subscriptions es
            LEFT JOIN instavibe_projects ip ON es.project_id = ip.id
            WHERE ip.user_id = $1
        `;

        const params = [userId];

        if (projectId) {
            sql += ` AND es.project_id = $2`;
            params.push(projectId);
        }

        const result = await query(sql, params);

        return {
            success: true,
            stats: {
                total: parseInt(result.rows[0].total_subscribers),
                confirmed: parseInt(result.rows[0].confirmed_subscribers),
                pending: parseInt(result.rows[0].pending_subscribers),
                unsubscribed: parseInt(result.rows[0].unsubscribed)
            }
        };

    } catch (error) {
        logger.error('Error fetching subscription stats:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Get subscribers list
 */
async function getSubscribers(userId, projectId = null, status = null, limit = 100, offset = 0) {
    try {
        let sql = `
            SELECT
                es.*,
                ip.name as project_name
            FROM email_subscriptions es
            LEFT JOIN instavibe_projects ip ON es.project_id = ip.id
            WHERE ip.user_id = $1
        `;

        const params = [userId];
        let paramIndex = 2;

        if (projectId) {
            sql += ` AND es.project_id = $${paramIndex}`;
            params.push(projectId);
            paramIndex++;
        }

        if (status) {
            sql += ` AND es.status = $${paramIndex}`;
            params.push(status);
            paramIndex++;
        }

        sql += ` ORDER BY es.created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
        params.push(limit, offset);

        const result = await query(sql, params);

        return {
            success: true,
            subscribers: result.rows,
            total: result.rows.length
        };

    } catch (error) {
        logger.error('Error fetching subscribers:', error);
        return { success: false, error: error.message };
    }
}

module.exports = {
    generateEmailCaptureWidget,
    subscribeEmail,
    getSubscriptionStats,
    getSubscribers
};
