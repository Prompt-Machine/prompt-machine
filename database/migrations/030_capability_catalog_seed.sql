-- =====================================================
-- CAPABILITY CATALOG SEED DATA
-- Migration: 030_capability_catalog_seed.sql
-- Description: Seeds all available capabilities
-- =====================================================

-- Clear existing capabilities for clean seed
DELETE FROM capabilities WHERE 1=1;

-- =====================================================
-- CATEGORY: storage - Data & Storage
-- =====================================================

INSERT INTO capabilities (capability_key, category_key, name, description, risk_level, auto_approve, default_rate_limit, credits_per_call, handler_type, requires_conditions) VALUES
('storage.user.keyvalue', 'storage', 'User Key-Value Storage', 'Simple key-value storage scoped to each user', 'low', true, '1000/hour', 0, 'internal', '[]'),
('storage.user.documents', 'storage', 'User Document Storage', 'JSON document storage with collections per user', 'low', true, '500/hour', 0, 'internal', '[]'),
('storage.user.files', 'storage', 'User File Storage', 'Upload and manage files (images, PDFs, etc.)', 'low', true, '100/hour', 0, 'internal', '[]'),
('storage.tool.shared', 'storage', 'Shared Tool Data', 'Data shared across all users of a tool (leaderboards, etc.)', 'low', true, '500/hour', 0, 'internal', '[]'),
('storage.tool.config', 'storage', 'Tool Configuration', 'Store tool-level configuration and settings', 'low', true, '100/hour', 0, 'internal', '[]'),
('storage.session', 'storage', 'Session Storage', 'Temporary session data that expires', 'low', true, '1000/hour', 0, 'internal', '[]'),
('storage.cache', 'storage', 'Cache Storage', 'Cached data with configurable TTL', 'low', true, '2000/hour', 0, 'internal', '[]');

-- =====================================================
-- CATEGORY: dns - DNS & Network
-- =====================================================

INSERT INTO capabilities (capability_key, category_key, name, description, risk_level, auto_approve, default_rate_limit, credits_per_call, handler_type, requires_conditions) VALUES
('dns.lookup.mx', 'dns', 'MX Record Lookup', 'Look up mail exchanger records for a domain', 'low', true, '1000/hour', 0, 'internal', '[]'),
('dns.lookup.txt', 'dns', 'TXT Record Lookup', 'Look up TXT records (SPF, DKIM, DMARC, etc.)', 'low', true, '1000/hour', 0, 'internal', '[]'),
('dns.lookup.a', 'dns', 'A/AAAA Record Lookup', 'Look up IPv4 and IPv6 address records', 'low', true, '1000/hour', 0, 'internal', '[]'),
('dns.lookup.ptr', 'dns', 'PTR Record Lookup', 'Reverse DNS lookup for IP addresses', 'low', true, '1000/hour', 0, 'internal', '[]'),
('dns.lookup.caa', 'dns', 'CAA Record Lookup', 'Certificate Authority Authorization records', 'low', true, '1000/hour', 0, 'internal', '[]'),
('dns.lookup.ns', 'dns', 'NS Record Lookup', 'Nameserver records for a domain', 'low', true, '1000/hour', 0, 'internal', '[]'),
('dns.lookup.soa', 'dns', 'SOA Record Lookup', 'Start of Authority records', 'low', true, '1000/hour', 0, 'internal', '[]'),
('dns.lookup.srv', 'dns', 'SRV Record Lookup', 'Service location records', 'low', true, '1000/hour', 0, 'internal', '[]'),
('dns.lookup.dkim', 'dns', 'DKIM Record Lookup', 'DKIM public key records with selector', 'low', true, '1000/hour', 0, 'internal', '[]'),
('dns.lookup.spf', 'dns', 'SPF Record Lookup', 'SPF record with validation', 'low', true, '1000/hour', 0, 'internal', '[]'),
('dns.lookup.dmarc', 'dns', 'DMARC Record Lookup', 'DMARC policy records', 'low', true, '1000/hour', 0, 'internal', '[]'),
('dns.lookup.bimi', 'dns', 'BIMI Record Lookup', 'Brand Indicators for Message Identification', 'low', true, '1000/hour', 0, 'internal', '[]'),
('network.whois', 'dns', 'WHOIS Lookup', 'Domain registration information', 'low', true, '100/hour', 0, 'internal', '[]'),
('network.geoip', 'dns', 'IP Geolocation', 'Geographic location of IP addresses', 'low', true, '500/hour', 0, 'internal', '[]'),
('network.ssl.check', 'dns', 'SSL Certificate Check', 'Validate SSL/TLS certificates', 'low', true, '200/hour', 0, 'internal', '[]'),
('network.http.get', 'dns', 'HTTP GET Request', 'Make external HTTP GET requests', 'low', true, '500/hour', 0, 'internal', '[]'),
('network.http.post', 'dns', 'HTTP POST Request', 'Make external HTTP POST requests', 'low', true, '500/hour', 0, 'internal', '[]'),
('network.ping', 'dns', 'Ping/Latency Check', 'ICMP ping for latency measurement', 'medium', true, '100/hour', 0, 'internal', '["rate_limit"]'),
('network.port.check', 'dns', 'Port Availability Check', 'Check if ports are open (safe ports only)', 'medium', true, '100/hour', 0, 'internal', '["rate_limit", "safe_ports_only"]'),
('network.traceroute', 'dns', 'Traceroute', 'Network path tracing', 'medium', true, '50/hour', 0, 'internal', '["rate_limit"]');

-- =====================================================
-- CATEGORY: smtp - Email & SMTP
-- =====================================================

INSERT INTO capabilities (capability_key, category_key, name, description, risk_level, auto_approve, default_rate_limit, credits_per_call, handler_type, requires_conditions) VALUES
('smtp.test.connection', 'smtp', 'SMTP Connection Test', 'Test SMTP server connectivity', 'medium', true, '50/hour', 1, 'internal', '["domain_verification", "rate_limit"]'),
('smtp.test.auth', 'smtp', 'SMTP Auth Test', 'Test SMTP authentication mechanisms', 'medium', true, '50/hour', 1, 'internal', '["domain_verification", "rate_limit"]'),
('smtp.test.tls', 'smtp', 'SMTP TLS Test', 'Test STARTTLS and SSL/TLS support', 'medium', true, '50/hour', 1, 'internal', '["domain_verification", "rate_limit"]'),
('smtp.test.relay', 'smtp', 'Open Relay Test', 'Safely test for open relay (own domains only)', 'medium', true, '20/hour', 2, 'internal', '["domain_verification", "rate_limit"]'),
('smtp.test.deliverability', 'smtp', 'Deliverability Test', 'Test email deliverability factors', 'medium', true, '20/hour', 2, 'internal', '["domain_verification", "rate_limit"]');

-- =====================================================
-- CATEGORY: ai - AI & ML Services
-- =====================================================

INSERT INTO capabilities (capability_key, category_key, name, description, risk_level, auto_approve, default_rate_limit, credits_per_call, handler_type, requires_conditions) VALUES
('ai.text.generate', 'ai', 'Text Generation', 'Generate text using AI models (Claude, GPT)', 'low', true, '100/hour', 5, 'internal', '["credit_balance"]'),
('ai.text.summarize', 'ai', 'Text Summarization', 'Summarize long text content', 'low', true, '100/hour', 3, 'internal', '["credit_balance"]'),
('ai.text.translate', 'ai', 'Text Translation', 'Translate text between languages', 'low', true, '200/hour', 2, 'internal', '["credit_balance"]'),
('ai.text.sentiment', 'ai', 'Sentiment Analysis', 'Analyze sentiment of text', 'low', true, '500/hour', 1, 'internal', '["credit_balance"]'),
('ai.text.extract', 'ai', 'Entity Extraction', 'Extract structured data from text', 'low', true, '200/hour', 2, 'internal', '["credit_balance"]'),
('ai.text.embeddings', 'ai', 'Text Embeddings', 'Generate vector embeddings for text', 'low', true, '500/hour', 1, 'internal', '["credit_balance"]'),
('ai.text.classify', 'ai', 'Text Classification', 'Classify text into categories', 'low', true, '500/hour', 1, 'internal', '["credit_balance"]'),
('ai.text.moderate', 'ai', 'Content Moderation', 'Check content for policy violations', 'low', true, '500/hour', 1, 'internal', '[]'),
('ai.image.generate', 'ai', 'Image Generation', 'Generate images from text prompts', 'low', true, '20/hour', 10, 'internal', '["credit_balance"]'),
('ai.image.analyze', 'ai', 'Image Analysis', 'Analyze and describe images', 'low', true, '100/hour', 3, 'internal', '["credit_balance"]'),
('ai.image.ocr', 'ai', 'OCR Text Extraction', 'Extract text from images', 'low', true, '100/hour', 2, 'internal', '["credit_balance"]'),
('ai.speech.tts', 'ai', 'Text-to-Speech', 'Convert text to spoken audio', 'low', true, '50/hour', 5, 'internal', '["credit_balance"]'),
('ai.speech.stt', 'ai', 'Speech-to-Text', 'Transcribe audio to text', 'low', true, '50/hour', 5, 'internal', '["credit_balance"]'),
('ai.code.generate', 'ai', 'Code Generation', 'Generate code from descriptions', 'low', true, '100/hour', 5, 'internal', '["credit_balance"]'),
('ai.code.explain', 'ai', 'Code Explanation', 'Explain what code does', 'low', true, '200/hour', 2, 'internal', '["credit_balance"]'),
('ai.code.review', 'ai', 'Code Review', 'Review code for issues', 'low', true, '100/hour', 3, 'internal', '["credit_balance"]');

-- =====================================================
-- CATEGORY: process - Data Processing
-- =====================================================

INSERT INTO capabilities (capability_key, category_key, name, description, risk_level, auto_approve, default_rate_limit, credits_per_call, handler_type, requires_conditions) VALUES
('process.pdf.generate', 'process', 'PDF Generation', 'Generate PDFs from HTML or data', 'low', true, '100/hour', 1, 'internal', '[]'),
('process.pdf.parse', 'process', 'PDF Parsing', 'Extract data from PDF files', 'low', true, '100/hour', 1, 'internal', '[]'),
('process.pdf.merge', 'process', 'PDF Merge', 'Merge multiple PDFs into one', 'low', true, '50/hour', 1, 'internal', '[]'),
('process.pdf.split', 'process', 'PDF Split', 'Split PDF into multiple files', 'low', true, '50/hour', 1, 'internal', '[]'),
('process.image.resize', 'process', 'Image Resize', 'Resize images to specified dimensions', 'low', true, '500/hour', 0, 'internal', '[]'),
('process.image.crop', 'process', 'Image Crop', 'Crop images to specified area', 'low', true, '500/hour', 0, 'internal', '[]'),
('process.image.convert', 'process', 'Image Convert', 'Convert between image formats', 'low', true, '500/hour', 0, 'internal', '[]'),
('process.image.thumbnail', 'process', 'Thumbnail Generation', 'Generate image thumbnails', 'low', true, '500/hour', 0, 'internal', '[]'),
('process.image.watermark', 'process', 'Image Watermark', 'Add watermarks to images', 'low', true, '200/hour', 0, 'internal', '[]'),
('process.image.compress', 'process', 'Image Compression', 'Compress images to reduce size', 'low', true, '500/hour', 0, 'internal', '[]'),
('process.csv.parse', 'process', 'CSV Parse', 'Parse CSV files to JSON', 'low', true, '500/hour', 0, 'internal', '[]'),
('process.csv.generate', 'process', 'CSV Generate', 'Generate CSV from data', 'low', true, '500/hour', 0, 'internal', '[]'),
('process.excel.parse', 'process', 'Excel Parse', 'Parse Excel files', 'low', true, '200/hour', 0, 'internal', '[]'),
('process.excel.generate', 'process', 'Excel Generate', 'Generate Excel files', 'low', true, '200/hour', 0, 'internal', '[]'),
('process.qr.generate', 'process', 'QR Code Generate', 'Generate QR codes', 'low', true, '500/hour', 0, 'internal', '[]'),
('process.qr.read', 'process', 'QR Code Read', 'Read/decode QR codes', 'low', true, '500/hour', 0, 'internal', '[]'),
('process.barcode.generate', 'process', 'Barcode Generate', 'Generate various barcode formats', 'low', true, '500/hour', 0, 'internal', '[]'),
('process.barcode.read', 'process', 'Barcode Read', 'Read/decode barcodes', 'low', true, '500/hour', 0, 'internal', '[]'),
('process.markdown.render', 'process', 'Markdown Render', 'Render Markdown to HTML', 'low', true, '1000/hour', 0, 'internal', '[]'),
('process.html.sanitize', 'process', 'HTML Sanitize', 'Sanitize HTML input', 'low', true, '1000/hour', 0, 'internal', '[]'),
('process.html.pdf', 'process', 'HTML to PDF', 'Convert HTML to PDF', 'low', true, '100/hour', 1, 'internal', '[]'),
('process.json.validate', 'process', 'JSON Validate', 'Validate JSON against schema', 'low', true, '1000/hour', 0, 'internal', '[]'),
('process.xml.parse', 'process', 'XML Parse', 'Parse XML to JSON', 'low', true, '500/hour', 0, 'internal', '[]'),
('process.xml.generate', 'process', 'XML Generate', 'Generate XML from data', 'low', true, '500/hour', 0, 'internal', '[]'),
('process.zip.create', 'process', 'ZIP Create', 'Create ZIP archives', 'low', true, '100/hour', 0, 'internal', '[]'),
('process.zip.extract', 'process', 'ZIP Extract', 'Extract ZIP archives', 'low', true, '100/hour', 0, 'internal', '[]'),
('process.yaml.parse', 'process', 'YAML Parse', 'Parse YAML to JSON', 'low', true, '500/hour', 0, 'internal', '[]'),
('process.yaml.generate', 'process', 'YAML Generate', 'Generate YAML from data', 'low', true, '500/hour', 0, 'internal', '[]');

-- =====================================================
-- CATEGORY: comm - Communication
-- =====================================================

INSERT INTO capabilities (capability_key, category_key, name, description, risk_level, auto_approve, default_rate_limit, credits_per_call, handler_type, requires_conditions) VALUES
('comm.email.send', 'comm', 'Send Email', 'Send emails via platform service', 'medium', true, '10/day', 1, 'internal', '["rate_limit", "template_required"]'),
('comm.email.validate', 'comm', 'Email Validation', 'Validate email address format and existence', 'low', true, '500/hour', 0, 'internal', '[]'),
('comm.email.parse', 'comm', 'Email Parse', 'Parse email headers and content', 'low', true, '500/hour', 0, 'internal', '[]'),
('comm.webhook.receive', 'comm', 'Webhook Receive', 'Receive incoming webhooks', 'low', true, '1000/hour', 0, 'internal', '[]'),
('comm.webhook.send', 'comm', 'Webhook Send', 'Send outgoing webhooks', 'low', true, '500/hour', 0, 'internal', '[]'),
('comm.sms.send', 'comm', 'Send SMS', 'Send SMS messages', 'high', false, '10/day', 5, 'internal', '["manual_review", "phone_verification"]'),
('comm.push.send', 'comm', 'Push Notification', 'Send push notifications', 'medium', true, '100/day', 0, 'internal', '["user_opted_in"]'),
('comm.slack.send', 'comm', 'Slack Message', 'Send messages to Slack', 'medium', true, '100/hour', 0, 'internal', '["oauth_connected"]'),
('comm.discord.send', 'comm', 'Discord Message', 'Send messages to Discord', 'medium', true, '100/hour', 0, 'internal', '["oauth_connected"]');

-- =====================================================
-- CATEGORY: schedule - Scheduling
-- =====================================================

INSERT INTO capabilities (capability_key, category_key, name, description, risk_level, auto_approve, default_rate_limit, credits_per_call, handler_type, requires_conditions) VALUES
('schedule.delayed', 'schedule', 'Delayed Execution', 'Run a task after a delay (max 24h)', 'low', true, '100/day', 0, 'internal', '[]'),
('schedule.cron', 'schedule', 'Scheduled Tasks', 'Run recurring tasks (min 1h interval)', 'medium', true, '10/tool', 0, 'internal', '["min_interval_1h"]'),
('schedule.webhook', 'schedule', 'Webhook Trigger', 'Trigger on incoming webhook', 'low', true, '100/hour', 0, 'internal', '[]'),
('schedule.event', 'schedule', 'Event Trigger', 'Trigger on platform events', 'low', true, '1000/hour', 0, 'internal', '[]');

-- =====================================================
-- CATEGORY: user - User & Auth
-- =====================================================

INSERT INTO capabilities (capability_key, category_key, name, description, risk_level, auto_approve, default_rate_limit, credits_per_call, handler_type, requires_conditions) VALUES
('user.preferences', 'user', 'User Preferences', 'Store and retrieve user preferences', 'low', true, '500/hour', 0, 'internal', '[]'),
('user.profile.read', 'user', 'Read User Profile', 'Read basic user profile information', 'low', true, '500/hour', 0, 'internal', '[]'),
('user.auth.check', 'user', 'Check Authentication', 'Check if user is authenticated', 'low', true, '1000/hour', 0, 'internal', '[]'),
('user.quota.check', 'user', 'Check User Quota', 'Check user usage limits and quotas', 'low', true, '500/hour', 0, 'internal', '[]'),
('user.apikeys.own', 'user', 'User API Keys', 'Access user''s own external API keys', 'low', true, '100/hour', 0, 'internal', '[]'),
('user.oauth.google', 'user', 'Google OAuth', 'Connect to user''s Google account', 'medium', true, '10/hour', 0, 'internal', '["oauth_consent"]'),
('user.oauth.github', 'user', 'GitHub OAuth', 'Connect to user''s GitHub account', 'medium', true, '10/hour', 0, 'internal', '["oauth_consent"]'),
('user.oauth.microsoft', 'user', 'Microsoft OAuth', 'Connect to user''s Microsoft account', 'medium', true, '10/hour', 0, 'internal', '["oauth_consent"]');

-- =====================================================
-- CATEGORY: validate - Validation
-- =====================================================

INSERT INTO capabilities (capability_key, category_key, name, description, risk_level, auto_approve, default_rate_limit, credits_per_call, handler_type, requires_conditions) VALUES
('validate.email', 'validate', 'Email Validation', 'Validate email format', 'low', true, '1000/hour', 0, 'internal', '[]'),
('validate.url', 'validate', 'URL Validation', 'Validate URL format and reachability', 'low', true, '1000/hour', 0, 'internal', '[]'),
('validate.phone', 'validate', 'Phone Validation', 'Validate phone number format', 'low', true, '1000/hour', 0, 'internal', '[]'),
('validate.domain', 'validate', 'Domain Validation', 'Validate domain format and existence', 'low', true, '500/hour', 0, 'internal', '[]'),
('validate.password', 'validate', 'Password Strength', 'Check password strength', 'low', true, '1000/hour', 0, 'internal', '[]'),
('validate.creditcard', 'validate', 'Credit Card Validation', 'Validate credit card format (Luhn)', 'low', true, '500/hour', 0, 'internal', '[]'),
('validate.iban', 'validate', 'IBAN Validation', 'Validate IBAN format', 'low', true, '500/hour', 0, 'internal', '[]'),
('validate.vat', 'validate', 'VAT Number Validation', 'Validate VAT number format', 'low', true, '500/hour', 0, 'internal', '[]'),
('validate.ip', 'validate', 'IP Address Validation', 'Validate IP address format', 'low', true, '1000/hour', 0, 'internal', '[]'),
('validate.uuid', 'validate', 'UUID Validation', 'Validate UUID format', 'low', true, '1000/hour', 0, 'internal', '[]'),
('validate.json', 'validate', 'JSON Schema Validation', 'Validate JSON against schema', 'low', true, '1000/hour', 0, 'internal', '[]'),
('validate.regex', 'validate', 'Regex Validation', 'Validate string against regex pattern', 'low', true, '1000/hour', 0, 'internal', '[]');

-- =====================================================
-- CATEGORY: security - Security
-- =====================================================

INSERT INTO capabilities (capability_key, category_key, name, description, risk_level, auto_approve, default_rate_limit, credits_per_call, handler_type, requires_conditions) VALUES
('security.hash.sha256', 'security', 'SHA-256 Hash', 'Generate SHA-256 hash', 'low', true, '1000/hour', 0, 'internal', '[]'),
('security.hash.sha512', 'security', 'SHA-512 Hash', 'Generate SHA-512 hash', 'low', true, '1000/hour', 0, 'internal', '[]'),
('security.hash.md5', 'security', 'MD5 Hash', 'Generate MD5 hash (not for security)', 'low', true, '1000/hour', 0, 'internal', '[]'),
('security.hash.bcrypt', 'security', 'Bcrypt Hash', 'Generate bcrypt password hash', 'low', true, '100/hour', 0, 'internal', '[]'),
('security.encrypt.aes', 'security', 'AES Encryption', 'Encrypt data with AES', 'low', true, '500/hour', 0, 'internal', '[]'),
('security.decrypt.aes', 'security', 'AES Decryption', 'Decrypt AES encrypted data', 'low', true, '500/hour', 0, 'internal', '[]'),
('security.random.bytes', 'security', 'Random Bytes', 'Generate cryptographic random bytes', 'low', true, '1000/hour', 0, 'internal', '[]'),
('security.random.uuid', 'security', 'Random UUID', 'Generate UUID v4', 'low', true, '1000/hour', 0, 'internal', '[]'),
('security.random.token', 'security', 'Random Token', 'Generate secure random token', 'low', true, '1000/hour', 0, 'internal', '[]'),
('security.captcha.generate', 'security', 'CAPTCHA Generate', 'Generate CAPTCHA challenge', 'low', true, '500/hour', 0, 'internal', '[]'),
('security.captcha.verify', 'security', 'CAPTCHA Verify', 'Verify CAPTCHA response', 'low', true, '500/hour', 0, 'internal', '[]'),
('security.ratelimit.check', 'security', 'Rate Limit Check', 'Check custom rate limits', 'low', true, '1000/hour', 0, 'internal', '[]'),
('security.spam.check', 'security', 'Spam Check', 'Check content for spam', 'low', true, '500/hour', 0, 'internal', '[]'),
('security.jwt.sign', 'security', 'JWT Sign', 'Create signed JWT tokens', 'low', true, '500/hour', 0, 'internal', '[]'),
('security.jwt.verify', 'security', 'JWT Verify', 'Verify JWT tokens', 'low', true, '1000/hour', 0, 'internal', '[]');

-- =====================================================
-- CATEGORY: reputation - Reputation
-- =====================================================

INSERT INTO capabilities (capability_key, category_key, name, description, risk_level, auto_approve, default_rate_limit, credits_per_call, handler_type, requires_conditions) VALUES
('reputation.ip.check', 'reputation', 'IP Reputation', 'Check IP reputation score', 'low', true, '500/hour', 0, 'internal', '[]'),
('reputation.domain.check', 'reputation', 'Domain Reputation', 'Check domain reputation', 'low', true, '500/hour', 0, 'internal', '[]'),
('reputation.email.check', 'reputation', 'Email Reputation', 'Check email sender reputation', 'low', true, '500/hour', 0, 'internal', '[]'),
('reputation.rbl.spamhaus', 'reputation', 'Spamhaus Check', 'Check against Spamhaus RBL', 'low', true, '500/hour', 0, 'internal', '[]'),
('reputation.rbl.surbl', 'reputation', 'SURBL Check', 'Check against SURBL', 'low', true, '500/hour', 0, 'internal', '[]'),
('reputation.rbl.barracuda', 'reputation', 'Barracuda Check', 'Check against Barracuda RBL', 'low', true, '500/hour', 0, 'internal', '[]'),
('reputation.rbl.composite', 'reputation', 'Composite RBL Check', 'Check against multiple RBLs', 'low', true, '200/hour', 0, 'internal', '[]'),
('reputation.phishing.check', 'reputation', 'Phishing Check', 'Check for known phishing URLs', 'low', true, '500/hour', 0, 'internal', '[]'),
('reputation.malware.check', 'reputation', 'Malware Check', 'Check for known malware URLs', 'low', true, '500/hour', 0, 'internal', '[]');

-- =====================================================
-- CATEGORY: payment - Financial
-- =====================================================

INSERT INTO capabilities (capability_key, category_key, name, description, risk_level, auto_approve, default_rate_limit, credits_per_call, handler_type, requires_conditions) VALUES
('payment.accept', 'payment', 'Accept Payments', 'Accept payments for tool usage', 'high', false, '100/day', 0, 'internal', '["kyc_verified", "manual_review"]'),
('payment.subscription', 'payment', 'Subscription Billing', 'Recurring subscription payments', 'high', false, '100/day', 0, 'internal', '["kyc_verified", "manual_review"]'),
('payment.tipjar', 'payment', 'Tip Jar', 'Accept tips and donations', 'medium', true, '100/day', 0, 'internal', '["payment_account"]'),
('payment.usage', 'payment', 'Usage Billing', 'Bill based on usage', 'high', false, '100/day', 0, 'internal', '["kyc_verified", "manual_review"]'),
('currency.convert', 'payment', 'Currency Conversion', 'Get currency exchange rates', 'low', true, '500/hour', 0, 'internal', '[]'),
('currency.format', 'payment', 'Currency Format', 'Format currency amounts', 'low', true, '1000/hour', 0, 'internal', '[]');

-- =====================================================
-- CATEGORY: integrate - Integrations
-- =====================================================

INSERT INTO capabilities (capability_key, category_key, name, description, risk_level, auto_approve, default_rate_limit, credits_per_call, handler_type, requires_conditions) VALUES
('integrate.maps.geocode', 'integrate', 'Geocoding', 'Convert addresses to coordinates', 'low', true, '500/hour', 0, 'internal', '[]'),
('integrate.maps.reverse', 'integrate', 'Reverse Geocoding', 'Convert coordinates to addresses', 'low', true, '500/hour', 0, 'internal', '[]'),
('integrate.maps.directions', 'integrate', 'Directions', 'Get directions between points', 'low', true, '200/hour', 0, 'internal', '[]'),
('integrate.maps.places', 'integrate', 'Places Search', 'Search for places', 'low', true, '200/hour', 0, 'internal', '[]'),
('integrate.maps.distance', 'integrate', 'Distance Matrix', 'Calculate distances between points', 'low', true, '200/hour', 0, 'internal', '[]'),
('integrate.weather.current', 'integrate', 'Current Weather', 'Get current weather data', 'low', true, '500/hour', 0, 'internal', '[]'),
('integrate.weather.forecast', 'integrate', 'Weather Forecast', 'Get weather forecast', 'low', true, '200/hour', 0, 'internal', '[]'),
('integrate.news.headlines', 'integrate', 'News Headlines', 'Get news headlines', 'low', true, '200/hour', 0, 'internal', '[]'),
('integrate.news.search', 'integrate', 'News Search', 'Search news articles', 'low', true, '200/hour', 0, 'internal', '[]'),
('integrate.stocks.quote', 'integrate', 'Stock Quote', 'Get stock price quotes', 'low', true, '500/hour', 0, 'internal', '[]'),
('integrate.stocks.history', 'integrate', 'Stock History', 'Get historical stock data', 'low', true, '200/hour', 0, 'internal', '[]'),
('integrate.crypto.price', 'integrate', 'Crypto Prices', 'Get cryptocurrency prices', 'low', true, '500/hour', 0, 'internal', '[]'),
('integrate.social.share', 'integrate', 'Social Sharing', 'Generate social share links', 'low', true, '1000/hour', 0, 'internal', '[]'),
('integrate.analytics.track', 'integrate', 'Analytics Tracking', 'Track custom analytics events', 'low', true, '1000/hour', 0, 'internal', '[]'),
('integrate.gdrive.read', 'integrate', 'Google Drive Read', 'Read from Google Drive', 'medium', true, '100/hour', 0, 'internal', '["oauth_connected"]'),
('integrate.gdrive.write', 'integrate', 'Google Drive Write', 'Write to Google Drive', 'medium', true, '100/hour', 0, 'internal', '["oauth_connected"]'),
('integrate.dropbox.read', 'integrate', 'Dropbox Read', 'Read from Dropbox', 'medium', true, '100/hour', 0, 'internal', '["oauth_connected"]'),
('integrate.dropbox.write', 'integrate', 'Dropbox Write', 'Write to Dropbox', 'medium', true, '100/hour', 0, 'internal', '["oauth_connected"]'),
('integrate.notion.read', 'integrate', 'Notion Read', 'Read from Notion', 'medium', true, '100/hour', 0, 'internal', '["oauth_connected"]'),
('integrate.notion.write', 'integrate', 'Notion Write', 'Write to Notion', 'medium', true, '100/hour', 0, 'internal', '["oauth_connected"]'),
('integrate.github.read', 'integrate', 'GitHub Read', 'Read from GitHub repos', 'medium', true, '100/hour', 0, 'internal', '["oauth_connected"]'),
('integrate.github.write', 'integrate', 'GitHub Write', 'Write to GitHub repos', 'medium', true, '50/hour', 0, 'internal', '["oauth_connected"]');

-- =====================================================
-- CATEGORY: realtime - Real-time
-- =====================================================

INSERT INTO capabilities (capability_key, category_key, name, description, risk_level, auto_approve, default_rate_limit, credits_per_call, handler_type, requires_conditions) VALUES
('realtime.presence', 'realtime', 'User Presence', 'Show online/offline status', 'low', true, '1000/hour', 0, 'internal', '[]'),
('realtime.updates', 'realtime', 'Live Updates', 'Push real-time data updates', 'low', true, '1000/hour', 0, 'internal', '[]'),
('realtime.typing', 'realtime', 'Typing Indicators', 'Show typing indicators', 'low', true, '1000/hour', 0, 'internal', '[]'),
('realtime.chat', 'realtime', 'In-Tool Chat', 'Real-time chat between users', 'medium', true, '500/hour', 0, 'internal', '["moderation"]'),
('realtime.collab', 'realtime', 'Collaborative Editing', 'Real-time collaborative editing', 'medium', true, '500/hour', 0, 'internal', '["moderation"]'),
('realtime.broadcast', 'realtime', 'Broadcast', 'Broadcast messages to all users', 'medium', true, '100/hour', 0, 'internal', '["rate_limit"]');

-- =====================================================
-- CATEGORY: tool - Tool Ecosystem
-- =====================================================

INSERT INTO capabilities (capability_key, category_key, name, description, risk_level, auto_approve, default_rate_limit, credits_per_call, handler_type, requires_conditions) VALUES
('tool.analytics', 'tool', 'Tool Analytics', 'Track tool usage analytics', 'low', true, '1000/hour', 0, 'internal', '[]'),
('tool.feedback', 'tool', 'User Feedback', 'Collect user feedback and ratings', 'low', true, '500/hour', 0, 'internal', '[]'),
('tool.export', 'tool', 'Data Export', 'Export tool data', 'low', true, '100/hour', 0, 'internal', '[]'),
('tool.import', 'tool', 'Data Import', 'Import data into tool', 'low', true, '100/hour', 0, 'internal', '[]'),
('tool.embed', 'tool', 'Embed Generation', 'Generate embed codes for tool', 'low', true, '500/hour', 0, 'internal', '[]'),
('tool.share', 'tool', 'Sharing', 'Share tool or results', 'low', true, '500/hour', 0, 'internal', '[]'),
('tool.version', 'tool', 'Versioning', 'Version control for tool', 'low', true, '100/hour', 0, 'internal', '[]'),
('tool.crosstool.read', 'tool', 'Cross-Tool Read', 'Read data from user''s other tools', 'medium', true, '100/hour', 0, 'internal', '["user_consent"]'),
('tool.crosstool.write', 'tool', 'Cross-Tool Write', 'Write data to user''s other tools', 'high', false, '50/hour', 0, 'internal', '["user_consent", "manual_review"]');

-- =====================================================
-- CATEGORY: db - Database
-- =====================================================

INSERT INTO capabilities (capability_key, category_key, name, description, risk_level, auto_approve, default_rate_limit, credits_per_call, handler_type, requires_conditions) VALUES
('db.tool.table.create', 'db', 'Create Tool Table', 'Create a tool-specific database table', 'medium', true, '10/tool', 0, 'internal', '["schema_review"]'),
('db.tool.crud', 'db', 'Tool Data CRUD', 'Create, read, update, delete tool data', 'low', true, '1000/hour', 0, 'internal', '[]'),
('db.tool.query', 'db', 'Tool Data Query', 'Query tool data with filters', 'low', true, '1000/hour', 0, 'internal', '[]'),
('db.tool.aggregate', 'db', 'Tool Data Aggregate', 'Aggregate tool data (count, sum, avg)', 'low', true, '500/hour', 0, 'internal', '[]'),
('db.tool.search', 'db', 'Tool Data Search', 'Full-text search in tool data', 'low', true, '500/hour', 0, 'internal', '[]'),
('db.platform.read', 'db', 'Platform Data Read', 'Read from platform tables', 'high', false, '100/hour', 0, 'internal', '["manual_review"]'),
('db.platform.write', 'db', 'Platform Data Write', 'Write to platform tables', 'high', false, '50/hour', 0, 'internal', '["manual_review"]');

-- =====================================================
-- CATEGORY: api - Custom API
-- =====================================================

INSERT INTO capabilities (capability_key, category_key, name, description, risk_level, auto_approve, default_rate_limit, credits_per_call, handler_type, requires_conditions) VALUES
('api.endpoint.get', 'api', 'GET Endpoint', 'Create a custom GET endpoint', 'medium', true, '20/tool', 0, 'internal', '["template_based"]'),
('api.endpoint.post', 'api', 'POST Endpoint', 'Create a custom POST endpoint', 'medium', true, '20/tool', 0, 'internal', '["template_based"]'),
('api.endpoint.put', 'api', 'PUT Endpoint', 'Create a custom PUT endpoint', 'medium', true, '20/tool', 0, 'internal', '["template_based"]'),
('api.endpoint.delete', 'api', 'DELETE Endpoint', 'Create a custom DELETE endpoint', 'medium', true, '20/tool', 0, 'internal', '["template_based"]'),
('api.endpoint.public', 'api', 'Public Endpoint', 'Create a public API endpoint (no auth)', 'medium', true, '10/tool', 0, 'internal', '["rate_limit_strict"]'),
('api.endpoint.webhook', 'api', 'Webhook Endpoint', 'Create a webhook receiver endpoint', 'low', true, '20/tool', 0, 'internal', '[]'),
('api.documentation', 'api', 'API Documentation', 'Generate API documentation', 'low', true, '100/hour', 0, 'internal', '[]');

-- Log migration
INSERT INTO system_settings (key, value, type, description)
VALUES ('migration_030_capability_catalog', 'completed', 'string', 'Capability catalog seeded with all capabilities')
ON CONFLICT (key) DO UPDATE SET value = 'completed', updated_at = NOW();
