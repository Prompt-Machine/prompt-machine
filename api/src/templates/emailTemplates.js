// Email Templates
// Pre-designed email templates for various notifications

const emailTemplates = {
    // Welcome email for new users
    welcome: {
        subject: 'Welcome to Prompt Machine!',
        html: (data) => `
            <!DOCTYPE html>
            <html>
            <head>
                <style>
                    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                    .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
                    .content { background: white; padding: 30px; border: 1px solid #ddd; border-radius: 0 0 10px 10px; }
                    .button { display: inline-block; padding: 12px 30px; background: #667eea; color: white; text-decoration: none; border-radius: 5px; margin: 20px 0; }
                    .footer { text-align: center; padding: 20px; color: #666; font-size: 12px; }
                </style>
            </head>
            <body>
                <div class="container">
                    <div class="header">
                        <h1>Welcome to Prompt Machine!</h1>
                    </div>
                    <div class="content">
                        <h2>Hi ${data.firstName}!</h2>
                        <p>Thank you for joining Prompt Machine. We're excited to have you on board!</p>
                        <p>With Prompt Machine, you can:</p>
                        <ul>
                            <li>Create AI-powered tools in minutes</li>
                            <li>Deploy them to custom subdomains</li>
                            <li>Share them with the world</li>
                            <li>Monetize your creations</li>
                        </ul>
                        ${data.verificationUrl ? `
                        <p><strong>Please verify your email address to get started:</strong></p>
                        <center>
                            <a href="${data.verificationUrl}" class="button">Verify Email Address</a>
                        </center>
                        ` : ''}
                        <p>Get started by creating your first AI tool:</p>
                        <center>
                            <a href="${data.appUrl}/user/create-tool.html" class="button">Create Your First Tool</a>
                        </center>
                        <p>If you have any questions, feel free to reach out to our support team.</p>
                        <p>Best regards,<br>The Prompt Machine Team</p>
                    </div>
                    <div class="footer">
                        <p>© 2024 Prompt Machine. All rights reserved.</p>
                        <p>You received this email because you signed up for Prompt Machine.</p>
                    </div>
                </div>
            </body>
            </html>
        `,
        text: (data) => `
Welcome to Prompt Machine!

Hi ${data.firstName}!

Thank you for joining Prompt Machine. We're excited to have you on board!

With Prompt Machine, you can:
- Create AI-powered tools in minutes
- Deploy them to custom subdomains
- Share them with the world
- Monetize your creations

${data.verificationUrl ? `Please verify your email address: ${data.verificationUrl}` : ''}

Get started by creating your first AI tool: ${data.appUrl}/user/create-tool.html

If you have any questions, feel free to reach out to our support team.

Best regards,
The Prompt Machine Team
        `
    },

    // Password reset email
    password_reset: {
        subject: 'Reset Your Password - Prompt Machine',
        html: (data) => `
            <!DOCTYPE html>
            <html>
            <head>
                <style>
                    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                    .header { background: #f8f9fa; padding: 20px; text-align: center; border-radius: 10px 10px 0 0; }
                    .content { background: white; padding: 30px; border: 1px solid #ddd; border-radius: 0 0 10px 10px; }
                    .button { display: inline-block; padding: 12px 30px; background: #667eea; color: white; text-decoration: none; border-radius: 5px; margin: 20px 0; }
                    .warning { background: #fff3cd; border-left: 4px solid #ffc107; padding: 10px; margin: 20px 0; }
                </style>
            </head>
            <body>
                <div class="container">
                    <div class="header">
                        <h1>Password Reset Request</h1>
                    </div>
                    <div class="content">
                        <h2>Hi ${data.firstName},</h2>
                        <p>We received a request to reset your password for your Prompt Machine account.</p>
                        <p>Click the button below to reset your password:</p>
                        <center>
                            <a href="${data.resetUrl}" class="button">Reset Password</a>
                        </center>
                        <div class="warning">
                            <strong>Important:</strong> This link will expire in 1 hour for security reasons.
                        </div>
                        <p>If you didn't request this password reset, please ignore this email or contact support if you have concerns.</p>
                        <p>Best regards,<br>The Prompt Machine Team</p>
                    </div>
                </div>
            </body>
            </html>
        `,
        text: (data) => `
Password Reset Request

Hi ${data.firstName},

We received a request to reset your password for your Prompt Machine account.

Click this link to reset your password: ${data.resetUrl}

Important: This link will expire in 1 hour for security reasons.

If you didn't request this password reset, please ignore this email or contact support if you have concerns.

Best regards,
The Prompt Machine Team
        `
    },

    // Subscription created
    subscription_created: {
        subject: 'Subscription Activated - Prompt Machine',
        html: (data) => `
            <!DOCTYPE html>
            <html>
            <head>
                <style>
                    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                    .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
                    .content { background: white; padding: 30px; border: 1px solid #ddd; border-radius: 0 0 10px 10px; }
                    .plan-box { background: #f8f9fa; padding: 20px; border-radius: 5px; margin: 20px 0; }
                    .button { display: inline-block; padding: 12px 30px; background: #667eea; color: white; text-decoration: none; border-radius: 5px; margin: 20px 0; }
                </style>
            </head>
            <body>
                <div class="container">
                    <div class="header">
                        <h1>🎉 Subscription Activated!</h1>
                    </div>
                    <div class="content">
                        <h2>Hi ${data.firstName},</h2>
                        <p>Congratulations! Your subscription has been successfully activated.</p>
                        
                        <div class="plan-box">
                            <h3>Your Plan Details:</h3>
                            <p><strong>Plan:</strong> ${data.planName}</p>
                            <p><strong>Price:</strong> $${data.price}/${data.billingCycle}</p>
                            <p><strong>Next billing date:</strong> ${data.nextBillingDate}</p>
                        </div>
                        
                        <p>You now have access to all the premium features. Start creating amazing AI tools!</p>
                        
                        <center>
                            <a href="${data.appUrl}/user/dashboard.html" class="button">Go to Dashboard</a>
                        </center>
                        
                        <p>Thank you for choosing Prompt Machine!</p>
                        <p>Best regards,<br>The Prompt Machine Team</p>
                    </div>
                </div>
            </body>
            </html>
        `,
        text: (data) => `
Subscription Activated!

Hi ${data.firstName},

Congratulations! Your subscription has been successfully activated.

Your Plan Details:
- Plan: ${data.planName}
- Price: $${data.price}/${data.billingCycle}
- Next billing date: ${data.nextBillingDate}

You now have access to all the premium features. Start creating amazing AI tools!

Go to Dashboard: ${data.appUrl}/user/dashboard.html

Thank you for choosing Prompt Machine!

Best regards,
The Prompt Machine Team
        `
    },

    // Tool deployed
    tool_deployed: {
        subject: 'Your Tool is Live! - Prompt Machine',
        html: (data) => `
            <!DOCTYPE html>
            <html>
            <head>
                <style>
                    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                    .header { background: #28a745; color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
                    .content { background: white; padding: 30px; border: 1px solid #ddd; border-radius: 0 0 10px 10px; }
                    .url-box { background: #f8f9fa; padding: 15px; border-left: 4px solid #28a745; margin: 20px 0; word-break: break-all; }
                    .button { display: inline-block; padding: 12px 30px; background: #28a745; color: white; text-decoration: none; border-radius: 5px; margin: 20px 0; }
                </style>
            </head>
            <body>
                <div class="container">
                    <div class="header">
                        <h1>🚀 Your Tool is Live!</h1>
                    </div>
                    <div class="content">
                        <h2>Hi ${data.firstName},</h2>
                        <p>Great news! Your tool "<strong>${data.toolName}</strong>" has been successfully deployed.</p>
                        
                        <div class="url-box">
                            <strong>Your tool is now live at:</strong><br>
                            <a href="${data.toolUrl}">${data.toolUrl}</a>
                        </div>
                        
                        <p>Share this URL with anyone who wants to use your tool. They can access it directly without needing an account!</p>
                        
                        <center>
                            <a href="${data.toolUrl}" class="button">View Your Tool</a>
                        </center>
                        
                        <p><strong>What's next?</strong></p>
                        <ul>
                            <li>Share your tool on social media</li>
                            <li>Track usage analytics in your dashboard</li>
                            <li>Consider listing it in our marketplace</li>
                        </ul>
                        
                        <p>Congratulations on your deployment!</p>
                        <p>Best regards,<br>The Prompt Machine Team</p>
                    </div>
                </div>
            </body>
            </html>
        `,
        text: (data) => `
Your Tool is Live!

Hi ${data.firstName},

Great news! Your tool "${data.toolName}" has been successfully deployed.

Your tool is now live at: ${data.toolUrl}

Share this URL with anyone who wants to use your tool. They can access it directly without needing an account!

What's next?
- Share your tool on social media
- Track usage analytics in your dashboard
- Consider listing it in our marketplace

Congratulations on your deployment!

Best regards,
The Prompt Machine Team
        `
    },

    // Team invitation
    team_invitation: {
        subject: 'You\'ve been invited to join a team - Prompt Machine',
        html: (data) => `
            <!DOCTYPE html>
            <html>
            <head>
                <style>
                    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                    .header { background: #007bff; color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
                    .content { background: white; padding: 30px; border: 1px solid #ddd; border-radius: 0 0 10px 10px; }
                    .button { display: inline-block; padding: 12px 30px; background: #007bff; color: white; text-decoration: none; border-radius: 5px; margin: 20px 0; }
                    .info-box { background: #e7f3ff; padding: 15px; border-radius: 5px; margin: 20px 0; }
                </style>
            </head>
            <body>
                <div class="container">
                    <div class="header">
                        <h1>Team Invitation</h1>
                    </div>
                    <div class="content">
                        <h2>You're Invited!</h2>
                        <p>${data.inviterName} has invited you to join the team for <strong>${data.clientName}</strong> on Prompt Machine.</p>
                        
                        <div class="info-box">
                            <p><strong>Your Role:</strong> ${data.role}</p>
                            <p><strong>Organization:</strong> ${data.clientName}</p>
                        </div>
                        
                        <p>As a team member, you'll be able to collaborate on AI tools and share resources.</p>
                        
                        <center>
                            <a href="${data.invitationUrl}" class="button">Accept Invitation</a>
                        </center>
                        
                        <p><small>This invitation will expire in 7 days. If you have any questions, please contact ${data.inviterName} or our support team.</small></p>
                        
                        <p>Best regards,<br>The Prompt Machine Team</p>
                    </div>
                </div>
            </body>
            </html>
        `,
        text: (data) => `
Team Invitation

You're Invited!

${data.inviterName} has invited you to join the team for ${data.clientName} on Prompt Machine.

Your Role: ${data.role}
Organization: ${data.clientName}

As a team member, you'll be able to collaborate on AI tools and share resources.

Accept Invitation: ${data.invitationUrl}

This invitation will expire in 7 days. If you have any questions, please contact ${data.inviterName} or our support team.

Best regards,
The Prompt Machine Team
        `
    }
};

module.exports = emailTemplates;
