# SSL Certificate Setup for Tool Subdomains

## Current Status

✅ **HTTP Access Working**: Tool subdomains work via HTTP (e.g., `http://random-fact-s-ai-3.tool.prompt-machine.com/`)

❌ **HTTPS Access NOT Working**: SSL certificate error `net::ERR_CERT_COMMON_NAME_INVALID`

## Why This Happens

The current SSL certificate (`/etc/letsencrypt/live/prompt-machine.com/`) only covers:
- `prompt-machine.com`
- `api.prompt-machine.com`
- `app.prompt-machine.com`

It does NOT cover wildcard subdomains like `*.tool.prompt-machine.com`.

## Solution: Create Wildcard SSL Certificate

### Quick Start (5-10 minutes)

**Prerequisites:**
- Access to DNS management for `prompt-machine.com`
- Root access to this server (you already have it)

**Step 1:** Start the certbot process
```bash
sudo certbot certonly \
  --manual \
  --preferred-challenges dns \
  -d '*.tool.prompt-machine.com' \
  -d 'tool.prompt-machine.com' \
  --agree-tos \
  --email admin@prompt-machine.com
```

**Step 2:** Certbot will ask you to create a DNS TXT record

Example output:
```
Please deploy a DNS TXT record under the name:
_acme-challenge.tool.prompt-machine.com

with the following value:
abc123xyz456randomstring
```

**Step 3:** Add the TXT record to your DNS

Log into your DNS provider and create:
- **Name/Host**: `_acme-challenge.tool.prompt-machine.com`
- **Type**: `TXT`
- **Value**: `[the string certbot provided]`
- **TTL**: 300 (or minimum)

**Step 4:** Wait for DNS propagation (1-5 minutes)

Check if the record is visible:
```bash
dig _acme-challenge.tool.prompt-machine.com TXT
```

Wait until you see the TXT record in the response.

**Step 5:** Press Enter in certbot to complete verification

If successful:
```
Successfully received certificate.
Certificate is saved at: /etc/letsencrypt/live/tool.prompt-machine.com/fullchain.pem
```

**Step 6:** Activate HTTPS in nginx

```bash
# Replace HTTP-only config with HTTPS-ready config
sudo cp /etc/nginx/sites-available/prompt-machine-tools.https-ready \
       /etc/nginx/sites-available/prompt-machine-tools

# Test configuration
sudo nginx -t

# If test passes, reload nginx
sudo systemctl reload nginx
```

**Step 7:** Test HTTPS access

```bash
# Should work without certificate errors
curl -I https://random-fact-s-ai-3.tool.prompt-machine.com/
```

## Alternative: Use HTTP for Now

If you want to deploy tools but can't set up SSL right away:

1. Tools will work via HTTP: `http://[toolname].tool.prompt-machine.com/`
2. Users will see "Not Secure" in browser
3. Modern browsers may block some features (geolocation, camera, etc.)

**This is already working** - nginx is configured for HTTP access.

## Files Ready for You

1. **HTTP-only config (ACTIVE NOW):**
   `/etc/nginx/sites-available/prompt-machine-tools`

2. **HTTPS-ready config (for after SSL setup):**
   `/etc/nginx/sites-available/prompt-machine-tools.https-ready`

3. **Detailed SSL setup guide:**
   `/opt/prompt-machine/WILDCARD-SSL-SETUP.md`

## Switching to HTTPS After Certificate Creation

Once you have the wildcard certificate:

```bash
# Switch to HTTPS configuration
sudo cp /etc/nginx/sites-available/prompt-machine-tools.https-ready \
       /etc/nginx/sites-available/prompt-machine-tools

# Test and reload
sudo nginx -t && sudo systemctl reload nginx
```

## Certificate Renewal

Wildcard certificates with manual DNS verification need to be renewed every 90 days.

You'll need to repeat the DNS TXT record process. Set a calendar reminder for 80 days from now.

**Better option:** Use a DNS provider with certbot plugin support (Cloudflare, Route53, etc.) for automatic renewal. See `WILDCARD-SSL-SETUP.md` for details.

## Troubleshooting

### Tools not loading via HTTP
```bash
# Check nginx status
sudo systemctl status nginx

# Check nginx error logs
sudo tail -f /var/log/nginx/error.log

# Verify tool directory exists
ls -la /opt/prompt-machine/deployed-tools/
```

### DNS TXT record not visible
```bash
# Check DNS propagation on multiple servers
dig @8.8.8.8 _acme-challenge.tool.prompt-machine.com TXT
dig @1.1.1.1 _acme-challenge.tool.prompt-machine.com TXT
```

### Certificate created but HTTPS still fails
```bash
# Verify certificate files exist
sudo ls -la /etc/letsencrypt/live/tool.prompt-machine.com/

# Check nginx is using correct config
sudo nginx -T | grep ssl_certificate

# Check nginx error logs for SSL errors
sudo tail -f /var/log/nginx/error.log
```

## Summary

- ✅ **HTTP access working now**: Use `http://[tool].tool.prompt-machine.com/`
- 📋 **HTTPS needs setup**: Follow steps above to create wildcard SSL certificate
- 🔧 **Config files ready**: Just need to swap them after SSL creation
- ⏱️ **Setup time**: 5-10 minutes if you have DNS access

## Need Help?

All the configuration is done. You just need to:
1. Run the certbot command
2. Add the DNS TXT record
3. Switch the nginx config file

That's it!
