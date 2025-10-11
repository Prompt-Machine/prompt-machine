# DNS Setup Guide for Prompt Machine

Before running the deployment script, you need to configure your DNS records to point to your server.

## 🌐 Required DNS Records

Replace `YOUR_SERVER_IP` with your actual server IP address (e.g., `35.182.209.169`)

### Standard Records (Required for SSL)

| Type | Name | Value | TTL |
|------|------|-------|-----|
| A | @ | YOUR_SERVER_IP | 300 |
| A | app | YOUR_SERVER_IP | 300 |
| A | api | YOUR_SERVER_IP | 300 |
| A | *.tool | YOUR_SERVER_IP | 300 |

### Explanation

1. **@ (root domain)** - `prompt-machine.com`
   - Main application access
   
2. **app** - `app.prompt-machine.com`
   - Alternative application access
   
3. **api** - `api.prompt-machine.com`
   - Direct API access
   
4. ***.tool** - `*.tool.prompt-machine.com` (wildcard)
   - Deployed AI tools (e.g., `mytool.tool.prompt-machine.com`)

## 📝 DNS Provider Instructions

### For AWS Route 53:
```bash
# Create A records
aws route53 change-resource-record-sets --hosted-zone-id YOUR_ZONE_ID --change-batch '{
  "Changes": [
    {"Action": "CREATE", "ResourceRecordSet": {"Name": "prompt-machine.com", "Type": "A", "TTL": 300, "ResourceRecords": [{"Value": "YOUR_SERVER_IP"}]}},
    {"Action": "CREATE", "ResourceRecordSet": {"Name": "app.prompt-machine.com", "Type": "A", "TTL": 300, "ResourceRecords": [{"Value": "YOUR_SERVER_IP"}]}},
    {"Action": "CREATE", "ResourceRecordSet": {"Name": "api.prompt-machine.com", "Type": "A", "TTL": 300, "ResourceRecords": [{"Value": "YOUR_SERVER_IP"}]}},
    {"Action": "CREATE", "ResourceRecordSet": {"Name": "*.tool.prompt-machine.com", "Type": "A", "TTL": 300, "ResourceRecords": [{"Value": "YOUR_SERVER_IP"}]}}
  ]
}'
```

### For Cloudflare:
1. Go to your domain's DNS settings
2. Add the following A records:
   - `@` → YOUR_SERVER_IP
   - `app` → YOUR_SERVER_IP
   - `api` → YOUR_SERVER_IP
   - `*.tool` → YOUR_SERVER_IP
3. Set proxy status to "DNS only" (not proxied) during initial setup

### For GoDaddy/Namecheap:
1. Log into your domain control panel
2. Find DNS Management or DNS Records
3. Add A records for each hostname listed above
4. Point all to YOUR_SERVER_IP

## ✅ Verify DNS Propagation

Before running the deployment script, verify your DNS records:

```bash
# Check main domain
dig prompt-machine.com +short

# Check app subdomain
dig app.prompt-machine.com +short

# Check api subdomain
dig api.prompt-machine.com +short

# Check wildcard (test with any subdomain)
dig test.tool.prompt-machine.com +short

# All should return YOUR_SERVER_IP
```

Or use online tools:
- https://dnschecker.org
- https://www.whatsmydns.net

## ⏱️ DNS Propagation Time

- **Typical**: 5-15 minutes
- **Maximum**: Up to 48 hours
- **Recommended**: Wait at least 10 minutes after adding records

## 🚨 Important Notes

1. **Do NOT create a www subdomain** - The script doesn't use it
2. **Wildcard SSL** requires DNS challenge - handled separately after main deployment
3. **TTL of 300** (5 minutes) allows faster updates during setup
4. **Disable CDN/Proxy** during initial setup to avoid SSL conflicts

## 🎯 Ready to Deploy?

Once all DNS records are verified:

1. Transfer files to server
2. Edit `deploy-ubuntu.sh` configuration
3. Run: `sudo ./deploy-ubuntu.sh`
4. When prompted for SSL, all domains should be verified

## 🔧 Troubleshooting

**Problem**: SSL verification fails
- **Solution**: Check DNS propagation with `dig` commands above
- **Wait**: Give DNS more time to propagate globally

**Problem**: Wildcard SSL fails
- **Solution**: Use manual DNS challenge after main deployment:
  ```bash
  certbot certonly --manual --preferred-challenges dns -d '*.tool.prompt-machine.com'
  ```

**Problem**: "NXDOMAIN" error
- **Solution**: DNS record doesn't exist or hasn't propagated yet
- **Check**: Verify you created the A record correctly
