#!/usr/bin/env node
/**
 * Force redeploy a content page with updated ad support
 */

require('dotenv').config({ path: '/opt/prompt-machine/.env' });
const { Pool } = require('pg');
const fs = require('fs').promises;
const path = require('path');

const pool = new Pool({
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    port: process.env.DB_PORT || 5432,
    ssl: { rejectUnauthorized: false }
});

async function query(text, params) {
    return pool.query(text, params);
}

function escapeHtml(text) {
    if (!text) return '';
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

async function getAdConfig(content) {
    let adConfig = {
        enabled: false,
        provider: null,
        publisherId: null,
        slots: { header: false, sidebar: false, content: false, footer: false },
        amazonBanners: false,
        textLinks: false,
        customHeaderAd: '',
        customFooterAd: ''
    };

    try {
        if (content.ad_positions) {
            const contentAds = typeof content.ad_positions === 'string'
                ? JSON.parse(content.ad_positions)
                : content.ad_positions;

            if (contentAds.inherit === false) {
                adConfig.enabled = contentAds.enabled || false;
                adConfig.provider = contentAds.provider || null;
                adConfig.publisherId = contentAds.publisher_id || null;
                adConfig.slots = contentAds.slots || adConfig.slots;
                adConfig.amazonBanners = contentAds.amazon_banners || false;
                adConfig.textLinks = contentAds.text_links || false;
                adConfig.customHeaderAd = contentAds.custom_header_ad || '';
                adConfig.customFooterAd = contentAds.custom_footer_ad || '';
                return adConfig;
            }
        }

        if (!content.show_ads) {
            adConfig.enabled = false;
        }
    } catch (e) {
        console.warn('Failed to load ad config:', e.message);
    }

    return adConfig;
}

function generateAdSlot(slot, adConfig) {
    if (!adConfig.enabled) return '';
    if (!adConfig.slots[slot]) return '';

    const slotSizes = {
        header: { width: '728px', height: '90px', name: 'Leaderboard' },
        content: { width: '336px', height: '280px', name: 'Large Rectangle' },
        footer: { width: '728px', height: '90px', name: 'Leaderboard' },
        sidebar: { width: '300px', height: '600px', name: 'Half Page' }
    };

    const size = slotSizes[slot] || slotSizes.content;

    if (slot === 'header' && adConfig.customHeaderAd) {
        return `<div class="ad-slot-real">${adConfig.customHeaderAd}</div>`;
    }
    if (slot === 'footer' && adConfig.customFooterAd) {
        return `<div class="ad-slot-real">${adConfig.customFooterAd}</div>`;
    }

    if (adConfig.provider === 'adsense' && adConfig.publisherId) {
        return `
        <div class="ad-slot-real">
            <ins class="adsbygoogle"
                 style="display:block; width:${size.width}; height:${size.height}; margin:0 auto;"
                 data-ad-client="${escapeHtml(adConfig.publisherId)}"
                 data-ad-slot="auto"
                 data-ad-format="auto"
                 data-full-width-responsive="true"></ins>
            <script>(adsbygoogle = window.adsbygoogle || []).push({});</script>
        </div>`;
    }

    if (adConfig.provider === 'amazon' || adConfig.provider === 'demo-amazon' || adConfig.amazonBanners) {
        return `
        <div class="ad-slot" style="max-width:${size.width}; min-height:${size.height}; margin:0 auto;">
            <div class="ad-slot-label">
                <svg class="w-6 h-6 mx-auto mb-2 text-gray-400" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M21.6 9.8c-.2-.9-.6-1.7-1.2-2.4-.6-.7-1.3-1.2-2.2-1.6-.9-.4-1.8-.6-2.9-.6-1.5 0-2.8.4-3.9 1.2-1.1.8-1.9 1.9-2.3 3.2h5.6v1.5H8.9v1.8h5.8v1.5H8.9c.3 1.3 1 2.4 2.1 3.2 1.1.8 2.4 1.3 3.9 1.3 1.1 0 2-.2 2.9-.6.9-.4 1.6-.9 2.2-1.6.6-.7 1-1.5 1.2-2.4.2-.9.3-1.9.3-2.9 0-1-.1-2-.3-2.9z"/>
                </svg>
                Amazon ${size.name} Ad<br>
                <span class="text-xs">${size.width} × ${size.height}</span>
            </div>
        </div>`;
    }

    return `
    <div class="ad-slot" style="max-width:${size.width}; min-height:${size.height}; margin:0 auto;">
        <div class="ad-slot-label">
            <svg class="w-6 h-6 mx-auto mb-2 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z"></path>
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z"></path>
            </svg>
            Advertisement (${size.name})<br>
            <span class="text-xs">${size.width} × ${size.height}</span>
        </div>
    </div>`;
}

function getStyleConfig(styleName) {
    const styles = {
        modern: {
            name: 'Modern & Bold',
            heroGradient: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
            accentColor: '#8b5cf6',
            bgPattern: 'radial-gradient(circle at 20% 80%, rgba(139, 92, 246, 0.1) 0%, transparent 50%)',
            decorative: `<div style="position: fixed; top: 20%; right: -10%; width: 500px; height: 500px; background: radial-gradient(circle, rgba(139, 92, 246, 0.08) 0%, transparent 70%); pointer-events: none; z-index: 0;"></div>`,
            cardStyle: 'background: white; border-radius: 16px; box-shadow: 0 10px 40px rgba(0,0,0,0.1);',
            ctaStyle: 'background: linear-gradient(135deg, #8b5cf6 0%, #6366f1 100%); color: white; padding: 1rem 2.5rem; border-radius: 12px; font-weight: 700;'
        },
        minimal: {
            name: 'Clean & Minimal',
            heroGradient: 'linear-gradient(180deg, #f8fafc 0%, #ffffff 100%)',
            accentColor: '#0f172a',
            bgPattern: 'none',
            decorative: '',
            cardStyle: 'background: white; border: 1px solid #e2e8f0; border-radius: 8px;',
            ctaStyle: 'background: #0f172a; color: white; padding: 1rem 2rem; border-radius: 6px; font-weight: 600;'
        },
        magazine: {
            name: 'Magazine Style',
            heroGradient: 'linear-gradient(180deg, #1e293b 0%, #334155 100%)',
            accentColor: '#f59e0b',
            bgPattern: 'linear-gradient(90deg, #f8fafc 0%, #f1f5f9 100%)',
            decorative: `<div style="position: absolute; top: 0; left: 0; right: 0; height: 4px; background: linear-gradient(90deg, #f59e0b, #ef4444, #8b5cf6, #0ea5e9);"></div>`,
            cardStyle: 'background: white; border-left: 4px solid #f59e0b; box-shadow: 0 4px 20px rgba(0,0,0,0.08);',
            ctaStyle: 'background: #f59e0b; color: #0f172a; padding: 1rem 2rem; border-radius: 4px; font-weight: 700;'
        },
        conversion: {
            name: 'High-Converting',
            heroGradient: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
            accentColor: '#10b981',
            bgPattern: 'linear-gradient(180deg, #f0fdf4 0%, #ffffff 100%)',
            decorative: `<div style="position: fixed; top: 0; left: 0; right: 0; background: linear-gradient(90deg, #dc2626, #f59e0b); color: white; text-align: center; padding: 0.5rem; font-weight: 600; font-size: 0.875rem; z-index: 100;">Limited Time Offer - Don't Miss Out!</div>`,
            cardStyle: 'background: white; border: 2px solid #10b981; border-radius: 12px; box-shadow: 0 8px 30px rgba(16, 185, 129, 0.15);',
            ctaStyle: 'background: linear-gradient(135deg, #10b981 0%, #059669 100%); color: white; padding: 1.25rem 3rem; border-radius: 8px; font-weight: 700;'
        }
    };
    return styles[styleName] || styles.modern;
}

function generateTrustBadges(accentColor) {
    return `
    <div style="display: flex; flex-wrap: wrap; justify-content: center; gap: 1.5rem; padding: 1.5rem; background: #f8fafc; border-radius: 12px; margin-bottom: 2rem;">
        <div style="display: flex; align-items: center; gap: 0.5rem; color: #475569;">
            <svg style="width: 24px; height: 24px; color: #10b981;" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"/></svg>
            <span style="font-weight: 600;">Verified</span>
        </div>
        <div style="display: flex; align-items: center; gap: 0.5rem; color: #475569;">
            <svg style="width: 24px; height: 24px; color: #f59e0b;" fill="currentColor" viewBox="0 0 20 20"><path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"/></svg>
            <span style="font-weight: 600;">Top Rated</span>
        </div>
        <div style="display: flex; align-items: center; gap: 0.5rem; color: #475569;">
            <svg style="width: 24px; height: 24px; color: ${accentColor};" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M2.166 4.999A11.954 11.954 0 0010 1.944 11.954 11.954 0 0017.834 5c.11.65.166 1.32.166 2.001 0 5.225-3.34 9.67-8 11.317C5.34 16.67 2 12.225 2 7c0-.682.057-1.35.166-2.001zm11.541 3.708a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"/></svg>
            <span style="font-weight: 600;">Secure</span>
        </div>
    </div>`;
}

function generateTestimonials(accentColor) {
    return `
    <div style="margin: 2rem 0; padding: 2rem; background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%); border-radius: 16px;">
        <h3 style="text-align: center; color: #1e293b; margin-bottom: 1.5rem; font-size: 1.25rem; font-weight: 700;">What People Are Saying</h3>
        <div style="display: grid; gap: 1rem; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));">
            <div style="background: white; padding: 1.5rem; border-radius: 12px; box-shadow: 0 2px 10px rgba(0,0,0,0.05);">
                <div style="color: ${accentColor}; font-size: 1.25rem; margin-bottom: 0.75rem;">★★★★★</div>
                <p style="color: #475569; font-style: italic; margin-bottom: 1rem;">"This completely changed how I approach this. Highly recommend!"</p>
                <p style="font-weight: 600; color: #1e293b; font-size: 0.875rem;">— Sarah M., Verified User</p>
            </div>
            <div style="background: white; padding: 1.5rem; border-radius: 12px; box-shadow: 0 2px 10px rgba(0,0,0,0.05);">
                <div style="color: ${accentColor}; font-size: 1.25rem; margin-bottom: 0.75rem;">★★★★★</div>
                <p style="color: #475569; font-style: italic; margin-bottom: 1rem;">"I was skeptical at first, but the results speak for themselves."</p>
                <p style="font-weight: 600; color: #1e293b; font-size: 0.875rem;">— Michael R., Verified User</p>
            </div>
        </div>
    </div>`;
}

function buildContentPageHtml(content, adConfig, styleOptions = {}) {
    const trackingLink = `/api/monetizer/click/${content.id}`;

    const headerAdHtml = generateAdSlot('header', adConfig);
    const contentAdHtml = generateAdSlot('content', adConfig);
    const footerAdHtml = generateAdSlot('footer', adConfig);
    const sidebarAdHtml = generateAdSlot('sidebar', adConfig);
    const hasSidebar = adConfig.enabled && adConfig.slots.sidebar;

    // Style configuration
    const styleName = styleOptions.style || 'modern';
    const styleConfig = getStyleConfig(styleName);
    const showTrustBadges = styleOptions.trustBadges !== false;
    const showTestimonials = styleOptions.testimonials !== false;
    const showDecorative = styleOptions.decorative !== false;

    const trustBadgesHtml = showTrustBadges ? generateTrustBadges(styleConfig.accentColor) : '';
    const testimonialsHtml = showTestimonials ? generateTestimonials(styleConfig.accentColor) : '';
    const decorativeHtml = showDecorative ? styleConfig.decorative : '';

    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeHtml(content.meta_title || content.title)}</title>
    <meta name="description" content="${escapeHtml(content.meta_description || '')}">
    <meta property="og:title" content="${escapeHtml(content.meta_title || content.title)}">
    <meta property="og:description" content="${escapeHtml(content.meta_description || '')}">
    <meta property="og:type" content="article">

    <script src="https://cdn.tailwindcss.com"></script>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">

    <style>
        body { font-family: 'Inter', sans-serif; ${styleName === 'conversion' ? 'padding-top: 40px;' : ''} }
        .content h2 { font-size: 1.5rem; font-weight: 700; margin-top: 2rem; margin-bottom: 1rem; color: #1f2937; }
        .content h3 { font-size: 1.25rem; font-weight: 600; margin-top: 1.5rem; margin-bottom: 0.75rem; color: #374151; }
        .content p { margin-bottom: 1rem; line-height: 1.75; color: #4b5563; }
        .content ul, .content ol { margin-bottom: 1rem; padding-left: 1.5rem; }
        .content li { margin-bottom: 0.5rem; color: #4b5563; }
        .content a { color: ${styleConfig.accentColor}; text-decoration: underline; }
        .content a:hover { opacity: 0.8; }
        .cta-button {
            display: inline-block;
            ${styleConfig.ctaStyle}
            text-decoration: none;
            transition: transform 0.2s, box-shadow 0.2s;
        }
        .cta-button:hover {
            transform: translateY(-2px);
            opacity: 0.9;
        }
        .content-card {
            ${styleConfig.cardStyle}
            padding: 1.5rem;
        }
        @media (min-width: 768px) { .content-card { padding: 2rem; } }
        .ad-slot {
            background: linear-gradient(135deg, #f3f4f6 0%, #e5e7eb 100%);
            border: 2px dashed #d1d5db;
            border-radius: 8px;
            padding: 1rem;
            text-align: center;
            min-height: 90px;
            display: flex;
            align-items: center;
            justify-content: center;
        }
        .ad-slot-label { color: #9ca3af; font-size: 0.875rem; font-weight: 500; }
        .ad-slot-real { background: transparent; border: none; padding: 0; }
        .sidebar-ad { position: sticky; top: 80px; }
        @keyframes pulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.02); } }
    </style>

    ${adConfig.enabled && adConfig.provider === 'adsense' && adConfig.publisherId ? `
    <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${escapeHtml(adConfig.publisherId)}" crossorigin="anonymous"></script>
    ` : ''}
</head>
<body class="bg-gray-50 min-h-screen" style="${styleConfig.bgPattern !== 'none' ? `background: ${styleConfig.bgPattern};` : ''}">
    ${decorativeHtml}

    <header class="shadow-lg sticky top-0 z-50" style="background: ${styleConfig.heroGradient};">
        <div class="max-w-6xl mx-auto px-4">
            <div class="flex items-center justify-between h-14">
                <a href="https://prompt-machine.com" target="_blank" class="flex items-center space-x-2 text-white hover:opacity-90 transition">
                    <div class="w-8 h-8 bg-white rounded-lg flex items-center justify-center">
                        <svg class="w-5 h-5 text-purple-600" fill="currentColor" viewBox="0 0 20 20">
                            <path d="M10 2L3 7l7 5 7-5-7-5zM3 12l7 5 7-5M3 17l7 5 7-5"/>
                        </svg>
                    </div>
                    <span class="font-bold text-lg hidden sm:inline">Prompt Machine</span>
                </a>
                <nav class="flex items-center space-x-4">
                    <a href="https://prompt-machine.com/directory" target="_blank" class="text-white hover:text-purple-200 transition text-sm font-medium flex items-center space-x-1">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"/>
                        </svg>
                        <span>Directory</span>
                    </a>
                    <a href="https://prompt-machine.com" target="_blank" class="bg-white text-purple-700 px-4 py-1.5 rounded-lg text-sm font-semibold hover:bg-purple-50 transition">
                        Create Your Own
                    </a>
                </nav>
            </div>
        </div>
    </header>

    ${headerAdHtml ? `<div class="max-w-6xl mx-auto px-4 pt-4">${headerAdHtml}</div>` : ''}

    <div class="max-w-6xl mx-auto px-4 py-8 ${hasSidebar ? 'flex gap-8' : ''}">
        <article class="${hasSidebar ? 'flex-1 max-w-4xl' : 'max-w-4xl mx-auto'}">
            <header class="mb-8">
                <h1 class="text-3xl md:text-4xl font-bold text-gray-900 mb-4">${escapeHtml(content.title)}</h1>
                <p class="text-gray-500 text-sm">
                    <span class="inline-flex items-center">
                        <svg class="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                        </svg>
                        ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
                    </span>
                    <span class="mx-2">|</span>
                    <span>Affiliate Disclosure: This page contains affiliate links.</span>
                </p>
            </header>

            <div class="rounded-xl p-6 mb-8 text-center" style="background: ${styleConfig.heroGradient};">
                <p class="text-white/90 mb-4">Ready to get started?</p>
                <a href="${trackingLink}" class="cta-button" target="_blank" rel="noopener sponsored">
                    Check It Out Now →
                </a>
            </div>

            ${trustBadgesHtml}

            ${contentAdHtml ? `<div class="my-8">${contentAdHtml}</div>` : ''}

            <div class="content content-card mb-8">
                ${content.content_html || '<p>Content coming soon...</p>'}
            </div>

            ${testimonialsHtml}

            <div class="rounded-xl p-8 text-center mb-8" style="background: ${styleName === 'minimal' ? '#f1f5f9' : '#111827'};">
                <h2 class="text-2xl font-bold mb-4" style="color: ${styleName === 'minimal' ? '#0f172a' : 'white'};">Don't Miss Out!</h2>
                <p class="mb-6" style="color: ${styleName === 'minimal' ? '#475569' : '#d1d5db'};">Take action today and see the difference for yourself.</p>
                <a href="${trackingLink}" class="cta-button" target="_blank" rel="noopener sponsored">
                    Get Started Now →
                </a>
            </div>

            ${footerAdHtml ? `<div class="mb-8">${footerAdHtml}</div>` : ''}

            <footer class="text-center text-gray-500 text-sm py-8 border-t border-gray-200">
                <p class="mb-2">
                    <strong>Affiliate Disclosure:</strong> This page contains affiliate links.
                    If you make a purchase through these links, we may earn a commission at no extra cost to you.
                </p>
                <p>© ${new Date().getFullYear()} | Powered by <a href="https://prompt-machine.com" class="text-purple-600 hover:underline">Prompt Machine</a> - Using The <a href="https://prompt-machine.com/monetizer" class="text-purple-600 hover:underline">AI Content Monetizer</a></p>
            </footer>
        </article>

        ${hasSidebar ? `
        <aside class="hidden lg:block w-80 flex-shrink-0">
            <div class="sidebar-ad">${sidebarAdHtml}</div>
        </aside>
        ` : ''}
    </div>

    <script>
        fetch('/api/monetizer/track/view/${content.id}', { method: 'POST' }).catch(() => {});
    </script>
</body>
</html>`;
}

async function redeploy(subdomain, styleName = 'modern') {
    console.log('=== Force Redeploy with Ads & Styles ===');
    console.log('Subdomain:', subdomain);
    console.log('Style:', styleName);

    const result = await query(
        'SELECT * FROM monetizer_content WHERE subdomain = $1',
        [subdomain]
    );

    if (result.rows.length === 0) {
        console.log('ERROR: Content not found');
        await pool.end();
        return;
    }

    const content = result.rows[0];
    console.log('Content ID:', content.id);
    console.log('Title:', content.title);

    const adConfig = await getAdConfig(content);
    console.log('Ad Config:', JSON.stringify(adConfig, null, 2));

    // Style options
    const styleOptions = {
        style: styleName,
        trustBadges: true,
        testimonials: true,
        decorative: true
    };
    console.log('Style Options:', JSON.stringify(styleOptions, null, 2));

    const deployDir = path.join('/opt/prompt-machine/deployed-tools', subdomain);
    await fs.mkdir(deployDir, { recursive: true });

    const html = buildContentPageHtml(content, adConfig, styleOptions);
    await fs.writeFile(path.join(deployDir, 'index.html'), html);

    console.log('\n✅ Deployed to:', deployDir);
    console.log('URL: https://' + subdomain + '.tool.prompt-machine.com');

    // Verify style elements in HTML
    console.log('\nStyle elements in HTML:');
    console.log('  Trust badges:', html.includes('Verified') ? 'YES' : 'NO');
    console.log('  Testimonials:', html.includes('What People Are Saying') ? 'YES' : 'NO');
    console.log('  Decorative:', html.includes('position: fixed') || html.includes('position: absolute') ? 'YES' : 'NO');
    console.log('  Style gradient:', html.includes(getStyleConfig(styleName).heroGradient.substring(0, 30)) ? 'YES' : 'NO');

    // Verify ads are in the HTML
    console.log('\nAd slots in HTML:');
    console.log('  Header ad:', adConfig.slots.header ? (html.includes('Leaderboard') ? 'YES' : 'NO') : 'DISABLED');
    console.log('  Content ad:', adConfig.slots.content ? html.includes('Large Rectangle') : 'DISABLED');

    await pool.end();
}

const subdomain = process.argv[2] || 'free-banking-canada';
const styleName = process.argv[3] || 'modern';
redeploy(subdomain, styleName).catch(console.error);
