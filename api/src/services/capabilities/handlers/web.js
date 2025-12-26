/**
 * Web Capability Handlers
 * Handles web fetching and content extraction
 */

const axios = require('axios');
const cheerio = require('cheerio');

class WebHandler {
  constructor() {
    // Default timeout for requests
    this.timeout = 15000;
    // User agent to avoid blocks
    this.userAgent = 'Mozilla/5.0 (compatible; PromptMachine/1.0; +https://prompt-machine.com)';
  }

  async execute(capabilityKey, params, context) {
    const handlers = {
      'web.fetch.page': () => this.fetchPage(params),
      'web.fetch.metadata': () => this.fetchMetadata(params),
      'web.fetch.text': () => this.fetchText(params),
      'web.extract.links': () => this.extractLinks(params),
      'web.extract.headings': () => this.extractHeadings(params),
      'web.extract.images': () => this.extractImages(params)
    };

    const handler = handlers[capabilityKey];
    if (!handler) {
      throw new Error(`Unknown web capability: ${capabilityKey}`);
    }

    return await handler();
  }

  /**
   * Fetch a page and return structured content
   */
  async fetchPage(params) {
    const { url, includeLinks = false, includeImages = false } = params;
    if (!url) throw new Error('url is required');

    const validatedUrl = this.validateUrl(url);
    const html = await this.fetchHtml(validatedUrl);
    const $ = cheerio.load(html);

    // Remove unwanted elements
    $('script, style, nav, footer, header, aside, iframe, noscript').remove();
    $('[role="navigation"], [role="banner"], [role="contentinfo"]').remove();
    $('.sidebar, .nav, .menu, .footer, .header, .advertisement, .ad').remove();

    // Extract metadata
    const metadata = this.extractMetadataFromCheerio($, validatedUrl);

    // Extract main content
    const mainContent = this.extractMainContent($);

    // Build response
    const result = {
      url: validatedUrl,
      title: metadata.title,
      description: metadata.description,
      content: mainContent,
      wordCount: mainContent.split(/\s+/).length,
      fetchedAt: new Date().toISOString()
    };

    if (includeLinks) {
      result.links = this.extractLinksFromCheerio($, validatedUrl).slice(0, 20);
    }

    if (includeImages) {
      result.images = this.extractImagesFromCheerio($, validatedUrl).slice(0, 10);
    }

    return result;
  }

  /**
   * Fetch just the metadata from a page
   */
  async fetchMetadata(params) {
    const { url } = params;
    if (!url) throw new Error('url is required');

    const validatedUrl = this.validateUrl(url);
    const html = await this.fetchHtml(validatedUrl);
    const $ = cheerio.load(html);

    return this.extractMetadataFromCheerio($, validatedUrl);
  }

  /**
   * Fetch and extract only the text content
   */
  async fetchText(params) {
    const { url, maxLength = 5000 } = params;
    if (!url) throw new Error('url is required');

    const validatedUrl = this.validateUrl(url);
    const html = await this.fetchHtml(validatedUrl);
    const $ = cheerio.load(html);

    // Remove unwanted elements
    $('script, style, nav, footer, header, aside, iframe, noscript').remove();

    const text = this.extractMainContent($);
    const truncated = text.length > maxLength ? text.substring(0, maxLength) + '...' : text;

    return {
      url: validatedUrl,
      text: truncated,
      fullLength: text.length,
      truncated: text.length > maxLength,
      fetchedAt: new Date().toISOString()
    };
  }

  /**
   * Extract all links from a page
   */
  async extractLinks(params) {
    const { url, limit = 50 } = params;
    if (!url) throw new Error('url is required');

    const validatedUrl = this.validateUrl(url);
    const html = await this.fetchHtml(validatedUrl);
    const $ = cheerio.load(html);

    const links = this.extractLinksFromCheerio($, validatedUrl);

    return {
      url: validatedUrl,
      links: links.slice(0, limit),
      totalFound: links.length,
      fetchedAt: new Date().toISOString()
    };
  }

  /**
   * Extract headings structure from a page
   */
  async extractHeadings(params) {
    const { url } = params;
    if (!url) throw new Error('url is required');

    const validatedUrl = this.validateUrl(url);
    const html = await this.fetchHtml(validatedUrl);
    const $ = cheerio.load(html);

    const headings = [];
    $('h1, h2, h3, h4, h5, h6').each((i, el) => {
      const $el = $(el);
      headings.push({
        level: parseInt(el.tagName.charAt(1)),
        text: $el.text().trim()
      });
    });

    return {
      url: validatedUrl,
      headings,
      structure: this.buildHeadingTree(headings),
      fetchedAt: new Date().toISOString()
    };
  }

  /**
   * Extract images from a page
   */
  async extractImages(params) {
    const { url, limit = 20 } = params;
    if (!url) throw new Error('url is required');

    const validatedUrl = this.validateUrl(url);
    const html = await this.fetchHtml(validatedUrl);
    const $ = cheerio.load(html);

    const images = this.extractImagesFromCheerio($, validatedUrl);

    return {
      url: validatedUrl,
      images: images.slice(0, limit),
      totalFound: images.length,
      fetchedAt: new Date().toISOString()
    };
  }

  // ========== Helper Methods ==========

  validateUrl(url) {
    try {
      const parsed = new URL(url);
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        throw new Error('Only HTTP and HTTPS URLs are supported');
      }
      return parsed.href;
    } catch (e) {
      // Try adding https:// if no protocol
      if (!url.startsWith('http')) {
        return this.validateUrl('https://' + url);
      }
      throw new Error(`Invalid URL: ${url}`);
    }
  }

  async fetchHtml(url) {
    try {
      const response = await axios.get(url, {
        timeout: this.timeout,
        headers: {
          'User-Agent': this.userAgent,
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.5'
        },
        maxRedirects: 5,
        validateStatus: (status) => status < 400
      });

      return response.data;
    } catch (error) {
      if (error.response) {
        throw new Error(`Failed to fetch URL (HTTP ${error.response.status}): ${url}`);
      } else if (error.code === 'ECONNABORTED') {
        throw new Error(`Request timeout: ${url}`);
      } else {
        throw new Error(`Failed to fetch URL: ${error.message}`);
      }
    }
  }

  extractMetadataFromCheerio($, url) {
    const getMetaContent = (name) => {
      return $(`meta[name="${name}"]`).attr('content') ||
             $(`meta[property="${name}"]`).attr('content') ||
             $(`meta[property="og:${name}"]`).attr('content') ||
             '';
    };

    return {
      url,
      title: $('title').text().trim() || getMetaContent('og:title') || '',
      description: getMetaContent('description') || getMetaContent('og:description') || '',
      author: getMetaContent('author') || '',
      keywords: getMetaContent('keywords') || '',
      ogImage: $('meta[property="og:image"]').attr('content') || '',
      ogType: $('meta[property="og:type"]').attr('content') || '',
      ogSiteName: $('meta[property="og:site_name"]').attr('content') || '',
      canonical: $('link[rel="canonical"]').attr('href') || url,
      favicon: $('link[rel="icon"]').attr('href') || $('link[rel="shortcut icon"]').attr('href') || '',
      language: $('html').attr('lang') || ''
    };
  }

  extractMainContent($) {
    // Try to find main content container
    let $content = $('main, article, [role="main"], .content, .post, .entry, #content');

    if ($content.length === 0) {
      $content = $('body');
    }

    // Get text and clean it up
    let text = $content.first().text();

    // Clean up whitespace
    text = text
      .replace(/\s+/g, ' ')
      .replace(/\n\s*\n/g, '\n\n')
      .trim();

    return text;
  }

  extractLinksFromCheerio($, baseUrl) {
    const links = [];
    const seen = new Set();

    $('a[href]').each((i, el) => {
      const $el = $(el);
      const href = $el.attr('href');
      const text = $el.text().trim();

      if (!href || href.startsWith('#') || href.startsWith('javascript:')) {
        return;
      }

      try {
        const absoluteUrl = new URL(href, baseUrl).href;
        if (!seen.has(absoluteUrl)) {
          seen.add(absoluteUrl);
          links.push({
            url: absoluteUrl,
            text: text || '[No text]',
            isExternal: new URL(absoluteUrl).hostname !== new URL(baseUrl).hostname
          });
        }
      } catch (e) {
        // Invalid URL, skip
      }
    });

    return links;
  }

  extractImagesFromCheerio($, baseUrl) {
    const images = [];
    const seen = new Set();

    $('img[src]').each((i, el) => {
      const $el = $(el);
      const src = $el.attr('src');
      const alt = $el.attr('alt') || '';

      if (!src || src.startsWith('data:')) {
        return;
      }

      try {
        const absoluteUrl = new URL(src, baseUrl).href;
        if (!seen.has(absoluteUrl)) {
          seen.add(absoluteUrl);
          images.push({
            url: absoluteUrl,
            alt: alt,
            width: $el.attr('width') || null,
            height: $el.attr('height') || null
          });
        }
      } catch (e) {
        // Invalid URL, skip
      }
    });

    return images;
  }

  buildHeadingTree(headings) {
    // Simple string representation of heading structure
    return headings.map(h => `${'  '.repeat(h.level - 1)}H${h.level}: ${h.text}`).join('\n');
  }
}

module.exports = new WebHandler();
