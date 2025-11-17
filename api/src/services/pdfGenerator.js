/**
 * PDF Generation Service
 * Creates professionally formatted PDFs from tool outputs
 * Prompt Engineer v1.5.0-beta
 */

const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');
const { logger } = require('../utils/logger');
const fileStorage = require('./fileStorage');
const sanitizeHtml = require('sanitize-html');

class PDFGeneratorService {
    constructor() {
        this.templates = {
            simple: this.simpleTemplate,
            detailed: this.detailedTemplate,
            branded: this.brandedTemplate,
            report: this.reportTemplate
        };

        // Brand colors
        this.colors = {
            primary: '#7C3AED',      // Purple-600
            secondary: '#6366F1',     // Indigo-600
            accent: '#EC4899',        // Pink-500
            text: '#1F2937',          // Gray-800
            textLight: '#6B7280',     // Gray-500
            background: '#F9FAFB',    // Gray-50
            border: '#E5E7EB'         // Gray-200
        };
    }

    /**
     * Generate PDF from tool output
     */
    async generatePDF(options) {
        const {
            userId,
            toolId,
            toolName,
            output,
            template = 'simple',
            includeWatermark = false,
            metadata = {}
        } = options;

        try {
            // Create PDF document
            const doc = new PDFDocument({
                size: 'A4',
                margins: {
                    top: 50,
                    bottom: 50,
                    left: 50,
                    right: 50
                },
                info: {
                    Title: `${toolName} - Output`,
                    Author: 'Prompt Machine',
                    Subject: toolName,
                    Creator: 'Prompt Machine v1.5.0-beta',
                    Producer: 'PDFKit',
                    CreationDate: new Date()
                }
            });

            // Generate temporary file path
            const tempPath = path.join(
                process.env.TEMP_UPLOAD_DIR || '/tmp/prompt-machine-uploads',
                `pdf-${Date.now()}-${Math.random().toString(36).substring(7)}.pdf`
            );

            // Create write stream
            const stream = fs.createWriteStream(tempPath);
            doc.pipe(stream);

            // Apply template
            const templateFn = this.templates[template] || this.templates.simple;
            await templateFn.call(this, doc, {
                toolName,
                output,
                metadata,
                includeWatermark
            });

            // Finalize PDF
            doc.end();

            // Wait for PDF to finish writing
            await new Promise((resolve, reject) => {
                stream.on('finish', resolve);
                stream.on('error', reject);
            });

            // Store in file storage
            const stats = await fs.promises.stat(tempPath);
            const fileRecord = await fileStorage.storeFile(
                {
                    path: tempPath,
                    originalname: `${this.sanitizeFilename(toolName)}.pdf`,
                    mimetype: 'application/pdf',
                    size: stats.size
                },
                userId,
                {
                    category: 'generated',
                    toolId,
                    isTemporary: false,
                    metadata: {
                        template,
                        generatedAt: new Date(),
                        ...metadata
                    }
                }
            );

            logger.info('PDF generated successfully', {
                userId,
                toolId,
                fileId: fileRecord.id,
                template
            });

            return fileRecord;
        } catch (error) {
            logger.error('PDF generation error:', error);
            throw new Error(`Failed to generate PDF: ${error.message}`);
        }
    }

    /**
     * Simple template - Clean and minimal
     */
    simpleTemplate(doc, { toolName, output, metadata, includeWatermark }) {
        // Header
        doc.fontSize(24)
            .fillColor(this.colors.primary)
            .text('Prompt Machine', 50, 50);

        doc.fontSize(18)
            .fillColor(this.colors.text)
            .text(toolName, 50, 85);

        // Divider line
        doc.moveTo(50, 115)
            .lineTo(545, 115)
            .strokeColor(this.colors.border)
            .stroke();

        // Metadata
        if (metadata.generatedAt) {
            doc.fontSize(10)
                .fillColor(this.colors.textLight)
                .text(`Generated: ${new Date(metadata.generatedAt).toLocaleString()}`, 50, 125);
        }

        // Content
        doc.fontSize(12)
            .fillColor(this.colors.text)
            .text(this.stripHtml(output), 50, 155, {
                width: 495,
                align: 'left',
                lineGap: 5
            });

        // Watermark
        if (includeWatermark) {
            this.addWatermark(doc, 'SAMPLE');
        }

        // Footer
        this.addFooter(doc);
    }

    /**
     * Detailed template - Includes sections and formatting
     */
    detailedTemplate(doc, { toolName, output, metadata, includeWatermark }) {
        let currentY = 50;

        // Header with background
        doc.rect(0, 0, 595, 100)
            .fillColor(this.colors.primary)
            .fill();

        doc.fontSize(28)
            .fillColor('#FFFFFF')
            .text('Prompt Machine', 50, 30);

        doc.fontSize(20)
            .fillColor('#FFFFFF')
            .text(toolName, 50, 65);

        currentY = 130;

        // Info box
        if (metadata.generatedAt || metadata.user) {
            doc.roundedRect(50, currentY, 495, 60, 5)
                .fillColor(this.colors.background)
                .fill()
                .strokeColor(this.colors.border)
                .stroke();

            doc.fontSize(10)
                .fillColor(this.colors.textLight)
                .text('Generated', 60, currentY + 15);

            doc.fontSize(12)
                .fillColor(this.colors.text)
                .text(
                    new Date(metadata.generatedAt || Date.now()).toLocaleString(),
                    60,
                    currentY + 30
                );

            currentY += 80;
        }

        // Content section
        doc.fontSize(14)
            .fillColor(this.colors.primary)
            .text('Output', 50, currentY);

        currentY += 25;

        doc.fontSize(12)
            .fillColor(this.colors.text)
            .text(this.stripHtml(output), 50, currentY, {
                width: 495,
                align: 'left',
                lineGap: 6
            });

        // Watermark
        if (includeWatermark) {
            this.addWatermark(doc, 'SAMPLE');
        }

        // Footer
        this.addFooter(doc);
    }

    /**
     * Branded template - Full branding with logo placeholder
     */
    brandedTemplate(doc, { toolName, output, metadata, includeWatermark }) {
        // Header with gradient effect (simulated with rectangles)
        const gradientSteps = 10;
        for (let i = 0; i < gradientSteps; i++) {
            const opacity = 1 - (i / gradientSteps) * 0.5;
            doc.rect(0, i * 12, 595, 12)
                .fillColor(this.colors.primary, opacity)
                .fill();
        }

        // Logo placeholder
        doc.roundedRect(50, 30, 60, 60, 5)
            .strokeColor('#FFFFFF')
            .lineWidth(2)
            .stroke();

        doc.fontSize(12)
            .fillColor('#FFFFFF')
            .text('PM', 65, 55);

        // Title
        doc.fontSize(28)
            .fillColor('#FFFFFF')
            .text('Prompt Machine', 130, 40);

        doc.fontSize(18)
            .fillColor('#FFFFFF')
            .text(toolName, 130, 70);

        let currentY = 160;

        // Metadata card
        doc.roundedRect(50, currentY, 495, 80, 8)
            .fillColor('#FFFFFF')
            .fill()
            .strokeColor(this.colors.border)
            .lineWidth(1)
            .stroke();

        doc.fontSize(10)
            .fillColor(this.colors.textLight)
            .text('DOCUMENT DETAILS', 65, currentY + 15);

        doc.fontSize(11)
            .fillColor(this.colors.text)
            .text(`Generated: ${new Date(metadata.generatedAt || Date.now()).toLocaleString()}`, 65, currentY + 35);

        doc.text(`Tool: ${toolName}`, 65, currentY + 50);

        currentY += 100;

        // Content
        doc.fontSize(16)
            .fillColor(this.colors.primary)
            .text('Generated Output', 50, currentY);

        currentY += 30;

        doc.fontSize(12)
            .fillColor(this.colors.text)
            .text(this.stripHtml(output), 50, currentY, {
                width: 495,
                align: 'justify',
                lineGap: 7
            });

        // Watermark
        if (includeWatermark) {
            this.addWatermark(doc, 'PREMIUM FEATURE');
        }

        // Branded footer
        this.addBrandedFooter(doc);
    }

    /**
     * Report template - Professional report style
     */
    reportTemplate(doc, { toolName, output, metadata, includeWatermark }) {
        // Cover page
        doc.fontSize(36)
            .fillColor(this.colors.primary)
            .text('REPORT', 50, 250, { align: 'center' });

        doc.fontSize(24)
            .fillColor(this.colors.text)
            .text(toolName, 50, 310, { align: 'center', width: 495 });

        doc.fontSize(12)
            .fillColor(this.colors.textLight)
            .text(
                `Generated on ${new Date(metadata.generatedAt || Date.now()).toLocaleDateString()}`,
                50,
                370,
                { align: 'center' }
            );

        // Divider
        doc.moveTo(200, 400)
            .lineTo(395, 400)
            .strokeColor(this.colors.primary)
            .lineWidth(2)
            .stroke();

        doc.fontSize(10)
            .fillColor(this.colors.textLight)
            .text('Powered by Prompt Machine', 50, 700, { align: 'center' });

        // New page for content
        doc.addPage();

        // Content header
        doc.fontSize(20)
            .fillColor(this.colors.primary)
            .text('Executive Summary', 50, 50);

        doc.moveTo(50, 80)
            .lineTo(545, 80)
            .strokeColor(this.colors.primary)
            .lineWidth(2)
            .stroke();

        // Content
        doc.fontSize(12)
            .fillColor(this.colors.text)
            .text(this.stripHtml(output), 50, 100, {
                width: 495,
                align: 'justify',
                lineGap: 8
            });

        // Watermark
        if (includeWatermark) {
            this.addWatermark(doc, 'SAMPLE REPORT');
        }

        // Footer on all pages
        this.addFooter(doc);
    }

    /**
     * Add watermark to document
     */
    addWatermark(doc, text) {
        const pages = doc.bufferedPageRange();

        for (let i = 0; i < pages.count; i++) {
            doc.switchToPage(i);

            doc.save()
                .opacity(0.1)
                .fontSize(60)
                .fillColor(this.colors.textLight)
                .rotate(-45, { origin: [297, 421] })
                .text(text, 150, 400, {
                    width: 400,
                    align: 'center'
                })
                .restore();
        }
    }

    /**
     * Add standard footer
     */
    addFooter(doc) {
        const pages = doc.bufferedPageRange();

        for (let i = 0; i < pages.count; i++) {
            doc.switchToPage(i);

            // Footer line
            doc.moveTo(50, 770)
                .lineTo(545, 770)
                .strokeColor(this.colors.border)
                .stroke();

            // Footer text
            doc.fontSize(9)
                .fillColor(this.colors.textLight)
                .text(
                    'Generated by Prompt Machine - AI-Powered Tool Platform',
                    50,
                    780,
                    { align: 'center', width: 495 }
                );

            // Page number
            doc.text(`Page ${i + 1} of ${pages.count}`, 50, 780, {
                align: 'right',
                width: 495
            });
        }
    }

    /**
     * Add branded footer
     */
    addBrandedFooter(doc) {
        const pages = doc.bufferedPageRange();

        for (let i = 0; i < pages.count; i++) {
            doc.switchToPage(i);

            // Footer background
            doc.rect(0, 760, 595, 82)
                .fillColor(this.colors.primary, 0.05)
                .fill();

            // Footer content
            doc.fontSize(10)
                .fillColor(this.colors.primary)
                .text('Prompt Machine', 50, 775);

            doc.fontSize(8)
                .fillColor(this.colors.textLight)
                .text('AI-Powered Tool Creation Platform', 50, 790);

            // Page number
            doc.fontSize(9)
                .fillColor(this.colors.text)
                .text(`${i + 1} / ${pages.count}`, 50, 775, {
                    align: 'right',
                    width: 495
                });
        }
    }

    /**
     * Strip HTML tags from content
     */
    stripHtml(html) {
        if (!html) return '';

        // Sanitize HTML and convert to plain text
        const cleaned = sanitizeHtml(html, {
            allowedTags: [],
            allowedAttributes: {}
        });

        // Convert HTML entities
        return cleaned
            .replace(/&nbsp;/g, ' ')
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&#039;/g, "'")
            .replace(/\n\n+/g, '\n\n')
            .trim();
    }

    /**
     * Sanitize filename
     */
    sanitizeFilename(filename) {
        return filename
            .replace(/[^a-zA-Z0-9 _-]/g, '_')
            .replace(/\s+/g, '_')
            .substring(0, 100);
    }
}

module.exports = new PDFGeneratorService();
