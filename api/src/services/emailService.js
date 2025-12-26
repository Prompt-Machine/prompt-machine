// Email Service
// Handles all email sending functionality with templates
// NOW USES DATABASE-STORED SETTINGS with encrypted passwords

const nodemailer = require('nodemailer');
const path = require('path');
const fs = require('fs').promises;
const { query } = require('../config/database');
const { logger, logEmail } = require('../utils/logger');

// Email transporter configuration
let transporter = null;
let currentSmtpConfig = null;

// Initialize email transporter from database settings
async function initializeEmailTransport() {
    try {
        // Try to get settings from database first
        let config;
        try {
            const emailSettingsService = require('./emailSettingsService');
            const smtpConfig = await emailSettingsService.getSmtpConfig();

            // For port 587, MUST use secure:false (STARTTLS)
            // For port 465, MUST use secure:true (direct SSL)
            // Ignore the stored "secure" setting - it's determined by port number
            const portNum = parseInt(smtpConfig.port) || 587;
            const useSecure = portNum === 465;

            config = {
                host: smtpConfig.host || 'smtp.gmail.com',
                port: portNum,
                secure: useSecure,
                auth: {
                    user: smtpConfig.user,
                    pass: smtpConfig.pass
                },
                name: 'prompt-machine.com',
                tls: {
                    rejectUnauthorized: false
                }
            };

            // Store current config for comparison
            currentSmtpConfig = {
                host: config.host,
                port: config.port,
                user: config.auth.user
            };

            logger.info('Email config loaded from database');
        } catch (dbError) {
            // Fallback to environment variables if database service fails
            logger.warn('Could not load email settings from database, using env vars:', dbError.message);

            const envPort = parseInt(process.env.SMTP_PORT) || 587;
            config = {
                host: process.env.SMTP_HOST || 'smtp.gmail.com',
                port: envPort,
                secure: envPort === 465, // Only use SSL for port 465
                auth: {
                    user: process.env.SMTP_USER,
                    pass: process.env.SMTP_PASS || process.env.SMTP_PASSWORD
                },
                name: 'prompt-machine.com',
                tls: {
                    rejectUnauthorized: false
                }
            };
        }

        // Debug logging (without exposing password)
        logger.info('Email transporter config:', {
            host: config.host,
            port: config.port,
            secure: config.secure,
            user: config.auth.user,
            hasPassword: !!config.auth.pass,
            passwordLength: config.auth.pass ? config.auth.pass.length : 0
        });

        // Only create transporter if credentials are provided
        if (config.auth.user && config.auth.pass) {
            transporter = nodemailer.createTransport(config);

            // Verify transporter configuration
            transporter.verify((error, success) => {
                if (error) {
                    logger.error('Email transporter verification failed:', error);
                } else {
                    logger.info('Email transporter ready');
                }
            });
        } else {
            logger.warn('Email credentials not configured - emails will not be sent');
            transporter = null;
        }
    } catch (error) {
        logger.error('Failed to initialize email transporter:', error);
        logger.warn('Email functionality disabled - application will continue without email support');
        transporter = null;
    }
}

// Reinitialize transporter (called after settings are saved)
async function reinitializeEmailTransport() {
    logger.info('Reinitializing email transporter with new settings...');

    // Close existing transporter if any
    if (transporter) {
        try {
            transporter.close();
        } catch (e) {
            // Ignore close errors
        }
    }

    transporter = null;
    currentSmtpConfig = null;

    // Initialize with new settings
    await initializeEmailTransport();
}

// Initialize on module load (with error handling to prevent app crash)
// Use setTimeout to allow database to be ready
setTimeout(async () => {
    try {
        await initializeEmailTransport();
    } catch (error) {
        logger.error('Email service initialization failed:', error);
        logger.warn('Application starting without email support');
    }
}, 1000);

// Get email template from database
async function getEmailTemplate(templateName) {
    try {
        const result = await query(
            'SELECT * FROM email_templates WHERE name = $1 AND is_active = true',
            [templateName]
        );
        
        return result.rows[0] || null;
    } catch (error) {
        logger.error('Error fetching email template:', error);
        return null;
    }
}

// Replace template variables
function replaceTemplateVariables(template, data) {
    let processedTemplate = template;
    
    // Replace all {{variable}} with data values
    Object.keys(data).forEach(key => {
        const regex = new RegExp(`{{${key}}}`, 'g');
        processedTemplate = processedTemplate.replace(regex, data[key] || '');
    });
    
    // Add default values
    const defaults = {
        siteUrl: process.env.APP_URL || 'https://app.prompt-machine.ca',
        siteName: 'Prompt Machine',
        supportEmail: process.env.SUPPORT_EMAIL || 'support@prompt-machine.ca',
        currentYear: new Date().getFullYear()
    };
    
    Object.keys(defaults).forEach(key => {
        const regex = new RegExp(`{{${key}}}`, 'g');
        processedTemplate = processedTemplate.replace(regex, defaults[key]);
    });
    
    return processedTemplate;
}

// Build HTML email wrapper
function buildEmailHtml(content) {
    return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Prompt Machine</title>
    <style>
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
            line-height: 1.6;
            color: #333;
            margin: 0;
            padding: 0;
            background-color: #f5f5f5;
        }
        .container {
            max-width: 600px;
            margin: 40px auto;
            background-color: #ffffff;
            border-radius: 8px;
            overflow: hidden;
            box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        }
        .header {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            padding: 30px;
            text-align: center;
        }
        .header h1 {
            margin: 0;
            font-size: 28px;
            font-weight: 600;
        }
        .content {
            padding: 40px 30px;
        }
        .content h2 {
            color: #333;
            margin-top: 0;
        }
        .content p {
            margin: 15px 0;
        }
        .button {
            display: inline-block;
            padding: 12px 30px;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white !important;
            text-decoration: none;
            border-radius: 5px;
            margin: 20px 0;
            font-weight: 500;
        }
        .footer {
            background-color: #f8f9fa;
            padding: 20px 30px;
            text-align: center;
            color: #6c757d;
            font-size: 14px;
        }
        .footer a {
            color: #667eea;
            text-decoration: none;
        }
        .divider {
            border-top: 1px solid #e9ecef;
            margin: 30px 0;
        }
        .highlight {
            background-color: #f8f9fa;
            padding: 15px;
            border-left: 4px solid #667eea;
            margin: 20px 0;
        }
        .code {
            font-family: 'Courier New', monospace;
            background-color: #f4f4f4;
            padding: 2px 6px;
            border-radius: 3px;
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>🚀 Prompt Machine</h1>
        </div>
        <div class="content">
            ${content}
        </div>
        <div class="footer">
            <p>© {{currentYear}} Prompt Machine. All rights reserved.</p>
            <p>
                <a href="{{siteUrl}}">Visit Website</a> | 
                <a href="{{siteUrl}}/unsubscribe">Unsubscribe</a> | 
                <a href="mailto:{{supportEmail}}">Contact Support</a>
            </p>
            <p>This email was sent from Prompt Machine</p>
        </div>
    </div>
</body>
</html>
    `;
}

// Main email sending function
async function sendEmail(options) {
    try {
        const {
            to,
            subject,
            html,
            text,
            template,
            data = {},
            attachments = []
        } = options;

        // Get from address from database settings if not explicitly provided
        let from = options.from;
        let fromName = options.fromName;

        if (!from || !fromName) {
            try {
                const emailSettingsService = require('./emailSettingsService');
                const smtpConfig = await emailSettingsService.getSmtpConfig();
                from = from || smtpConfig.fromAddress || smtpConfig.user || process.env.EMAIL_FROM || 'noreply@prompt-machine.ca';
                fromName = fromName || smtpConfig.fromName || process.env.EMAIL_FROM_NAME || 'Prompt Machine';
            } catch (e) {
                from = from || process.env.EMAIL_FROM || 'noreply@prompt-machine.ca';
                fromName = fromName || process.env.EMAIL_FROM_NAME || 'Prompt Machine';
            }
        }

        // Check if transporter is configured
        if (!transporter) {
            logger.warn('Email not sent - transporter not configured:', { to, subject });
            return { success: false, error: 'Email not configured' };
        }
        
        let emailHtml = html;
        let emailText = text;
        
        // Use template if provided
        if (template) {
            const emailTemplate = await getEmailTemplate(template);
            
            if (emailTemplate) {
                emailHtml = replaceTemplateVariables(emailTemplate.html_body, data);
                emailText = replaceTemplateVariables(emailTemplate.text_body || '', data);
            } else {
                logger.error(`Email template '${template}' not found`);
                return { success: false, error: 'Template not found' };
            }
        }
        
        // Wrap HTML in email template
        if (emailHtml) {
            emailHtml = buildEmailHtml(emailHtml);
            emailHtml = replaceTemplateVariables(emailHtml, data);
        }
        
        // Prepare email options
        const mailOptions = {
            from: `${fromName} <${from}>`,
            to,
            subject,
            html: emailHtml,
            text: emailText || 'Please view this email in an HTML-capable email client.',
            attachments,
            replyTo: process.env.EMAIL_REPLY_TO || from,
            headers: {
                'X-Mailer': 'Prompt Machine v3.5.0',
                'X-Priority': '3',
                'Importance': 'Normal'
            }
        };
        
        // Send email
        const info = await transporter.sendMail(mailOptions);
        
        // Log successful email
        logEmail(to, subject, 'sent');
        
        logger.info('Email sent successfully:', {
            to,
            subject,
            messageId: info.messageId,
            response: info.response
        });
        
        return { 
            success: true, 
            messageId: info.messageId,
            response: info.response
        };
        
    } catch (error) {
        // Log failed email
        logEmail(options.to, options.subject, 'failed', error);
        
        logger.error('Email sending failed:', error);
        
        return { 
            success: false, 
            error: error.message 
        };
    }
}

// Send bulk emails (with rate limiting)
async function sendBulkEmails(recipients, options) {
    const results = [];
    const batchSize = 10; // Send 10 emails at a time
    const delay = 1000; // 1 second delay between batches
    
    for (let i = 0; i < recipients.length; i += batchSize) {
        const batch = recipients.slice(i, i + batchSize);
        
        const batchPromises = batch.map(recipient => {
            const emailOptions = {
                ...options,
                to: recipient.email || recipient,
                data: {
                    ...options.data,
                    ...(recipient.data || {})
                }
            };
            
            return sendEmail(emailOptions);
        });
        
        const batchResults = await Promise.allSettled(batchPromises);
        results.push(...batchResults);
        
        // Delay between batches
        if (i + batchSize < recipients.length) {
            await new Promise(resolve => setTimeout(resolve, delay));
        }
    }
    
    return results;
}

// Predefined email functions
const emails = {
    // Send welcome email
    async sendWelcome(user, verificationToken) {
        return sendEmail({
            to: user.email,
            subject: 'Welcome to Prompt Machine!',
            template: 'welcome',
            data: {
                firstName: user.first_name,
                verificationToken,
                verificationUrl: `${process.env.APP_URL}/verify-email/${verificationToken}`
            }
        });
    },
    
    // Send password reset email
    async sendPasswordReset(user, resetToken) {
        return sendEmail({
            to: user.email,
            subject: 'Reset Your Prompt Machine Password',
            template: 'password_reset',
            data: {
                firstName: user.first_name,
                resetToken,
                resetUrl: `${process.env.APP_URL}/reset-password/${resetToken}`
            }
        });
    },
    
    // Send email verification
    async sendEmailVerification(user, verificationToken) {
        return sendEmail({
            to: user.email,
            subject: 'Verify Your Email - Prompt Machine',
            template: 'email_verification',
            data: {
                firstName: user.first_name,
                verificationToken,
                verificationUrl: `${process.env.APP_URL}/verify-email/${verificationToken}`
            }
        });
    },
    
    // Send subscription created
    async sendSubscriptionCreated(user, plan) {
        return sendEmail({
            to: user.email,
            subject: 'Your Prompt Machine Subscription is Active!',
            template: 'subscription_created',
            data: {
                firstName: user.first_name,
                planName: plan.name,
                planPrice: plan.price_monthly || plan.price_yearly,
                planFeatures: plan.features
            }
        });
    },
    
    // Send tool deployed
    async sendToolDeployed(user, tool, deploymentUrl) {
        return sendEmail({
            to: user.email,
            subject: `Your AI Tool "${tool.name}" is Live!`,
            template: 'tool_deployed',
            data: {
                firstName: user.first_name,
                toolName: tool.name,
                toolUrl: deploymentUrl
            }
        });
    },
    
    // Send invoice
    async sendInvoice(user, invoice) {
        return sendEmail({
            to: user.email,
            subject: `Invoice ${invoice.invoice_number} from Prompt Machine`,
            template: 'invoice',
            data: {
                firstName: user.first_name,
                invoiceNumber: invoice.invoice_number,
                amount: invoice.amount,
                currency: invoice.currency,
                dueDate: invoice.due_date,
                pdfUrl: invoice.pdf_url
            }
        });
    },
    
    // Send support ticket update
    async sendTicketUpdate(user, ticket, message) {
        return sendEmail({
            to: user.email,
            subject: `Update on Support Ticket #${ticket.id}`,
            template: 'ticket_update',
            data: {
                firstName: user.first_name,
                ticketId: ticket.id,
                ticketSubject: ticket.subject,
                message,
                ticketUrl: `${process.env.APP_URL}/support/tickets/${ticket.id}`
            }
        });
    },
    
    // Send team invitation
    async sendTeamInvitation(invitee, inviter, client, invitationToken) {
        return sendEmail({
            to: invitee.email || invitee,
            subject: `You've been invited to join ${client.name} on Prompt Machine`,
            template: 'team_invitation',
            data: {
                inviterName: `${inviter.first_name} ${inviter.last_name}`,
                clientName: client.name,
                invitationUrl: `${process.env.APP_URL}/accept-invitation/${invitationToken}`
            }
        });
    },
    
    // Send payment failed notification
    async sendPaymentFailed(user, amount, reason) {
        return sendEmail({
            to: user.email,
            subject: 'Payment Failed - Action Required',
            template: 'payment_failed',
            data: {
                firstName: user.first_name,
                amount,
                reason,
                updatePaymentUrl: `${process.env.APP_URL}/billing/payment-methods`
            }
        });
    },
    
    // Send trial ending reminder
    async sendTrialEnding(user, daysRemaining) {
        return sendEmail({
            to: user.email,
            subject: `Your Prompt Machine Trial Ends in ${daysRemaining} Days`,
            template: 'trial_ending',
            data: {
                firstName: user.first_name,
                daysRemaining,
                upgradeUrl: `${process.env.APP_URL}/billing/upgrade`
            }
        });
    }
};

// Export functions
module.exports = {
    sendEmail,
    sendBulkEmails,
    ...emails,
    initializeEmailTransport,
    reinitializeEmailTransport
};
