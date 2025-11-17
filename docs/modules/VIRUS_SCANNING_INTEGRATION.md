# Virus Scanning Integration Guide

## Overview

For production deployment of Prompt Machine v1.5.0-beta file upload features, virus scanning MUST be integrated to protect against malware uploads.

## Current Status

**Status**: ⚠️ **Placeholder Implementation**
- Location: `/opt/prompt-machine/api/src/middleware/fileUploadV2.js:196-223`
- Function: `scanFileForVirus()`
- Currently returns `status: 'clean'` for all files (NO actual scanning)

## Security Risk

**Risk Level**: HIGH for production with file uploads enabled

Without virus scanning:
- Malicious files can be uploaded and stored
- Infected files could be downloaded by other users
- System integrity at risk if executable malware is uploaded

## Recommended Solutions

### Option 1: ClamAV (Recommended - Open Source)

**Pros**:
- Free and open-source
- Widely used and trusted
- Runs locally (no external dependencies)
- Regular signature updates

**Cons**:
- Requires system installation
- Needs periodic signature updates
- Uses system resources

**Installation**:

```bash
# Ubuntu/Debian
sudo apt-get update
sudo apt-get install clamav clamav-daemon

# Start the daemon
sudo systemctl start clamav-daemon
sudo systemctl enable clamav-daemon

# Update virus definitions
sudo freshclam
```

**NPM Package**:
```bash
npm install clamscan
```

**Implementation**:

```javascript
const NodeClam = require('clamscan');

// Initialize ClamAV scanner
const clamScanner = await new NodeClam().init({
    removeInfected: false,
    quarantineInfected: false,
    scanLog: '/var/log/clamav/scan.log',
    debugMode: false,
    clamdscan: {
        socket: '/var/run/clamav/clamd.ctl',
        timeout: 60000,
        localFallback: true
    }
});

async function scanFileForVirus(filePath) {
    try {
        const { isInfected, viruses } = await clamScanner.isInfected(filePath);

        if (isInfected) {
            logger.error('Virus detected in uploaded file', {
                filePath,
                viruses
            });

            // Delete infected file immediately
            await fs.unlink(filePath);

            return {
                status: 'infected',
                viruses: viruses,
                scannedAt: new Date(),
                scanner: 'ClamAV'
            };
        }

        return {
            status: 'clean',
            scannedAt: new Date(),
            scanner: 'ClamAV'
        };
    } catch (error) {
        logger.error('Virus scan error:', error);
        throw new Error('Virus scanning failed - file upload blocked for security');
    }
}
```

### Option 2: VirusTotal API (Cloud-based)

**Pros**:
- No system installation required
- Multiple antivirus engines
- Cloud-based (no local resources)
- Extensive threat intelligence

**Cons**:
- Requires API key (costs for high volume)
- External dependency (network required)
- Files uploaded to third party
- Slower than local scanning

**NPM Package**:
```bash
npm install virustotal.js
```

**Implementation**:

```javascript
const VirusTotal = require('virustotal.js');
const vt = new VirusTotal(process.env.VIRUSTOTAL_API_KEY);

async function scanFileForVirus(filePath) {
    try {
        const fileBuffer = await fs.readFile(filePath);
        const scan = await vt.uploadFile(fileBuffer);

        // Wait for analysis
        await new Promise(resolve => setTimeout(resolve, 15000));
        const result = await vt.getFileReport(scan.data.id);

        if (result.data.attributes.last_analysis_stats.malicious > 0) {
            logger.error('Virus detected via VirusTotal', {
                filePath,
                stats: result.data.attributes.last_analysis_stats
            });

            await fs.unlink(filePath);

            return {
                status: 'infected',
                engines: result.data.attributes.last_analysis_stats.malicious,
                scannedAt: new Date(),
                scanner: 'VirusTotal'
            };
        }

        return {
            status: 'clean',
            scannedAt: new Date(),
            scanner: 'VirusTotal'
        };
    } catch (error) {
        logger.error('VirusTotal scan error:', error);
        throw new Error('Virus scanning failed - file upload blocked for security');
    }
}
```

### Option 3: Hybrid Approach

Combine both for maximum security:
1. ClamAV for fast local scanning (all files)
2. VirusTotal for suspicious files (if ClamAV flags or unknown type)

## Integration Steps

### 1. Choose Solution

- **ClamAV**: Best for self-hosted, privacy-conscious deployments
- **VirusTotal**: Best for cloud deployments with budget for API calls
- **Hybrid**: Best for maximum security

### 2. Install Dependencies

```bash
# For ClamAV
npm install clamscan

# For VirusTotal
npm install virustotal.js
```

### 3. Update Environment Variables

Add to `/opt/prompt-machine/.env`:

```bash
# Virus Scanning Configuration
VIRUS_SCANNING_ENABLED=true
VIRUS_SCANNER=clamav  # or 'virustotal' or 'hybrid'

# ClamAV Settings (if using ClamAV)
CLAMAV_SOCKET=/var/run/clamav/clamd.ctl

# VirusTotal Settings (if using VirusTotal)
VIRUSTOTAL_API_KEY=your_api_key_here
```

### 4. Replace Placeholder Function

Replace the placeholder in `fileUploadV2.js:196-223` with one of the implementations above.

### 5. Test Integration

```bash
# Test with EICAR test file (harmless test virus)
echo 'X5O!P%@AP[4\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*' > /tmp/eicar.com

# Upload via API and verify it's detected as infected
curl -X POST http://localhost:3001/api/files/upload \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -F "file=@/tmp/eicar.com"

# Should return error: "Virus detected"
```

### 6. Monitor and Maintain

- **ClamAV**: Update virus definitions daily via `freshclam`
- **VirusTotal**: Monitor API usage and costs
- Check logs regularly: `/var/log/clamav/scan.log`
- Alert on scan failures (indicates scanner down)

## Production Deployment Checklist

- [ ] Choose virus scanning solution
- [ ] Install scanner (ClamAV) or obtain API key (VirusTotal)
- [ ] Install NPM packages
- [ ] Update `.env` with scanner configuration
- [ ] Replace placeholder function in `fileUploadV2.js`
- [ ] Test with EICAR test file
- [ ] Set up automated signature updates (if ClamAV)
- [ ] Configure monitoring/alerts
- [ ] Document scanner in system documentation
- [ ] Train support team on infected file handling

## Security Best Practices

1. **Always scan before storing**: Scan in temp directory, only move to permanent storage if clean
2. **Delete infected files immediately**: Don't quarantine, just delete
3. **Log all scans**: Including clean files (for audit trail)
4. **Alert on infections**: Notify admins immediately
5. **Block on scan failure**: If scanner is down, reject uploads (fail secure)
6. **Update signatures regularly**: At least daily for ClamAV
7. **Monitor scanner health**: Alert if scanner service stops

## Cost Estimates

### ClamAV (Open Source)
- Software: **FREE**
- Server Resources: Minimal (~500MB RAM)
- Maintenance: ~1 hour/month

### VirusTotal
- Free Tier: 500 requests/day
- Standard API: $100-500/month (depending on volume)
- High Volume: Contact VirusTotal for enterprise pricing

## Support

### ClamAV Issues
- Documentation: https://docs.clamav.net/
- Community: https://www.clamav.net/community

### VirusTotal Issues
- Documentation: https://developers.virustotal.com/
- Support: support@virustotal.com

## Timeline Recommendation

**Phase 1 (Immediate)**:
- Keep file uploads disabled until scanning implemented
- OR limit to trusted admins only with manual review

**Phase 2 (Within 1 week)**:
- Integrate ClamAV for basic protection
- Test thoroughly with various file types

**Phase 3 (Within 1 month)**:
- Consider upgrading to hybrid approach
- Implement automated monitoring

## Current Mitigation

Until virus scanning is integrated, security relies on:

1. ✅ Magic number validation (blocks disguised executables)
2. ✅ File type whitelisting (blocks most malware)
3. ✅ Size limits (prevents some attacks)
4. ✅ User authentication (only logged-in users can upload)
5. ❌ **NO actual malware detection** (critical gap)

## Conclusion

**Virus scanning is REQUIRED for production** use of file upload features.

**Recommended Action**: Integrate ClamAV before enabling file uploads for general users.

**Estimated Time**: 2-4 hours for ClamAV integration and testing

---

**Document Version**: 1.0
**Date**: October 23, 2025
**Author**: Security Audit v1.5.0-beta
