/**
 * Text Processing Capability Handler
 * Provides text manipulation, analysis, and transformation capabilities
 *
 * Capabilities:
 * - text.transform.case: Change text case (upper, lower, title, sentence)
 * - text.transform.slug: Convert to URL-safe slug
 * - text.transform.trim: Trim whitespace
 * - text.count.words: Count words in text
 * - text.count.chars: Count characters
 * - text.count.lines: Count lines
 * - text.extract.emails: Extract email addresses
 * - text.extract.urls: Extract URLs
 * - text.extract.numbers: Extract numbers
 * - text.search.replace: Find and replace text
 * - text.split: Split text by delimiter
 * - text.join: Join array into text
 * - text.truncate: Truncate text to length
 * - text.diff.compare: Compare two texts
 */

const { logger } = require('../../../utils/logger');

class TextHandler {
  constructor() {
    this.capabilities = {
      'text.transform.case': this.transformCase.bind(this),
      'text.transform.slug': this.toSlug.bind(this),
      'text.transform.trim': this.trimText.bind(this),
      'text.count.words': this.countWords.bind(this),
      'text.count.chars': this.countChars.bind(this),
      'text.count.lines': this.countLines.bind(this),
      'text.extract.emails': this.extractEmails.bind(this),
      'text.extract.urls': this.extractUrls.bind(this),
      'text.extract.numbers': this.extractNumbers.bind(this),
      'text.search.replace': this.searchReplace.bind(this),
      'text.split': this.splitText.bind(this),
      'text.join': this.joinText.bind(this),
      'text.truncate': this.truncateText.bind(this),
      'text.diff.compare': this.compareTexts.bind(this)
    };
  }

  async execute(capabilityKey, params, context = {}) {
    const handler = this.capabilities[capabilityKey];
    if (!handler) {
      throw new Error(`Unknown text capability: ${capabilityKey}`);
    }

    try {
      const result = await handler(params, context);
      return { success: true, ...result };
    } catch (error) {
      logger.error(`Text capability error [${capabilityKey}]:`, error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Transform text case
   */
  async transformCase(params) {
    const { text, caseType = 'lower' } = params;

    if (!text) {
      throw new Error('text is required');
    }

    let result;
    switch (caseType.toLowerCase()) {
      case 'upper':
      case 'uppercase':
        result = text.toUpperCase();
        break;
      case 'lower':
      case 'lowercase':
        result = text.toLowerCase();
        break;
      case 'title':
      case 'titlecase':
        result = text.replace(/\w\S*/g, txt =>
          txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()
        );
        break;
      case 'sentence':
      case 'sentencecase':
        result = text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
        break;
      case 'camel':
      case 'camelcase':
        result = text.toLowerCase()
          .replace(/[^a-zA-Z0-9]+(.)/g, (m, chr) => chr.toUpperCase());
        break;
      case 'pascal':
      case 'pascalcase':
        result = text.toLowerCase()
          .replace(/(?:^|[^a-zA-Z0-9]+)(.)/g, (m, chr) => chr.toUpperCase());
        break;
      case 'snake':
      case 'snakecase':
        result = text.toLowerCase()
          .replace(/[^a-zA-Z0-9]+/g, '_')
          .replace(/^_|_$/g, '');
        break;
      case 'kebab':
      case 'kebabcase':
        result = text.toLowerCase()
          .replace(/[^a-zA-Z0-9]+/g, '-')
          .replace(/^-|-$/g, '');
        break;
      default:
        throw new Error(`Unknown case type: ${caseType}`);
    }

    return { result, original: text, caseType };
  }

  /**
   * Convert text to URL-safe slug
   */
  async toSlug(params) {
    const { text, separator = '-', maxLength = 100 } = params;

    if (!text) {
      throw new Error('text is required');
    }

    let slug = text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '') // Remove diacritics
      .replace(/[^a-z0-9\s-]/g, '')    // Remove special chars
      .replace(/[\s_]+/g, separator)    // Replace spaces/underscores
      .replace(new RegExp(`${separator}+`, 'g'), separator) // Remove duplicate separators
      .replace(new RegExp(`^${separator}|${separator}$`, 'g'), '') // Trim separators
      .substring(0, maxLength);

    return { slug, original: text };
  }

  /**
   * Trim whitespace
   */
  async trimText(params) {
    const { text, type = 'both' } = params;

    if (text === undefined || text === null) {
      throw new Error('text is required');
    }

    let result;
    switch (type) {
      case 'left':
      case 'start':
        result = text.trimStart();
        break;
      case 'right':
      case 'end':
        result = text.trimEnd();
        break;
      case 'all':
        result = text.replace(/\s+/g, ' ').trim();
        break;
      case 'both':
      default:
        result = text.trim();
    }

    return { result, original: text };
  }

  /**
   * Count words
   */
  async countWords(params) {
    const { text } = params;

    if (!text) {
      return { count: 0, words: [] };
    }

    const words = text.trim().split(/\s+/).filter(w => w.length > 0);
    return {
      count: words.length,
      words: words.slice(0, 100), // Limit returned words
      unique: [...new Set(words.map(w => w.toLowerCase()))].length
    };
  }

  /**
   * Count characters
   */
  async countChars(params) {
    const { text, countSpaces = true } = params;

    if (!text) {
      return { count: 0 };
    }

    const total = text.length;
    const withoutSpaces = text.replace(/\s/g, '').length;
    const letters = (text.match(/[a-zA-Z]/g) || []).length;
    const digits = (text.match(/\d/g) || []).length;
    const special = total - letters - digits - (total - withoutSpaces);

    return {
      count: countSpaces ? total : withoutSpaces,
      total,
      withoutSpaces,
      letters,
      digits,
      special,
      spaces: total - withoutSpaces
    };
  }

  /**
   * Count lines
   */
  async countLines(params) {
    const { text, ignoreEmpty = false } = params;

    if (!text) {
      return { count: 0 };
    }

    const lines = text.split(/\r?\n/);
    const nonEmpty = lines.filter(l => l.trim().length > 0);

    return {
      count: ignoreEmpty ? nonEmpty.length : lines.length,
      total: lines.length,
      nonEmpty: nonEmpty.length,
      empty: lines.length - nonEmpty.length
    };
  }

  /**
   * Extract email addresses
   */
  async extractEmails(params) {
    const { text, unique = true } = params;

    if (!text) {
      return { emails: [], count: 0 };
    }

    const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
    let emails = text.match(emailRegex) || [];

    if (unique) {
      emails = [...new Set(emails.map(e => e.toLowerCase()))];
    }

    return { emails, count: emails.length };
  }

  /**
   * Extract URLs
   */
  async extractUrls(params) {
    const { text, unique = true } = params;

    if (!text) {
      return { urls: [], count: 0 };
    }

    const urlRegex = /https?:\/\/[^\s<>"{}|\\^`\[\]]+/g;
    let urls = text.match(urlRegex) || [];

    if (unique) {
      urls = [...new Set(urls)];
    }

    return { urls, count: urls.length };
  }

  /**
   * Extract numbers
   */
  async extractNumbers(params) {
    const { text, type = 'all' } = params;

    if (!text) {
      return { numbers: [], count: 0 };
    }

    let regex;
    switch (type) {
      case 'integer':
        regex = /-?\b\d+\b/g;
        break;
      case 'decimal':
      case 'float':
        regex = /-?\b\d+\.?\d*\b/g;
        break;
      case 'all':
      default:
        regex = /-?\b\d+\.?\d*\b/g;
    }

    const matches = text.match(regex) || [];
    const numbers = matches.map(n => parseFloat(n));

    return {
      numbers,
      count: numbers.length,
      sum: numbers.reduce((a, b) => a + b, 0),
      average: numbers.length > 0 ? numbers.reduce((a, b) => a + b, 0) / numbers.length : 0
    };
  }

  /**
   * Search and replace
   */
  async searchReplace(params) {
    const { text, search, replace = '', useRegex = false, flags = 'g' } = params;

    if (!text) {
      throw new Error('text is required');
    }
    if (search === undefined) {
      throw new Error('search is required');
    }

    let pattern;
    if (useRegex) {
      pattern = new RegExp(search, flags);
    } else {
      // Escape special regex characters for literal search
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      pattern = new RegExp(escaped, flags);
    }

    const matches = (text.match(pattern) || []).length;
    const result = text.replace(pattern, replace);

    return { result, original: text, matches };
  }

  /**
   * Split text
   */
  async splitText(params) {
    const { text, delimiter = '\n', limit } = params;

    if (!text) {
      return { parts: [], count: 0 };
    }

    let parts = text.split(delimiter);
    if (limit && limit > 0) {
      parts = parts.slice(0, limit);
    }

    return { parts, count: parts.length };
  }

  /**
   * Join array into text
   */
  async joinText(params) {
    const { parts, delimiter = '\n' } = params;

    if (!Array.isArray(parts)) {
      throw new Error('parts must be an array');
    }

    const result = parts.join(delimiter);
    return { result, count: parts.length };
  }

  /**
   * Truncate text
   */
  async truncateText(params) {
    const { text, maxLength = 100, suffix = '...', wordBoundary = true } = params;

    if (!text) {
      return { result: '', truncated: false };
    }

    if (text.length <= maxLength) {
      return { result: text, truncated: false };
    }

    let result = text.substring(0, maxLength - suffix.length);

    if (wordBoundary) {
      const lastSpace = result.lastIndexOf(' ');
      if (lastSpace > maxLength * 0.5) {
        result = result.substring(0, lastSpace);
      }
    }

    return {
      result: result + suffix,
      truncated: true,
      originalLength: text.length,
      truncatedLength: result.length + suffix.length
    };
  }

  /**
   * Compare two texts
   */
  async compareTexts(params) {
    const { text1, text2, ignoreCase = false, ignoreWhitespace = false } = params;

    if (text1 === undefined || text2 === undefined) {
      throw new Error('text1 and text2 are required');
    }

    let t1 = text1;
    let t2 = text2;

    if (ignoreCase) {
      t1 = t1.toLowerCase();
      t2 = t2.toLowerCase();
    }

    if (ignoreWhitespace) {
      t1 = t1.replace(/\s+/g, ' ').trim();
      t2 = t2.replace(/\s+/g, ' ').trim();
    }

    const identical = t1 === t2;

    // Calculate similarity (Levenshtein-based percentage)
    const maxLen = Math.max(t1.length, t2.length);
    let similarity = 100;
    if (maxLen > 0 && !identical) {
      const distance = this.levenshteinDistance(t1, t2);
      similarity = Math.round((1 - distance / maxLen) * 100);
    }

    return {
      identical,
      similarity,
      length1: text1.length,
      length2: text2.length,
      lengthDiff: Math.abs(text1.length - text2.length)
    };
  }

  // Helper: Levenshtein distance
  levenshteinDistance(s1, s2) {
    // Limit to prevent performance issues
    if (s1.length > 1000 || s2.length > 1000) {
      return Math.abs(s1.length - s2.length);
    }

    const matrix = [];
    for (let i = 0; i <= s1.length; i++) {
      matrix[i] = [i];
    }
    for (let j = 0; j <= s2.length; j++) {
      matrix[0][j] = j;
    }

    for (let i = 1; i <= s1.length; i++) {
      for (let j = 1; j <= s2.length; j++) {
        const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
        matrix[i][j] = Math.min(
          matrix[i - 1][j] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j - 1] + cost
        );
      }
    }

    return matrix[s1.length][s2.length];
  }
}

module.exports = new TextHandler();
