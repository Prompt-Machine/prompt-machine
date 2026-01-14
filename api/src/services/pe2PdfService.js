/**
 * PE2 Tool Output PDF Generation Service
 * Creates printable 8.5" x 11" PDFs for PE2 tool test results
 * Supports multiple styles and QR code generation
 * Prompt Machine v4.3.0
 */

const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');
const { logger } = require('../utils/logger');
const crypto = require('crypto');
const QRCode = require('qrcode');

// US Letter size in points (72 points = 1 inch)
const PAGE_WIDTH = 612;   // 8.5 inches
const PAGE_HEIGHT = 792;  // 11 inches
const MARGIN = 36;        // 0.5 inch margins

// PDF Style Templates
const PDF_STYLES = {
    'clean-modern': {
        id: 'clean-modern',
        name: 'Clean Modern',
        primaryColor: '#7C3AED',
        secondaryColor: '#4F46E5',
        bgColor: '#FFFFFF',
        textColor: '#1F2937',
        accentColor: '#8B5CF6',
        mutedColor: '#6B7280',
        lightColor: '#9CA3AF',
        headerStyle: 'gradient',
        fontFamily: 'Helvetica'
    },
    'professional-dark': {
        id: 'professional-dark',
        name: 'Professional Dark',
        primaryColor: '#1E293B',
        secondaryColor: '#334155',
        bgColor: '#0F172A',
        textColor: '#F1F5F9',
        accentColor: '#3B82F6',
        mutedColor: '#94A3B8',
        lightColor: '#64748B',
        headerStyle: 'solid',
        fontFamily: 'Helvetica'
    },
    'minimal-light': {
        id: 'minimal-light',
        name: 'Minimal Light',
        primaryColor: '#6B7280',
        secondaryColor: '#9CA3AF',
        bgColor: '#FAFAFA',
        textColor: '#374151',
        accentColor: '#A855F7',
        mutedColor: '#9CA3AF',
        lightColor: '#D1D5DB',
        headerStyle: 'minimal',
        fontFamily: 'Helvetica'
    },
    'colorful-gradient': {
        id: 'colorful-gradient',
        name: 'Colorful Gradient',
        primaryColor: '#EC4899',
        secondaryColor: '#8B5CF6',
        bgColor: '#FFFFFF',
        textColor: '#1F2937',
        accentColor: '#F59E0B',
        mutedColor: '#6B7280',
        lightColor: '#9CA3AF',
        headerStyle: 'gradient',
        useGradients: true,
        fontFamily: 'Helvetica'
    },
    'classic-corporate': {
        id: 'classic-corporate',
        name: 'Classic Corporate',
        primaryColor: '#1E3A5F',
        secondaryColor: '#2563EB',
        bgColor: '#FFFFFF',
        textColor: '#111827',
        accentColor: '#D97706',
        mutedColor: '#4B5563',
        lightColor: '#9CA3AF',
        headerStyle: 'solid',
        fontFamily: 'Helvetica'
    }
};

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
     * Generate a styled PDF with optional QR code
     * @param {Object} options - Generation options
     * @param {string} options.projectName - Name of the tool
     * @param {string} options.toolSlug - Tool slug for URL and QR code
     * @param {Object} options.inputs - User inputs to the tool
     * @param {string} options.output - AI-generated output text
     * @param {Object} options.stats - Execution statistics (optional)
     * @param {string} options.userId - User ID (UUID)
     * @param {number|string} options.projectId - Project ID
     * @param {string} options.style - PDF style template ID (default: 'clean-modern')
     * @param {boolean} options.qrEnabled - Whether to add QR code page
     * @param {string} options.generatedImage - Path to generated image (optional)
     * @param {boolean} options.saveToFiles - Whether to save to user's files
     * @returns {Promise<Object>} - File information
     */
    async generateStyledPDF(options) {
        const {
            projectName,
            toolSlug = '',
            inputs,
            output,
            stats = {},
            userId,
            projectId,
            style = 'clean-modern',
            qrEnabled = false,
            generatedImage = null,
            saveToFiles = false
        } = options;

        // Get style configuration
        const styleConfig = PDF_STYLES[style] || PDF_STYLES['clean-modern'];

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
                    Subject: 'Tool Output',
                    Creator: `Prompt Machine - ${styleConfig.name} Style`,
                    CreationDate: new Date()
                }
            });

            // Generate unique filename
            const timestamp = Date.now();
            const randomStr = crypto.randomBytes(4).toString('hex');
            const safeUserId = userId || 'anonymous';
            const filename = `pe2-output-${projectId}-${timestamp}-${randomStr}.pdf`;
            const relativePath = path.join('generated', safeUserId, filename);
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

            // === PAGE 1: STYLED COVER PAGE ===
            this.renderStyledCoverPage(doc, projectName, toolUrl, styleConfig);

            // === PAGE 2: INPUTS & STATS ===
            doc.addPage();
            this.renderStyledInputsPage(doc, projectName, inputs, stats, styleConfig);

            // === PAGE 3+: OUTPUT CONTENT ===
            doc.addPage();
            this.renderStyledOutputPages(doc, projectName, output, styleConfig);

            // === IMAGE PAGE (if generated image provided) ===
            if (generatedImage) {
                doc.addPage();
                this.renderImagePage(doc, projectName, generatedImage);
            }

            // === MARKETING PAGE (always included - promotes the platform) ===
            doc.addPage();
            this.renderMarketingPage(doc, projectName, toolUrl, styleConfig);

            // === QR CODE PAGE (if enabled) ===
            if (qrEnabled && toolSlug) {
                doc.addPage();
                await this.renderQRCodePage(doc, toolSlug, projectName, styleConfig);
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

            logger.info('Styled PDF generated', {
                userId: safeUserId,
                projectId,
                filename,
                fileSize: fileStats.size,
                style,
                qrEnabled
            });

            const pdfInfo = {
                filename,
                relativePath,
                absolutePath,
                fileSize: fileStats.size,
                mimeType: 'application/pdf',
                projectId,
                projectName,
                style,
                qrEnabled,
                savedToFiles: false
            };

            // Save to user's files if requested and user is authenticated
            if (saveToFiles && userId && userId !== 'anonymous') {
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
                            style,
                            qrEnabled,
                            hasImage: !!generatedImage,
                            generatedAt: new Date().toISOString()
                        },
                        inputs
                    });

                    pdfInfo.savedToFiles = true;
                    pdfInfo.savedFileId = savedFile.id;
                    pdfInfo.shareUrl = savedFile.shareUrl;
                    pdfInfo.downloadUrl = savedFile.downloadUrl;

                    logger.info('Styled PDF saved to user files', {
                        userId,
                        fileId: savedFile.id,
                        projectId
                    });
                } catch (saveError) {
                    logger.error('Failed to save styled PDF to user files:', saveError);
                }
            }

            return pdfInfo;

        } catch (error) {
            logger.error('Styled PDF generation error:', error);
            throw new Error(`Failed to generate styled PDF: ${error.message}`);
        }
    }

    /**
     * Get available PDF styles
     * @returns {Array} - Array of style objects
     */
    getAvailableStyles() {
        return Object.values(PDF_STYLES).map(style => ({
            id: style.id,
            name: style.name,
            primaryColor: style.primaryColor,
            secondaryColor: style.secondaryColor
        }));
    }

    /**
     * Render QR code page
     */
    async renderQRCodePage(doc, toolSlug, projectName, styleConfig) {
        const contentWidth = PAGE_WIDTH - (MARGIN * 2);
        const centerX = PAGE_WIDTH / 2;
        const toolUrl = `https://${toolSlug}.tool.prompt-machine.com`;

        // Page header
        doc.fontSize(24)
            .fillColor(styleConfig.textColor)
            .font('Helvetica-Bold')
            .text('Use This Tool Again', MARGIN, MARGIN + 20, {
                width: contentWidth,
                align: 'center'
            });

        doc.fontSize(12)
            .fillColor(styleConfig.mutedColor)
            .font('Helvetica')
            .text('Scan the QR code below to access this tool', MARGIN, MARGIN + 55, {
                width: contentWidth,
                align: 'center'
            });

        try {
            // Generate QR code as data URL
            const qrDataUrl = await QRCode.toDataURL(toolUrl, {
                width: 250,
                margin: 2,
                color: {
                    dark: styleConfig.primaryColor,
                    light: '#FFFFFF'
                },
                errorCorrectionLevel: 'M'
            });

            // Convert data URL to buffer
            const qrBase64 = qrDataUrl.replace(/^data:image\/png;base64,/, '');
            const qrBuffer = Buffer.from(qrBase64, 'base64');

            // Center QR code on page
            const qrSize = 200;
            const qrX = (PAGE_WIDTH - qrSize) / 2;
            const qrY = 180;

            doc.image(qrBuffer, qrX, qrY, { width: qrSize, height: qrSize });

            // Tool name below QR code
            doc.fontSize(18)
                .fillColor(styleConfig.textColor)
                .font('Helvetica-Bold')
                .text(projectName, MARGIN, qrY + qrSize + 30, {
                    width: contentWidth,
                    align: 'center'
                });

            // URL below tool name
            doc.fontSize(12)
                .fillColor(styleConfig.accentColor)
                .font('Helvetica')
                .text(toolUrl, MARGIN, qrY + qrSize + 60, {
                    width: contentWidth,
                    align: 'center',
                    link: toolUrl
                });

            // Decorative line
            doc.moveTo(centerX - 120, qrY + qrSize + 100)
                .lineTo(centerX + 120, qrY + qrSize + 100)
                .strokeColor(styleConfig.lightColor)
                .lineWidth(1)
                .stroke();

            // Call to action
            doc.fontSize(14)
                .fillColor(styleConfig.mutedColor)
                .text('Create your own AI-powered tools at', MARGIN, qrY + qrSize + 130, {
                    width: contentWidth,
                    align: 'center'
                });

            doc.fontSize(14)
                .fillColor(styleConfig.primaryColor)
                .font('Helvetica-Bold')
                .text('prompt-machine.com', MARGIN, qrY + qrSize + 150, {
                    width: contentWidth,
                    align: 'center',
                    link: 'https://prompt-machine.com'
                });

        } catch (error) {
            logger.error('Error generating QR code:', error);
            doc.fontSize(12)
                .fillColor('#DC2626')
                .text('QR code generation failed', MARGIN, 250, {
                    width: contentWidth,
                    align: 'center'
                });
            doc.fontSize(11)
                .fillColor(styleConfig.accentColor)
                .text(toolUrl, MARGIN, 280, {
                    width: contentWidth,
                    align: 'center',
                    link: toolUrl
                });
        }
        // QR page has enough branding already - no additional footer needed
    }

    /**
     * Render marketing/promotional page - showcases platform capabilities
     * This page appears AFTER the clean document content
     */
    renderMarketingPage(doc, projectName, toolUrl, styleConfig) {
        const contentWidth = PAGE_WIDTH - (MARGIN * 2);
        const centerX = PAGE_WIDTH / 2;

        // Branded header bar
        doc.rect(0, 0, PAGE_WIDTH, 120)
            .fill(styleConfig.primaryColor);

        // Main headline
        doc.fontSize(28)
            .fillColor('#FFFFFF')
            .font('Helvetica-Bold')
            .text('Powered by Prompt Machine', MARGIN, 35, {
                width: contentWidth,
                align: 'center'
            });

        doc.fontSize(14)
            .fillColor('rgba(255,255,255,0.85)')
            .font('Helvetica')
            .text('The AI-Powered Tool Creation Platform', MARGIN, 75, {
                width: contentWidth,
                align: 'center'
            });

        let currentY = 150;

        // About this document section
        doc.fontSize(11)
            .fillColor(styleConfig.mutedColor)
            .font('Helvetica')
            .text(`This document was generated by "${projectName}"`, MARGIN, currentY, {
                width: contentWidth,
                align: 'center'
            });

        currentY += 25;

        doc.fontSize(11)
            .fillColor(styleConfig.accentColor)
            .text(toolUrl, MARGIN, currentY, {
                width: contentWidth,
                align: 'center',
                link: toolUrl
            });

        currentY += 45;

        // Decorative line
        doc.moveTo(centerX - 100, currentY)
            .lineTo(centerX + 100, currentY)
            .strokeColor(styleConfig.lightColor)
            .lineWidth(1)
            .stroke();

        currentY += 30;

        // Platform capabilities section
        doc.fontSize(18)
            .fillColor(styleConfig.textColor)
            .font('Helvetica-Bold')
            .text('Create Your Own AI Tools', MARGIN, currentY, {
                width: contentWidth,
                align: 'center'
            });

        currentY += 35;

        // Feature list - using bullet markers instead of emojis (Helvetica doesn't support emojis)
        const features = [
            { title: 'No Coding Required', desc: 'Build powerful AI tools with just natural language' },
            { title: 'Professional Documents', desc: 'Generate contracts, reports, assessments & more' },
            { title: 'Custom Branding', desc: 'Style your tools with your own look and feel' },
            { title: 'Instant Deployment', desc: 'Share your tools with a custom URL instantly' },
            { title: 'Business Ready', desc: 'Multi-step wizards, PDF export, and more' },
            { title: 'Secure & Private', desc: 'Enterprise-grade security for your data' }
        ];

        const colWidth = (contentWidth - 20) / 2;

        features.forEach((feature, idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const x = MARGIN + (col * (colWidth + 20));
            const y = currentY + (row * 65);

            // Colored bullet/checkmark instead of emoji
            doc.fontSize(14)
                .fillColor(styleConfig.accentColor)
                .font('Helvetica-Bold')
                .text('>', x, y + 2);

            // Title
            doc.fontSize(12)
                .fillColor(styleConfig.textColor)
                .font('Helvetica-Bold')
                .text(feature.title, x + 20, y, { width: colWidth - 25 });

            // Description
            doc.fontSize(10)
                .fillColor(styleConfig.mutedColor)
                .font('Helvetica')
                .text(feature.desc, x + 20, y + 16, { width: colWidth - 25 });
        });

        currentY += 210;

        // Call to action box
        doc.roundedRect(MARGIN + 40, currentY, contentWidth - 80, 80, 8)
            .fill('#F3E8FF');

        doc.fontSize(16)
            .fillColor(styleConfig.primaryColor)
            .font('Helvetica-Bold')
            .text('Start Building for Free', MARGIN, currentY + 18, {
                width: contentWidth,
                align: 'center'
            });

        doc.fontSize(12)
            .fillColor('#6B21A8')
            .font('Helvetica')
            .text('Visit prompt-machine.com to create your first AI tool in minutes', MARGIN, currentY + 45, {
                width: contentWidth,
                align: 'center',
                link: 'https://prompt-machine.com'
            });

        // Marketing page has plenty of branding in content - no footer needed
    }

    /**
     * Render styled cover page
     */
    renderStyledCoverPage(doc, projectName, toolUrl, styleConfig) {
        const centerX = PAGE_WIDTH / 2;
        const contentWidth = PAGE_WIDTH - (MARGIN * 2);

        // Header background - style specific
        if (styleConfig.headerStyle === 'gradient' || styleConfig.useGradients) {
            doc.rect(0, 0, PAGE_WIDTH, 200)
                .fill(styleConfig.primaryColor);
        } else if (styleConfig.headerStyle === 'solid') {
            doc.rect(0, 0, PAGE_WIDTH, 200)
                .fill(styleConfig.primaryColor);
        } else {
            // Minimal style - thin accent bar
            doc.rect(0, 0, PAGE_WIDTH, 8)
                .fill(styleConfig.accentColor);
        }

        // Header text position depends on style
        const headerTextY = styleConfig.headerStyle === 'minimal' ? 40 : 60;
        const headerTextColor = styleConfig.headerStyle === 'minimal' ? styleConfig.mutedColor : 'rgba(255,255,255,0.8)';
        const mainTextColor = styleConfig.headerStyle === 'minimal' ? styleConfig.textColor : '#FFFFFF';

        // "Generated by" text
        doc.fontSize(14)
            .fillColor(headerTextColor)
            .text('Generated by', MARGIN, headerTextY, {
                width: contentWidth,
                align: 'center'
            });

        // Main branding title
        doc.fontSize(28)
            .fillColor(mainTextColor)
            .font('Helvetica-Bold')
            .text('Prompt Machine', MARGIN, headerTextY + 25, {
                width: contentWidth,
                align: 'center'
            });

        // Module name
        doc.fontSize(18)
            .fillColor(styleConfig.headerStyle === 'minimal' ? styleConfig.accentColor : 'rgba(255,255,255,0.9)')
            .font('Helvetica')
            .text('AI Tool Output', MARGIN, headerTextY + 60, {
                width: contentWidth,
                align: 'center'
            });

        // Date/time
        doc.fontSize(12)
            .fillColor(styleConfig.headerStyle === 'minimal' ? styleConfig.lightColor : 'rgba(255,255,255,0.7)')
            .text(new Date().toLocaleString(), MARGIN, headerTextY + 95, {
                width: contentWidth,
                align: 'center'
            });

        // Tool name - large centered
        doc.fontSize(36)
            .fillColor(styleConfig.textColor)
            .font('Helvetica-Bold')
            .text(projectName, MARGIN, 280, {
                width: contentWidth,
                align: 'center'
            });

        // "Tool Output" subtitle
        doc.fontSize(16)
            .fillColor(styleConfig.mutedColor)
            .font('Helvetica')
            .text('Tool Output Report', MARGIN, 340, {
                width: contentWidth,
                align: 'center'
            });

        // Decorative line
        doc.moveTo(centerX - 100, 380)
            .lineTo(centerX + 100, 380)
            .strokeColor(styleConfig.lightColor)
            .lineWidth(2)
            .stroke();

        // Style badge
        doc.fontSize(10)
            .fillColor(styleConfig.accentColor)
            .text(`${styleConfig.name} Style`, MARGIN, 400, {
                width: contentWidth,
                align: 'center'
            });

        // URLs section
        const urlBoxY = 450;

        doc.fontSize(11)
            .fillColor(styleConfig.lightColor)
            .text('Platform:', MARGIN, urlBoxY, {
                width: contentWidth,
                align: 'center'
            });

        doc.fontSize(13)
            .fillColor(styleConfig.primaryColor)
            .text('https://prompt-machine.com', MARGIN, urlBoxY + 18, {
                width: contentWidth,
                align: 'center',
                link: 'https://prompt-machine.com'
            });

        doc.fontSize(11)
            .fillColor(styleConfig.lightColor)
            .text('Tool:', MARGIN, urlBoxY + 55, {
                width: contentWidth,
                align: 'center'
            });

        doc.fontSize(13)
            .fillColor(styleConfig.primaryColor)
            .text(toolUrl, MARGIN, urlBoxY + 73, {
                width: contentWidth,
                align: 'center',
                link: toolUrl
            });

        // Footer branding
        doc.fontSize(10)
            .fillColor(styleConfig.lightColor)
            .text('AI-Powered Tool Platform', MARGIN, PAGE_HEIGHT - 60, {
                width: contentWidth,
                align: 'center'
            });
    }

    /**
     * Render styled inputs page
     */
    renderStyledInputsPage(doc, projectName, inputs, stats, styleConfig) {
        const contentWidth = PAGE_WIDTH - (MARGIN * 2);

        // Page header with accent bar
        if (styleConfig.headerStyle !== 'minimal') {
            doc.rect(0, 0, PAGE_WIDTH, 6)
                .fill(styleConfig.primaryColor);
        }

        doc.fontSize(20)
            .fillColor(styleConfig.textColor)
            .font('Helvetica-Bold')
            .text(projectName, MARGIN, MARGIN + 10);

        doc.fontSize(12)
            .fillColor(styleConfig.mutedColor)
            .font('Helvetica')
            .text('Input Parameters & Statistics', MARGIN, MARGIN + 38);

        // Separator line
        doc.moveTo(MARGIN, MARGIN + 60)
            .lineTo(PAGE_WIDTH - MARGIN, MARGIN + 60)
            .strokeColor(styleConfig.lightColor)
            .lineWidth(1)
            .stroke();

        let currentY = MARGIN + 80;

        // Inputs section
        if (inputs && Object.keys(inputs).length > 0) {
            doc.fontSize(14)
                .fillColor(styleConfig.primaryColor)
                .font('Helvetica-Bold')
                .text('Input Parameters', MARGIN, currentY);

            currentY += 25;

            const inputEntries = Object.entries(inputs);

            for (const [key, value] of inputEntries) {
                if (currentY > PAGE_HEIGHT - 150) break;

                doc.fontSize(10)
                    .fillColor(styleConfig.mutedColor)
                    .font('Helvetica')
                    .text(`${this.formatFieldName(key)}:`, MARGIN, currentY);

                const valueStr = String(value);
                const displayValue = valueStr.length > 300
                    ? valueStr.substring(0, 300) + '...'
                    : valueStr;

                doc.fontSize(11)
                    .fillColor(styleConfig.textColor)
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
                .fillColor(styleConfig.primaryColor)
                .font('Helvetica-Bold')
                .text('Execution Statistics', MARGIN, currentY);

            currentY += 22;

            doc.fontSize(10)
                .fillColor(styleConfig.mutedColor)
                .font('Helvetica');

            if (stats.execution_time_ms) {
                doc.text(`Execution Time: ${stats.execution_time_ms}ms`, MARGIN, currentY);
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

        // Footer removed from inputs page - marketing page handles branding
        // This prevents PDFKit pagination issues between inputs and document content
    }

    /**
     * Render styled output pages - CLEAN DOCUMENT FORMAT
     * No platform branding on document content pages - professional document appearance
     * Includes widow/orphan protection to avoid single lines on new pages
     */
    renderStyledOutputPages(doc, projectName, output, styleConfig) {
        const contentWidth = PAGE_WIDTH - (MARGIN * 2);
        let currentY = MARGIN;

        // NO accent bar on document pages - keep them clean and professional

        const lines = output.split('\n');

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const trimmedLine = line.trim();

            // Skip truly empty lines for spacing calculation
            if (!trimmedLine) {
                currentY += 6; // Small spacing for empty lines
                continue;
            }

            // Estimate the height this line will take
            const estimatedHeight = this.estimateLineHeight(doc, trimmedLine, contentWidth);

            // Widow/orphan protection: If we're close to the bottom and this isn't a heading,
            // check if there's more content that should stay together
            const remainingSpace = PAGE_HEIGHT - MARGIN - 30 - currentY;

            // If line won't fit, or would leave less than 60pt for next lines (orphan protection)
            if (remainingSpace < estimatedHeight ||
                (remainingSpace < estimatedHeight + 60 && this.hasMoreContentInParagraph(lines, i))) {
                doc.addPage();
                currentY = MARGIN;
            }

            currentY = this.renderDocumentLine(doc, line, currentY, contentWidth, styleConfig);
        }
        // Document pages remain clean - no page numbers or branding
    }

    /**
     * Estimate the height a line will take when rendered
     */
    estimateLineHeight(doc, line, contentWidth) {
        const trimmedLine = line.trim();

        // Empty line
        if (!trimmedLine) return 6;

        // Headings
        if (trimmedLine.startsWith('# ') && !trimmedLine.startsWith('## ')) {
            doc.fontSize(16);
            return doc.heightOfString(trimmedLine.substring(2), { width: contentWidth }) + 12;
        }
        if (trimmedLine.startsWith('## ')) {
            doc.fontSize(13);
            return doc.heightOfString(trimmedLine.substring(3), { width: contentWidth }) + 10;
        }
        if (trimmedLine.startsWith('### ')) {
            doc.fontSize(11);
            return doc.heightOfString(trimmedLine.substring(4), { width: contentWidth }) + 8;
        }

        // Signature lines need extra space
        if (trimmedLine.match(/_{5,}/)) {
            doc.fontSize(11);
            return doc.heightOfString(trimmedLine, { width: contentWidth }) + 28;
        }

        // Standard text
        doc.fontSize(11);
        const plainText = trimmedLine.replace(/\*\*/g, '').replace(/\*/g, '');
        return doc.heightOfString(plainText, { width: contentWidth }) + 8;
    }

    /**
     * Check if there's more content in the current paragraph (for widow protection)
     */
    hasMoreContentInParagraph(lines, currentIndex) {
        // Look ahead up to 3 lines
        for (let i = 1; i <= 3 && currentIndex + i < lines.length; i++) {
            const nextLine = lines[currentIndex + i].trim();
            if (!nextLine) return false; // Empty line = paragraph break
            if (nextLine.startsWith('#')) return false; // Heading = new section
            if (nextLine === '---' || nextLine === '___') return false; // HR = break
        }
        return currentIndex + 1 < lines.length && lines[currentIndex + 1].trim() !== '';
    }

    /**
     * Add simple page number footer (no branding)
     * Uses save/restore to prevent cursor position issues
     */
    addDocumentPageNumber(doc, pageNumber) {
        // Save current position
        const savedY = doc.y;

        doc.fontSize(9)
            .fillColor('#666666')
            .text(
                `Page ${pageNumber}`,
                MARGIN,
                PAGE_HEIGHT - 25,
                { width: PAGE_WIDTH - (MARGIN * 2), align: 'center', lineBreak: false }
            );

        // Restore cursor position to prevent auto-pagination issues
        doc.y = savedY;
    }

    /**
     * Render a document line with professional formatting
     * Handles signature blocks, fill-in lines, and standard content
     * Uses PROFESSIONAL DOCUMENT COLORS - not platform branding colors
     */
    renderDocumentLine(doc, line, currentY, contentWidth, styleConfig) {
        const trimmedLine = line.trim();

        // Empty line - small spacing
        if (!trimmedLine) {
            return currentY + 6;
        }

        // Detect signature blocks: lines with multiple underscores followed by labels
        // e.g., "_____________________ Date: __________"
        if (trimmedLine.match(/_{5,}/) || trimmedLine.match(/______/)) {
            return this.renderSignatureLine(doc, trimmedLine, currentY, contentWidth);
        }

        // Detect fill-in blanks: [text to fill] or _______ patterns
        if (trimmedLine.includes('[') && trimmedLine.includes(']')) {
            return this.renderFillInLine(doc, trimmedLine, currentY, contentWidth);
        }

        // Use professional document colors for all content
        return this.renderDocumentMarkdownLine(doc, trimmedLine, currentY, contentWidth);
    }

    /**
     * Render markdown line with PROFESSIONAL DOCUMENT COLORS
     * Uses neutral black/gray colors appropriate for formal documents
     * Properly handles **bold** and *italic* inline formatting
     */
    renderDocumentMarkdownLine(doc, trimmedLine, currentY, contentWidth) {
        // Document color scheme - professional/neutral
        const DOC_COLORS = {
            h1: '#000000',      // Black for main headings
            h2: '#1a1a1a',      // Near-black for section headings
            h3: '#333333',      // Dark gray for subsection headings
            body: '#1F2937',    // Standard body text
            muted: '#4B5563',   // Muted text (numbers, labels)
            bullet: '#374151'   // Bullet points
        };

        // H1 heading (# text)
        if (trimmedLine.startsWith('# ') && !trimmedLine.startsWith('## ')) {
            const text = trimmedLine.substring(2);
            doc.fontSize(16)
                .font('Helvetica-Bold')
                .fillColor(DOC_COLORS.h1)
                .text(text, MARGIN, currentY, { width: contentWidth, lineGap: 1 });
            return currentY + doc.heightOfString(text, { width: contentWidth }) + 12;
        }

        // H2 heading (## text) - Section headers
        if (trimmedLine.startsWith('## ')) {
            const text = trimmedLine.substring(3);
            doc.fontSize(13)
                .font('Helvetica-Bold')
                .fillColor(DOC_COLORS.h2)
                .text(text, MARGIN, currentY, { width: contentWidth, lineGap: 1 });
            return currentY + doc.heightOfString(text, { width: contentWidth }) + 10;
        }

        // H3 heading (### text) - Subsection headers
        if (trimmedLine.startsWith('### ')) {
            const text = trimmedLine.substring(4);
            doc.fontSize(11)
                .font('Helvetica-Bold')
                .fillColor(DOC_COLORS.h3)
                .text(text, MARGIN, currentY, { width: contentWidth, lineGap: 1 });
            return currentY + doc.heightOfString(text, { width: contentWidth }) + 8;
        }

        // Unordered list item (- text or * text) - but NOT bold markers
        if (trimmedLine.match(/^[-]\s+/) || (trimmedLine.match(/^\*\s+/) && !trimmedLine.match(/^\*\*/) && !trimmedLine.match(/^\*[^*]+\*/))) {
            const text = trimmedLine.replace(/^[-*]\s+/, '');
            const bulletX = MARGIN + 12;
            const textX = MARGIN + 24;

            // Simple bullet point
            doc.fontSize(11)
                .font('Helvetica')
                .fillColor(DOC_COLORS.bullet)
                .text('•', bulletX, currentY);

            // Render text with bold/italic support
            doc.fontSize(11).fillColor(DOC_COLORS.body);
            this.renderDocumentFormattedText(doc, text, textX, currentY, contentWidth - 24, DOC_COLORS);

            const plainText = text.replace(/\*\*/g, '').replace(/\*/g, '');
            const textHeight = doc.heightOfString(plainText, { width: contentWidth - 24 });
            return currentY + Math.max(textHeight, 14) + 4;
        }

        // Numbered list item (1. text, 2. text, etc.)
        if (trimmedLine.match(/^\d+\.\s+/)) {
            const match = trimmedLine.match(/^(\d+)\.\s+(.+)$/);
            if (match) {
                const number = match[1];
                const text = match[2];
                const numberX = MARGIN + 8;
                const textX = MARGIN + 28;

                doc.fontSize(11)
                    .font('Helvetica')
                    .fillColor(DOC_COLORS.muted)
                    .text(`${number}.`, numberX, currentY);

                // Render text with bold/italic support
                doc.fontSize(11).fillColor(DOC_COLORS.body);
                this.renderDocumentFormattedText(doc, text, textX, currentY, contentWidth - 28, DOC_COLORS);

                const plainText = text.replace(/\*\*/g, '').replace(/\*/g, '');
                const textHeight = doc.heightOfString(plainText, { width: contentWidth - 28 });
                return currentY + Math.max(textHeight, 14) + 4;
            }
        }

        // Horizontal rule (---)
        if (trimmedLine === '---' || trimmedLine === '___') {
            doc.moveTo(MARGIN, currentY + 6)
                .lineTo(PAGE_WIDTH - MARGIN, currentY + 6)
                .strokeColor('#CCCCCC')
                .lineWidth(0.5)
                .stroke();
            return currentY + 14;
        }

        // Regular paragraph text - with bold/italic support
        doc.fontSize(11).fillColor(DOC_COLORS.body);
        this.renderDocumentFormattedText(doc, trimmedLine, MARGIN, currentY, contentWidth, DOC_COLORS);

        const plainText = trimmedLine.replace(/\*\*/g, '').replace(/\*/g, '');
        const textHeight = doc.heightOfString(plainText, { width: contentWidth });
        return currentY + textHeight + 6;
    }

    /**
     * Render text with **bold** and *italic* formatting for document pages
     * Strips markdown markers and renders bold text properly
     * Avoids using continued:true which can cause cursor state issues
     */
    renderDocumentFormattedText(doc, text, x, y, maxWidth, docColors) {
        // Check if text has any inline formatting
        const hasFormatting = /\*\*[^*]+\*\*|\*[^*]+\*/.test(text);

        // If no formatting, use standard text rendering
        if (!hasFormatting) {
            doc.font('Helvetica')
               .text(text, x, y, { width: maxWidth, lineGap: 2, lineBreak: true });
            return;
        }

        // For formatted text, strip markers and render
        // This simplified approach renders as single text block
        // which avoids cursor state issues with continued:true
        const plainText = text.replace(/\*\*/g, '').replace(/\*/g, '');

        // Check if the text starts with a bold pattern (for labels like "LANDLORD:")
        const startsWithBold = text.match(/^\*\*([^*]+)\*\*/);

        if (startsWithBold) {
            // Render the bold part
            const boldPart = startsWithBold[1];
            const restOfText = text.substring(startsWithBold[0].length).replace(/\*\*/g, '').replace(/\*/g, '');

            doc.font('Helvetica-Bold')
               .text(boldPart, x, y, { continued: !!restOfText, lineBreak: false });

            if (restOfText) {
                doc.font('Helvetica')
                   .text(restOfText, { lineBreak: true, width: maxWidth });
            }
        } else {
            // Render as plain text (formatting stripped)
            doc.font('Helvetica')
               .text(plainText, x, y, { width: maxWidth, lineGap: 2, lineBreak: true });
        }
    }

    /**
     * Render signature line with adequate space
     */
    renderSignatureLine(doc, line, currentY, contentWidth) {
        // Add extra space before signature blocks
        currentY += 8;

        doc.fontSize(11)
            .font('Helvetica')
            .fillColor('#1F2937')
            .text(line, MARGIN, currentY, {
                width: contentWidth,
                lineGap: 2
            });

        const textHeight = doc.heightOfString(line, { width: contentWidth });

        // Add extra space after signature lines for actual signing
        return currentY + textHeight + 20;
    }

    /**
     * Render fill-in line (brackets indicate fill-in areas)
     */
    renderFillInLine(doc, line, currentY, contentWidth) {
        doc.fontSize(11)
            .font('Helvetica')
            .fillColor('#1F2937')
            .text(line, MARGIN, currentY, {
                width: contentWidth,
                lineGap: 2
            });

        const textHeight = doc.heightOfString(line, { width: contentWidth });
        return currentY + textHeight + 8;
    }

    /**
     * Render markdown line with style colors
     */
    renderStyledMarkdownLine(doc, line, currentY, contentWidth, styleConfig) {
        const trimmedLine = line.trim();

        if (!trimmedLine) {
            return currentY + 4;
        }

        // H1 heading
        if (trimmedLine.startsWith('# ') && !trimmedLine.startsWith('## ')) {
            const text = trimmedLine.substring(2);
            doc.fontSize(18)
                .font('Helvetica-Bold')
                .fillColor(styleConfig.textColor)
                .text(text, MARGIN, currentY, { width: contentWidth, lineGap: 1 });
            return currentY + doc.heightOfString(text, { width: contentWidth }) + 10;
        }

        // H2 heading
        if (trimmedLine.startsWith('## ')) {
            const text = trimmedLine.substring(3);
            doc.fontSize(14)
                .font('Helvetica-Bold')
                .fillColor(styleConfig.primaryColor)
                .text(text, MARGIN, currentY, { width: contentWidth, lineGap: 1 });
            return currentY + doc.heightOfString(text, { width: contentWidth }) + 8;
        }

        // H3 heading
        if (trimmedLine.startsWith('### ')) {
            const text = trimmedLine.substring(4);
            doc.fontSize(12)
                .font('Helvetica-Bold')
                .fillColor(styleConfig.mutedColor)
                .text(text, MARGIN, currentY, { width: contentWidth, lineGap: 1 });
            return currentY + doc.heightOfString(text, { width: contentWidth }) + 6;
        }

        // Unordered list item
        if (trimmedLine.match(/^[-*]\s+/)) {
            const text = trimmedLine.replace(/^[-*]\s+/, '');
            const bulletX = MARGIN + 15;
            const textX = MARGIN + 30;

            doc.fontSize(10)
                .font('Helvetica')
                .fillColor(styleConfig.accentColor)
                .circle(bulletX, currentY + 6, 2.5)
                .fill();

            doc.fontSize(11)
                .font('Helvetica')
                .fillColor(styleConfig.textColor);

            this.renderFormattedText(doc, text, textX, currentY, contentWidth - 30);
            const textHeight = doc.heightOfString(text.replace(/\*\*/g, '').replace(/\*/g, ''), {
                width: contentWidth - 30,
                lineGap: 2
            });

            return currentY + Math.max(textHeight, 14) + 4;
        }

        // Numbered list item
        if (trimmedLine.match(/^\d+\.\s+/)) {
            const match = trimmedLine.match(/^(\d+)\.\s+(.+)$/);
            if (match) {
                const number = match[1];
                const text = match[2];
                const numberX = MARGIN + 15;
                const textX = MARGIN + 35;

                doc.fontSize(11)
                    .font('Helvetica-Bold')
                    .fillColor(styleConfig.accentColor)
                    .text(`${number}.`, numberX, currentY);

                doc.fontSize(11)
                    .font('Helvetica')
                    .fillColor(styleConfig.textColor);

                this.renderFormattedText(doc, text, textX, currentY, contentWidth - 35);
                const textHeight = doc.heightOfString(text.replace(/\*\*/g, '').replace(/\*/g, ''), {
                    width: contentWidth - 35,
                    lineGap: 2
                });

                return currentY + Math.max(textHeight, 14) + 4;
            }
        }

        // Horizontal rule
        if (trimmedLine === '---' || trimmedLine === '___') {
            doc.moveTo(MARGIN, currentY + 4)
                .lineTo(PAGE_WIDTH - MARGIN, currentY + 4)
                .strokeColor(styleConfig.lightColor)
                .lineWidth(1)
                .stroke();
            return currentY + 10;
        }

        // Regular paragraph
        doc.fontSize(11)
            .font('Helvetica')
            .fillColor(styleConfig.textColor);

        this.renderFormattedText(doc, trimmedLine, MARGIN, currentY, contentWidth);
        const textHeight = doc.heightOfString(trimmedLine.replace(/\*\*/g, '').replace(/\*/g, ''), {
            width: contentWidth,
            lineGap: 2
        });

        return currentY + textHeight + 6;
    }

    /**
     * Add styled footer
     * Uses lineBreak: false to prevent auto-pagination
     */
    addStyledFooter(doc, styleConfig) {
        const footerY = PAGE_HEIGHT - MARGIN;
        const savedY = doc.y;

        doc.fontSize(8)
            .fillColor(styleConfig.lightColor)
            .text(
                'Created with Prompt Machine - AI-Powered Tool Platform',
                MARGIN,
                footerY,
                { width: PAGE_WIDTH - (MARGIN * 2), align: 'center', lineBreak: false }
            );

        // Restore cursor to prevent issues
        doc.y = savedY;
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

        // Tool name - large centered (calculate height for long names)
        doc.fontSize(32)
            .fillColor('#1F2937')
            .font('Helvetica-Bold');

        const titleHeight = doc.heightOfString(projectName, { width: contentWidth, align: 'center' });
        doc.text(projectName, MARGIN, 260, {
            width: contentWidth,
            align: 'center'
        });

        // "Tool Output" subtitle - positioned below title with proper spacing
        const subtitleY = 260 + titleHeight + 20;
        doc.fontSize(16)
            .fillColor('#6B7280')
            .font('Helvetica')
            .text('Tool Output Report', MARGIN, subtitleY, {
                width: contentWidth,
                align: 'center'
            });

        // Decorative line - positioned below subtitle
        const lineY = subtitleY + 35;
        doc.moveTo(centerX - 100, lineY)
            .lineTo(centerX + 100, lineY)
            .strokeColor('#E5E7EB')
            .lineWidth(2)
            .stroke();

        // URLs section - positioned dynamically below the line
        const urlBoxY = lineY + 50;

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

        // Footer branding - use explicit position to avoid auto-pagination
        doc.fontSize(10)
            .fillColor('#9CA3AF')
            .text('AI-Powered Tool Platform', MARGIN, PAGE_HEIGHT - 60, {
                width: contentWidth,
                align: 'center',
                lineBreak: false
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

        // Footer removed from inputs page to prevent PDFKit auto-pagination issues
        // The marketing page at the end handles branding
    }

    /**
     * Render the output content across multiple pages if needed
     * CLEAN DOCUMENT FORMAT - No platform branding on content pages
     * Includes widow/orphan protection to avoid single lines on new pages
     * Page numbers are added at the end using switchToPage to avoid pagination issues
     */
    renderOutputPages(doc, projectName, output) {
        const contentWidth = PAGE_WIDTH - (MARGIN * 2);
        let currentY = MARGIN;

        // Parse and render markdown content
        const lines = output.split('\n');

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const trimmedLine = line.trim();

            // Skip truly empty lines for spacing calculation
            if (!trimmedLine) {
                currentY += 6;
                continue;
            }

            // Estimate the height this line will take
            const estimatedHeight = this.estimateLineHeight(doc, trimmedLine, contentWidth);

            // Widow/orphan protection
            const remainingSpace = PAGE_HEIGHT - MARGIN - 30 - currentY;

            if (remainingSpace < estimatedHeight ||
                (remainingSpace < estimatedHeight + 60 && this.hasMoreContentInParagraph(lines, i))) {
                doc.addPage();
                currentY = MARGIN;
            }

            // Handle signature and fill-in lines specially
            if (trimmedLine.match(/_{5,}/) || trimmedLine.match(/______/)) {
                currentY = this.renderSignatureLine(doc, trimmedLine, currentY, contentWidth);
            } else if (trimmedLine.includes('[') && trimmedLine.includes(']')) {
                currentY = this.renderFillInLine(doc, trimmedLine, currentY, contentWidth);
            } else {
                currentY = this.renderMarkdownLine(doc, line, currentY, contentWidth);
            }
        }

        // Add page numbers to all content pages using switchToPage
        // This avoids the auto-pagination issue that creates blank pages
        const pages = doc.bufferedPageRange();
        const contentStartPage = 2; // Content starts on page 3 (index 2), after cover and inputs

        for (let i = contentStartPage; i < pages.count; i++) {
            doc.switchToPage(i);
            const pageNum = i - contentStartPage + 1;

            // Add page number at bottom center
            doc.fontSize(9)
                .fillColor('#666666')
                .text(
                    `Page ${pageNum}`,
                    MARGIN,
                    PAGE_HEIGHT - 30,
                    { width: contentWidth, align: 'center', lineBreak: false }
                );
        }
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
     * Uses PDFKit's natural text wrapping to avoid cursor corruption issues
     * Handles leading bold labels (like "**LANDLORD:**") specially
     */
    renderFormattedText(doc, text, x, y, maxWidth) {
        // Check if text has any inline formatting
        const hasFormatting = /\*\*[^*]+\*\*|\*[^*]+\*/.test(text);

        // If no formatting, use standard text rendering with proper wrapping
        if (!hasFormatting) {
            doc.font('Helvetica')
               .text(text, x, y, {
                   width: maxWidth,
                   lineGap: 2
               });
            return;
        }

        // Check if text starts with a bold label (common in legal docs: "**LANDLORD:**")
        const startsWithBoldLabel = text.match(/^\*\*([^*]+)\*\*:?\s*/);

        if (startsWithBoldLabel) {
            // Render bold label first
            const boldPart = startsWithBoldLabel[1] + (startsWithBoldLabel[0].includes(':') ? ':' : '');
            const restOfText = text.substring(startsWithBoldLabel[0].length)
                .replace(/\*\*/g, '')  // Strip remaining bold markers
                .replace(/\*/g, '');   // Strip italic markers

            // Render bold label inline with the rest
            doc.font('Helvetica-Bold')
               .text(boldPart + ' ', x, y, { continued: true, lineBreak: false });

            if (restOfText.trim()) {
                doc.font('Helvetica')
                   .text(restOfText, { width: maxWidth, lineGap: 2 });
            } else {
                doc.text('', { continued: false });
            }
            return;
        }

        // For other formatted text, strip markers and render as plain text
        // This avoids cursor corruption from word-by-word rendering
        // The document content is already well-structured, so this is visually acceptable
        const plainText = text.replace(/\*\*/g, '').replace(/\*/g, '');
        doc.font('Helvetica')
           .text(plainText, x, y, {
               width: maxWidth,
               lineGap: 2
           });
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
     * Uses lineBreak: false to prevent auto-pagination
     */
    addFooter(doc) {
        const footerY = PAGE_HEIGHT - MARGIN;
        const savedY = doc.y;

        doc.fontSize(8)
            .fillColor('#9CA3AF')
            .text(
                'Created with Prompt Machine - AI-Powered Tool Platform',
                MARGIN,
                footerY,
                { width: PAGE_WIDTH - (MARGIN * 2), align: 'center', lineBreak: false }
            );

        doc.y = savedY;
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
