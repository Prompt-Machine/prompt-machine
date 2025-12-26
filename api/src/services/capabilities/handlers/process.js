/**
 * Process Capability Handlers
 * Handles PDF generation, image manipulation, and file conversion
 */

const PDFDocument = require('pdfkit');
const sharp = require('sharp');
const crypto = require('crypto');
const QRCode = require('qrcode');

class ProcessHandler {
  async execute(capabilityKey, params, context) {
    const handlers = {
      // PDF operations
      'process.pdf.generate': () => this.generatePDF(params),
      'process.pdf.merge': () => this.mergePDFs(params),
      'process.pdf.text_extract': () => this.extractPDFText(params),

      // Image operations
      'process.image.resize': () => this.resizeImage(params),
      'process.image.convert': () => this.convertImage(params),
      'process.image.optimize': () => this.optimizeImage(params),
      'process.image.watermark': () => this.addWatermark(params),
      'process.image.thumbnail': () => this.createThumbnail(params),
      'process.image.crop': () => this.cropImage(params),
      'process.image.rotate': () => this.rotateImage(params),
      'process.image.metadata': () => this.getImageMetadata(params),

      // QR Code
      'process.qr.generate': () => this.generateQRCode(params),
      'process.qr.read': () => this.readQRCode(params),

      // Data conversion
      'process.convert.json_csv': () => this.jsonToCsv(params),
      'process.convert.csv_json': () => this.csvToJson(params),
      'process.convert.xml_json': () => this.xmlToJson(params),
      'process.convert.markdown_html': () => this.markdownToHtml(params)
    };

    const handler = handlers[capabilityKey];
    if (!handler) {
      throw new Error(`Unknown process capability: ${capabilityKey}`);
    }

    return await handler();
  }

  // PDF Operations
  async generatePDF(params) {
    const { content, options = {} } = params;
    if (!content) throw new Error('content is required');

    return new Promise((resolve, reject) => {
      const chunks = [];
      const doc = new PDFDocument({
        size: options.size || 'A4',
        margins: options.margins || { top: 50, bottom: 50, left: 50, right: 50 }
      });

      doc.on('data', chunk => chunks.push(chunk));
      doc.on('end', () => {
        const pdfBuffer = Buffer.concat(chunks);
        resolve({
          pdf: pdfBuffer.toString('base64'),
          encoding: 'base64',
          size: pdfBuffer.length,
          pages: doc._pageBuffer?.length || 1
        });
      });
      doc.on('error', reject);

      // Process content
      if (typeof content === 'string') {
        // Simple text
        if (options.title) {
          doc.fontSize(24).font('Helvetica-Bold').text(options.title, { align: 'center' });
          doc.moveDown();
        }
        doc.fontSize(12).font('Helvetica').text(content);
      } else if (Array.isArray(content)) {
        // Structured content
        for (const item of content) {
          this.addPDFElement(doc, item);
        }
      }

      doc.end();
    });
  }

  addPDFElement(doc, element) {
    switch (element.type) {
      case 'heading':
        doc.fontSize(element.size || 18)
           .font('Helvetica-Bold')
           .text(element.text, { align: element.align || 'left' });
        doc.moveDown(0.5);
        break;

      case 'paragraph':
        doc.fontSize(element.size || 12)
           .font('Helvetica')
           .text(element.text, { align: element.align || 'left' });
        doc.moveDown();
        break;

      case 'list':
        element.items.forEach(item => {
          doc.fontSize(12).font('Helvetica').text(`• ${item}`, { indent: 20 });
        });
        doc.moveDown();
        break;

      case 'table':
        this.addPDFTable(doc, element);
        break;

      case 'image':
        if (element.data) {
          const imgBuffer = Buffer.from(element.data, 'base64');
          doc.image(imgBuffer, {
            width: element.width || 200,
            align: element.align || 'center'
          });
          doc.moveDown();
        }
        break;

      case 'pagebreak':
        doc.addPage();
        break;

      case 'spacer':
        doc.moveDown(element.lines || 1);
        break;
    }
  }

  addPDFTable(doc, table) {
    const { headers, rows, columnWidths } = table;
    const startX = doc.x;
    const colWidth = columnWidths || Array(headers.length).fill(100);

    // Headers
    doc.font('Helvetica-Bold').fontSize(10);
    headers.forEach((header, i) => {
      doc.text(header, startX + colWidth.slice(0, i).reduce((a, b) => a + b, 0), doc.y, {
        width: colWidth[i],
        continued: i < headers.length - 1
      });
    });
    doc.moveDown();

    // Rows
    doc.font('Helvetica').fontSize(10);
    rows.forEach(row => {
      const y = doc.y;
      row.forEach((cell, i) => {
        doc.text(String(cell), startX + colWidth.slice(0, i).reduce((a, b) => a + b, 0), y, {
          width: colWidth[i]
        });
      });
      doc.moveDown(0.5);
    });
    doc.moveDown();
  }

  async mergePDFs(params) {
    const { pdfs } = params;
    if (!pdfs || !Array.isArray(pdfs) || pdfs.length < 2) {
      throw new Error('At least 2 PDFs required for merge');
    }

    // This would require pdf-lib or similar library
    // For now, return a placeholder
    return {
      success: false,
      error: 'PDF merge requires pdf-lib library',
      note: 'This capability will be implemented in a future update'
    };
  }

  async extractPDFText(params) {
    // Would require pdf-parse or similar
    return {
      success: false,
      error: 'PDF text extraction requires pdf-parse library',
      note: 'This capability will be implemented in a future update'
    };
  }

  // Image Operations
  async resizeImage(params) {
    const { image, width, height, fit = 'contain', background = '#ffffff' } = params;
    if (!image) throw new Error('image is required');
    if (!width && !height) throw new Error('width or height is required');

    const buffer = Buffer.from(image, 'base64');

    const result = await sharp(buffer)
      .resize(width, height, {
        fit,
        background
      })
      .toBuffer();

    const metadata = await sharp(result).metadata();

    return {
      image: result.toString('base64'),
      encoding: 'base64',
      width: metadata.width,
      height: metadata.height,
      format: metadata.format,
      size: result.length
    };
  }

  async convertImage(params) {
    const { image, format, quality = 80 } = params;
    if (!image) throw new Error('image is required');
    if (!format) throw new Error('format is required');

    const buffer = Buffer.from(image, 'base64');

    let pipeline = sharp(buffer);

    switch (format.toLowerCase()) {
      case 'jpeg':
      case 'jpg':
        pipeline = pipeline.jpeg({ quality });
        break;
      case 'png':
        pipeline = pipeline.png({ quality });
        break;
      case 'webp':
        pipeline = pipeline.webp({ quality });
        break;
      case 'avif':
        pipeline = pipeline.avif({ quality });
        break;
      case 'gif':
        pipeline = pipeline.gif();
        break;
      default:
        throw new Error(`Unsupported format: ${format}`);
    }

    const result = await pipeline.toBuffer();
    const metadata = await sharp(result).metadata();

    return {
      image: result.toString('base64'),
      encoding: 'base64',
      format: metadata.format,
      size: result.length,
      width: metadata.width,
      height: metadata.height
    };
  }

  async optimizeImage(params) {
    const { image, quality = 80, maxWidth, maxHeight } = params;
    if (!image) throw new Error('image is required');

    const buffer = Buffer.from(image, 'base64');
    const originalMeta = await sharp(buffer).metadata();

    let pipeline = sharp(buffer);

    // Resize if needed
    if (maxWidth || maxHeight) {
      pipeline = pipeline.resize(maxWidth, maxHeight, {
        fit: 'inside',
        withoutEnlargement: true
      });
    }

    // Convert to optimal format based on content
    const result = await pipeline
      .webp({ quality })
      .toBuffer();

    const newMeta = await sharp(result).metadata();

    return {
      image: result.toString('base64'),
      encoding: 'base64',
      format: 'webp',
      originalSize: buffer.length,
      optimizedSize: result.length,
      savings: `${((1 - result.length / buffer.length) * 100).toFixed(1)}%`,
      width: newMeta.width,
      height: newMeta.height
    };
  }

  async addWatermark(params) {
    const { image, watermark, position = 'bottom-right', opacity = 0.5 } = params;
    if (!image) throw new Error('image is required');
    if (!watermark) throw new Error('watermark is required');

    const imageBuffer = Buffer.from(image, 'base64');
    const watermarkBuffer = Buffer.from(watermark, 'base64');

    const imageMeta = await sharp(imageBuffer).metadata();

    // Resize watermark to 20% of image width
    const watermarkResized = await sharp(watermarkBuffer)
      .resize(Math.round(imageMeta.width * 0.2))
      .ensureAlpha()
      .modulate({ saturation: 0 })
      .linear(opacity, 0)
      .toBuffer();

    const wmMeta = await sharp(watermarkResized).metadata();

    // Calculate position
    const positions = {
      'top-left': { left: 10, top: 10 },
      'top-right': { left: imageMeta.width - wmMeta.width - 10, top: 10 },
      'bottom-left': { left: 10, top: imageMeta.height - wmMeta.height - 10 },
      'bottom-right': { left: imageMeta.width - wmMeta.width - 10, top: imageMeta.height - wmMeta.height - 10 },
      'center': { left: Math.round((imageMeta.width - wmMeta.width) / 2), top: Math.round((imageMeta.height - wmMeta.height) / 2) }
    };

    const pos = positions[position] || positions['bottom-right'];

    const result = await sharp(imageBuffer)
      .composite([{
        input: watermarkResized,
        ...pos
      }])
      .toBuffer();

    return {
      image: result.toString('base64'),
      encoding: 'base64',
      size: result.length
    };
  }

  async createThumbnail(params) {
    const { image, size = 150 } = params;
    if (!image) throw new Error('image is required');

    const buffer = Buffer.from(image, 'base64');

    const result = await sharp(buffer)
      .resize(size, size, {
        fit: 'cover',
        position: 'center'
      })
      .toBuffer();

    return {
      thumbnail: result.toString('base64'),
      encoding: 'base64',
      size: result.length,
      dimensions: `${size}x${size}`
    };
  }

  async cropImage(params) {
    const { image, left, top, width, height } = params;
    if (!image) throw new Error('image is required');
    if (left === undefined || top === undefined || !width || !height) {
      throw new Error('left, top, width, and height are required');
    }

    const buffer = Buffer.from(image, 'base64');

    const result = await sharp(buffer)
      .extract({ left, top, width, height })
      .toBuffer();

    return {
      image: result.toString('base64'),
      encoding: 'base64',
      width,
      height,
      size: result.length
    };
  }

  async rotateImage(params) {
    const { image, angle, background = '#ffffff' } = params;
    if (!image) throw new Error('image is required');
    if (angle === undefined) throw new Error('angle is required');

    const buffer = Buffer.from(image, 'base64');

    const result = await sharp(buffer)
      .rotate(angle, { background })
      .toBuffer();

    const metadata = await sharp(result).metadata();

    return {
      image: result.toString('base64'),
      encoding: 'base64',
      width: metadata.width,
      height: metadata.height,
      size: result.length
    };
  }

  async getImageMetadata(params) {
    const { image } = params;
    if (!image) throw new Error('image is required');

    const buffer = Buffer.from(image, 'base64');
    const metadata = await sharp(buffer).metadata();

    return {
      format: metadata.format,
      width: metadata.width,
      height: metadata.height,
      space: metadata.space,
      channels: metadata.channels,
      depth: metadata.depth,
      density: metadata.density,
      hasAlpha: metadata.hasAlpha,
      orientation: metadata.orientation,
      size: buffer.length
    };
  }

  // QR Code Operations
  async generateQRCode(params) {
    const { data, format = 'png', size = 200, margin = 2, dark = '#000000', light = '#ffffff' } = params;
    if (!data) throw new Error('data is required');

    const options = {
      width: size,
      margin,
      color: { dark, light }
    };

    let result;
    if (format === 'svg') {
      result = await QRCode.toString(data, { ...options, type: 'svg' });
      return {
        qrcode: result,
        format: 'svg',
        size
      };
    } else {
      result = await QRCode.toBuffer(data, options);
      return {
        qrcode: result.toString('base64'),
        encoding: 'base64',
        format: 'png',
        size: result.length
      };
    }
  }

  async readQRCode(params) {
    // Would require jimp + jsqr
    return {
      success: false,
      error: 'QR code reading requires jsqr library',
      note: 'This capability will be implemented in a future update'
    };
  }

  // Data Conversion
  jsonToCsv(params) {
    const { data, headers, delimiter = ',' } = params;
    if (!data || !Array.isArray(data)) throw new Error('data array is required');

    // Get headers from first object if not provided
    const cols = headers || Object.keys(data[0] || {});

    // Build CSV
    const rows = [cols.join(delimiter)];

    for (const row of data) {
      const values = cols.map(col => {
        const val = row[col];
        if (val === null || val === undefined) return '';
        const str = String(val);
        // Escape quotes and wrap in quotes if contains delimiter, quote, or newline
        if (str.includes(delimiter) || str.includes('"') || str.includes('\n')) {
          return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
      });
      rows.push(values.join(delimiter));
    }

    return {
      csv: rows.join('\n'),
      rowCount: data.length,
      columnCount: cols.length
    };
  }

  csvToJson(params) {
    const { csv, delimiter = ',', hasHeaders = true } = params;
    if (!csv) throw new Error('csv is required');

    const lines = csv.split('\n').filter(line => line.trim());
    if (lines.length === 0) return { data: [], rowCount: 0 };

    // Parse headers
    const headers = hasHeaders
      ? this.parseCsvLine(lines[0], delimiter)
      : lines[0].split(delimiter).map((_, i) => `column${i + 1}`);

    // Parse data
    const startIndex = hasHeaders ? 1 : 0;
    const data = [];

    for (let i = startIndex; i < lines.length; i++) {
      const values = this.parseCsvLine(lines[i], delimiter);
      const row = {};
      headers.forEach((header, j) => {
        row[header] = values[j] || '';
      });
      data.push(row);
    }

    return {
      data,
      rowCount: data.length,
      columnCount: headers.length,
      headers
    };
  }

  parseCsvLine(line, delimiter) {
    const values = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];

      if (inQuotes) {
        if (char === '"') {
          if (line[i + 1] === '"') {
            current += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          current += char;
        }
      } else {
        if (char === '"') {
          inQuotes = true;
        } else if (char === delimiter) {
          values.push(current);
          current = '';
        } else {
          current += char;
        }
      }
    }

    values.push(current);
    return values;
  }

  xmlToJson(params) {
    const { xml } = params;
    if (!xml) throw new Error('xml is required');

    // Basic XML to JSON conversion
    // For full support, would need a library like xml2js
    return {
      success: false,
      error: 'XML to JSON requires xml2js library',
      note: 'This capability will be implemented in a future update'
    };
  }

  markdownToHtml(params) {
    const { markdown, sanitize = true } = params;
    if (!markdown) throw new Error('markdown is required');

    // Basic markdown conversion
    let html = markdown
      // Headers
      .replace(/^### (.*$)/gm, '<h3>$1</h3>')
      .replace(/^## (.*$)/gm, '<h2>$1</h2>')
      .replace(/^# (.*$)/gm, '<h1>$1</h1>')
      // Bold
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      // Italic
      .replace(/\*(.*?)\*/g, '<em>$1</em>')
      // Links
      .replace(/\[(.*?)\]\((.*?)\)/g, '<a href="$2">$1</a>')
      // Code blocks
      .replace(/```([\s\S]*?)```/g, '<pre><code>$1</code></pre>')
      // Inline code
      .replace(/`(.*?)`/g, '<code>$1</code>')
      // Line breaks
      .replace(/\n\n/g, '</p><p>')
      .replace(/\n/g, '<br>');

    html = `<p>${html}</p>`;

    if (sanitize) {
      // Basic sanitization
      html = html.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
      html = html.replace(/on\w+\s*=/gi, '');
    }

    return {
      html,
      inputLength: markdown.length,
      outputLength: html.length
    };
  }
}

module.exports = new ProcessHandler();
