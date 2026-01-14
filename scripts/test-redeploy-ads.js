#!/usr/bin/env node
/**
 * Test script to redeploy content with ad support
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
                console.log('Using content-specific ad settings');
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

function escapeHtml(text) {
    if (!text) return '';
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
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

    // Check for custom HTML ads first
    if (slot === 'header' && adConfig.customHeaderAd) {
        return `<div class="ad-slot-real">${adConfig.customHeaderAd}</div>`;
    }
    if (slot === 'footer' && adConfig.customFooterAd) {
        return `<div class="ad-slot-real">${adConfig.customFooterAd}</div>`;
    }

    // Google AdSense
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

    // Amazon Native Shopping Ads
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

    // Demo/Placeholder ad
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

async function test() {
    const subdomain = process.argv[2] || 'free-banking-canada';

    const result = await query(
        'SELECT * FROM monetizer_content WHERE subdomain = $1',
        [subdomain]
    );

    if (result.rows.length === 0) {
        console.log('Content not found for subdomain:', subdomain);
        await pool.end();
        return;
    }

    const content = result.rows[0];
    console.log('=== Content Found ===');
    console.log('Title:', content.title);
    console.log('Subdomain:', content.subdomain);
    console.log('Show Ads:', content.show_ads);

    const adConfig = await getAdConfig(content);
    console.log('\n=== Ad Config ===');
    console.log(JSON.stringify(adConfig, null, 2));

    console.log('\n=== Generated Ad Slots ===');
    console.log('Header Ad:', generateAdSlot('header', adConfig) ? 'YES' : 'NO');
    console.log('Content Ad:', generateAdSlot('content', adConfig) ? 'YES' : 'NO');
    console.log('Footer Ad:', generateAdSlot('footer', adConfig) ? 'YES' : 'NO');
    console.log('Sidebar Ad:', generateAdSlot('sidebar', adConfig) ? 'YES' : 'NO');

    // Show sample header ad HTML
    const headerAd = generateAdSlot('header', adConfig);
    if (headerAd) {
        console.log('\n=== Sample Header Ad HTML ===');
        console.log(headerAd.substring(0, 500));
    }

    await pool.end();
}

test().catch(console.error);
