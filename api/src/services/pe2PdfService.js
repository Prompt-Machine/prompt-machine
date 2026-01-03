/**
 * PE2 Tool Output PDF Generation Service
 * Creates printable 8.5" x 11" PDFs for PE2 tool test results
 * Prompt Machine v4.0.1
 */

const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');
const { logger } = require('../utils/logger');
const crypto = require('crypto');

// US Letter size in points (72 points = 1 inch)
const PAGE_WIDTH = 612;   // 8.5 inches
const PAGE_HEIGHT = 792;  // 11 inches
const MARGIN = 36;        // 0.5 inch margins

class Pe2PdfService {
    /**
     * Generate a PDF from PE2 tool output
     * @param {Object} options - Generation options
     * @param {string} options.projectName - Name of the PE2 tool
     * @param {string} options.toolSlug - Tool slug for URL
     * @param {Object} options.inputs - User inputs to the tool
     * @param {string} options.output - AI-generated output text
     * @param {Object} options.stats - Execution statistics (optional)
     * @param {string} options.userId - User ID (UUID)
     * @param {number} options.projectId - PE2 Project ID (integer)
     * @param {string} options.generatedImage - Path to generated image (optional)
     * @param {boolean} options.saveToFiles - Whether to save to user's files (optional)
     * @returns {Promise<Object>} - File information
     */
    async generateToolOutputPDF(options) {
        const {
            projectName,
            toolSlug = '',
            inputs,
            output,
            stats = {},
            userId,
            projectId,
            generatedImage = null,
            saveToFiles = false
        } = options;

        // Build tool URL
        const toolUrl = toolSlug
            ? `https://${toolSlug}.tool.prompt-machine.com`
            : 'https://prompt-machine.com';

        try {
            // Create PDF document with US Letter size
            const doc = new PDFDocument({
                size: [PAGE_WIDTH, PAGE_HEIGHT],
                margins: {
                    top: MARGIN,
                    bottom: MARGIN,
                    left: MARGIN,
                    right: MARGIN
                },
                info: {
                    Title: `${projectName} - Output`,
                    Author: 'Prompt Machine',
                    Subject: 'PE2 Tool Output',
                    Creator: 'Prompt Machine - PE2 Tool Builder',
                    CreationDate: new Date()
                }
            });

            // Generate unique filename
            const timestamp = Date.now();
            const randomStr = crypto.randomBytes(4).toString('hex');
            const filename = `pe2-output-${projectId}-${timestamp}-${randomStr}.pdf`;
            const relativePath = path.join('generated', userId, filename);
            const absolutePath = path.join(
                process.env.FILE_STORAGE_DIR || '/opt/prompt-machine/user-files',
                relativePath
            );

            // Ensure directory exists
            const dir = path.dirname(absolutePath);
            await fs.promises.mkdir(dir, { recursive: true, mode: 0o700 });

            // Create write stream
            const stream = fs.createWriteStream(absolutePath);
            doc.pipe(stream);

            // === PAGE 1: BRANDED COVER PAGE ===
            this.renderBrandedCoverPage(doc, projectName, toolUrl);

            // === PAGE 2: INPUTS & STATS ===
            doc.addPage();
            this.renderInputsPage(doc, projectName, inputs, stats);

            // === PAGE 3+: OUTPUT CONTENT ===
            doc.addPage();
            this.renderOutputPages(doc, projectName, output);

            // === IMAGE PAGE (if generated image provided) ===
            if (generatedImage) {
                doc.addPage();
                this.renderImagePage(doc, projectName, generatedImage);
            }

            // Finalize PDF
            doc.end();

            // Wait for PDF to finish writing
            await new Promise((resolve, reject) => {
                stream.on('finish', resolve);
                stream.on('error', reject);
            });

            // Get file size
            const fileStats = await fs.promises.stat(absolutePath);

            logger.info('PE2 PDF output generated', {
                userId,
                projectId,
                filename,
                fileSize: fileStats.size,
                projectName
            });

            const pdfInfo = {
                filename,
                relativePath,
                absolutePath,
                fileSize: fileStats.size,
                mimeType: 'application/pdf',
                projectId,
                projectName,
                savedToFiles: false
            };

            // Save to user's files if requested
            if (saveToFiles && userId) {
                try {
                    const pe2FileStorageService = require('./pe2FileStorageService');
                    const savedFile = await pe2FileStorageService.saveToUserFiles({
                        userId,
                        projectId,
                        projectName,
                        fileType: 'pdf',
                        fileData: absolutePath,
                        filename,
                        metadata: {
                            inputs,
                            stats,
                            hasImage: !!generatedImage,
                            generatedAt: new Date().toISOString()
                        },
                        inputs
                    });

                    pdfInfo.savedToFiles = true;
                    pdfInfo.savedFileId = savedFile.id;
                    pdfInfo.shareUrl = savedFile.shareUrl;
                    pdfInfo.downloadUrl = savedFile.downloadUrl;

                    logger.info('PDF saved to user files', {
                        userId,
                        fileId: savedFile.id,
                        projectId
                    });
                } catch (saveError) {
                    logger.error('Failed to save PDF to user files:', saveError);
                    // Don't throw - PDF was still generated successfully
                }
            }

            return pdfInfo;

        } catch (error) {
            logger.error('PE2 PDF generation error:', error);
            throw new Error(`Failed to generate PE2 output PDF: ${error.message}`);
        }
    }

    /**
     * Render branded cover page (Page 1)
     */
    renderBrandedCoverPage(doc, projectName, toolUrl) {
        const centerX = PAGE_WIDTH / 2;
        const contentWidth = PAGE_WIDTH - (MARGIN * 2);

        // Purple gradient background box at top
        doc.rect(0, 0, PAGE_WIDTH, 200)
            .fill('#7C3AED');

        // "Generated by" text
        doc.fontSize(14)
            .fillColor('rgba(255,255,255,0.8)')
            .text('Generated by', MARGIN, 60, {
                width: contentWidth,
                align: 'center'
            });

        // Main branding title
        doc.fontSize(28)
            .fillColor('#FFFFFF')
            .font('Helvetica-Bold')
            .text('Prompt Machine', MARGIN, 85, {
                width: contentWidth,
                align: 'center'
            });

        // Module name
        doc.fontSize(18)
            .fillColor('rgba(255,255,255,0.9)')
            .font('Helvetica')
            .text('Prompt Engineer V2', MARGIN, 120, {
                width: contentWidth,
                align: 'center'
            });

        // Date/time
        doc.fontSize(12)
            .fillColor('rgba(255,255,255,0.7)')
            .text(new Date().toLocaleString(), MARGIN, 155, {
                width: contentWidth,
                align: 'center'
            });

        // Tool name - large centered
        doc.fontSize(36)
            .fillColor('#1F2937')
            .font('Helvetica-Bold')
            .text(projectName, MARGIN, 280, {
                width: contentWidth,
                align: 'center'
            });

        // "Tool Output" subtitle
        doc.fontSize(16)
            .fillColor('#6B7280')
            .font('Helvetica')
            .text('Tool Output Report', MARGIN, 340, {
                width: contentWidth,
                align: 'center'
            });

        // Decorative line
        doc.moveTo(centerX - 100, 380)
            .lineTo(centerX + 100, 380)
            .strokeColor('#E5E7EB')
            .lineWidth(2)
            .stroke();

        // URLs section
        const urlBoxY = 450;

        // Platform URL
        doc.fontSize(11)
            .fillColor('#9CA3AF')
            .text('Platform:', MARGIN, urlBoxY, {
                width: contentWidth,
                align: 'center'
            });

        doc.fontSize(13)
            .fillColor('#7C3AED')
            .text('https://prompt-machine.com', MARGIN, urlBoxY + 18, {
                width: contentWidth,
                align: 'center',
                link: 'https://prompt-machine.com'
            });

        // Tool URL
        doc.fontSize(11)
            .fillColor('#9CA3AF')
            .text('Tool:', MARGIN, urlBoxY + 55, {
                width: contentWidth,
                align: 'center'
            });

        doc.fontSize(13)
            .fillColor('#7C3AED')
            .text(toolUrl, MARGIN, urlBoxY + 73, {
                width: contentWidth,
                align: 'center',
                link: toolUrl
            });

        // Footer branding
        doc.fontSize(10)
            .fillColor('#9CA3AF')
            .text('AI-Powered Tool Platform', MARGIN, PAGE_HEIGHT - 60, {
                width: contentWidth,
                align: 'center'
            });
    }

    /**
     * Render inputs and stats page (Page 2)
     */
    renderInputsPage(doc, projectName, inputs, stats) {
        const contentWidth = PAGE_WIDTH - (MARGIN * 2);

        // Page header
        doc.fontSize(20)
            .fillColor('#1F2937')
            .font('Helvetica-Bold')
            .text(projectName, MARGIN, MARGIN);

        doc.fontSize(12)
            .fillColor('#6B7280')
            .font('Helvetica')
            .text('Input Parameters & Statistics', MARGIN, MARGIN + 28);

        // Separator line
        doc.moveTo(MARGIN, MARGIN + 50)
            .lineTo(PAGE_WIDTH - MARGIN, MARGIN + 50)
            .strokeColor('#E5E7EB')
            .lineWidth(1)
            .stroke();

        let currentY = MARGIN + 70;

        // Inputs section
        if (inputs && Object.keys(inputs).length > 0) {
            doc.fontSize(14)
                .fillColor('#374151')
                .font('Helvetica-Bold')
                .text('Input Parameters', MARGIN, currentY);

            currentY += 25;

            const inputEntries = Object.entries(inputs);

            for (const [key, value] of inputEntries) {
                if (currentY > PAGE_HEIGHT - 150) break;

                // Key
                doc.fontSize(10)
                    .fillColor('#6B7280')
                    .font('Helvetica')
                    .text(`${this.formatFieldName(key)}:`, MARGIN, currentY);

                // Value
                const valueStr = String(value);
                const displayValue = valueStr.length > 300
                    ? valueStr.substring(0, 300) + '...'
                    : valueStr;

                doc.fontSize(11)
                    .fillColor('#1F2937')
                    .text(displayValue, MARGIN, currentY + 14, {
                        width: contentWidth,
                        lineGap: 1
                    });

                const valueHeight = doc.heightOfString(displayValue, { width: contentWidth });
                currentY += valueHeight + 28;
            }
        }

        // Stats section
        if (stats && Object.keys(stats).length > 0) {
            currentY += 15;

            doc.fontSize(14)
                .fillColor('#374151')
                .font('Helvetica-Bold')
                .text('Execution Statistics', MARGIN, currentY);

            currentY += 22;

            if (stats.execution_time_ms) {
                doc.fontSize(10)
                    .fillColor('#6B7280')
                    .font('Helvetica')
                    .text(`Execution Time: ${stats.execution_time_ms}ms`, MARGIN, currentY);
                currentY += 16;
            }
            if (stats.tokens_used) {
                doc.text(`Tokens Used: ${stats.tokens_used.toLocaleString()}`, MARGIN, currentY);
                currentY += 16;
            }
            if (stats.cost_incurred) {
                doc.text(`Cost: $${stats.cost_incurred.toFixed(4)}`, MARGIN, currentY);
            }
        }

        // Footer
        this.addFooter(doc);
    }

    /**
     * Render the output content across multiple pages if needed
     */
    renderOutputPages(doc, projectName, output) {
        // Start content immediately (no header on page 2)
        const contentY = MARGIN;
        const contentWidth = PAGE_WIDTH - (MARGIN * 2);
        let currentY = contentY;

        // Parse and render markdown content
        const lines = output.split('\n');

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];

            // Check if we need a new page
            if (currentY > PAGE_HEIGHT - MARGIN - 60) {
                doc.addPage();
                currentY = MARGIN + 20;

                // Add page header on new pages
                doc.fontSize(10)
                    .fillColor('#9CA3AF')
                    .text(`${projectName} - Continued`, MARGIN, MARGIN);

                doc.moveTo(MARGIN, MARGIN + 18)
                    .lineTo(PAGE_WIDTH - MARGIN, MARGIN + 18)
                    .strokeColor('#E5E7EB')
                    .lineWidth(0.5)
                    .stroke();

                currentY = MARGIN + 30;
            }

            currentY = this.renderMarkdownLine(doc, line, currentY, contentWidth);
        }

        // Footer on last page
        this.addFooter(doc);
    }

    /**
     * Render a single line of markdown with proper formatting
     * Uses tighter spacing for better content density
     */
    renderMarkdownLine(doc, line, currentY, contentWidth) {
        const trimmedLine = line.trim();

        // Empty line - minimal spacing
        if (!trimmedLine) {
            return currentY + 4;
        }

        // H1 heading (# text)
        if (trimmedLine.startsWith('# ') && !trimmedLine.startsWith('## ')) {
            const text = trimmedLine.substring(2);
            doc.fontSize(18)
                .font('Helvetica-Bold')
                .fillColor('#1F2937')
                .text(text, MARGIN, currentY, {
                    width: contentWidth,
                    lineGap: 1
                });
            return currentY + doc.heightOfString(text, { width: contentWidth }) + 10;
        }

        // H2 heading (## text)
        if (trimmedLine.startsWith('## ')) {
            const text = trimmedLine.substring(3);
            doc.fontSize(14)
                .font('Helvetica-Bold')
                .fillColor('#374151')
                .text(text, MARGIN, currentY, {
                    width: contentWidth,
                    lineGap: 1
                });
            return currentY + doc.heightOfString(text, { width: contentWidth }) + 8;
        }

        // H3 heading (### text)
        if (trimmedLine.startsWith('### ')) {
            const text = trimmedLine.substring(4);
            doc.fontSize(12)
                .font('Helvetica-Bold')
                .fillColor('#4B5563')
                .text(text, MARGIN, currentY, {
                    width: contentWidth,
                    lineGap: 1
                });
            return currentY + doc.heightOfString(text, { width: contentWidth }) + 6;
        }

        // Unordered list item (- text or * text)
        if (trimmedLine.match(/^[-*]\s+/)) {
            const text = trimmedLine.replace(/^[-*]\s+/, '');
            const bulletX = MARGIN + 15;
            const textX = MARGIN + 30;

            // Draw bullet point
            doc.fontSize(10)
                .font('Helvetica')
                .fillColor('#374151')
                .circle(bulletX, currentY + 6, 2.5)
                .fill();

            // Render text with bold/italic support
            doc.fontSize(11)
                .font('Helvetica')
                .fillColor('#1F2937');

            this.renderFormattedText(doc, text, textX, currentY, contentWidth - 30);
            const textHeight = doc.heightOfString(text.replace(/\*\*/g, '').replace(/\*/g, ''), {
                width: contentWidth - 30,
                lineGap: 2
            });

            return currentY + Math.max(textHeight, 14) + 4;
        }

        // Numbered list item (1. text, 2. text, etc.)
        if (trimmedLine.match(/^\d+\.\s+/)) {
            const match = trimmedLine.match(/^(\d+)\.\s+(.+)$/);
            if (match) {
                const number = match[1];
                const text = match[2];
                const numberX = MARGIN + 15;
                const textX = MARGIN + 35;

                // Render number
                doc.fontSize(11)
                    .font('Helvetica-Bold')
                    .fillColor('#6B7280')
                    .text(`${number}.`, numberX, currentY);

                // Render text with bold/italic support
                doc.fontSize(11)
                    .font('Helvetica')
                    .fillColor('#1F2937');

                this.renderFormattedText(doc, text, textX, currentY, contentWidth - 35);
                const textHeight = doc.heightOfString(text.replace(/\*\*/g, '').replace(/\*/g, ''), {
                    width: contentWidth - 35,
                    lineGap: 2
                });

                return currentY + Math.max(textHeight, 14) + 4;
            }
        }

        // Horizontal rule (---)
        if (trimmedLine === '---' || trimmedLine === '___') {
            doc.moveTo(MARGIN, currentY + 4)
                .lineTo(PAGE_WIDTH - MARGIN, currentY + 4)
                .strokeColor('#D1D5DB')
                .lineWidth(1)
                .stroke();
            return currentY + 10;
        }

        // Regular paragraph text with inline formatting
        doc.fontSize(11)
            .font('Helvetica')
            .fillColor('#1F2937');

        this.renderFormattedText(doc, trimmedLine, MARGIN, currentY, contentWidth);
        const textHeight = doc.heightOfString(trimmedLine.replace(/\*\*/g, '').replace(/\*/g, ''), {
            width: contentWidth,
            lineGap: 2
        });

        return currentY + textHeight + 6;
    }

    /**
     * Render text with inline bold (**text**) and italic (*text*) formatting
     */
    renderFormattedText(doc, text, x, y, maxWidth) {
        const parts = this.parseInlineFormatting(text);
        let currentX = x;

        for (const part of parts) {
            if (part.bold) {
                doc.font('Helvetica-Bold');
            } else if (part.italic) {
                doc.font('Helvetica-Oblique');
            } else {
                doc.font('Helvetica');
            }

            // Check if text wraps to next line
            const textWidth = doc.widthOfString(part.text);

            if (currentX + textWidth > x + maxWidth && currentX > x) {
                // Move to next line
                y += doc.currentLineHeight() + 2;
                currentX = x;
            }

            doc.text(part.text, currentX, y, {
                continued: true,
                lineBreak: false
            });

            currentX += textWidth;
        }

        // End the text block
        doc.text('', { continued: false });
    }

    /**
     * Parse inline markdown formatting into parts
     */
    parseInlineFormatting(text) {
        const parts = [];
        let remaining = text;

        // Pattern: **bold** or *italic*
        const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*)/g;
        let lastIndex = 0;
        let match;

        while ((match = pattern.exec(text)) !== null) {
            // Add text before match as normal
            if (match.index > lastIndex) {
                parts.push({
                    text: text.substring(lastIndex, match.index),
                    bold: false,
                    italic: false
                });
            }

            // Add formatted text
            const matchedText = match[0];
            if (matchedText.startsWith('**') && matchedText.endsWith('**')) {
                parts.push({
                    text: matchedText.slice(2, -2),
                    bold: true,
                    italic: false
                });
            } else if (matchedText.startsWith('*') && matchedText.endsWith('*')) {
                parts.push({
                    text: matchedText.slice(1, -1),
                    bold: false,
                    italic: true
                });
            }

            lastIndex = pattern.lastIndex;
        }

        // Add remaining text
        if (lastIndex < text.length) {
            parts.push({
                text: text.substring(lastIndex),
                bold: false,
                italic: false
            });
        }

        return parts.length > 0 ? parts : [{ text, bold: false, italic: false }];
    }

    /**
     * Add footer to current page
     */
    addFooter(doc) {
        const footerY = PAGE_HEIGHT - MARGIN;

        doc.fontSize(8)
            .fillColor('#9CA3AF')
            .text(
                'Created with Prompt Machine - AI-Powered Tool Platform',
                MARGIN,
                footerY,
                { width: PAGE_WIDTH - (MARGIN * 2), align: 'center' }
            );
    }

    /**
     * Render image page with generated image
     */
    renderImagePage(doc, projectName, imagePath) {
        // Page header
        doc.fontSize(18)
            .fillColor('#1F2937')
            .text('Generated Image', MARGIN, MARGIN);

        doc.fontSize(12)
            .fillColor('#6B7280')
            .text(projectName, MARGIN, MARGIN + 25);

        // Draw separator line
        doc.moveTo(MARGIN, MARGIN + 50)
            .lineTo(PAGE_WIDTH - MARGIN, MARGIN + 50)
            .strokeColor('#E5E7EB')
            .lineWidth(1)
            .stroke();

        try {
            // Calculate image dimensions to fit on page
            const maxWidth = PAGE_WIDTH - (MARGIN * 2);
            const maxHeight = PAGE_HEIGHT - MARGIN - 100; // Leave room for header and footer

            // Add image centered on page
            doc.image(imagePath, MARGIN, MARGIN + 70, {
                fit: [maxWidth, maxHeight],
                align: 'center',
                valign: 'center'
            });

        } catch (error) {
            logger.error('Error embedding image in PDF:', error);
            doc.fontSize(12)
                .fillColor('#DC2626')
                .text('Error: Could not embed generated image', MARGIN, MARGIN + 70);
        }

        // Footer
        this.addFooter(doc);
    }

    /**
     * Format field name for display (convert snake_case to Title Case)
     */
    formatFieldName(fieldName) {
        return fieldName
            .split('_')
            .map(word => word.charAt(0).toUpperCase() + word.slice(1))
            .join(' ');
    }
}

module.exports = new Pe2PdfService();
