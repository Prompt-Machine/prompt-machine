/**
 * Document Generation Capability Handler
 * Generate structured documents and content
 *
 * Capabilities:
 * - doc.markdown: Generate markdown content
 * - doc.html: Generate HTML content
 * - doc.table: Generate tables
 * - doc.list: Generate lists
 * - doc.template: Fill templates
 * - doc.excerpt: Generate excerpts
 * - doc.toc: Generate table of contents
 * - doc.cite: Format citations
 */

const { logger } = require('../../../utils/logger');

class DocHandler {
  constructor() {
    this.capabilities = {
      'doc.markdown.generate': this.generateMarkdown.bind(this),
      'doc.markdown.parse': this.parseMarkdown.bind(this),
      'doc.html.generate': this.generateHtml.bind(this),
      'doc.html.strip': this.stripHtml.bind(this),
      'doc.table.generate': this.generateTable.bind(this),
      'doc.table.parse': this.parseTable.bind(this),
      'doc.list.generate': this.generateList.bind(this),
      'doc.template.fill': this.fillTemplate.bind(this),
      'doc.excerpt.create': this.createExcerpt.bind(this),
      'doc.toc.generate': this.generateToc.bind(this),
      'doc.cite.format': this.formatCitation.bind(this),
      'doc.outline.create': this.createOutline.bind(this)
    };
  }

  async execute(capabilityKey, params, context = {}) {
    const handler = this.capabilities[capabilityKey];
    if (!handler) {
      throw new Error(`Unknown doc capability: ${capabilityKey}`);
    }

    try {
      const result = await handler(params, context);
      return { success: true, ...result };
    } catch (error) {
      logger.error(`Doc capability error [${capabilityKey}]:`, error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Generate markdown content
   */
  async generateMarkdown(params) {
    const { sections, title, includeTitle = true } = params;

    if (!Array.isArray(sections)) {
      throw new Error('sections must be an array');
    }

    let markdown = '';

    if (includeTitle && title) {
      markdown += `# ${title}\n\n`;
    }

    sections.forEach(section => {
      if (section.heading) {
        const level = section.level || 2;
        markdown += `${'#'.repeat(level)} ${section.heading}\n\n`;
      }
      if (section.content) {
        markdown += `${section.content}\n\n`;
      }
      if (section.list) {
        section.list.forEach(item => {
          markdown += `- ${item}\n`;
        });
        markdown += '\n';
      }
      if (section.code) {
        markdown += `\`\`\`${section.language || ''}\n${section.code}\n\`\`\`\n\n`;
      }
      if (section.quote) {
        markdown += `> ${section.quote}\n\n`;
      }
      if (section.image) {
        markdown += `![${section.imageAlt || ''}](${section.image})\n\n`;
      }
      if (section.link) {
        markdown += `[${section.linkText || section.link}](${section.link})\n\n`;
      }
    });

    return { markdown: markdown.trim(), sectionCount: sections.length };
  }

  /**
   * Parse markdown to extract structure
   */
  async parseMarkdown(params) {
    const { markdown } = params;

    if (!markdown) {
      throw new Error('markdown is required');
    }

    const headings = [];
    const links = [];
    const codeBlocks = [];
    const images = [];
    const lists = [];

    // Extract headings
    const headingRegex = /^(#{1,6})\s+(.+)$/gm;
    let match;
    while ((match = headingRegex.exec(markdown)) !== null) {
      headings.push({
        level: match[1].length,
        text: match[2],
        position: match.index
      });
    }

    // Extract links
    const linkRegex = /\[([^\]]+)\]\(([^)]+)\)/g;
    while ((match = linkRegex.exec(markdown)) !== null) {
      links.push({ text: match[1], url: match[2] });
    }

    // Extract code blocks
    const codeRegex = /```(\w*)\n([\s\S]*?)```/g;
    while ((match = codeRegex.exec(markdown)) !== null) {
      codeBlocks.push({ language: match[1], code: match[2] });
    }

    // Extract images
    const imageRegex = /!\[([^\]]*)\]\(([^)]+)\)/g;
    while ((match = imageRegex.exec(markdown)) !== null) {
      images.push({ alt: match[1], url: match[2] });
    }

    // Count lists
    const bulletLists = (markdown.match(/^[-*+]\s/gm) || []).length;
    const numberedLists = (markdown.match(/^\d+\.\s/gm) || []).length;

    return {
      headings,
      links,
      codeBlocks,
      images,
      stats: {
        headingCount: headings.length,
        linkCount: links.length,
        codeBlockCount: codeBlocks.length,
        imageCount: images.length,
        bulletListItems: bulletLists,
        numberedListItems: numberedLists,
        wordCount: markdown.split(/\s+/).filter(w => w.length > 0).length,
        charCount: markdown.length
      }
    };
  }

  /**
   * Generate HTML from structure
   */
  async generateHtml(params) {
    const { elements, wrapInBody = false } = params;

    if (!Array.isArray(elements)) {
      throw new Error('elements must be an array');
    }

    const html = elements.map(el => {
      switch (el.type) {
        case 'heading':
          const tag = `h${el.level || 2}`;
          return `<${tag}${el.id ? ` id="${el.id}"` : ''}${el.class ? ` class="${el.class}"` : ''}>${this.escapeHtml(el.text)}</${tag}>`;

        case 'paragraph':
          return `<p${el.class ? ` class="${el.class}"` : ''}>${this.escapeHtml(el.text)}</p>`;

        case 'list':
          const listTag = el.ordered ? 'ol' : 'ul';
          const items = el.items.map(item => `<li>${this.escapeHtml(item)}</li>`).join('\n');
          return `<${listTag}>\n${items}\n</${listTag}>`;

        case 'link':
          return `<a href="${el.url}"${el.target ? ` target="${el.target}"` : ''}>${this.escapeHtml(el.text)}</a>`;

        case 'image':
          return `<img src="${el.src}" alt="${this.escapeHtml(el.alt || '')}"${el.class ? ` class="${el.class}"` : ''}>`;

        case 'div':
          return `<div${el.class ? ` class="${el.class}"` : ''}${el.id ? ` id="${el.id}"` : ''}>${el.content || ''}</div>`;

        case 'code':
          return `<pre><code${el.language ? ` class="language-${el.language}"` : ''}>${this.escapeHtml(el.code)}</code></pre>`;

        case 'blockquote':
          return `<blockquote>${this.escapeHtml(el.text)}</blockquote>`;

        case 'hr':
          return '<hr>';

        case 'raw':
          return el.html || '';

        default:
          return '';
      }
    }).join('\n');

    if (wrapInBody) {
      return {
        html: `<!DOCTYPE html>\n<html>\n<head>\n<meta charset="UTF-8">\n</head>\n<body>\n${html}\n</body>\n</html>`
      };
    }

    return { html };
  }

  /**
   * Strip HTML tags
   */
  async stripHtml(params) {
    const { html, preserveLineBreaks = true } = params;

    if (!html) {
      return { text: '' };
    }

    let text = html;

    if (preserveLineBreaks) {
      text = text.replace(/<br\s*\/?>/gi, '\n');
      text = text.replace(/<\/p>/gi, '\n\n');
      text = text.replace(/<\/div>/gi, '\n');
      text = text.replace(/<\/li>/gi, '\n');
    }

    // Remove script and style content
    text = text.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '');
    text = text.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '');

    // Remove tags
    text = text.replace(/<[^>]+>/g, '');

    // Decode entities
    text = text.replace(/&nbsp;/g, ' ');
    text = text.replace(/&amp;/g, '&');
    text = text.replace(/&lt;/g, '<');
    text = text.replace(/&gt;/g, '>');
    text = text.replace(/&quot;/g, '"');
    text = text.replace(/&#39;/g, "'");

    // Clean up whitespace
    text = text.replace(/\n\s*\n\s*\n/g, '\n\n');
    text = text.trim();

    return { text };
  }

  /**
   * Generate table
   */
  async generateTable(params) {
    const { headers, rows, format = 'markdown', alignment } = params;

    if (!Array.isArray(headers) || !Array.isArray(rows)) {
      throw new Error('headers and rows must be arrays');
    }

    if (format === 'markdown') {
      const headerRow = `| ${headers.join(' | ')} |`;
      const alignMap = { left: ':---', center: ':---:', right: '---:' };
      const separatorRow = `| ${headers.map((_, i) => {
        const align = alignment?.[i] || 'left';
        return alignMap[align] || '---';
      }).join(' | ')} |`;
      const dataRows = rows.map(row => `| ${row.join(' | ')} |`);

      return {
        table: [headerRow, separatorRow, ...dataRows].join('\n'),
        format: 'markdown'
      };
    }

    if (format === 'html') {
      const headerHtml = `<thead><tr>${headers.map(h => `<th>${this.escapeHtml(h)}</th>`).join('')}</tr></thead>`;
      const bodyHtml = `<tbody>${rows.map(row =>
        `<tr>${row.map(cell => `<td>${this.escapeHtml(String(cell))}</td>`).join('')}</tr>`
      ).join('')}</tbody>`;

      return {
        table: `<table>\n${headerHtml}\n${bodyHtml}\n</table>`,
        format: 'html'
      };
    }

    if (format === 'csv') {
      const csvRows = [headers, ...rows].map(row =>
        row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(',')
      );
      return { table: csvRows.join('\n'), format: 'csv' };
    }

    throw new Error(`Unknown format: ${format}`);
  }

  /**
   * Parse table
   */
  async parseTable(params) {
    const { table, format = 'auto' } = params;

    if (!table) {
      throw new Error('table is required');
    }

    // Auto-detect format
    let detectedFormat = format;
    if (format === 'auto') {
      if (table.includes('<table')) detectedFormat = 'html';
      else if (table.includes('|')) detectedFormat = 'markdown';
      else detectedFormat = 'csv';
    }

    if (detectedFormat === 'markdown') {
      const lines = table.trim().split('\n').filter(l => l.trim());
      const headers = lines[0].split('|').map(h => h.trim()).filter(h => h);
      const rows = lines.slice(2).map(line =>
        line.split('|').map(c => c.trim()).filter(c => c)
      );
      return { headers, rows, rowCount: rows.length };
    }

    if (detectedFormat === 'csv') {
      const lines = table.trim().split('\n');
      const parseRow = (line) => {
        const cells = [];
        let current = '';
        let inQuotes = false;
        for (const char of line) {
          if (char === '"') inQuotes = !inQuotes;
          else if (char === ',' && !inQuotes) {
            cells.push(current.trim());
            current = '';
          } else {
            current += char;
          }
        }
        cells.push(current.trim());
        return cells;
      };
      const headers = parseRow(lines[0]);
      const rows = lines.slice(1).map(parseRow);
      return { headers, rows, rowCount: rows.length };
    }

    throw new Error(`Cannot parse format: ${detectedFormat}`);
  }

  /**
   * Generate list
   */
  async generateList(params) {
    const { items, format = 'markdown', ordered = false, nested = false } = params;

    if (!Array.isArray(items)) {
      throw new Error('items must be an array');
    }

    const renderItem = (item, depth = 0) => {
      const indent = '  '.repeat(depth);
      if (typeof item === 'string') {
        if (format === 'markdown') {
          return `${indent}${ordered ? '1.' : '-'} ${item}`;
        }
        return item;
      }
      if (typeof item === 'object' && item.text) {
        let result = format === 'markdown'
          ? `${indent}${ordered ? '1.' : '-'} ${item.text}`
          : item.text;
        if (item.children && Array.isArray(item.children)) {
          result += '\n' + item.children.map(c => renderItem(c, depth + 1)).join('\n');
        }
        return result;
      }
      return '';
    };

    if (format === 'markdown') {
      return { list: items.map(i => renderItem(i)).join('\n') };
    }

    if (format === 'html') {
      const tag = ordered ? 'ol' : 'ul';
      const renderHtmlItem = (item) => {
        if (typeof item === 'string') {
          return `<li>${this.escapeHtml(item)}</li>`;
        }
        if (item.children) {
          const childList = `<${tag}>${item.children.map(renderHtmlItem).join('')}</${tag}>`;
          return `<li>${this.escapeHtml(item.text)}${childList}</li>`;
        }
        return `<li>${this.escapeHtml(item.text)}</li>`;
      };
      return { list: `<${tag}>${items.map(renderHtmlItem).join('')}</${tag}>` };
    }

    return { list: items.map(i => typeof i === 'string' ? i : i.text).join('\n') };
  }

  /**
   * Fill template with values
   */
  async fillTemplate(params) {
    const { template, values, delimiters = ['{{', '}}'] } = params;

    if (!template) {
      throw new Error('template is required');
    }

    let result = template;
    const [open, close] = delimiters;
    const usedKeys = [];
    const missingKeys = [];

    // Find all placeholders
    const placeholderRegex = new RegExp(
      this.escapeRegex(open) + '\\s*([\\w.]+)\\s*' + this.escapeRegex(close),
      'g'
    );

    result = result.replace(placeholderRegex, (match, key) => {
      const value = this.getNestedValue(values, key);
      if (value !== undefined) {
        usedKeys.push(key);
        return String(value);
      }
      missingKeys.push(key);
      return match;
    });

    return {
      result,
      usedKeys,
      missingKeys,
      complete: missingKeys.length === 0
    };
  }

  /**
   * Create excerpt
   */
  async createExcerpt(params) {
    const { text, maxLength = 150, suffix = '...', wordBoundary = true, stripHtml: shouldStrip = true } = params;

    if (!text) {
      return { excerpt: '' };
    }

    let content = text;
    if (shouldStrip) {
      const stripped = await this.stripHtml({ html: content });
      content = stripped.text;
    }

    if (content.length <= maxLength) {
      return { excerpt: content, truncated: false };
    }

    let excerpt = content.substring(0, maxLength - suffix.length);

    if (wordBoundary) {
      const lastSpace = excerpt.lastIndexOf(' ');
      if (lastSpace > maxLength * 0.5) {
        excerpt = excerpt.substring(0, lastSpace);
      }
    }

    return {
      excerpt: excerpt.trim() + suffix,
      truncated: true,
      originalLength: content.length
    };
  }

  /**
   * Generate table of contents
   */
  async generateToc(params) {
    const { markdown, maxLevel = 3, ordered = false } = params;

    if (!markdown) {
      throw new Error('markdown is required');
    }

    const headingRegex = /^(#{1,6})\s+(.+)$/gm;
    const headings = [];
    let match;

    while ((match = headingRegex.exec(markdown)) !== null) {
      const level = match[1].length;
      if (level <= maxLevel) {
        const text = match[2];
        const slug = text.toLowerCase()
          .replace(/[^\w\s-]/g, '')
          .replace(/\s+/g, '-');
        headings.push({ level, text, slug });
      }
    }

    const tocLines = headings.map(h => {
      const indent = '  '.repeat(h.level - 1);
      const bullet = ordered ? '1.' : '-';
      return `${indent}${bullet} [${h.text}](#${h.slug})`;
    });

    return {
      toc: tocLines.join('\n'),
      headings,
      count: headings.length
    };
  }

  /**
   * Format citation
   */
  async formatCitation(params) {
    const { type = 'apa', source } = params;

    if (!source) {
      throw new Error('source is required');
    }

    const { authors, title, year, publisher, url, journal, volume, pages, accessDate } = source;

    switch (type.toLowerCase()) {
      case 'apa':
        let apa = '';
        if (authors) apa += `${authors}. `;
        if (year) apa += `(${year}). `;
        if (title) apa += `${title}. `;
        if (journal) apa += `*${journal}*`;
        if (volume) apa += `, ${volume}`;
        if (pages) apa += `, ${pages}`;
        if (publisher) apa += `${publisher}.`;
        if (url) apa += ` Retrieved from ${url}`;
        return { citation: apa.trim() };

      case 'mla':
        let mla = '';
        if (authors) mla += `${authors}. `;
        if (title) mla += `"${title}." `;
        if (journal) mla += `*${journal}*, `;
        if (volume) mla += `vol. ${volume}, `;
        if (year) mla += `${year}, `;
        if (pages) mla += `pp. ${pages}. `;
        if (url) mla += `${url}. `;
        if (accessDate) mla += `Accessed ${accessDate}.`;
        return { citation: mla.trim() };

      case 'chicago':
        let chicago = '';
        if (authors) chicago += `${authors}. `;
        if (title) chicago += `"${title}." `;
        if (journal) chicago += `${journal} `;
        if (volume) chicago += `${volume} `;
        if (year) chicago += `(${year})`;
        if (pages) chicago += `: ${pages}`;
        chicago += '.';
        return { citation: chicago.trim() };

      default:
        return { citation: `${authors || 'Unknown'}. ${title || 'Untitled'}. ${year || 'n.d.'}.` };
    }
  }

  /**
   * Create document outline
   */
  async createOutline(params) {
    const { sections, format = 'markdown', numbered = true } = params;

    if (!Array.isArray(sections)) {
      throw new Error('sections must be an array');
    }

    const renderSection = (section, prefix = '') => {
      const lines = [];
      const number = prefix ? prefix : '';
      const title = numbered && number ? `${number} ${section.title}` : section.title;

      if (format === 'markdown') {
        const level = (prefix.match(/\./g) || []).length + 1;
        lines.push(`${'#'.repeat(Math.min(level + 1, 6))} ${title}`);
      } else {
        lines.push(title);
      }

      if (section.description) {
        lines.push(section.description);
      }

      if (section.children && Array.isArray(section.children)) {
        section.children.forEach((child, i) => {
          const childPrefix = numbered ? (prefix ? `${prefix}.${i + 1}` : `${i + 1}`) : '';
          lines.push(...renderSection(child, childPrefix));
        });
      }

      return lines;
    };

    const outline = sections.flatMap((s, i) => renderSection(s, numbered ? `${i + 1}` : ''));

    return {
      outline: outline.join('\n\n'),
      sectionCount: sections.length
    };
  }

  // Helper methods
  escapeHtml(text) {
    if (!text) return '';
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(text).replace(/[&<>"']/g, m => map[m]);
  }

  escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  getNestedValue(obj, path) {
    return path.split('.').reduce((o, k) => (o || {})[k], obj);
  }
}

module.exports = new DocHandler();
