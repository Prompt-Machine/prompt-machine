/**
 * SEO & Marketing Capability Handler
 * SEO analysis, meta generation, and marketing utilities
 *
 * Capabilities:
 * - seo.meta.generate: Generate meta tags
 * - seo.meta.analyze: Analyze existing meta
 * - seo.keywords.extract: Extract keywords from content
 * - seo.keywords.density: Calculate keyword density
 * - seo.readability.score: Calculate readability scores
 * - seo.heading.analyze: Analyze heading structure
 * - seo.links.analyze: Analyze links
 * - seo.schema.generate: Generate schema.org markup
 * - seo.sitemap.entry: Generate sitemap entry
 * - seo.robots.generate: Generate robots directives
 * - seo.canonical.generate: Generate canonical URL
 * - seo.opengraph.generate: Generate OpenGraph tags
 */

const { logger } = require('../../../utils/logger');

class SEOHandler {
  constructor() {
    this.capabilities = {
      'seo.meta.generate': this.generateMeta.bind(this),
      'seo.meta.analyze': this.analyzeMeta.bind(this),
      'seo.keywords.extract': this.extractKeywords.bind(this),
      'seo.keywords.density': this.keywordDensity.bind(this),
      'seo.readability.score': this.readabilityScore.bind(this),
      'seo.heading.analyze': this.analyzeHeadings.bind(this),
      'seo.links.analyze': this.analyzeLinks.bind(this),
      'seo.schema.generate': this.generateSchema.bind(this),
      'seo.sitemap.entry': this.generateSitemapEntry.bind(this),
      'seo.robots.generate': this.generateRobots.bind(this),
      'seo.canonical.generate': this.generateCanonical.bind(this),
      'seo.opengraph.generate': this.generateOpenGraph.bind(this),
      'seo.twitter.generate': this.generateTwitterCard.bind(this),
      'seo.audit.basic': this.basicAudit.bind(this)
    };
  }

  async execute(capabilityKey, params, context = {}) {
    const handler = this.capabilities[capabilityKey];
    if (!handler) {
      throw new Error(`Unknown SEO capability: ${capabilityKey}`);
    }

    try {
      const result = await handler(params, context);
      return { success: true, ...result };
    } catch (error) {
      logger.error(`SEO capability error [${capabilityKey}]:`, error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Generate meta tags
   */
  async generateMeta(params) {
    const { title, description, keywords, author, robots, viewport } = params;

    const meta = [];

    if (title) {
      meta.push({ tag: 'title', content: this.truncate(title, 60) });
      meta.push({ name: 'title', content: this.truncate(title, 60) });
    }

    if (description) {
      meta.push({ name: 'description', content: this.truncate(description, 160) });
    }

    if (keywords) {
      const kw = Array.isArray(keywords) ? keywords.join(', ') : keywords;
      meta.push({ name: 'keywords', content: kw });
    }

    if (author) {
      meta.push({ name: 'author', content: author });
    }

    meta.push({ name: 'robots', content: robots || 'index, follow' });
    meta.push({ name: 'viewport', content: viewport || 'width=device-width, initial-scale=1.0' });

    const html = meta.map(m => {
      if (m.tag === 'title') {
        return `<title>${this.escapeHtml(m.content)}</title>`;
      }
      return `<meta name="${m.name}" content="${this.escapeHtml(m.content)}">`;
    }).join('\n');

    return { meta, html };
  }

  /**
   * Analyze existing meta tags
   */
  async analyzeMeta(params) {
    const { title, description, keywords } = params;

    const issues = [];
    const warnings = [];
    const score = { title: 0, description: 0, keywords: 0 };

    // Title analysis
    if (!title) {
      issues.push('Missing title tag');
    } else {
      const titleLen = title.length;
      if (titleLen < 30) {
        warnings.push(`Title too short (${titleLen} chars, recommended 30-60)`);
        score.title = 50;
      } else if (titleLen > 60) {
        warnings.push(`Title too long (${titleLen} chars, recommended 30-60)`);
        score.title = 70;
      } else {
        score.title = 100;
      }
    }

    // Description analysis
    if (!description) {
      issues.push('Missing meta description');
    } else {
      const descLen = description.length;
      if (descLen < 120) {
        warnings.push(`Description too short (${descLen} chars, recommended 120-160)`);
        score.description = 50;
      } else if (descLen > 160) {
        warnings.push(`Description too long (${descLen} chars, may be truncated)`);
        score.description = 70;
      } else {
        score.description = 100;
      }
    }

    // Keywords analysis
    if (keywords) {
      const kwArray = Array.isArray(keywords) ? keywords : keywords.split(',').map(k => k.trim());
      if (kwArray.length > 10) {
        warnings.push('Too many keywords (recommended max 10)');
        score.keywords = 60;
      } else {
        score.keywords = 100;
      }
    }

    const overallScore = Math.round((score.title + score.description + score.keywords) / 3);

    return {
      score: overallScore,
      scores: score,
      issues,
      warnings,
      recommendations: this.getMetaRecommendations(issues, warnings)
    };
  }

  /**
   * Extract keywords from content
   */
  async extractKeywords(params) {
    const { content, limit = 10, minLength = 3, excludeCommon = true } = params;

    if (!content) {
      throw new Error('content is required');
    }

    // Common stop words to exclude
    const stopWords = new Set([
      'the', 'be', 'to', 'of', 'and', 'a', 'in', 'that', 'have', 'i',
      'it', 'for', 'not', 'on', 'with', 'he', 'as', 'you', 'do', 'at',
      'this', 'but', 'his', 'by', 'from', 'they', 'we', 'say', 'her', 'she',
      'or', 'an', 'will', 'my', 'one', 'all', 'would', 'there', 'their', 'what',
      'so', 'up', 'out', 'if', 'about', 'who', 'get', 'which', 'go', 'me',
      'is', 'are', 'was', 'were', 'been', 'being', 'has', 'had', 'does', 'did'
    ]);

    // Extract words
    const words = content.toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length >= minLength);

    // Count frequencies
    const freq = {};
    words.forEach(word => {
      if (excludeCommon && stopWords.has(word)) return;
      freq[word] = (freq[word] || 0) + 1;
    });

    // Sort by frequency
    const keywords = Object.entries(freq)
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([word, count]) => ({
        word,
        count,
        density: ((count / words.length) * 100).toFixed(2) + '%'
      }));

    return {
      keywords,
      totalWords: words.length,
      uniqueWords: Object.keys(freq).length
    };
  }

  /**
   * Calculate keyword density
   */
  async keywordDensity(params) {
    const { content, keyword } = params;

    if (!content || !keyword) {
      throw new Error('content and keyword are required');
    }

    const words = content.toLowerCase().split(/\s+/);
    const keywordLower = keyword.toLowerCase();
    const keywordWords = keywordLower.split(/\s+/);

    let count = 0;
    if (keywordWords.length === 1) {
      // Single word keyword
      count = words.filter(w => w.includes(keywordLower)).length;
    } else {
      // Multi-word keyword (phrase)
      const text = content.toLowerCase();
      let pos = 0;
      while ((pos = text.indexOf(keywordLower, pos)) !== -1) {
        count++;
        pos += keywordLower.length;
      }
    }

    const density = (count / words.length) * 100;
    const status = density < 1 ? 'low' : density > 3 ? 'high' : 'optimal';

    return {
      keyword,
      count,
      totalWords: words.length,
      density: density.toFixed(2) + '%',
      status,
      recommendation: status === 'low'
        ? 'Consider using the keyword more frequently'
        : status === 'high'
        ? 'Keyword usage may be too high (keyword stuffing risk)'
        : 'Keyword density is optimal'
    };
  }

  /**
   * Calculate readability scores
   */
  async readabilityScore(params) {
    const { content } = params;

    if (!content) {
      throw new Error('content is required');
    }

    const sentences = content.split(/[.!?]+/).filter(s => s.trim().length > 0);
    const words = content.split(/\s+/).filter(w => w.length > 0);
    const syllables = words.reduce((sum, word) => sum + this.countSyllables(word), 0);

    const avgWordsPerSentence = words.length / sentences.length;
    const avgSyllablesPerWord = syllables / words.length;

    // Flesch Reading Ease
    const fleschEase = 206.835 - (1.015 * avgWordsPerSentence) - (84.6 * avgSyllablesPerWord);

    // Flesch-Kincaid Grade Level
    const fleschKincaid = (0.39 * avgWordsPerSentence) + (11.8 * avgSyllablesPerWord) - 15.59;

    // Interpret score
    let level, audience;
    if (fleschEase >= 90) {
      level = 'Very Easy';
      audience = '5th grade';
    } else if (fleschEase >= 80) {
      level = 'Easy';
      audience = '6th grade';
    } else if (fleschEase >= 70) {
      level = 'Fairly Easy';
      audience = '7th grade';
    } else if (fleschEase >= 60) {
      level = 'Standard';
      audience = '8th-9th grade';
    } else if (fleschEase >= 50) {
      level = 'Fairly Difficult';
      audience = '10th-12th grade';
    } else if (fleschEase >= 30) {
      level = 'Difficult';
      audience = 'College';
    } else {
      level = 'Very Difficult';
      audience = 'College graduate';
    }

    return {
      scores: {
        fleschReadingEase: Math.round(fleschEase * 10) / 10,
        fleschKincaidGrade: Math.round(fleschKincaid * 10) / 10
      },
      stats: {
        sentences: sentences.length,
        words: words.length,
        syllables,
        avgWordsPerSentence: Math.round(avgWordsPerSentence * 10) / 10,
        avgSyllablesPerWord: Math.round(avgSyllablesPerWord * 100) / 100
      },
      interpretation: {
        level,
        audience,
        webFriendly: fleschEase >= 60
      }
    };
  }

  /**
   * Analyze heading structure
   */
  async analyzeHeadings(params) {
    const { headings } = params;

    if (!Array.isArray(headings)) {
      throw new Error('headings must be an array of {level, text} objects');
    }

    const issues = [];
    const structure = [];
    let hasH1 = false;
    let h1Count = 0;
    let prevLevel = 0;

    headings.forEach((h, i) => {
      const level = parseInt(h.level) || 1;
      structure.push({ level, text: h.text, index: i });

      if (level === 1) {
        h1Count++;
        hasH1 = true;
      }

      // Check for skipped levels
      if (prevLevel > 0 && level > prevLevel + 1) {
        issues.push(`Skipped heading level: H${prevLevel} to H${level} at "${h.text}"`);
      }

      prevLevel = level;
    });

    if (!hasH1) {
      issues.push('Missing H1 heading');
    } else if (h1Count > 1) {
      issues.push(`Multiple H1 headings found (${h1Count}). Recommended: 1`);
    }

    const score = Math.max(0, 100 - (issues.length * 20));

    return {
      score,
      structure,
      stats: {
        total: headings.length,
        h1Count,
        h2Count: headings.filter(h => h.level === 2 || h.level === '2').length,
        h3Count: headings.filter(h => h.level === 3 || h.level === '3').length
      },
      issues,
      valid: issues.length === 0
    };
  }

  /**
   * Analyze links
   */
  async analyzeLinks(params) {
    const { links, baseUrl } = params;

    if (!Array.isArray(links)) {
      throw new Error('links must be an array of {url, text, rel} objects');
    }

    const internal = [];
    const external = [];
    const issues = [];

    links.forEach(link => {
      const isExternal = link.url && (
        link.url.startsWith('http://') ||
        link.url.startsWith('https://') ||
        link.url.startsWith('//')
      ) && (!baseUrl || !link.url.includes(baseUrl));

      if (isExternal) {
        external.push(link);
        if (!link.rel || !link.rel.includes('noopener')) {
          issues.push(`External link missing rel="noopener": ${link.url}`);
        }
      } else {
        internal.push(link);
      }

      if (!link.text || link.text.trim().length === 0) {
        issues.push(`Link missing anchor text: ${link.url}`);
      }

      if (link.text && ['click here', 'read more', 'here'].includes(link.text.toLowerCase())) {
        issues.push(`Generic anchor text "${link.text}" for: ${link.url}`);
      }
    });

    return {
      stats: {
        total: links.length,
        internal: internal.length,
        external: external.length
      },
      internal,
      external,
      issues,
      score: Math.max(0, 100 - (issues.length * 10))
    };
  }

  /**
   * Generate schema.org markup
   */
  async generateSchema(params) {
    const { type, data } = params;

    const schemas = {
      Article: {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: data.title,
        description: data.description,
        author: data.author ? { '@type': 'Person', name: data.author } : undefined,
        datePublished: data.datePublished,
        dateModified: data.dateModified,
        image: data.image
      },
      Product: {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: data.name,
        description: data.description,
        image: data.image,
        brand: data.brand ? { '@type': 'Brand', name: data.brand } : undefined,
        offers: data.price ? {
          '@type': 'Offer',
          price: data.price,
          priceCurrency: data.currency || 'USD',
          availability: data.availability || 'https://schema.org/InStock'
        } : undefined
      },
      Organization: {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: data.name,
        url: data.url,
        logo: data.logo,
        contactPoint: data.phone ? {
          '@type': 'ContactPoint',
          telephone: data.phone,
          contactType: 'customer service'
        } : undefined
      },
      LocalBusiness: {
        '@context': 'https://schema.org',
        '@type': 'LocalBusiness',
        name: data.name,
        address: data.address ? {
          '@type': 'PostalAddress',
          streetAddress: data.address.street,
          addressLocality: data.address.city,
          addressRegion: data.address.state,
          postalCode: data.address.zip,
          addressCountry: data.address.country
        } : undefined,
        telephone: data.phone,
        openingHours: data.hours
      },
      FAQPage: {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: (data.faqs || []).map(faq => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: faq.answer
          }
        }))
      },
      BreadcrumbList: {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: (data.items || []).map((item, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: item.name,
          item: item.url
        }))
      }
    };

    const schema = schemas[type];
    if (!schema) {
      throw new Error(`Unknown schema type: ${type}. Supported: ${Object.keys(schemas).join(', ')}`);
    }

    // Remove undefined values
    const cleanSchema = JSON.parse(JSON.stringify(schema));

    return {
      schema: cleanSchema,
      html: `<script type="application/ld+json">\n${JSON.stringify(cleanSchema, null, 2)}\n</script>`
    };
  }

  /**
   * Generate sitemap entry
   */
  async generateSitemapEntry(params) {
    const { url, lastmod, changefreq = 'weekly', priority = 0.5 } = params;

    if (!url) {
      throw new Error('url is required');
    }

    const entry = {
      loc: url,
      lastmod: lastmod || new Date().toISOString().split('T')[0],
      changefreq,
      priority: Math.min(1, Math.max(0, priority))
    };

    const xml = `  <url>
    <loc>${this.escapeXml(entry.loc)}</loc>
    <lastmod>${entry.lastmod}</lastmod>
    <changefreq>${entry.changefreq}</changefreq>
    <priority>${entry.priority}</priority>
  </url>`;

    return { entry, xml };
  }

  /**
   * Generate robots directives
   */
  async generateRobots(params) {
    const { rules = [], sitemap, crawlDelay } = params;

    let content = '';

    rules.forEach(rule => {
      content += `User-agent: ${rule.userAgent || '*'}\n`;
      if (rule.allow) {
        (Array.isArray(rule.allow) ? rule.allow : [rule.allow]).forEach(path => {
          content += `Allow: ${path}\n`;
        });
      }
      if (rule.disallow) {
        (Array.isArray(rule.disallow) ? rule.disallow : [rule.disallow]).forEach(path => {
          content += `Disallow: ${path}\n`;
        });
      }
      if (crawlDelay) {
        content += `Crawl-delay: ${crawlDelay}\n`;
      }
      content += '\n';
    });

    if (sitemap) {
      content += `Sitemap: ${sitemap}\n`;
    }

    return { content: content.trim() };
  }

  /**
   * Generate canonical URL
   */
  async generateCanonical(params) {
    const { url, baseUrl } = params;

    if (!url) {
      throw new Error('url is required');
    }

    let canonical = url;
    if (baseUrl && !url.startsWith('http')) {
      canonical = baseUrl.replace(/\/$/, '') + '/' + url.replace(/^\//, '');
    }

    // Normalize URL
    canonical = canonical.toLowerCase().replace(/\/$/, '');

    return {
      canonical,
      html: `<link rel="canonical" href="${this.escapeHtml(canonical)}">`
    };
  }

  /**
   * Generate OpenGraph tags
   */
  async generateOpenGraph(params) {
    const { title, description, url, image, type = 'website', siteName } = params;

    const tags = [
      { property: 'og:type', content: type },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:url', content: url },
    ];

    if (image) {
      tags.push({ property: 'og:image', content: image });
    }

    if (siteName) {
      tags.push({ property: 'og:site_name', content: siteName });
    }

    const html = tags.map(t =>
      `<meta property="${t.property}" content="${this.escapeHtml(t.content || '')}">`
    ).join('\n');

    return { tags, html };
  }

  /**
   * Generate Twitter Card tags
   */
  async generateTwitterCard(params) {
    const { title, description, image, card = 'summary_large_image', site, creator } = params;

    const tags = [
      { name: 'twitter:card', content: card },
      { name: 'twitter:title', content: title },
      { name: 'twitter:description', content: description },
    ];

    if (image) {
      tags.push({ name: 'twitter:image', content: image });
    }

    if (site) {
      tags.push({ name: 'twitter:site', content: site.startsWith('@') ? site : '@' + site });
    }

    if (creator) {
      tags.push({ name: 'twitter:creator', content: creator.startsWith('@') ? creator : '@' + creator });
    }

    const html = tags.map(t =>
      `<meta name="${t.name}" content="${this.escapeHtml(t.content || '')}">`
    ).join('\n');

    return { tags, html };
  }

  /**
   * Basic SEO audit
   */
  async basicAudit(params) {
    const { title, description, headings, content, url } = params;

    const results = {
      score: 100,
      checks: [],
      issues: [],
      warnings: []
    };

    // Title check
    if (!title) {
      results.issues.push('Missing page title');
      results.score -= 20;
    } else if (title.length < 30 || title.length > 60) {
      results.warnings.push(`Title length ${title.length} (optimal: 30-60 chars)`);
      results.score -= 5;
    }
    results.checks.push({ name: 'Title', passed: !!title && title.length >= 30 && title.length <= 60 });

    // Description check
    if (!description) {
      results.issues.push('Missing meta description');
      results.score -= 20;
    } else if (description.length < 120 || description.length > 160) {
      results.warnings.push(`Description length ${description.length} (optimal: 120-160 chars)`);
      results.score -= 5;
    }
    results.checks.push({ name: 'Description', passed: !!description && description.length >= 120 && description.length <= 160 });

    // H1 check
    if (headings) {
      const h1s = headings.filter(h => h.level === 1 || h.level === '1');
      if (h1s.length === 0) {
        results.issues.push('Missing H1 heading');
        results.score -= 15;
      } else if (h1s.length > 1) {
        results.warnings.push(`Multiple H1 headings (${h1s.length})`);
        results.score -= 5;
      }
      results.checks.push({ name: 'H1 Heading', passed: h1s.length === 1 });
    }

    // Content length check
    if (content) {
      const wordCount = content.split(/\s+/).length;
      if (wordCount < 300) {
        results.warnings.push(`Low word count: ${wordCount} (recommended: 300+)`);
        results.score -= 10;
      }
      results.checks.push({ name: 'Content Length', passed: wordCount >= 300, wordCount });
    }

    results.score = Math.max(0, results.score);
    results.grade = results.score >= 90 ? 'A' : results.score >= 80 ? 'B' : results.score >= 70 ? 'C' : results.score >= 60 ? 'D' : 'F';

    return results;
  }

  // Helper methods
  truncate(text, maxLength) {
    if (!text || text.length <= maxLength) return text;
    return text.substring(0, maxLength - 3) + '...';
  }

  escapeHtml(text) {
    if (!text) return '';
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  escapeXml(text) {
    return this.escapeHtml(text).replace(/'/g, '&apos;');
  }

  countSyllables(word) {
    word = word.toLowerCase().replace(/[^a-z]/g, '');
    if (word.length <= 3) return 1;

    word = word.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '');
    word = word.replace(/^y/, '');

    const matches = word.match(/[aeiouy]{1,2}/g);
    return matches ? matches.length : 1;
  }

  getMetaRecommendations(issues, warnings) {
    const recs = [];
    if (issues.includes('Missing title tag')) {
      recs.push('Add a descriptive title tag between 30-60 characters');
    }
    if (issues.includes('Missing meta description')) {
      recs.push('Add a meta description between 120-160 characters that summarizes the page');
    }
    if (warnings.some(w => w.includes('Title too'))) {
      recs.push('Adjust title length to 30-60 characters for optimal display in search results');
    }
    if (warnings.some(w => w.includes('Description too'))) {
      recs.push('Adjust description length to 120-160 characters to avoid truncation');
    }
    return recs;
  }
}

module.exports = new SEOHandler();
