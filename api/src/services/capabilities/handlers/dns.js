/**
 * DNS Capability Handlers
 * Handles DNS-related operations
 */

const dns = require('dns').promises;

class DNSHandler {
  async execute(capabilityKey, params, context) {
    const handlers = {
      'dns.lookup.a': () => this.lookupA(params),
      'dns.lookup.aaaa': () => this.lookupAAAA(params),
      'dns.lookup.mx': () => this.lookupMX(params),
      'dns.lookup.txt': () => this.lookupTXT(params),
      'dns.lookup.ns': () => this.lookupNS(params),
      'dns.lookup.cname': () => this.lookupCNAME(params),
      'dns.lookup.soa': () => this.lookupSOA(params),
      'dns.lookup.ptr': () => this.lookupPTR(params),
      'dns.lookup.srv': () => this.lookupSRV(params),
      'dns.lookup.any': () => this.lookupAny(params),
      'dns.reverse': () => this.reverseLookup(params),
      'dns.validate.domain': () => this.validateDomain(params),
      'dns.validate.email_domain': () => this.validateEmailDomain(params)
    };

    const handler = handlers[capabilityKey];
    if (!handler) {
      throw new Error(`Unknown DNS capability: ${capabilityKey}`);
    }

    return await handler();
  }

  async lookupA(params) {
    const { domain } = params;
    if (!domain) throw new Error('domain is required');

    try {
      const addresses = await dns.resolve4(domain);
      return {
        domain,
        type: 'A',
        records: addresses,
        count: addresses.length
      };
    } catch (error) {
      return {
        domain,
        type: 'A',
        records: [],
        error: error.code,
        message: this.getDNSErrorMessage(error.code)
      };
    }
  }

  async lookupAAAA(params) {
    const { domain } = params;
    if (!domain) throw new Error('domain is required');

    try {
      const addresses = await dns.resolve6(domain);
      return {
        domain,
        type: 'AAAA',
        records: addresses,
        count: addresses.length
      };
    } catch (error) {
      return {
        domain,
        type: 'AAAA',
        records: [],
        error: error.code,
        message: this.getDNSErrorMessage(error.code)
      };
    }
  }

  async lookupMX(params) {
    const { domain } = params;
    if (!domain) throw new Error('domain is required');

    try {
      const records = await dns.resolveMx(domain);
      const sorted = records.sort((a, b) => a.priority - b.priority);
      return {
        domain,
        type: 'MX',
        records: sorted.map(r => ({
          priority: r.priority,
          exchange: r.exchange
        })),
        count: sorted.length,
        primaryMX: sorted[0]?.exchange || null
      };
    } catch (error) {
      return {
        domain,
        type: 'MX',
        records: [],
        error: error.code,
        message: this.getDNSErrorMessage(error.code)
      };
    }
  }

  async lookupTXT(params) {
    const { domain } = params;
    if (!domain) throw new Error('domain is required');

    try {
      const records = await dns.resolveTxt(domain);
      // Flatten multi-part TXT records
      const flattened = records.map(r => r.join(''));
      return {
        domain,
        type: 'TXT',
        records: flattened,
        count: flattened.length,
        spf: flattened.find(r => r.startsWith('v=spf1')) || null,
        dmarc: flattened.find(r => r.startsWith('v=DMARC1')) || null,
        dkim: flattened.filter(r => r.includes('DKIM')).length > 0
      };
    } catch (error) {
      return {
        domain,
        type: 'TXT',
        records: [],
        error: error.code,
        message: this.getDNSErrorMessage(error.code)
      };
    }
  }

  async lookupNS(params) {
    const { domain } = params;
    if (!domain) throw new Error('domain is required');

    try {
      const records = await dns.resolveNs(domain);
      return {
        domain,
        type: 'NS',
        records,
        count: records.length
      };
    } catch (error) {
      return {
        domain,
        type: 'NS',
        records: [],
        error: error.code,
        message: this.getDNSErrorMessage(error.code)
      };
    }
  }

  async lookupCNAME(params) {
    const { domain } = params;
    if (!domain) throw new Error('domain is required');

    try {
      const records = await dns.resolveCname(domain);
      return {
        domain,
        type: 'CNAME',
        records,
        count: records.length
      };
    } catch (error) {
      return {
        domain,
        type: 'CNAME',
        records: [],
        error: error.code,
        message: this.getDNSErrorMessage(error.code)
      };
    }
  }

  async lookupSOA(params) {
    const { domain } = params;
    if (!domain) throw new Error('domain is required');

    try {
      const record = await dns.resolveSoa(domain);
      return {
        domain,
        type: 'SOA',
        record: {
          nsname: record.nsname,
          hostmaster: record.hostmaster,
          serial: record.serial,
          refresh: record.refresh,
          retry: record.retry,
          expire: record.expire,
          minttl: record.minttl
        }
      };
    } catch (error) {
      return {
        domain,
        type: 'SOA',
        record: null,
        error: error.code,
        message: this.getDNSErrorMessage(error.code)
      };
    }
  }

  async lookupPTR(params) {
    const { ip } = params;
    if (!ip) throw new Error('ip is required');

    try {
      const hostnames = await dns.reverse(ip);
      return {
        ip,
        type: 'PTR',
        hostnames,
        count: hostnames.length
      };
    } catch (error) {
      return {
        ip,
        type: 'PTR',
        hostnames: [],
        error: error.code,
        message: this.getDNSErrorMessage(error.code)
      };
    }
  }

  async lookupSRV(params) {
    const { domain, service, protocol } = params;
    if (!domain) throw new Error('domain is required');

    const name = service && protocol
      ? `_${service}._${protocol}.${domain}`
      : domain;

    try {
      const records = await dns.resolveSrv(name);
      return {
        domain: name,
        type: 'SRV',
        records: records.map(r => ({
          priority: r.priority,
          weight: r.weight,
          port: r.port,
          name: r.name
        })),
        count: records.length
      };
    } catch (error) {
      return {
        domain: name,
        type: 'SRV',
        records: [],
        error: error.code,
        message: this.getDNSErrorMessage(error.code)
      };
    }
  }

  async lookupAny(params) {
    const { domain } = params;
    if (!domain) throw new Error('domain is required');

    try {
      const records = await dns.resolveAny(domain);
      return {
        domain,
        type: 'ANY',
        records,
        count: records.length
      };
    } catch (error) {
      return {
        domain,
        type: 'ANY',
        records: [],
        error: error.code,
        message: this.getDNSErrorMessage(error.code)
      };
    }
  }

  async reverseLookup(params) {
    const { ip } = params;
    if (!ip) throw new Error('ip is required');

    return await this.lookupPTR(params);
  }

  async validateDomain(params) {
    const { domain } = params;
    if (!domain) throw new Error('domain is required');

    const results = {
      domain,
      valid: false,
      hasA: false,
      hasAAAA: false,
      hasMX: false,
      hasNS: false,
      details: {}
    };

    // Check A records
    try {
      const a = await dns.resolve4(domain);
      results.hasA = a.length > 0;
      results.details.a = a;
    } catch (e) {
      results.details.a = [];
    }

    // Check AAAA records
    try {
      const aaaa = await dns.resolve6(domain);
      results.hasAAAA = aaaa.length > 0;
      results.details.aaaa = aaaa;
    } catch (e) {
      results.details.aaaa = [];
    }

    // Check MX records
    try {
      const mx = await dns.resolveMx(domain);
      results.hasMX = mx.length > 0;
      results.details.mx = mx;
    } catch (e) {
      results.details.mx = [];
    }

    // Check NS records
    try {
      const ns = await dns.resolveNs(domain);
      results.hasNS = ns.length > 0;
      results.details.ns = ns;
    } catch (e) {
      results.details.ns = [];
    }

    // Domain is valid if it has at least NS records
    results.valid = results.hasNS;

    return results;
  }

  async validateEmailDomain(params) {
    const { domain } = params;
    if (!domain) throw new Error('domain is required');

    const results = {
      domain,
      canReceiveEmail: false,
      hasMX: false,
      hasA: false,
      hasSPF: false,
      hasDMARC: false,
      mailServers: [],
      spfRecord: null,
      dmarcRecord: null
    };

    // Check MX records
    try {
      const mx = await dns.resolveMx(domain);
      results.hasMX = mx.length > 0;
      results.mailServers = mx.sort((a, b) => a.priority - b.priority);
    } catch (e) {
      // No MX records
    }

    // Check A records (fallback for email)
    try {
      const a = await dns.resolve4(domain);
      results.hasA = a.length > 0;
    } catch (e) {
      // No A records
    }

    // Check SPF
    try {
      const txt = await dns.resolveTxt(domain);
      const flat = txt.map(r => r.join(''));
      const spf = flat.find(r => r.startsWith('v=spf1'));
      if (spf) {
        results.hasSPF = true;
        results.spfRecord = spf;
      }
    } catch (e) {
      // No TXT records
    }

    // Check DMARC
    try {
      const dmarc = await dns.resolveTxt(`_dmarc.${domain}`);
      const flat = dmarc.map(r => r.join(''));
      const record = flat.find(r => r.startsWith('v=DMARC1'));
      if (record) {
        results.hasDMARC = true;
        results.dmarcRecord = record;
      }
    } catch (e) {
      // No DMARC record
    }

    // Can receive email if has MX or A records
    results.canReceiveEmail = results.hasMX || results.hasA;

    return results;
  }

  getDNSErrorMessage(code) {
    const messages = {
      'ENODATA': 'No records found for this query type',
      'ENOTFOUND': 'Domain not found',
      'ENONAME': 'DNS server returned no name for the query',
      'ESERVFAIL': 'DNS server failed',
      'ETIMEOUT': 'DNS query timed out',
      'ECONNREFUSED': 'DNS connection refused'
    };
    return messages[code] || `DNS error: ${code}`;
  }
}

module.exports = new DNSHandler();
