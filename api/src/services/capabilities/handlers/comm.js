/**
 * Communication Capability Handlers
 * Handles webhooks, notifications, and messaging
 */

const axios = require('axios');
const crypto = require('crypto');

class CommHandler {
  async execute(capabilityKey, params, context) {
    const handlers = {
      'comm.webhook.send': () => this.sendWebhook(params, context),
      'comm.webhook.receive': () => this.handleIncomingWebhook(params, context),
      'comm.email.send': () => this.sendEmail(params, context),
      'comm.sms.send': () => this.sendSMS(params, context),
      'comm.push.send': () => this.sendPushNotification(params, context),
      'comm.slack.send': () => this.sendSlackMessage(params, context),
      'comm.discord.send': () => this.sendDiscordMessage(params, context)
    };

    const handler = handlers[capabilityKey];
    if (!handler) {
      throw new Error(`Unknown communication capability: ${capabilityKey}`);
    }

    return await handler();
  }

  async sendWebhook(params, context) {
    const { url, method = 'POST', data, headers = {}, secret, retries = 3, timeout = 30000 } = params;
    if (!url) throw new Error('url is required');

    // Validate URL
    try {
      const parsed = new URL(url);
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        throw new Error('Only HTTP and HTTPS protocols are allowed');
      }
      // Block internal/private IPs
      const blockedHosts = ['localhost', '127.0.0.1', '0.0.0.0', '::1'];
      if (blockedHosts.includes(parsed.hostname)) {
        throw new Error('Cannot send webhooks to localhost');
      }
    } catch (e) {
      if (e.message.includes('localhost')) throw e;
      throw new Error('Invalid URL format');
    }

    // Add signature if secret provided
    const finalHeaders = { ...headers };
    if (secret && data) {
      const payload = typeof data === 'string' ? data : JSON.stringify(data);
      const signature = crypto.createHmac('sha256', secret).update(payload).digest('hex');
      finalHeaders['X-Webhook-Signature'] = `sha256=${signature}`;
      finalHeaders['X-Webhook-Timestamp'] = Date.now().toString();
    }

    // Default content type
    if (!finalHeaders['Content-Type']) {
      finalHeaders['Content-Type'] = 'application/json';
    }

    let lastError;
    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        const response = await axios({
          method,
          url,
          data,
          headers: finalHeaders,
          timeout,
          validateStatus: () => true // Don't throw on any status
        });

        const success = response.status >= 200 && response.status < 300;

        return {
          success,
          statusCode: response.status,
          statusText: response.statusText,
          headers: response.headers,
          data: response.data,
          attempts: attempt
        };
      } catch (error) {
        lastError = error;
        if (attempt < retries) {
          // Wait before retry (exponential backoff)
          await new Promise(r => setTimeout(r, 1000 * Math.pow(2, attempt - 1)));
        }
      }
    }

    return {
      success: false,
      error: lastError.message,
      attempts: retries
    };
  }

  async handleIncomingWebhook(params, context) {
    const { signature, timestamp, payload, secret } = params;

    if (!secret) {
      return { valid: true, note: 'No secret configured, skipping verification' };
    }

    if (!signature || !timestamp || !payload) {
      return { valid: false, error: 'Missing signature, timestamp, or payload' };
    }

    // Check timestamp (reject if older than 5 minutes)
    const webhookTime = parseInt(timestamp);
    const now = Date.now();
    if (Math.abs(now - webhookTime) > 5 * 60 * 1000) {
      return { valid: false, error: 'Webhook timestamp too old' };
    }

    // Verify signature
    const payloadString = typeof payload === 'string' ? payload : JSON.stringify(payload);
    const expectedSignature = crypto.createHmac('sha256', secret).update(payloadString).digest('hex');
    const providedSignature = signature.replace('sha256=', '');

    const valid = crypto.timingSafeEqual(
      Buffer.from(expectedSignature),
      Buffer.from(providedSignature)
    );

    return {
      valid,
      error: valid ? null : 'Invalid signature'
    };
  }

  async sendEmail(params, context) {
    const { to, subject, body, html, from, replyTo, cc, bcc } = params;
    if (!to) throw new Error('to is required');
    if (!subject) throw new Error('subject is required');
    if (!body && !html) throw new Error('body or html is required');

    // This would integrate with the existing email service
    const nodemailer = require('nodemailer');

    // Get SMTP settings from database or environment
    const pool = require('../../../config/database');
    const settingsResult = await pool.query(`
      SELECT value FROM system_settings WHERE key LIKE 'smtp_%'
    `);

    // Build SMTP config from settings
    const smtpConfig = {
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    };

    if (!smtpConfig.host) {
      return {
        success: false,
        error: 'SMTP not configured',
        note: 'Configure SMTP settings in system settings to enable email sending'
      };
    }

    const transporter = nodemailer.createTransport(smtpConfig);

    const mailOptions = {
      from: from || process.env.SMTP_FROM || smtpConfig.auth.user,
      to: Array.isArray(to) ? to.join(', ') : to,
      subject,
      text: body,
      html: html || undefined,
      replyTo,
      cc: cc ? (Array.isArray(cc) ? cc.join(', ') : cc) : undefined,
      bcc: bcc ? (Array.isArray(bcc) ? bcc.join(', ') : bcc) : undefined
    };

    try {
      const info = await transporter.sendMail(mailOptions);
      return {
        success: true,
        messageId: info.messageId,
        accepted: info.accepted,
        rejected: info.rejected
      };
    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  async sendSMS(params, context) {
    // Would integrate with Twilio or similar
    return {
      success: false,
      error: 'SMS sending requires Twilio or similar integration',
      note: 'This capability will be implemented in a future update'
    };
  }

  async sendPushNotification(params, context) {
    // Would integrate with Firebase or similar
    return {
      success: false,
      error: 'Push notifications require Firebase or similar integration',
      note: 'This capability will be implemented in a future update'
    };
  }

  async sendSlackMessage(params, context) {
    const { webhookUrl, text, blocks, channel, username, icon_emoji } = params;
    if (!webhookUrl) throw new Error('webhookUrl is required');
    if (!text && !blocks) throw new Error('text or blocks is required');

    try {
      const payload = {
        text,
        blocks,
        channel,
        username,
        icon_emoji
      };

      const response = await axios.post(webhookUrl, payload, {
        headers: { 'Content-Type': 'application/json' },
        timeout: 10000
      });

      return {
        success: response.status === 200,
        response: response.data
      };
    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  async sendDiscordMessage(params, context) {
    const { webhookUrl, content, embeds, username, avatar_url } = params;
    if (!webhookUrl) throw new Error('webhookUrl is required');
    if (!content && !embeds) throw new Error('content or embeds is required');

    try {
      const payload = {
        content,
        embeds,
        username,
        avatar_url
      };

      const response = await axios.post(webhookUrl, payload, {
        headers: { 'Content-Type': 'application/json' },
        timeout: 10000
      });

      return {
        success: response.status >= 200 && response.status < 300
      };
    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }
}

module.exports = new CommHandler();
