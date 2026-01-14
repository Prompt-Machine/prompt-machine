/**
 * Time & Date Capability Handler
 * Date/time manipulation, parsing, and calculations
 *
 * Capabilities:
 * - time.parse: Parse date strings
 * - time.format: Format dates
 * - time.diff: Calculate difference between dates
 * - time.add: Add time to date
 * - time.subtract: Subtract time from date
 * - time.compare: Compare two dates
 * - time.range: Generate date ranges
 * - time.timezone: Timezone conversions
 * - time.business: Business day calculations
 * - time.relative: Relative time strings
 */

const { logger } = require('../../../utils/logger');

class TimeHandler {
  constructor() {
    this.capabilities = {
      'time.parse': this.parseDate.bind(this),
      'time.format': this.formatDate.bind(this),
      'time.diff': this.dateDiff.bind(this),
      'time.add': this.addTime.bind(this),
      'time.subtract': this.subtractTime.bind(this),
      'time.compare': this.compareDates.bind(this),
      'time.range': this.generateRange.bind(this),
      'time.timezone': this.convertTimezone.bind(this),
      'time.business.days': this.businessDays.bind(this),
      'time.business.add': this.addBusinessDays.bind(this),
      'time.relative': this.relativeTime.bind(this),
      'time.parts': this.getDateParts.bind(this),
      'time.now': this.getCurrentTime.bind(this),
      'time.validate': this.validateDate.bind(this)
    };
  }

  async execute(capabilityKey, params, context = {}) {
    const handler = this.capabilities[capabilityKey];
    if (!handler) {
      throw new Error(`Unknown time capability: ${capabilityKey}`);
    }

    try {
      const result = await handler(params, context);
      return { success: true, ...result };
    } catch (error) {
      logger.error(`Time capability error [${capabilityKey}]:`, error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Parse date string
   */
  async parseDate(params) {
    const { value, format } = params;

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
      throw new Error(`Invalid date: ${value}`);
    }

    return {
      iso: date.toISOString(),
      timestamp: date.getTime(),
      unix: Math.floor(date.getTime() / 1000),
      utc: date.toUTCString(),
      local: date.toString(),
      parts: this.extractParts(date)
    };
  }

  /**
   * Format date
   */
  async formatDate(params) {
    const { value, format = 'YYYY-MM-DD', locale = 'en-US', timezone } = params;

    const date = this.toDate(value);

    if (format === 'iso') {
      return { result: date.toISOString() };
    }

    if (format === 'relative') {
      return this.relativeTime({ value, baseDate: new Date() });
    }

    // Use Intl.DateTimeFormat for locale-aware formatting
    const options = this.getFormatOptions(format);
    if (timezone) options.timeZone = timezone;

    try {
      const formatted = new Intl.DateTimeFormat(locale, options).format(date);
      return { result: formatted, original: value };
    } catch (e) {
      // Fall back to custom formatting
      return { result: this.customFormat(date, format), original: value };
    }
  }

  /**
   * Calculate date difference
   */
  async dateDiff(params) {
    const { date1, date2, unit = 'days' } = params;

    const d1 = this.toDate(date1);
    const d2 = this.toDate(date2);
    const diffMs = d2.getTime() - d1.getTime();

    const conversions = {
      milliseconds: 1,
      seconds: 1000,
      minutes: 60000,
      hours: 3600000,
      days: 86400000,
      weeks: 604800000,
      months: 2629746000, // Average month
      years: 31556952000  // Average year
    };

    const divisor = conversions[unit] || conversions.days;
    const diff = diffMs / divisor;

    return {
      difference: diff,
      unit,
      absolute: Math.abs(diff),
      breakdown: {
        milliseconds: diffMs,
        seconds: Math.floor(diffMs / 1000),
        minutes: Math.floor(diffMs / 60000),
        hours: Math.floor(diffMs / 3600000),
        days: Math.floor(diffMs / 86400000)
      }
    };
  }

  /**
   * Add time to date
   */
  async addTime(params) {
    const { value, amount, unit = 'days' } = params;

    const date = this.toDate(value);
    const result = new Date(date);

    switch (unit) {
      case 'milliseconds':
      case 'ms':
        result.setMilliseconds(result.getMilliseconds() + amount);
        break;
      case 'seconds':
      case 's':
        result.setSeconds(result.getSeconds() + amount);
        break;
      case 'minutes':
      case 'min':
        result.setMinutes(result.getMinutes() + amount);
        break;
      case 'hours':
      case 'h':
        result.setHours(result.getHours() + amount);
        break;
      case 'days':
      case 'd':
        result.setDate(result.getDate() + amount);
        break;
      case 'weeks':
      case 'w':
        result.setDate(result.getDate() + amount * 7);
        break;
      case 'months':
      case 'mo':
        result.setMonth(result.getMonth() + amount);
        break;
      case 'years':
      case 'y':
        result.setFullYear(result.getFullYear() + amount);
        break;
      default:
        throw new Error(`Unknown unit: ${unit}`);
    }

    return {
      result: result.toISOString(),
      original: date.toISOString(),
      added: { amount, unit }
    };
  }

  /**
   * Subtract time from date
   */
  async subtractTime(params) {
    return this.addTime({ ...params, amount: -params.amount });
  }

  /**
   * Compare two dates
   */
  async compareDates(params) {
    const { date1, date2 } = params;

    const d1 = this.toDate(date1);
    const d2 = this.toDate(date2);

    const t1 = d1.getTime();
    const t2 = d2.getTime();

    return {
      equal: t1 === t2,
      date1Before: t1 < t2,
      date1After: t1 > t2,
      sameDay: d1.toDateString() === d2.toDateString(),
      sameMonth: d1.getFullYear() === d2.getFullYear() && d1.getMonth() === d2.getMonth(),
      sameYear: d1.getFullYear() === d2.getFullYear()
    };
  }

  /**
   * Generate date range
   */
  async generateRange(params) {
    const { start, end, step = 1, unit = 'days', format = 'iso' } = params;

    const startDate = this.toDate(start);
    const endDate = this.toDate(end);
    const dates = [];

    const current = new Date(startDate);
    while (current <= endDate) {
      dates.push(format === 'iso' ? current.toISOString() : current.toISOString().slice(0, 10));

      switch (unit) {
        case 'hours':
          current.setHours(current.getHours() + step);
          break;
        case 'days':
          current.setDate(current.getDate() + step);
          break;
        case 'weeks':
          current.setDate(current.getDate() + step * 7);
          break;
        case 'months':
          current.setMonth(current.getMonth() + step);
          break;
        default:
          current.setDate(current.getDate() + step);
      }

      if (dates.length > 1000) break; // Safety limit
    }

    return { dates, count: dates.length, start: startDate.toISOString(), end: endDate.toISOString() };
  }

  /**
   * Convert timezone
   */
  async convertTimezone(params) {
    const { value, fromTimezone = 'UTC', toTimezone } = params;

    if (!toTimezone) {
      throw new Error('toTimezone is required');
    }

    const date = this.toDate(value);

    try {
      const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: toTimezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      });

      const formatted = formatter.format(date);
      const tzName = new Intl.DateTimeFormat('en-US', {
        timeZone: toTimezone,
        timeZoneName: 'short'
      }).format(date).split(' ').pop();

      return {
        result: formatted,
        timezone: toTimezone,
        abbreviation: tzName,
        original: date.toISOString()
      };
    } catch (e) {
      throw new Error(`Invalid timezone: ${toTimezone}`);
    }
  }

  /**
   * Calculate business days between dates
   */
  async businessDays(params) {
    const { start, end, holidays = [] } = params;

    const startDate = this.toDate(start);
    const endDate = this.toDate(end);
    const holidaySet = new Set(holidays.map(h => this.toDate(h).toDateString()));

    let count = 0;
    const current = new Date(startDate);

    while (current <= endDate) {
      const dayOfWeek = current.getDay();
      const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
      const isHoliday = holidaySet.has(current.toDateString());

      if (!isWeekend && !isHoliday) {
        count++;
      }

      current.setDate(current.getDate() + 1);
    }

    return {
      businessDays: count,
      totalDays: Math.round((endDate - startDate) / 86400000) + 1,
      weekendDays: Math.round((endDate - startDate) / 86400000) + 1 - count - holidays.length
    };
  }

  /**
   * Add business days to date
   */
  async addBusinessDays(params) {
    const { value, days, holidays = [] } = params;

    const date = this.toDate(value);
    const holidaySet = new Set(holidays.map(h => this.toDate(h).toDateString()));
    let remaining = Math.abs(days);
    const direction = days >= 0 ? 1 : -1;

    const current = new Date(date);
    while (remaining > 0) {
      current.setDate(current.getDate() + direction);
      const dayOfWeek = current.getDay();
      const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
      const isHoliday = holidaySet.has(current.toDateString());

      if (!isWeekend && !isHoliday) {
        remaining--;
      }
    }

    return {
      result: current.toISOString(),
      original: date.toISOString(),
      businessDaysAdded: days
    };
  }

  /**
   * Get relative time string
   */
  async relativeTime(params) {
    const { value, baseDate = new Date(), locale = 'en' } = params;

    const date = this.toDate(value);
    const base = this.toDate(baseDate);
    const diffMs = date.getTime() - base.getTime();
    const diffSec = Math.round(diffMs / 1000);
    const diffMin = Math.round(diffSec / 60);
    const diffHour = Math.round(diffMin / 60);
    const diffDay = Math.round(diffHour / 24);
    const diffWeek = Math.round(diffDay / 7);
    const diffMonth = Math.round(diffDay / 30);
    const diffYear = Math.round(diffDay / 365);

    try {
      const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
      let result;

      if (Math.abs(diffSec) < 60) result = rtf.format(diffSec, 'second');
      else if (Math.abs(diffMin) < 60) result = rtf.format(diffMin, 'minute');
      else if (Math.abs(diffHour) < 24) result = rtf.format(diffHour, 'hour');
      else if (Math.abs(diffDay) < 7) result = rtf.format(diffDay, 'day');
      else if (Math.abs(diffWeek) < 4) result = rtf.format(diffWeek, 'week');
      else if (Math.abs(diffMonth) < 12) result = rtf.format(diffMonth, 'month');
      else result = rtf.format(diffYear, 'year');

      return { result, isPast: diffMs < 0, isFuture: diffMs > 0 };
    } catch (e) {
      // Fallback
      const abs = Math.abs;
      if (abs(diffSec) < 60) return { result: `${abs(diffSec)} seconds ${diffMs < 0 ? 'ago' : 'from now'}` };
      if (abs(diffMin) < 60) return { result: `${abs(diffMin)} minutes ${diffMs < 0 ? 'ago' : 'from now'}` };
      if (abs(diffHour) < 24) return { result: `${abs(diffHour)} hours ${diffMs < 0 ? 'ago' : 'from now'}` };
      return { result: `${abs(diffDay)} days ${diffMs < 0 ? 'ago' : 'from now'}` };
    }
  }

  /**
   * Get date parts
   */
  async getDateParts(params) {
    const { value } = params;
    const date = this.toDate(value);
    return { parts: this.extractParts(date) };
  }

  /**
   * Get current time
   */
  async getCurrentTime(params) {
    const { timezone } = params;
    const now = new Date();

    const result = {
      iso: now.toISOString(),
      timestamp: now.getTime(),
      unix: Math.floor(now.getTime() / 1000),
      parts: this.extractParts(now)
    };

    if (timezone) {
      try {
        result.local = new Intl.DateTimeFormat('en-US', {
          timeZone: timezone,
          dateStyle: 'full',
          timeStyle: 'long'
        }).format(now);
        result.timezone = timezone;
      } catch (e) {
        // Ignore timezone error
      }
    }

    return result;
  }

  /**
   * Validate date
   */
  async validateDate(params) {
    const { value, minDate, maxDate } = params;

    try {
      const date = this.toDate(value);
      const isValid = !isNaN(date.getTime());
      let inRange = true;

      if (isValid && minDate) {
        const min = this.toDate(minDate);
        if (date < min) inRange = false;
      }
      if (isValid && maxDate) {
        const max = this.toDate(maxDate);
        if (date > max) inRange = false;
      }

      return { valid: isValid, inRange, date: isValid ? date.toISOString() : null };
    } catch (e) {
      return { valid: false, inRange: false, error: e.message };
    }
  }

  // Helper methods
  toDate(value) {
    if (!value) throw new Error('Date value is required');
    if (value instanceof Date) return value;
    if (value === 'now') return new Date();
    const date = new Date(value);
    if (isNaN(date.getTime())) throw new Error(`Invalid date: ${value}`);
    return date;
  }

  extractParts(date) {
    return {
      year: date.getFullYear(),
      month: date.getMonth() + 1,
      day: date.getDate(),
      hour: date.getHours(),
      minute: date.getMinutes(),
      second: date.getSeconds(),
      millisecond: date.getMilliseconds(),
      dayOfWeek: date.getDay(),
      dayOfYear: Math.floor((date - new Date(date.getFullYear(), 0, 0)) / 86400000),
      weekOfYear: Math.ceil((date - new Date(date.getFullYear(), 0, 1)) / 604800000),
      quarter: Math.floor(date.getMonth() / 3) + 1,
      isLeapYear: (date.getFullYear() % 4 === 0 && date.getFullYear() % 100 !== 0) || date.getFullYear() % 400 === 0
    };
  }

  getFormatOptions(format) {
    const presets = {
      'full': { dateStyle: 'full', timeStyle: 'long' },
      'long': { dateStyle: 'long', timeStyle: 'medium' },
      'medium': { dateStyle: 'medium', timeStyle: 'short' },
      'short': { dateStyle: 'short', timeStyle: 'short' },
      'date': { dateStyle: 'medium' },
      'time': { timeStyle: 'medium' }
    };
    return presets[format] || presets.medium;
  }

  customFormat(date, format) {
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
      'mm': pad(date.getMinutes()),
      'm': date.getMinutes(),
      'ss': pad(date.getSeconds()),
      's': date.getSeconds()
    };

    let result = format;
    for (const [token, value] of Object.entries(tokens)) {
      result = result.replace(new RegExp(token, 'g'), String(value));
    }
    return result;
  }
}

module.exports = new TimeHandler();
