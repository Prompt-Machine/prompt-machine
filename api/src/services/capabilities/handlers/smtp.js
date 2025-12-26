/**
 * SMTP Capability Handlers
 * Handles SMTP testing and email operations
 */

const net = require('net');
const tls = require('tls');
const dns = require('dns').promises;

class SMTPHandler {
  async execute(capabilityKey, params, context) {
    const handlers = {
      'smtp.test.connection': () => this.testConnection(params),
      'smtp.test.starttls': () => this.testStartTLS(params),
      'smtp.test.auth': () => this.testAuth(params),
      'smtp.test.recipient': () => this.testRecipient(params),
      'smtp.validate.email': () => this.validateEmail(params),
      'smtp.check.blacklist': () => this.checkBlacklist(params),
      'smtp.diagnostics': () => this.runDiagnostics(params)
    };

    const handler = handlers[capabilityKey];
    if (!handler) {
      throw new Error(`Unknown SMTP capability: ${capabilityKey}`);
    }

    return await handler();
  }

  async testConnection(params) {
    const { host, port = 25, timeout = 10000 } = params;
    if (!host) throw new Error('host is required');

    const ports = Array.isArray(port) ? port : [port];
    const results = [];

    for (const p of ports) {
      const result = await this.checkPort(host, p, timeout);
      results.push(result);
    }

    return {
      host,
      ports: results,
      anyOpen: results.some(r => r.open),
      recommended: this.getRecommendedPort(results)
    };
  }

  async checkPort(host, port, timeout) {
    return new Promise((resolve) => {
      const socket = new net.Socket();
      const start = Date.now();

      socket.setTimeout(timeout);

      socket.on('connect', () => {
        const latency = Date.now() - start;
        let banner = '';

        socket.on('data', (data) => {
          banner = data.toString().trim();
          socket.destroy();
          resolve({
            port,
            open: true,
            latency,
            banner,
            tls: port === 465
          });
        });

        // If no data received, still report as open
        setTimeout(() => {
          if (!banner) {
            socket.destroy();
            resolve({
              port,
              open: true,
              latency,
              banner: null,
              tls: port === 465
            });
          }
        }, 2000);
      });

      socket.on('timeout', () => {
        socket.destroy();
        resolve({ port, open: false, error: 'timeout' });
      });

      socket.on('error', (error) => {
        socket.destroy();
        resolve({ port, open: false, error: error.code || error.message });
      });

      socket.connect(port, host);
    });
  }

  async testStartTLS(params) {
    const { host, port = 587, timeout = 15000 } = params;
    if (!host) throw new Error('host is required');

    return new Promise((resolve) => {
      const socket = new net.Socket();
      let step = 'connecting';
      let responses = [];

      socket.setTimeout(timeout);

      socket.on('connect', () => {
        step = 'connected';
      });

      socket.on('data', (data) => {
        const response = data.toString().trim();
        responses.push(response);

        if (step === 'connected' && response.startsWith('220')) {
          step = 'ehlo';
          socket.write('EHLO test.local\r\n');
        } else if (step === 'ehlo' && response.startsWith('250')) {
          const supportsStartTLS = response.includes('STARTTLS');
          if (supportsStartTLS) {
            step = 'starttls';
            socket.write('STARTTLS\r\n');
          } else {
            socket.write('QUIT\r\n');
            socket.destroy();
            resolve({
              host,
              port,
              success: false,
              supportsStartTLS: false,
              responses
            });
          }
        } else if (step === 'starttls' && response.startsWith('220')) {
          // Upgrade to TLS
          const tlsSocket = tls.connect({
            socket,
            host,
            servername: host,
            rejectUnauthorized: false
          }, () => {
            const cert = tlsSocket.getPeerCertificate();
            tlsSocket.write('QUIT\r\n');
            tlsSocket.destroy();
            resolve({
              host,
              port,
              success: true,
              supportsStartTLS: true,
              tlsVersion: tlsSocket.getProtocol(),
              cipher: tlsSocket.getCipher(),
              certificate: {
                subject: cert.subject,
                issuer: cert.issuer,
                validFrom: cert.valid_from,
                validTo: cert.valid_to
              },
              responses
            });
          });

          tlsSocket.on('error', (err) => {
            resolve({
              host,
              port,
              success: false,
              supportsStartTLS: true,
              tlsError: err.message,
              responses
            });
          });
        }
      });

      socket.on('timeout', () => {
        socket.destroy();
        resolve({
          host,
          port,
          success: false,
          error: 'timeout',
          step,
          responses
        });
      });

      socket.on('error', (error) => {
        socket.destroy();
        resolve({
          host,
          port,
          success: false,
          error: error.message,
          step,
          responses
        });
      });

      socket.connect(port, host);
    });
  }

  async testAuth(params) {
    const { host, port = 587, username, password, timeout = 15000 } = params;
    if (!host) throw new Error('host is required');
    if (!username || !password) throw new Error('username and password are required');

    // This is a test capability - never actually authenticate with real credentials
    // Just check if the server supports authentication
    return new Promise((resolve) => {
      const socket = new net.Socket();
      let step = 'connecting';
      let authMethods = [];

      socket.setTimeout(timeout);

      socket.on('connect', () => {
        step = 'connected';
      });

      socket.on('data', (data) => {
        const response = data.toString().trim();

        if (step === 'connected' && response.startsWith('220')) {
          step = 'ehlo';
          socket.write('EHLO test.local\r\n');
        } else if (step === 'ehlo' && response.startsWith('250')) {
          // Parse auth methods
          const lines = response.split('\n');
          for (const line of lines) {
            if (line.includes('AUTH')) {
              const parts = line.split('AUTH')[1].trim().split(' ');
              authMethods = parts.filter(p => p.length > 0);
            }
          }

          socket.write('QUIT\r\n');
          socket.destroy();

          resolve({
            host,
            port,
            supportsAuth: authMethods.length > 0,
            authMethods,
            recommendedMethod: this.getRecommendedAuthMethod(authMethods),
            note: 'Actual authentication not performed for security reasons'
          });
        }
      });

      socket.on('timeout', () => {
        socket.destroy();
        resolve({
          host,
          port,
          supportsAuth: false,
          error: 'timeout'
        });
      });

      socket.on('error', (error) => {
        socket.destroy();
        resolve({
          host,
          port,
          supportsAuth: false,
          error: error.message
        });
      });

      socket.connect(port, host);
    });
  }

  async testRecipient(params) {
    const { email, timeout = 15000 } = params;
    if (!email) throw new Error('email is required');

    // Extract domain
    const domain = email.split('@')[1];
    if (!domain) throw new Error('Invalid email format');

    // Get MX records
    let mxRecords;
    try {
      mxRecords = await dns.resolveMx(domain);
    } catch (e) {
      return {
        email,
        valid: false,
        error: 'Domain has no MX records'
      };
    }

    if (mxRecords.length === 0) {
      return {
        email,
        valid: false,
        error: 'Domain has no MX records'
      };
    }

    // Sort by priority and get primary
    const primary = mxRecords.sort((a, b) => a.priority - b.priority)[0];

    // Test RCPT TO on primary MX
    return new Promise((resolve) => {
      const socket = new net.Socket();
      let step = 'connecting';

      socket.setTimeout(timeout);

      socket.on('connect', () => {
        step = 'connected';
      });

      socket.on('data', (data) => {
        const response = data.toString().trim();
        const code = parseInt(response.substring(0, 3));

        if (step === 'connected' && code === 220) {
          step = 'ehlo';
          socket.write('EHLO test.local\r\n');
        } else if (step === 'ehlo' && code === 250) {
          step = 'mail_from';
          socket.write('MAIL FROM:<test@test.local>\r\n');
        } else if (step === 'mail_from' && code === 250) {
          step = 'rcpt_to';
          socket.write(`RCPT TO:<${email}>\r\n`);
        } else if (step === 'rcpt_to') {
          socket.write('QUIT\r\n');
          socket.destroy();

          if (code === 250 || code === 251) {
            resolve({
              email,
              valid: true,
              accepted: true,
              mxServer: primary.exchange
            });
          } else if (code === 550 || code === 551 || code === 553) {
            resolve({
              email,
              valid: false,
              accepted: false,
              rejectionCode: code,
              rejectionMessage: response,
              mxServer: primary.exchange
            });
          } else if (code === 450 || code === 451 || code === 452) {
            resolve({
              email,
              valid: null,
              accepted: null,
              reason: 'Server returned temporary error',
              code,
              mxServer: primary.exchange
            });
          } else {
            resolve({
              email,
              valid: null,
              accepted: null,
              reason: 'Unexpected response',
              code,
              response,
              mxServer: primary.exchange
            });
          }
        }
      });

      socket.on('timeout', () => {
        socket.destroy();
        resolve({
          email,
          valid: null,
          error: 'Connection timeout',
          mxServer: primary.exchange
        });
      });

      socket.on('error', (error) => {
        socket.destroy();
        resolve({
          email,
          valid: null,
          error: error.message,
          mxServer: primary.exchange
        });
      });

      socket.connect(25, primary.exchange);
    });
  }

  async validateEmail(params) {
    const { email } = params;
    if (!email) throw new Error('email is required');

    const result = {
      email,
      format: this.validateEmailFormat(email),
      domain: null,
      mx: null,
      deliverable: null
    };

    if (!result.format.valid) {
      return result;
    }

    const domain = email.split('@')[1];

    // Check domain
    try {
      const ns = await dns.resolveNs(domain);
      result.domain = { valid: true, nameservers: ns };
    } catch (e) {
      result.domain = { valid: false, error: 'Domain does not exist' };
      return result;
    }

    // Check MX
    try {
      const mx = await dns.resolveMx(domain);
      result.mx = {
        exists: mx.length > 0,
        records: mx.sort((a, b) => a.priority - b.priority)
      };
    } catch (e) {
      result.mx = { exists: false };
    }

    // Deliverability check
    if (result.mx?.exists) {
      const rcptResult = await this.testRecipient({ email, timeout: 10000 });
      result.deliverable = {
        checked: true,
        accepted: rcptResult.accepted,
        valid: rcptResult.valid
      };
    } else {
      result.deliverable = {
        checked: false,
        reason: 'No MX records'
      };
    }

    return result;
  }

  validateEmailFormat(email) {
    const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const valid = regex.test(email);

    const issues = [];
    if (!valid) {
      if (!email.includes('@')) issues.push('Missing @ symbol');
      if (email.includes(' ')) issues.push('Contains spaces');
      if (!email.split('@')[1]?.includes('.')) issues.push('Invalid domain format');
    }

    return { valid, issues };
  }

  async checkBlacklist(params) {
    const { ip, domain } = params;
    if (!ip && !domain) throw new Error('ip or domain is required');

    const blacklists = [
      'zen.spamhaus.org',
      'bl.spamcop.net',
      'b.barracudacentral.org',
      'dnsbl.sorbs.net',
      'spam.dnsbl.sorbs.net'
    ];

    const results = [];
    const target = ip || domain;

    // Reverse IP for DNSBL lookup
    const reversedIP = ip ? ip.split('.').reverse().join('.') : null;

    for (const bl of blacklists) {
      const lookup = reversedIP ? `${reversedIP}.${bl}` : `${domain}.${bl}`;

      try {
        await dns.resolve4(lookup);
        results.push({
          blacklist: bl,
          listed: true
        });
      } catch (e) {
        results.push({
          blacklist: bl,
          listed: false
        });
      }
    }

    return {
      target,
      type: ip ? 'ip' : 'domain',
      results,
      listedCount: results.filter(r => r.listed).length,
      clean: results.every(r => !r.listed)
    };
  }

  async runDiagnostics(params) {
    const { domain } = params;
    if (!domain) throw new Error('domain is required');

    const results = {
      domain,
      timestamp: new Date().toISOString(),
      mxRecords: null,
      spf: null,
      dkim: null,
      dmarc: null,
      connectivity: [],
      score: 0,
      maxScore: 100,
      recommendations: []
    };

    // Check MX records
    try {
      const mx = await dns.resolveMx(domain);
      results.mxRecords = {
        found: true,
        records: mx.sort((a, b) => a.priority - b.priority),
        count: mx.length
      };
      results.score += 25;
    } catch (e) {
      results.mxRecords = { found: false, error: e.code };
      results.recommendations.push('Add MX records to receive email');
    }

    // Check SPF
    try {
      const txt = await dns.resolveTxt(domain);
      const flat = txt.map(r => r.join(''));
      const spf = flat.find(r => r.startsWith('v=spf1'));
      if (spf) {
        results.spf = { found: true, record: spf, valid: true };
        results.score += 25;
      } else {
        results.spf = { found: false };
        results.recommendations.push('Add an SPF record to prevent email spoofing');
      }
    } catch (e) {
      results.spf = { found: false, error: e.code };
      results.recommendations.push('Add an SPF record to prevent email spoofing');
    }

    // Check DMARC
    try {
      const dmarc = await dns.resolveTxt(`_dmarc.${domain}`);
      const flat = dmarc.map(r => r.join(''));
      const record = flat.find(r => r.startsWith('v=DMARC1'));
      if (record) {
        results.dmarc = { found: true, record, valid: true };
        results.score += 25;
      } else {
        results.dmarc = { found: false };
        results.recommendations.push('Add a DMARC record for better email authentication');
      }
    } catch (e) {
      results.dmarc = { found: false };
      results.recommendations.push('Add a DMARC record for better email authentication');
    }

    // Check connectivity to primary MX
    if (results.mxRecords?.found) {
      const primary = results.mxRecords.records[0];
      const connectivity = await this.testConnection({
        host: primary.exchange,
        port: [25, 587, 465],
        timeout: 5000
      });
      results.connectivity = connectivity.ports;

      if (connectivity.anyOpen) {
        results.score += 25;
      } else {
        results.recommendations.push('Ensure mail server ports are accessible');
      }
    }

    // Add grade
    results.grade = this.getGrade(results.score);

    return results;
  }

  getRecommendedPort(results) {
    // Prefer 587 (submission) > 465 (SMTPS) > 25 (SMTP)
    const open = results.filter(r => r.open);
    if (open.find(r => r.port === 587)) return 587;
    if (open.find(r => r.port === 465)) return 465;
    if (open.find(r => r.port === 25)) return 25;
    return null;
  }

  getRecommendedAuthMethod(methods) {
    // Prefer PLAIN > LOGIN > CRAM-MD5
    if (methods.includes('PLAIN')) return 'PLAIN';
    if (methods.includes('LOGIN')) return 'LOGIN';
    if (methods.includes('CRAM-MD5')) return 'CRAM-MD5';
    return methods[0] || null;
  }

  getGrade(score) {
    if (score >= 90) return 'A';
    if (score >= 80) return 'B';
    if (score >= 70) return 'C';
    if (score >= 60) return 'D';
    return 'F';
  }
}

module.exports = new SMTPHandler();
