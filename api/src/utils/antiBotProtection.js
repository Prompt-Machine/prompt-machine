// Anti-Bot Protection Utilities
// Multiple layers of protection against fake signups and bots

const { logger } = require('./logger');

// Common disposable/temporary email domains
// This list blocks throwaway emails often used by spammers and bots
const DISPOSABLE_EMAIL_DOMAINS = new Set([
    // Popular disposable email services
    '10minutemail.com', '10minutemail.net', '10minmail.com',
    'guerrillamail.com', 'guerrillamail.org', 'guerrillamail.net', 'guerrillamail.biz',
    'guerrillamail.de', 'grr.la', 'sharklasers.com', 'guerrillamailblock.com',
    'mailinator.com', 'mailinator.net', 'mailinator.org', 'mailinator2.com',
    'mailinater.com', 'mailinator.us',
    'tempmail.com', 'tempmail.net', 'temp-mail.org', 'temp-mail.io',
    'throwaway.email', 'throwawaymail.com',
    'fakeinbox.com', 'fakemailgenerator.com',
    'getnada.com', 'nada.email',
    'maildrop.cc', 'mailnesia.com',
    'yopmail.com', 'yopmail.fr', 'yopmail.net',
    'trashmail.com', 'trashmail.net', 'trashmail.org', 'trashmail.me',
    'dispostable.com', 'disposableemailaddresses.com',
    'mailcatch.com', 'meltmail.com',
    'mintemail.com', 'mt2009.com',
    'mytrashmail.com', 'thankyou2010.com',
    'spam4.me', 'spamgourmet.com',
    'tempinbox.com', 'tempr.email', 'tempmailaddress.com',
    'emailondeck.com', 'anonymbox.com',
    'getairmail.com', 'discard.email',
    'discardmail.com', 'spamfree24.org',
    'mailslite.com', 'inboxalias.com',
    'jetable.org', 'link2mail.net',
    'mailexpire.com', 'mailmoat.com',
    'mailnull.com', 'mailscrap.com',
    'mailzilla.com', 'mezimages.net',
    'mmmmail.com', 'mobi.web.id',
    'myspaceinc.com', 'myspaceinc.net',
    'notmailinator.com', 'nowmymail.com',
    'nurfuerspam.de', 'obobbo.com',
    'oneoffemail.com', 'onewaymail.com',
    'otherinbox.com', 'owlpic.com',
    'pjjkp.com', 'politikerclub.de',
    'pookmail.com', 'privacy.net',
    'proxymail.eu', 'rcpt.at',
    'rejectmail.com', 'rklips.com',
    'rmqkr.net', 'rppkn.com',
    'safersignup.de', 'safetymail.info',
    'sandelf.de', 'saynotospams.com',
    'selfdestructingmail.com', 'sendspamhere.com',
    'shiftmail.com', 'shortmail.net',
    'sibmail.com', 'sinnlos-mail.de',
    'siteposter.net', 'smellfear.com',
    'snakemail.com', 'sneakemail.com',
    'sofort-mail.de', 'sogetthis.com',
    'soodonims.com', 'spam.la',
    'spamavert.com', 'spambob.com',
    'spambob.net', 'spambob.org',
    'spambog.com', 'spambog.de',
    'spambog.ru', 'spambox.info',
    'spambox.irishspringrealty.com', 'spambox.us',
    'spamcannon.com', 'spamcannon.net',
    'spamcero.com', 'spamcon.org',
    'spamcorptastic.com', 'spamcowboy.com',
    'spamcowboy.net', 'spamcowboy.org',
    'spamday.com', 'spamex.com',
    'spamfree.eu', 'spamfree24.com',
    'spamfree24.de', 'spamfree24.info',
    'spamhole.com', 'spamify.com',
    'spaminator.de', 'spamkill.info',
    'spaml.com', 'spaml.de',
    'spammotel.com', 'spamobox.com',
    'spamoff.de', 'spamsalad.in',
    'spamslicer.com', 'spamspot.com',
    'spamstack.net', 'spamthis.co.uk',
    'spamthisplease.com', 'spamtrail.com',
    'spamtroll.net', 'supergreatmail.com',
    'supermailer.jp', 'suremail.info',
    'teleworm.com', 'teleworm.us',
    'tempail.com', 'tempalias.com',
    'tempe-mail.com', 'tempemail.biz',
    'tempemail.com', 'tempemail.net',
    'tempmaildemo.com', 'tempmailer.com',
    'tempomail.fr', 'temporarily.de',
    'temporarioemail.com.br', 'temporaryemail.net',
    'temporaryforwarding.com', 'temporaryinbox.com',
    'thanksnospam.info', 'thankyou2010.com',
    'thisisnotmyrealemail.com', 'throam.com',
    'throwawayemailaddress.com', 'tilien.com',
    'tmailinator.com', 'tradermail.info',
    'trash-amil.com', 'trash-mail.at',
    'trash-mail.com', 'trash-mail.de',
    'trash2009.com', 'trashemail.de',
    'trashmail.at', 'trashmail.ws',
    'trashmailer.com', 'trashymail.com',
    'trashymail.net', 'trbvm.com',
    'wegwerfmail.de', 'wegwerfmail.net',
    'wegwerfmail.org', 'wetrainbayarea.com',
    'wh4f.org', 'whyspam.me',
    'willhackforfood.biz', 'willselfdestruct.com',
    'winemaven.info', 'wronghead.com',
    'wuzup.net', 'wuzupmail.net',
    'wwwnew.eu', 'xagloo.com',
    'xemaps.com', 'xents.com',
    'xmaily.com', 'xoxy.net',
    'yep.it', 'yogamaven.com',
    'yuurok.com', 'zehnminutenmail.de',
    'zippymail.info', 'zoaxe.com',
    'zoemail.org', 'mailsac.com',
    'mohmal.com', 'crazymailing.com',
    'tempsky.com', 'burnermail.io'
]);

/**
 * Check if an email domain is a known disposable email provider
 * @param {string} email - The email address to check
 * @returns {boolean} - True if disposable, false otherwise
 */
function isDisposableEmail(email) {
    if (!email || typeof email !== 'string') return false;

    const domain = email.toLowerCase().split('@')[1];
    if (!domain) return false;

    return DISPOSABLE_EMAIL_DOMAINS.has(domain);
}

/**
 * Validate honeypot field - should be empty if submitted by human
 * @param {string} honeypotValue - The value of the honeypot field
 * @returns {boolean} - True if valid (empty), false if bot detected
 */
function validateHoneypot(honeypotValue) {
    // Honeypot should be empty - bots often fill all fields
    return !honeypotValue || honeypotValue.trim() === '';
}

/**
 * Validate form submission timing
 * Forms submitted too quickly are likely bots
 * @param {number} formLoadTime - Timestamp when form was loaded (ms)
 * @param {number} submitTime - Timestamp when form was submitted (ms)
 * @param {number} minSeconds - Minimum seconds required (default: 3)
 * @returns {boolean} - True if valid timing, false if too fast
 */
function validateSubmissionTiming(formLoadTime, submitTime, minSeconds = 3) {
    if (!formLoadTime || !submitTime) return true; // Skip if not provided

    const elapsedSeconds = (submitTime - formLoadTime) / 1000;
    return elapsedSeconds >= minSeconds;
}

/**
 * Comprehensive bot detection check
 * Now checks feature flags from database to determine which protections are enabled
 * @param {Object} params - Check parameters
 * @param {string} params.email - Email address
 * @param {string} params.honeypot - Honeypot field value
 * @param {number} params.formLoadTime - When form was loaded
 * @param {number} params.submitTime - When form was submitted
 * @returns {Promise<Object>} - { isBot: boolean, reason: string|null }
 */
async function detectBot({ email, honeypot, formLoadTime, submitTime }) {
    // Load feature flags from database
    let honeypotEnabled = true;
    let disposableEmailEnabled = true;
    let timingEnabled = true;
    let timingMinSeconds = 2;

    try {
        const securitySettings = require('../services/securitySettingsService');
        honeypotEnabled = await securitySettings.isFeatureEnabled('honeypot');
        disposableEmailEnabled = await securitySettings.isFeatureEnabled('disposable_email');
        timingEnabled = await securitySettings.isFeatureEnabled('timing_validation');
        const timingSettings = await securitySettings.getTimingSettings();
        timingMinSeconds = timingSettings.minSeconds || 2;
    } catch (e) {
        // If service unavailable, use defaults (all enabled)
        logger.debug('Could not load security settings, using defaults');
    }

    // Check honeypot (if enabled)
    if (honeypotEnabled && !validateHoneypot(honeypot)) {
        logger.warn('Bot detected: Honeypot field filled', { email });
        return { isBot: true, reason: 'honeypot' };
    }

    // Check disposable email (if enabled)
    if (disposableEmailEnabled && isDisposableEmail(email)) {
        logger.warn('Registration blocked: Disposable email', { email });
        return { isBot: true, reason: 'disposable_email' };
    }

    // Check submission timing (if enabled)
    if (timingEnabled && !validateSubmissionTiming(formLoadTime, submitTime, timingMinSeconds)) {
        logger.warn('Bot detected: Form submitted too quickly', {
            email,
            elapsed: submitTime - formLoadTime,
            minRequired: timingMinSeconds
        });
        return { isBot: true, reason: 'too_fast' };
    }

    return { isBot: false, reason: null };
}

/**
 * Get user-friendly error message for bot detection reason
 * @param {string} reason - The bot detection reason
 * @returns {string} - User-friendly message
 */
function getBotErrorMessage(reason) {
    switch (reason) {
        case 'honeypot':
            return 'Registration failed. Please try again.';
        case 'disposable_email':
            return 'Temporary or disposable email addresses are not allowed. Please use a permanent email address.';
        case 'too_fast':
            return 'Please take your time filling out the form and try again.';
        case 'rate_limit':
            return 'Too many registration attempts. Please try again later.';
        default:
            return 'Registration failed. Please try again.';
    }
}

/**
 * Verify reCAPTCHA token with Google
 * Checks if reCAPTCHA is enabled and validates token with appropriate threshold for v3
 * @param {string} token - The reCAPTCHA response token from frontend
 * @param {string} remoteIp - The user's IP address (optional)
 * @returns {Promise<{success: boolean, score?: number, error?: string}>}
 */
async function verifyRecaptcha(token, remoteIp = null) {
    // Check if reCAPTCHA is enabled and get settings from database
    let secretKey;
    let recaptchaEnabled = false;
    let recaptchaVersion = 'v2_invisible';
    let v3Threshold = 0.5;

    try {
        const securitySettings = require('../services/securitySettingsService');
        recaptchaEnabled = await securitySettings.isFeatureEnabled('recaptcha');

        // If not enabled, skip verification
        if (!recaptchaEnabled) {
            logger.debug('reCAPTCHA is disabled, skipping verification');
            return { success: true, skipped: true, reason: 'disabled' };
        }

        secretKey = await securitySettings.getRecaptchaSecretKey();
        recaptchaVersion = await securitySettings.getRecaptchaVersion();
        v3Threshold = await securitySettings.getRecaptchaV3Threshold();
    } catch (e) {
        // Fall back to environment variable
        secretKey = process.env.RECAPTCHA_SECRET_KEY;
    }

    // If reCAPTCHA is not configured, skip verification
    if (!secretKey) {
        logger.debug('reCAPTCHA secret key not configured, skipping verification');
        return { success: true, skipped: true };
    }

    // If no token provided but reCAPTCHA is configured, fail
    if (!token) {
        return { success: false, error: 'reCAPTCHA token missing' };
    }

    try {
        const https = require('https');
        const querystring = require('querystring');

        const postData = querystring.stringify({
            secret: secretKey,
            response: token,
            ...(remoteIp && { remoteip: remoteIp })
        });

        return new Promise((resolve) => {
            const req = https.request({
                hostname: 'www.google.com',
                path: '/recaptcha/api/siteverify',
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'Content-Length': Buffer.byteLength(postData)
                },
                timeout: 5000
            }, (res) => {
                let data = '';
                res.on('data', chunk => data += chunk);
                res.on('end', () => {
                    try {
                        const result = JSON.parse(data);
                        if (result.success) {
                            // For v3, check the score against threshold
                            if (recaptchaVersion === 'v3' && result.score !== undefined) {
                                if (result.score < v3Threshold) {
                                    logger.warn('reCAPTCHA v3 score below threshold', {
                                        score: result.score,
                                        threshold: v3Threshold,
                                        action: result.action
                                    });
                                    resolve({
                                        success: false,
                                        error: 'Score too low',
                                        score: result.score,
                                        threshold: v3Threshold
                                    });
                                    return;
                                }
                            }

                            logger.info('reCAPTCHA verification passed', {
                                version: recaptchaVersion,
                                score: result.score,
                                action: result.action
                            });
                            resolve({
                                success: true,
                                score: result.score,
                                action: result.action
                            });
                        } else {
                            logger.warn('reCAPTCHA verification failed', {
                                errors: result['error-codes']
                            });
                            resolve({
                                success: false,
                                error: 'reCAPTCHA verification failed',
                                errorCodes: result['error-codes']
                            });
                        }
                    } catch (e) {
                        resolve({ success: false, error: 'Invalid reCAPTCHA response' });
                    }
                });
            });

            req.on('error', (e) => {
                logger.error('reCAPTCHA verification request failed:', e);
                // On network error, allow the request to proceed (fail open)
                resolve({ success: true, skipped: true, reason: 'network_error' });
            });

            req.on('timeout', () => {
                req.destroy();
                // On timeout, allow the request to proceed (fail open)
                resolve({ success: true, skipped: true, reason: 'timeout' });
            });

            req.write(postData);
            req.end();
        });
    } catch (error) {
        logger.error('reCAPTCHA verification error:', error);
        // On error, allow the request to proceed (fail open)
        return { success: true, skipped: true, reason: 'error' };
    }
}

module.exports = {
    isDisposableEmail,
    validateHoneypot,
    validateSubmissionTiming,
    detectBot,
    getBotErrorMessage,
    verifyRecaptcha,
    DISPOSABLE_EMAIL_DOMAINS
};
