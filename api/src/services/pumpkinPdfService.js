/**
 * Pumpkin Carving Template PDF Generation Service
 * Creates printable 8.5" x 11" PDFs for pumpkin carving templates
 * Prompt Machine v1.5.0-beta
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

class PumpkinPdfService {
    /**
     * Generate a printable pumpkin carving template PDF
     * @param {Object} options - Generation options
     * @param {string} options.designDescription - AI-generated design description
     * @param {number} options.carvingWidth - Desired width in inches
     * @param {number} options.carvingHeight - Desired height in inches
     * @param {string} options.userId - User ID
     * @param {string} options.projectId - Project ID
     * @returns {Promise<Object>} - File information
     */
    async generateTemplate(options) {
        const {
            designDescription,
            carvingWidth,
            carvingHeight,
            userId,
            projectId
        } = options;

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
                    Title: 'Pumpkin Carving Template',
                    Author: 'Prompt Machine',
                    Subject: 'Halloween Pumpkin Carving Template',
                    Creator: 'Prompt Machine - Pumpkin Template Creator',
                    CreationDate: new Date()
                }
            });

            // Generate unique filename
            const filename = `pumpkin-template-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.pdf`;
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

            // === COVER PAGE ===
            this.renderCoverPage(doc, carvingWidth, carvingHeight);

            // === TEMPLATE PAGE ===
            doc.addPage();
            this.renderTemplatePage(doc, designDescription, carvingWidth, carvingHeight);

            // === INSTRUCTIONS PAGE ===
            doc.addPage();
            this.renderInstructionsPage(doc);

            // Finalize PDF
            doc.end();

            // Wait for PDF to finish writing
            await new Promise((resolve, reject) => {
                stream.on('finish', resolve);
                stream.on('error', reject);
            });

            // Get file size
            const stats = await fs.promises.stat(absolutePath);

            logger.info('Pumpkin PDF template generated', {
                userId,
                projectId,
                filename,
                fileSize: stats.size,
                dimensions: `${carvingWidth}x${carvingHeight}`
            });

            return {
                filename,
                relativePath,
                absolutePath,
                fileSize: stats.size,
                mimeType: 'application/pdf'
            };

        } catch (error) {
            logger.error('Pumpkin PDF generation error:', error);
            throw new Error(`Failed to generate pumpkin template PDF: ${error.message}`);
        }
    }

    /**
     * Render the cover page with title and specs
     */
    renderCoverPage(doc, width, height) {
        const centerX = PAGE_WIDTH / 2;

        // Main title
        doc.fontSize(36)
            .fillColor('#FF6B00') // Pumpkin orange
            .text('Pumpkin Carving', centerX - 150, 150, { width: 300, align: 'center' });

        doc.fontSize(32)
            .fillColor('#1F2937')
            .text('Template', centerX - 150, 200, { width: 300, align: 'center' });

        // Pumpkin icon (simple ASCII art)
        doc.fontSize(60)
            .fillColor('#FF6B00')
            .text('🎃', centerX - 30, 280);

        // Specifications box
        doc.roundedRect(centerX - 120, 380, 240, 120, 8)
            .fillColor('#F9FAFB')
            .fill()
            .strokeColor('#E5E7EB')
            .stroke();

        doc.fontSize(14)
            .fillColor('#6B7280')
            .text('SPECIFICATIONS', centerX - 100, 400);

        doc.fontSize(18)
            .fillColor('#1F2937')
            .text(`Width: ${width}"`, centerX - 100, 430)
            .text(`Height: ${height}"`, centerX - 100, 460);

        // Footer
        doc.fontSize(10)
            .fillColor('#9CA3AF')
            .text('Generated by Prompt Machine', centerX - 100, 700, {
                width: 200,
                align: 'center'
            });

        doc.fontSize(8)
            .text(new Date().toLocaleDateString(), centerX - 100, 720, {
                width: 200,
                align: 'center'
            });
    }

    /**
     * Render the template page with carving design
     */
    renderTemplatePage(doc, description, width, height) {
        // Page title
        doc.fontSize(20)
            .fillColor('#1F2937')
            .text('Carving Template', MARGIN, MARGIN);

        // Dimensions
        doc.fontSize(12)
            .fillColor('#6B7280')
            .text(`Dimensions: ${width}" × ${height}"`, MARGIN, MARGIN + 30);

        // Calculate template box size (keeping aspect ratio)
        const maxBoxWidth = PAGE_WIDTH - (MARGIN * 2);
        const maxBoxHeight = PAGE_HEIGHT - 200; // Leave room for text

        const aspectRatio = width / height;
        let boxWidth, boxHeight;

        if (aspectRatio > 1) {
            // Wider than tall
            boxWidth = Math.min(maxBoxWidth, 400);
            boxHeight = boxWidth / aspectRatio;
        } else {
            // Taller than wide
            boxHeight = Math.min(maxBoxHeight, 400);
            boxWidth = boxHeight * aspectRatio;
        }

        const boxX = (PAGE_WIDTH - boxWidth) / 2;
        const boxY = 150;

        // Draw template box with border
        doc.rect(boxX, boxY, boxWidth, boxHeight)
            .strokeColor('#1F2937')
            .lineWidth(2)
            .stroke();

        // Add corner markers for alignment
        const markerSize = 10;
        this.drawCornerMarker(doc, boxX, boxY, markerSize);
        this.drawCornerMarker(doc, boxX + boxWidth, boxY, markerSize);
        this.drawCornerMarker(doc, boxX, boxY + boxHeight, markerSize);
        this.drawCornerMarker(doc, boxX + boxWidth, boxY + boxHeight, markerSize);

        // Add design description (wrapped text inside box)
        const padding = 20;
        doc.fontSize(14)
            .fillColor('#374151')
            .text(description, boxX + padding, boxY + padding, {
                width: boxWidth - (padding * 2),
                height: boxHeight - (padding * 2),
                align: 'left',
                lineGap: 6
            });

        // Instructions below template
        doc.fontSize(10)
            .fillColor('#6B7280')
            .text(
                'Print this page at 100% scale. Cut along the outer border and trace onto your pumpkin.',
                MARGIN,
                boxY + boxHeight + 30,
                { width: PAGE_WIDTH - (MARGIN * 2), align: 'center' }
            );

        // Scale indicator
        doc.fontSize(8)
            .fillColor('#9CA3AF')
            .text(
                `✓ Verify print scale: This box should measure ${width}" × ${height}" when printed`,
                MARGIN,
                boxY + boxHeight + 60,
                { width: PAGE_WIDTH - (MARGIN * 2), align: 'center' }
            );
    }

    /**
     * Render instructions page
     */
    renderInstructionsPage(doc) {
        doc.fontSize(24)
            .fillColor('#1F2937')
            .text('Carving Instructions', MARGIN, MARGIN);

        const instructions = [
            {
                title: '1. Print the Template',
                text: 'Print page 2 at 100% scale (no scaling). Verify the dimensions match your pumpkin\'s carving area.'
            },
            {
                title: '2. Prepare Your Pumpkin',
                text: 'Choose a pumpkin with a smooth, flat surface. Cut off the top and scoop out all seeds and pulp. The cleaner the inside, the better your carving will glow!'
            },
            {
                title: '3. Transfer the Design',
                text: 'Tape the printed template to your pumpkin. Use a pin or poking tool to trace the design by making small holes along all the lines.'
            },
            {
                title: '4. Start Carving',
                text: 'Remove the template. Use a small serrated knife or pumpkin carving tool to carefully cut along the dotted lines. Work slowly and precisely for best results.'
            },
            {
                title: '5. Clean and Light',
                text: 'Remove any remaining paper bits. Clean the edges of your carved areas. Place a LED light or candle inside (LED is safer!) and enjoy your creation!'
            }
        ];

        let currentY = MARGIN + 60;

        instructions.forEach((instruction, index) => {
            // Title
            doc.fontSize(14)
                .fillColor('#7C3AED')
                .text(instruction.title, MARGIN, currentY);

            currentY += 25;

            // Text
            doc.fontSize(11)
                .fillColor('#4B5563')
                .text(instruction.text, MARGIN + 20, currentY, {
                    width: PAGE_WIDTH - MARGIN * 2 - 20,
                    lineGap: 4
                });

            currentY += doc.heightOfString(instruction.text, {
                width: PAGE_WIDTH - MARGIN * 2 - 20
            }) + 30;
        });

        // Safety tips box
        currentY += 20;
        doc.roundedRect(MARGIN, currentY, PAGE_WIDTH - MARGIN * 2, 100, 8)
            .fillColor('#FEF3C7')
            .fill()
            .strokeColor('#F59E0B')
            .stroke();

        doc.fontSize(12)
            .fillColor('#92400E')
            .text('⚠️ Safety Tips', MARGIN + 15, currentY + 15);

        doc.fontSize(10)
            .fillColor('#78350F')
            .text(
                '• Always carve away from yourself and keep fingers clear of the blade\n' +
                '• Supervise children at all times - consider letting kids do the design only\n' +
                '• Use LED lights instead of candles to prevent fire hazards\n' +
                '• Keep carved pumpkins refrigerated when not displayed to extend life',
                MARGIN + 15,
                currentY + 40,
                { width: PAGE_WIDTH - MARGIN * 2 - 30, lineGap: 4 }
            );

        // Footer
        doc.fontSize(9)
            .fillColor('#9CA3AF')
            .text(
                'Created with Prompt Machine - AI-Powered Tool Platform',
                MARGIN,
                PAGE_HEIGHT - MARGIN - 20,
                { width: PAGE_WIDTH - MARGIN * 2, align: 'center' }
            );
    }

    /**
     * Draw corner alignment marker
     */
    drawCornerMarker(doc, x, y, size) {
        doc.moveTo(x - size, y)
            .lineTo(x + size, y)
            .moveTo(x, y - size)
            .lineTo(x, y + size)
            .strokeColor('#1F2937')
            .lineWidth(1)
            .stroke();
    }
}

module.exports = new PumpkinPdfService();
