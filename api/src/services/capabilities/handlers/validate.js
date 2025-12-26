/**
 * Validation Capability Handlers
 * Handles input validation and format checking
 */

class ValidateHandler {
  async execute(capabilityKey, params, context) {
    const handlers = {
      'validate.email': () => this.validateEmail(params),
      'validate.url': () => this.validateUrl(params),
      'validate.phone': () => this.validatePhone(params),
      'validate.credit_card': () => this.validateCreditCard(params),
      'validate.json': () => this.validateJson(params),
      'validate.uuid': () => this.validateUuid(params),
      'validate.ip': () => this.validateIp(params),
      'validate.date': () => this.validateDate(params),
      'validate.regex': () => this.validateRegex(params),
      'validate.schema': () => this.validateSchema(params),
      'validate.password': () => this.validatePassword(params),
      'validate.username': () => this.validateUsername(params)
    };

    const handler = handlers[capabilityKey];
    if (!handler) {
      throw new Error(`Unknown validation capability: ${capabilityKey}`);
    }

    return await handler();
  }

  validateEmail(params) {
    const { email, strict = false } = params;
    if (!email) throw new Error('email is required');

    const result = {
      email,
      valid: false,
      normalized: null,
      issues: []
    };

    // Basic format check
    const basicRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!basicRegex.test(email)) {
      result.issues.push('Invalid email format');
      return result;
    }

    // Strict RFC 5322 check
    if (strict) {
      const strictRegex = /^(?:[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*|"(?:[\x01-\x08\x0b\x0c\x0e-\x1f\x21\x23-\x5b\x5d-\x7f]|\\[\x01-\x09\x0b\x0c\x0e-\x7f])*")@(?:(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?|\[(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?|[a-z0-9-]*[a-z0-9]:(?:[\x01-\x08\x0b\x0c\x0e-\x1f\x21-\x5a\x53-\x7f]|\\[\x01-\x09\x0b\x0c\x0e-\x7f])+)\])$/i;
      if (!strictRegex.test(email)) {
        result.issues.push('Email does not conform to RFC 5322');
        return result;
      }
    }

    const [localPart, domain] = email.split('@');

    // Check local part
    if (localPart.length > 64) {
      result.issues.push('Local part exceeds 64 characters');
    }
    if (localPart.startsWith('.') || localPart.endsWith('.')) {
      result.issues.push('Local part cannot start or end with a dot');
    }
    if (localPart.includes('..')) {
      result.issues.push('Local part cannot contain consecutive dots');
    }

    // Check domain
    if (domain.length > 253) {
      result.issues.push('Domain exceeds 253 characters');
    }
    if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/i.test(domain)) {
      result.issues.push('Invalid domain format');
    }

    // Check for disposable email domains
    const disposableDomains = ['tempmail.com', 'throwaway.com', 'mailinator.com', '10minutemail.com'];
    if (disposableDomains.some(d => domain.toLowerCase().includes(d))) {
      result.issues.push('Disposable email domain detected');
    }

    result.valid = result.issues.length === 0;
    result.normalized = email.toLowerCase().trim();
    result.localPart = localPart;
    result.domain = domain;

    return result;
  }

  validateUrl(params) {
    const { url, protocols = ['http', 'https'], requireTld = true } = params;
    if (!url) throw new Error('url is required');

    const result = {
      url,
      valid: false,
      normalized: null,
      issues: [],
      parsed: null
    };

    try {
      const parsed = new URL(url);
      result.parsed = {
        protocol: parsed.protocol.replace(':', ''),
        hostname: parsed.hostname,
        port: parsed.port || null,
        pathname: parsed.pathname,
        search: parsed.search,
        hash: parsed.hash
      };

      // Check protocol
      const protocol = parsed.protocol.replace(':', '');
      if (!protocols.includes(protocol)) {
        result.issues.push(`Protocol '${protocol}' not allowed. Allowed: ${protocols.join(', ')}`);
      }

      // Check TLD
      if (requireTld && !parsed.hostname.includes('.')) {
        result.issues.push('URL must include a TLD');
      }

      // Check for localhost in production-like context
      if (['localhost', '127.0.0.1', '0.0.0.0'].includes(parsed.hostname)) {
        result.issues.push('Localhost URLs detected');
      }

      result.normalized = parsed.href;
      result.valid = result.issues.length === 0;

    } catch (error) {
      result.issues.push('Invalid URL format');
    }

    return result;
  }

  validatePhone(params) {
    const { phone, country = 'US' } = params;
    if (!phone) throw new Error('phone is required');

    const result = {
      phone,
      valid: false,
      normalized: null,
      issues: [],
      type: null
    };

    // Remove all non-digit characters
    const digitsOnly = phone.replace(/\D/g, '');

    // Country-specific validation
    const patterns = {
      US: { regex: /^1?[2-9]\d{2}[2-9]\d{6}$/, length: [10, 11], format: 'XXX-XXX-XXXX' },
      UK: { regex: /^(44)?[1-9]\d{9,10}$/, length: [10, 11, 12], format: 'XXXX XXX XXXX' },
      CA: { regex: /^1?[2-9]\d{2}[2-9]\d{6}$/, length: [10, 11], format: 'XXX-XXX-XXXX' }
    };

    const pattern = patterns[country] || patterns.US;

    if (!pattern.length.includes(digitsOnly.length)) {
      result.issues.push(`Invalid length for ${country} phone number`);
    }

    if (!pattern.regex.test(digitsOnly)) {
      result.issues.push(`Invalid format for ${country} phone number`);
    }

    // Detect type
    if (country === 'US' || country === 'CA') {
      const areaCode = digitsOnly.slice(-10, -7);
      if (['800', '888', '877', '866', '855', '844', '833'].includes(areaCode)) {
        result.type = 'toll-free';
      } else if (['900'].includes(areaCode)) {
        result.type = 'premium';
      } else {
        result.type = 'regular';
      }
    }

    result.valid = result.issues.length === 0;
    if (result.valid && (country === 'US' || country === 'CA')) {
      const formatted = digitsOnly.slice(-10);
      result.normalized = `${formatted.slice(0, 3)}-${formatted.slice(3, 6)}-${formatted.slice(6)}`;
      result.e164 = `+1${formatted}`;
    }

    return result;
  }

  validateCreditCard(params) {
    const { number, expiryMonth, expiryYear, cvv } = params;
    if (!number) throw new Error('number is required');

    const result = {
      valid: false,
      issues: [],
      cardType: null,
      lastFour: null
    };

    // Remove spaces and dashes
    const cleanNumber = number.replace(/[\s-]/g, '');

    // Check if all digits
    if (!/^\d+$/.test(cleanNumber)) {
      result.issues.push('Card number must contain only digits');
      return result;
    }

    // Detect card type
    const cardTypes = {
      visa: /^4[0-9]{12}(?:[0-9]{3})?$/,
      mastercard: /^5[1-5][0-9]{14}$/,
      amex: /^3[47][0-9]{13}$/,
      discover: /^6(?:011|5[0-9]{2})[0-9]{12}$/,
      diners: /^3(?:0[0-5]|[68][0-9])[0-9]{11}$/,
      jcb: /^(?:2131|1800|35\d{3})\d{11}$/
    };

    for (const [type, regex] of Object.entries(cardTypes)) {
      if (regex.test(cleanNumber)) {
        result.cardType = type;
        break;
      }
    }

    if (!result.cardType) {
      result.issues.push('Unrecognized card type');
    }

    // Luhn algorithm check
    const luhnValid = this.luhnCheck(cleanNumber);
    if (!luhnValid) {
      result.issues.push('Invalid card number (Luhn check failed)');
    }

    // Check expiry
    if (expiryMonth !== undefined && expiryYear !== undefined) {
      const month = parseInt(expiryMonth);
      const year = parseInt(expiryYear.toString().slice(-2));
      const now = new Date();
      const currentMonth = now.getMonth() + 1;
      const currentYear = now.getFullYear() % 100;

      if (month < 1 || month > 12) {
        result.issues.push('Invalid expiry month');
      } else if (year < currentYear || (year === currentYear && month < currentMonth)) {
        result.issues.push('Card has expired');
      }
    }

    // Check CVV
    if (cvv !== undefined) {
      const expectedLength = result.cardType === 'amex' ? 4 : 3;
      if (cvv.length !== expectedLength || !/^\d+$/.test(cvv)) {
        result.issues.push(`Invalid CVV (expected ${expectedLength} digits)`);
      }
    }

    result.valid = result.issues.length === 0;
    result.lastFour = cleanNumber.slice(-4);
    result.maskedNumber = `****-****-****-${result.lastFour}`;

    return result;
  }

  luhnCheck(number) {
    let sum = 0;
    let isEven = false;

    for (let i = number.length - 1; i >= 0; i--) {
      let digit = parseInt(number[i]);

      if (isEven) {
        digit *= 2;
        if (digit > 9) digit -= 9;
      }

      sum += digit;
      isEven = !isEven;
    }

    return sum % 10 === 0;
  }

  validateJson(params) {
    const { json, schema } = params;
    if (json === undefined) throw new Error('json is required');

    const result = {
      valid: false,
      issues: [],
      parsed: null
    };

    let parsed;
    try {
      parsed = typeof json === 'string' ? JSON.parse(json) : json;
      result.parsed = parsed;
    } catch (error) {
      result.issues.push(`Invalid JSON: ${error.message}`);
      return result;
    }

    // Schema validation if provided
    if (schema) {
      const schemaErrors = this.validateAgainstSchema(parsed, schema);
      result.issues.push(...schemaErrors);
    }

    result.valid = result.issues.length === 0;
    return result;
  }

  validateUuid(params) {
    const { uuid, version } = params;
    if (!uuid) throw new Error('uuid is required');

    const patterns = {
      1: /^[0-9a-f]{8}-[0-9a-f]{4}-1[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      4: /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      any: /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    };

    const pattern = version ? patterns[version] : patterns.any;
    const valid = pattern.test(uuid);

    return {
      uuid,
      valid,
      version: valid ? uuid.charAt(14) : null
    };
  }

  validateIp(params) {
    const { ip, version } = params;
    if (!ip) throw new Error('ip is required');

    const result = {
      ip,
      valid: false,
      version: null,
      type: null
    };

    // IPv4 check
    const ipv4Regex = /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;
    if (ipv4Regex.test(ip)) {
      result.valid = true;
      result.version = 4;

      // Detect type
      const parts = ip.split('.').map(Number);
      if (parts[0] === 10 ||
          (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
          (parts[0] === 192 && parts[1] === 168)) {
        result.type = 'private';
      } else if (parts[0] === 127) {
        result.type = 'loopback';
      } else if (parts[0] === 0) {
        result.type = 'unspecified';
      } else if (parts[0] >= 224 && parts[0] <= 239) {
        result.type = 'multicast';
      } else {
        result.type = 'public';
      }
    }

    // IPv6 check
    const ipv6Regex = /^(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$|^::(?:[0-9a-fA-F]{1,4}:){0,6}[0-9a-fA-F]{1,4}$|^[0-9a-fA-F]{1,4}::(?:[0-9a-fA-F]{1,4}:){0,5}[0-9a-fA-F]{1,4}$/;
    if (!result.valid && ipv6Regex.test(ip)) {
      result.valid = true;
      result.version = 6;
      result.type = ip === '::1' ? 'loopback' : 'public';
    }

    // Version filter
    if (version && result.version !== version) {
      result.valid = false;
    }

    return result;
  }

  validateDate(params) {
    const { date, format, min, max } = params;
    if (!date) throw new Error('date is required');

    const result = {
      date,
      valid: false,
      parsed: null,
      issues: []
    };

    let parsed;
    try {
      parsed = new Date(date);
      if (isNaN(parsed.getTime())) {
        result.issues.push('Invalid date format');
        return result;
      }
      result.parsed = parsed.toISOString();
    } catch (error) {
      result.issues.push('Invalid date format');
      return result;
    }

    // Range checks
    if (min) {
      const minDate = new Date(min);
      if (parsed < minDate) {
        result.issues.push(`Date must be after ${min}`);
      }
    }

    if (max) {
      const maxDate = new Date(max);
      if (parsed > maxDate) {
        result.issues.push(`Date must be before ${max}`);
      }
    }

    result.valid = result.issues.length === 0;
    return result;
  }

  validateRegex(params) {
    const { value, pattern, flags = '' } = params;
    if (!value) throw new Error('value is required');
    if (!pattern) throw new Error('pattern is required');

    const result = {
      value,
      pattern,
      valid: false,
      matches: null
    };

    try {
      const regex = new RegExp(pattern, flags);
      result.valid = regex.test(value);
      if (result.valid) {
        result.matches = value.match(regex);
      }
    } catch (error) {
      result.error = 'Invalid regex pattern';
    }

    return result;
  }

  validateSchema(params) {
    const { data, schema } = params;
    if (data === undefined) throw new Error('data is required');
    if (!schema) throw new Error('schema is required');

    const errors = this.validateAgainstSchema(data, schema);

    return {
      valid: errors.length === 0,
      errors
    };
  }

  validateAgainstSchema(data, schema, path = '') {
    const errors = [];

    // Type check
    if (schema.type) {
      const actualType = Array.isArray(data) ? 'array' : typeof data;
      if (schema.type !== actualType) {
        errors.push(`${path || 'value'}: expected ${schema.type}, got ${actualType}`);
      }
    }

    // Required properties
    if (schema.required && schema.type === 'object') {
      for (const prop of schema.required) {
        if (data[prop] === undefined) {
          errors.push(`${path}.${prop}: required property missing`);
        }
      }
    }

    // Nested properties
    if (schema.properties && typeof data === 'object') {
      for (const [key, propSchema] of Object.entries(schema.properties)) {
        if (data[key] !== undefined) {
          errors.push(...this.validateAgainstSchema(data[key], propSchema, `${path}.${key}`));
        }
      }
    }

    // Array items
    if (schema.items && Array.isArray(data)) {
      data.forEach((item, index) => {
        errors.push(...this.validateAgainstSchema(item, schema.items, `${path}[${index}]`));
      });
    }

    // Min/max
    if (schema.minimum !== undefined && data < schema.minimum) {
      errors.push(`${path || 'value'}: must be >= ${schema.minimum}`);
    }
    if (schema.maximum !== undefined && data > schema.maximum) {
      errors.push(`${path || 'value'}: must be <= ${schema.maximum}`);
    }

    // String length
    if (schema.minLength !== undefined && typeof data === 'string' && data.length < schema.minLength) {
      errors.push(`${path || 'value'}: must be at least ${schema.minLength} characters`);
    }
    if (schema.maxLength !== undefined && typeof data === 'string' && data.length > schema.maxLength) {
      errors.push(`${path || 'value'}: must be at most ${schema.maxLength} characters`);
    }

    // Enum
    if (schema.enum && !schema.enum.includes(data)) {
      errors.push(`${path || 'value'}: must be one of [${schema.enum.join(', ')}]`);
    }

    return errors;
  }

  validatePassword(params) {
    const { password, minLength = 8, requireUppercase = true, requireLowercase = true, requireNumbers = true, requireSpecial = true } = params;
    if (!password) throw new Error('password is required');

    const result = {
      valid: false,
      strength: 0,
      issues: []
    };

    // Length check
    if (password.length < minLength) {
      result.issues.push(`Password must be at least ${minLength} characters`);
    }

    // Uppercase check
    if (requireUppercase && !/[A-Z]/.test(password)) {
      result.issues.push('Password must contain at least one uppercase letter');
    } else if (/[A-Z]/.test(password)) {
      result.strength += 25;
    }

    // Lowercase check
    if (requireLowercase && !/[a-z]/.test(password)) {
      result.issues.push('Password must contain at least one lowercase letter');
    } else if (/[a-z]/.test(password)) {
      result.strength += 25;
    }

    // Number check
    if (requireNumbers && !/[0-9]/.test(password)) {
      result.issues.push('Password must contain at least one number');
    } else if (/[0-9]/.test(password)) {
      result.strength += 25;
    }

    // Special character check
    if (requireSpecial && !/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      result.issues.push('Password must contain at least one special character');
    } else if (/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      result.strength += 25;
    }

    // Common password check
    const commonPasswords = ['password', '123456', 'qwerty', 'letmein', 'welcome'];
    if (commonPasswords.includes(password.toLowerCase())) {
      result.issues.push('Password is too common');
      result.strength = Math.max(0, result.strength - 50);
    }

    result.valid = result.issues.length === 0;
    result.strengthLabel = result.strength < 50 ? 'weak' : result.strength < 75 ? 'medium' : 'strong';

    return result;
  }

  validateUsername(params) {
    const { username, minLength = 3, maxLength = 30, allowedChars = 'alphanumeric_underscore' } = params;
    if (!username) throw new Error('username is required');

    const result = {
      username,
      valid: false,
      normalized: null,
      issues: []
    };

    // Length check
    if (username.length < minLength) {
      result.issues.push(`Username must be at least ${minLength} characters`);
    }
    if (username.length > maxLength) {
      result.issues.push(`Username must be at most ${maxLength} characters`);
    }

    // Character check
    const patterns = {
      alphanumeric: /^[a-zA-Z0-9]+$/,
      alphanumeric_underscore: /^[a-zA-Z0-9_]+$/,
      alphanumeric_dash: /^[a-zA-Z0-9-]+$/,
      alphanumeric_underscore_dash: /^[a-zA-Z0-9_-]+$/
    };

    const pattern = patterns[allowedChars] || patterns.alphanumeric_underscore;
    if (!pattern.test(username)) {
      result.issues.push('Username contains invalid characters');
    }

    // Must start with letter
    if (!/^[a-zA-Z]/.test(username)) {
      result.issues.push('Username must start with a letter');
    }

    // Reserved usernames
    const reserved = ['admin', 'root', 'system', 'api', 'www', 'mail', 'ftp'];
    if (reserved.includes(username.toLowerCase())) {
      result.issues.push('Username is reserved');
    }

    result.valid = result.issues.length === 0;
    result.normalized = username.toLowerCase();

    return result;
  }
}

module.exports = new ValidateHandler();
