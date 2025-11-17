# Wildcard SSL Certificate Setup for *.tool.prompt-machine.com

## Current Issue
Tool subdomains like `random-fact-s-ai-3.tool.prompt-machine.com` return SSL certificate errors because there's no wildcard certificate covering `*.tool.prompt-machine.com`.

## Solution: Create Wildcard SSL Certificate

### Prerequisites
- Access to DNS management for prompt-machine.com
- Root/sudo access to the server
- Certbot installed (already installed)

### Step 1: Obtain Wildcard Certificate

Wildcard certificates require DNS-01 challenge (not HTTP-01) because you can't create individual verification files for unlimited subdomains.

```bash
# Run certbot in manual mode for DNS challenge
sudo certbot certonly \
  --manual \
  --preferred-challenges dns \
  -d '*.tool.prompt-machine.com' \
  -d 'tool.prompt-machine.com'
```

### Step 2: DNS Verification

Certbot will display instructions like:

```
Please deploy a DNS TXT record under the name:
_acme-challenge.tool.prompt-machine.com

with the following value:
[RANDOM_VERIFICATION_STRING]
```

**Action Required:**
1. Log into your DNS provider (wherever prompt-machine.com is hosted)
2. Create a new TXT record:
   - Name: `_acme-challenge.tool.prompt-machine.com`
   - Type: `TXT`
   - Value: `[THE_STRING_PROVIDED_BY_CERTBOT]`
   - TTL: 300 (or minimum allowed)

### Step 3: Wait for DNS Propagation

Before pressing Enter in certbot, verify DNS propagation:

```bash
# Check if TXT record is visible
dig _acme-challenge.tool.prompt-machine.com TXT

# Alternative check
nslookup -type=TXT _acme-challenge.tool.prompt-machine.com
```

Wait until you see the TXT record in the response (usually 1-5 minutes, but can take up to 30 minutes).

### Step 4: Complete Certbot Verification

Once DNS propagation is complete, press **Enter** in the certbot terminal to continue verification.

If successful, you'll see:
```
Successfully received certificate.
Certificate is saved at: /etc/letsencrypt/live/tool.prompt-machine.com/fullchain.pem
Key is saved at:         /etc/letsencrypt/live/tool.prompt-machine.com/privkey.pem
```

### Step 5: Update Nginx Configuration

The nginx config has been prepared for SSL. After obtaining the certificate, apply it:

```bash
# Test nginx configuration
sudo nginx -t

# If test passes, reload nginx
sudo systemctl reload nginx
```

### Step 6: Verify SSL Works

```bash
# Test a tool subdomain
curl -I https://random-fact-s-ai-3.tool.prompt-machine.com/

# Should return 200 OK with no certificate errors
```

## Alternative: Automated DNS with API

If your DNS provider supports API access (Cloudflare, Route53, etc.), you can use certbot plugins for automatic renewal:

### Cloudflare Example
```bash
# Install Cloudflare plugin
sudo apt-get install python3-certbot-dns-cloudflare

# Create credentials file
sudo nano /etc/letsencrypt/cloudflare.ini
# Add:
# dns_cloudflare_api_token = YOUR_API_TOKEN

# Set permissions
sudo chmod 600 /etc/letsencrypt/cloudflare.ini

# Obtain certificate automatically
sudo certbot certonly \
  --dns-cloudflare \
  --dns-cloudflare-credentials /etc/letsencrypt/cloudflare.ini \
  -d '*.tool.prompt-machine.com' \
  -d 'tool.prompt-machine.com'
```

### Route53 Example
```bash
# Install Route53 plugin
sudo apt-get install python3-certbot-dns-route53

# Configure AWS credentials
aws configure

# Obtain certificate
sudo certbot certonly \
  --dns-route53 \
  -d '*.tool.prompt-machine.com' \
  -d 'tool.prompt-machine.com'
```

## Certificate Renewal

### Manual DNS (requires human intervention every 90 days):
```bash
sudo certbot renew --manual
# Follow DNS verification steps again
```

### Automated (if using DNS plugin):
```bash
# Certbot automatically renews certificates via cron
# Check renewal status:
sudo certbot renew --dry-run
```

## Troubleshooting

### Issue: DNS TXT record not propagating
```bash
# Check current nameservers
dig prompt-machine.com NS

# Check TXT record on each nameserver directly
dig @ns1.example.com _acme-challenge.tool.prompt-machine.com TXT
```

### Issue: Certificate not being used by nginx
```bash
# Check nginx error logs
sudo tail -f /var/log/nginx/error.log

# Verify certificate paths
sudo ls -la /etc/letsencrypt/live/tool.prompt-machine.com/
```

### Issue: Wildcard not covering subdomains
Wildcard certificates cover one level only:
- ✅ Covers: `test.tool.prompt-machine.com`
- ❌ Does NOT cover: `sub.test.tool.prompt-machine.com`
- ❌ Does NOT cover: `tool.prompt-machine.com` (need separate cert or include it in the request)

## Current Nginx Configuration

The nginx config at `/etc/nginx/sites-available/prompt-machine-tools` is ready for SSL. Once the certificate is obtained, it will automatically be used.

Updated configuration includes:
- HTTP to HTTPS redirect
- SSL certificate paths
- Proper security headers
- HSTS enabled

## Quick Start Command

For quick setup (if DNS is ready):

```bash
sudo certbot certonly --manual --preferred-challenges dns \
  -d '*.tool.prompt-machine.com' -d 'tool.prompt-machine.com' \
  --agree-tos --email admin@prompt-machine.com

# Then update nginx:
sudo systemctl reload nginx
```

## Status Check

After setup, verify with:

```bash
# Check certificate
echo | openssl s_client -servername test.tool.prompt-machine.com \
  -connect test.tool.prompt-machine.com:443 2>/dev/null | \
  openssl x509 -noout -subject -dates

# Should show:
# subject=CN = *.tool.prompt-machine.com
# notBefore=[date]
# notAfter=[date in ~90 days]
```
