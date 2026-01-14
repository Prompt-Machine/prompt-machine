/**
 * Format & Display Capability Handler
 * Provides data formatting and display transformations
 *
 * Capabilities:
 * - format.number: Number formatting (locale, decimals)
 * - format.currency: Currency formatting
 * - format.date: Date formatting
 * - format.phone: Phone number formatting
 * - format.bytes: File size formatting
 * - format.duration: Time duration formatting
 * - format.ordinal: Number to ordinal (1st, 2nd, 3rd)
 * - format.pluralize: Pluralization
 * - format.mask: Data masking (credit card, SSN, etc.)
 * - format.json: JSON formatting
 * - format.list: Array to list formatting
 */

const { logger } = require('../../../utils/logger');

class FormatHandler {
  constructor() {
    this.capabilities = {
      'format.number': this.formatNumber.bind(this),
      'format.currency': this.formatCurrency.bind(this),
      'format.date': this.formatDate.bind(this),
      'format.phone': this.formatPhone.bind(this),
      'format.bytes': this.formatBytes.bind(this),
      'format.duration': this.formatDuration.bind(this),
      'format.ordinal': this.formatOrdinal.bind(this),
      'format.pluralize': this.pluralize.bind(this),
      'format.mask': this.maskData.bind(this),
      'format.json': this.formatJson.bind(this),
      'format.list': this.formatList.bind(this),
      'format.table': this.formatTable.bind(this)
    };
  }

  async execute(capabilityKey, params, context = {}) {
    const handler = this.capabilities[capabilityKey];
    if (!handler) {
      throw new Error(`Unknown format capability: ${capabilityKey}`);
    }

    try {
      const result = await handler(params, context);
      return { success: true, ...result };
    } catch (error) {
      logger.error(`Format capability error [${capabilityKey}]:`, error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Format number
   */
  async formatNumber(params) {
    const {
      value,
      decimals = 2,
      locale = 'en-US',
      notation,
      useGrouping = true
    } = params;

    if (value === undefined) {
      throw new Error('value is required');
    }

    const num = parseFloat(value);
    if (isNaN(num)) {
      throw new Error('value must be a valid number');
    }

    const options = {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      useGrouping
    };

    if (notation) {
      options.notation = notation; // 'compact', 'scientific', 'engineering'
    }

    const formatted = new Intl.NumberFormat(locale, options).format(num);

    return { result: formatted, original: num };
  }

  /**
   * Format currency
   */
  async formatCurrency(params) {
    const {
      value,
      currency = 'USD',
      locale = 'en-US',
      display = 'symbol'
    } = params;

    if (value === undefined) {
      throw new Error('value is required');
    }

    const num = parseFloat(value);
    if (isNaN(num)) {
      throw new Error('value must be a valid number');
    }

    const formatted = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currency.toUpperCase(),
      currencyDisplay: display // 'symbol', 'code', 'name'
    }).format(num);

    return { result: formatted, original: num, currency };
  }

  /**
   * Format date
   */
  async formatDate(params) {
    const {
      value,
      format = 'medium',
      locale = 'en-US',
      timezone,
      includeTime = false
    } = params;

    if (!value) {
      throw new Error('value is required');
    }

    let date;
    if (value === 'now') {
      date = new Date();
    } else if (typeof value === 'number') {
      date = new Date(value);
    } else {
      date = new Date(value);
    }

    if (isNaN(date.getTime())) {
      throw new Error('Invalid date value');
    }

    const options = {
      timeZone: timezone
    };

    // Preset formats
    switch (format.toLowerCase()) {
      case 'full':
        options.dateStyle = 'full';
        break;
      case 'long':
        options.dateStyle = 'long';
        break;
      case 'medium':
        options.dateStyle = 'medium';
        break;
      case 'short':
        options.dateStyle = 'short';
        break;
      case 'iso':
        return { result: date.toISOString(), original: value };
      case 'timestamp':
        return { result: date.getTime(), original: value };
      case 'relative':
        return { result: this.getRelativeTime(date), original: value };
      default:
        // Custom format patterns
        return { result: this.customDateFormat(date, format), original: value };
    }

    if (includeTime) {
      options.timeStyle = 'short';
    }

    const formatted = new Intl.DateTimeFormat(locale, options).format(date);

    return { result: formatted, original: value, timestamp: date.getTime() };
  }

  getRelativeTime(date) {
    const now = new Date();
    const diffMs = now - date;
    const diffSec = Math.round(diffMs / 1000);
    const diffMin = Math.round(diffSec / 60);
    const diffHour = Math.round(diffMin / 60);
    const diffDay = Math.round(diffHour / 24);
    const diffWeek = Math.round(diffDay / 7);
    const diffMonth = Math.round(diffDay / 30);
    const diffYear = Math.round(diffDay / 365);

    const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

    if (Math.abs(diffSec) < 60) return rtf.format(-diffSec, 'second');
    if (Math.abs(diffMin) < 60) return rtf.format(-diffMin, 'minute');
    if (Math.abs(diffHour) < 24) return rtf.format(-diffHour, 'hour');
    if (Math.abs(diffDay) < 7) return rtf.format(-diffDay, 'day');
    if (Math.abs(diffWeek) < 4) return rtf.format(-diffWeek, 'week');
    if (Math.abs(diffMonth) < 12) return rtf.format(-diffMonth, 'month');
    return rtf.format(-diffYear, 'year');
  }

  customDateFormat(date, format) {
    const pad = (n) => String(n).padStart(2, '0');

    const tokens = {
      'YYYY': date.getFullYear(),
      'YY': String(date.getFullYear()).slice(-2),
      'MM': pad(date.getMonth() + 1),
      'M': date.getMonth() + 1,
      'DD': pad(date.getDate()),
      'D': date.getDate(),
      'HH': pad(date.getHours()),
      'H': date.getHours(),
      'hh': pad(date.getHours() % 12 || 12),
      'h': date.getHours() % 12 || 12,
      'mm': pad(date.getMinutes()),
      'm': date.getMinutes(),
      'ss': pad(date.getSeconds()),
      's': date.getSeconds(),
      'A': date.getHours() >= 12 ? 'PM' : 'AM',
      'a': date.getHours() >= 12 ? 'pm' : 'am'
    };

    let result = format;
    for (const [token, value] of Object.entries(tokens)) {
      result = result.replace(new RegExp(token, 'g'), String(value));
    }

    return result;
  }

  /**
   * Format phone number
   */
  async formatPhone(params) {
    const { value, country = 'US', format = 'national' } = params;

    if (!value) {
      throw new Error('value is required');
    }

    // Strip non-numeric characters
    const digits = String(value).replace(/\D/g, '');

    // Basic US/Canada formatting
    if (country.toUpperCase() === 'US' || country.toUpperCase() === 'CA') {
      if (digits.length === 10) {
        const formatted = format === 'international'
          ? `+1 (${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`
          : `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
        return { result: formatted, original: value };
      }
      if (digits.length === 11 && digits[0] === '1') {
        const formatted = format === 'international'
          ? `+1 (${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`
          : `(${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
        return { result: formatted, original: value };
      }
    }

    // UK formatting
    if (country.toUpperCase() === 'UK' || country.toUpperCase() === 'GB') {
      if (digits.length === 11 && digits.startsWith('0')) {
        const formatted = format === 'international'
          ? `+44 ${digits.slice(1, 5)} ${digits.slice(5)}`
          : `${digits.slice(0, 5)} ${digits.slice(5)}`;
        return { result: formatted, original: value };
      }
    }

    // Generic international format
    const formatted = format === 'international' && !digits.startsWith('+')
      ? `+${digits}`
      : digits;

    return { result: formatted, original: value };
  }

  /**
   * Format bytes/file size
   */
  async formatBytes(params) {
    const { value, decimals = 2, binary = true } = params;

    if (value === undefined) {
      throw new Error('value is required');
    }

    const bytes = parseFloat(value);
    if (isNaN(bytes) || bytes < 0) {
      throw new Error('value must be a non-negative number');
    }

    if (bytes === 0) {
      return { result: '0 Bytes', original: bytes };
    }

    const k = binary ? 1024 : 1000;
    const units = binary
      ? ['Bytes', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB']
      : ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB'];

    const i = Math.floor(Math.log(bytes) / Math.log(k));
    const size = parseFloat((bytes / Math.pow(k, i)).toFixed(decimals));

    return {
      result: `${size} ${units[i]}`,
      original: bytes,
      value: size,
      unit: units[i]
    };
  }

  /**
   * Format duration
   */
  async formatDuration(params) {
    const { value, unit = 'seconds', format = 'long' } = params;

    if (value === undefined) {
      throw new Error('value is required');
    }

    let totalSeconds = parseFloat(value);

    // Convert to seconds
    switch (unit.toLowerCase()) {
      case 'ms':
      case 'milliseconds':
        totalSeconds /= 1000;
        break;
      case 'minutes':
      case 'min':
        totalSeconds *= 60;
        break;
      case 'hours':
      case 'h':
        totalSeconds *= 3600;
        break;
      case 'days':
      case 'd':
        totalSeconds *= 86400;
        break;
    }

    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = Math.floor(totalSeconds % 60);

    let result;
    switch (format.toLowerCase()) {
      case 'long':
        const parts = [];
        if (days > 0) parts.push(`${days} day${days !== 1 ? 's' : ''}`);
        if (hours > 0) parts.push(`${hours} hour${hours !== 1 ? 's' : ''}`);
        if (minutes > 0) parts.push(`${minutes} minute${minutes !== 1 ? 's' : ''}`);
        if (seconds > 0 || parts.length === 0) parts.push(`${seconds} second${seconds !== 1 ? 's' : ''}`);
        result = parts.join(', ');
        break;
      case 'short':
        const shortParts = [];
        if (days > 0) shortParts.push(`${days}d`);
        if (hours > 0) shortParts.push(`${hours}h`);
        if (minutes > 0) shortParts.push(`${minutes}m`);
        if (seconds > 0 || shortParts.length === 0) shortParts.push(`${seconds}s`);
        result = shortParts.join(' ');
        break;
      case 'clock':
        result = days > 0
          ? `${days}:${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
          : `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
        break;
      default:
        result = `${totalSeconds}s`;
    }

    return { result, days, hours, minutes, seconds, totalSeconds: Math.floor(totalSeconds) };
  }

  /**
   * Format number as ordinal
   */
  async formatOrdinal(params) {
    const { value, locale = 'en' } = params;

    if (value === undefined) {
      throw new Error('value is required');
    }

    const num = parseInt(value);
    if (isNaN(num)) {
      throw new Error('value must be a valid integer');
    }

    let suffix;
    if (locale === 'en') {
      const j = num % 10;
      const k = num % 100;
      if (j === 1 && k !== 11) suffix = 'st';
      else if (j === 2 && k !== 12) suffix = 'nd';
      else if (j === 3 && k !== 13) suffix = 'rd';
      else suffix = 'th';
    } else {
      // Fallback for other locales
      suffix = '.';
    }

    return { result: `${num}${suffix}`, original: num, suffix };
  }

  /**
   * Pluralize word
   */
  async pluralize(params) {
    const { count, singular, plural, includeCount = true } = params;

    if (count === undefined || !singular) {
      throw new Error('count and singular are required');
    }

    const num = parseInt(count);
    const word = num === 1 ? singular : (plural || this.getPlural(singular));

    return {
      result: includeCount ? `${num} ${word}` : word,
      count: num,
      word
    };
  }

  getPlural(word) {
    // Basic English pluralization rules
    const irregulars = {
      'child': 'children',
      'person': 'people',
      'man': 'men',
      'woman': 'women',
      'mouse': 'mice',
      'goose': 'geese',
      'foot': 'feet',
      'tooth': 'teeth'
    };

    const lower = word.toLowerCase();
    if (irregulars[lower]) {
      return word[0] === word[0].toUpperCase()
        ? irregulars[lower].charAt(0).toUpperCase() + irregulars[lower].slice(1)
        : irregulars[lower];
    }

    if (word.match(/(s|x|z|ch|sh)$/i)) return word + 'es';
    if (word.match(/[^aeiou]y$/i)) return word.slice(0, -1) + 'ies';
    if (word.match(/(f|fe)$/i)) return word.replace(/f(e)?$/i, 'ves');
    return word + 's';
  }

  /**
   * Mask sensitive data
   */
  async maskData(params) {
    const { value, type = 'default', visibleChars = 4, maskChar = '*' } = params;

    if (!value) {
      throw new Error('value is required');
    }

    const str = String(value);
    let result;

    switch (type.toLowerCase()) {
      case 'credit_card':
      case 'creditcard':
        // Show last 4 digits
        const digits = str.replace(/\D/g, '');
        if (digits.length >= 4) {
          result = maskChar.repeat(digits.length - 4) + digits.slice(-4);
          // Add spacing like card number
          result = result.match(/.{1,4}/g)?.join(' ') || result;
        } else {
          result = maskChar.repeat(str.length);
        }
        break;

      case 'ssn':
        // Show last 4 digits of SSN
        const ssnDigits = str.replace(/\D/g, '');
        if (ssnDigits.length === 9) {
          result = `${maskChar.repeat(3)}-${maskChar.repeat(2)}-${ssnDigits.slice(-4)}`;
        } else {
          result = maskChar.repeat(str.length);
        }
        break;

      case 'email':
        const [local, domain] = str.split('@');
        if (local && domain) {
          const maskedLocal = local.length > 2
            ? local[0] + maskChar.repeat(local.length - 2) + local.slice(-1)
            : maskChar.repeat(local.length);
          result = `${maskedLocal}@${domain}`;
        } else {
          result = maskChar.repeat(str.length);
        }
        break;

      case 'phone':
        const phoneDigits = str.replace(/\D/g, '');
        if (phoneDigits.length >= 4) {
          result = maskChar.repeat(phoneDigits.length - 4) + phoneDigits.slice(-4);
        } else {
          result = maskChar.repeat(str.length);
        }
        break;

      case 'default':
      default:
        // Show first and last N characters
        if (str.length <= visibleChars * 2) {
          result = maskChar.repeat(str.length);
        } else {
          result = str.slice(0, visibleChars) +
            maskChar.repeat(str.length - visibleChars * 2) +
            str.slice(-visibleChars);
        }
    }

    return { result, type, original: str };
  }

  /**
   * Format JSON
   */
  async formatJson(params) {
    const { value, indent = 2, sortKeys = false } = params;

    if (value === undefined) {
      throw new Error('value is required');
    }

    let obj;
    if (typeof value === 'string') {
      try {
        obj = JSON.parse(value);
      } catch (e) {
        throw new Error('Invalid JSON string');
      }
    } else {
      obj = value;
    }

    if (sortKeys) {
      obj = this.sortObjectKeys(obj);
    }

    const result = JSON.stringify(obj, null, indent);
    const minified = JSON.stringify(obj);

    return {
      result,
      minified,
      size: result.length,
      minifiedSize: minified.length
    };
  }

  sortObjectKeys(obj) {
    if (Array.isArray(obj)) {
      return obj.map(item => this.sortObjectKeys(item));
    }
    if (obj !== null && typeof obj === 'object') {
      return Object.keys(obj).sort().reduce((result, key) => {
        result[key] = this.sortObjectKeys(obj[key]);
        return result;
      }, {});
    }
    return obj;
  }

  /**
   * Format array as list
   */
  async formatList(params) {
    const { items, style = 'and', oxford = true, quotes = false } = params;

    if (!Array.isArray(items)) {
      throw new Error('items must be an array');
    }

    if (items.length === 0) {
      return { result: '' };
    }

    const formatted = quotes
      ? items.map(i => `"${i}"`)
      : items.map(i => String(i));

    if (formatted.length === 1) {
      return { result: formatted[0] };
    }

    if (formatted.length === 2) {
      const connector = style === 'or' ? ' or ' : ' and ';
      return { result: formatted.join(connector) };
    }

    const connector = style === 'or' ? 'or' : 'and';
    const last = formatted.pop();
    const comma = oxford ? ',' : '';
    const result = `${formatted.join(', ')}${comma} ${connector} ${last}`;

    return { result, count: items.length };
  }

  /**
   * Format data as ASCII table
   */
  async formatTable(params) {
    const { data, headers, alignment = 'left' } = params;

    if (!Array.isArray(data)) {
      throw new Error('data must be an array');
    }

    if (data.length === 0) {
      return { result: '(empty table)' };
    }

    // Get headers from first object if not provided
    const cols = headers || Object.keys(data[0]);

    // Calculate column widths
    const widths = cols.map(col => {
      const headerLen = String(col).length;
      const maxDataLen = Math.max(...data.map(row =>
        String(row[col] ?? '').length
      ));
      return Math.max(headerLen, maxDataLen);
    });

    // Build table
    const pad = (str, width, align) => {
      str = String(str);
      if (align === 'right') return str.padStart(width);
      if (align === 'center') {
        const padding = width - str.length;
        const left = Math.floor(padding / 2);
        return str.padStart(str.length + left).padEnd(width);
      }
      return str.padEnd(width);
    };

    const separator = '+' + widths.map(w => '-'.repeat(w + 2)).join('+') + '+';

    const headerRow = '| ' + cols.map((col, i) =>
      pad(col, widths[i], alignment)
    ).join(' | ') + ' |';

    const dataRows = data.map(row =>
      '| ' + cols.map((col, i) =>
        pad(row[col] ?? '', widths[i], alignment)
      ).join(' | ') + ' |'
    );

    const result = [
      separator,
      headerRow,
      separator,
      ...dataRows,
      separator
    ].join('\n');

    return { result, rows: data.length, columns: cols.length };
  }
}

module.exports = new FormatHandler();
