/**
 * Social Media Capability Handler
 * Social sharing, formatting, and engagement utilities
 *
 * Capabilities:
 * - social.share.urls: Generate share URLs for platforms
 * - social.post.format: Format content for social platforms
 * - social.hashtag.generate: Generate relevant hashtags
 * - social.mention.parse: Parse mentions from text
 * - social.handle.validate: Validate social handles
 * - social.embed.code: Generate embed codes
 * - social.analytics.engagement: Calculate engagement metrics
 * - social.schedule.optimal: Suggest optimal posting times
 */

const { logger } = require('../../../utils/logger');

class SocialHandler {
  constructor() {
    this.capabilities = {
      'social.share.urls': this.generateShareUrls.bind(this),
      'social.share.buttons': this.generateShareButtons.bind(this),
      'social.post.format': this.formatPost.bind(this),
      'social.post.truncate': this.truncatePost.bind(this),
      'social.hashtag.generate': this.generateHashtags.bind(this),
      'social.hashtag.parse': this.parseHashtags.bind(this),
      'social.mention.parse': this.parseMentions.bind(this),
      'social.handle.validate': this.validateHandle.bind(this),
      'social.handle.format': this.formatHandle.bind(this),
      'social.embed.code': this.generateEmbed.bind(this),
      'social.analytics.engagement': this.calculateEngagement.bind(this),
      'social.analytics.rate': this.engagementRate.bind(this),
      'social.schedule.optimal': this.suggestPostingTime.bind(this),
      'social.character.count': this.characterCount.bind(this)
    };

    // Platform limits
    this.platformLimits = {
      twitter: { chars: 280, hashtags: 10, mentions: 10 },
      instagram: { chars: 2200, hashtags: 30, mentions: 20 },
      facebook: { chars: 63206, hashtags: 30, mentions: 50 },
      linkedin: { chars: 3000, hashtags: 5, mentions: 30 },
      tiktok: { chars: 2200, hashtags: 100, mentions: 20 },
      pinterest: { chars: 500, hashtags: 20 },
      threads: { chars: 500, hashtags: 10, mentions: 10 }
    };
  }

  async execute(capabilityKey, params, context = {}) {
    const handler = this.capabilities[capabilityKey];
    if (!handler) {
      throw new Error(`Unknown social capability: ${capabilityKey}`);
    }

    try {
      const result = await handler(params, context);
      return { success: true, ...result };
    } catch (error) {
      logger.error(`Social capability error [${capabilityKey}]:`, error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Generate share URLs for various platforms
   */
  async generateShareUrls(params) {
    const { url, title, description, hashtags, via } = params;

    if (!url) {
      throw new Error('url is required');
    }

    const encodedUrl = encodeURIComponent(url);
    const encodedTitle = encodeURIComponent(title || '');
    const encodedDesc = encodeURIComponent(description || '');
    const hashtagStr = Array.isArray(hashtags) ? hashtags.join(',') : (hashtags || '');

    const urls = {
      twitter: `https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodedTitle}${hashtagStr ? '&hashtags=' + encodeURIComponent(hashtagStr) : ''}${via ? '&via=' + encodeURIComponent(via) : ''}`,
      facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
      linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
      pinterest: `https://pinterest.com/pin/create/button/?url=${encodedUrl}&description=${encodedTitle}`,
      reddit: `https://www.reddit.com/submit?url=${encodedUrl}&title=${encodedTitle}`,
      email: `mailto:?subject=${encodedTitle}&body=${encodedDesc}%0A%0A${encodedUrl}`,
      whatsapp: `https://wa.me/?text=${encodedTitle}%20${encodedUrl}`,
      telegram: `https://t.me/share/url?url=${encodedUrl}&text=${encodedTitle}`,
      threads: `https://www.threads.net/intent/post?text=${encodedTitle}%20${encodedUrl}`
    };

    return { urls, url, title };
  }

  /**
   * Generate HTML share buttons
   */
  async generateShareButtons(params) {
    const { url, title, platforms = ['twitter', 'facebook', 'linkedin'], style = 'icon' } = params;

    const shareUrls = await this.generateShareUrls({ url, title });

    const icons = {
      twitter: '𝕏',
      facebook: 'f',
      linkedin: 'in',
      pinterest: 'P',
      reddit: 'r',
      email: '✉',
      whatsapp: 'W',
      telegram: '➤'
    };

    const buttons = platforms.map(platform => {
      const shareUrl = shareUrls.urls[platform];
      if (!shareUrl) return null;

      return {
        platform,
        url: shareUrl,
        html: `<a href="${shareUrl}" target="_blank" rel="noopener noreferrer" class="share-btn share-${platform}" aria-label="Share on ${platform}">${style === 'icon' ? icons[platform] || platform[0].toUpperCase() : platform.charAt(0).toUpperCase() + platform.slice(1)}</a>`
      };
    }).filter(Boolean);

    const containerHtml = `<div class="share-buttons">\n${buttons.map(b => '  ' + b.html).join('\n')}\n</div>`;

    return { buttons, html: containerHtml };
  }

  /**
   * Format post content for specific platform
   */
  async formatPost(params) {
    const { content, platform = 'twitter', hashtags = [], mentions = [], url } = params;

    if (!content) {
      throw new Error('content is required');
    }

    const limits = this.platformLimits[platform] || this.platformLimits.twitter;
    let formatted = content;

    // Add hashtags
    if (hashtags.length > 0) {
      const validHashtags = hashtags
        .slice(0, limits.hashtags)
        .map(h => h.startsWith('#') ? h : '#' + h);
      formatted += '\n\n' + validHashtags.join(' ');
    }

    // Add URL if provided
    if (url) {
      formatted += '\n\n' + url;
    }

    // Check length
    const isOverLimit = formatted.length > limits.chars;
    const truncated = isOverLimit ? formatted.substring(0, limits.chars - 3) + '...' : formatted;

    return {
      formatted: truncated,
      original: formatted,
      platform,
      charCount: formatted.length,
      charLimit: limits.chars,
      isOverLimit,
      hashtagCount: hashtags.length,
      hashtagLimit: limits.hashtags
    };
  }

  /**
   * Truncate post to platform limit
   */
  async truncatePost(params) {
    const { content, platform = 'twitter', preserveHashtags = true, preserveUrl = true } = params;

    if (!content) {
      throw new Error('content is required');
    }

    const limits = this.platformLimits[platform] || this.platformLimits.twitter;

    // Extract components
    const urlMatch = content.match(/https?:\/\/[^\s]+/g);
    const hashtagMatch = content.match(/#\w+/g);

    let mainContent = content;
    let suffix = '';

    // Handle URL preservation
    if (preserveUrl && urlMatch && urlMatch.length > 0) {
      const url = urlMatch[0];
      mainContent = mainContent.replace(url, '').trim();
      suffix = '\n' + url;
    }

    // Handle hashtag preservation
    if (preserveHashtags && hashtagMatch) {
      hashtagMatch.forEach(tag => {
        mainContent = mainContent.replace(tag, '').trim();
      });
      const tags = hashtagMatch.slice(0, limits.hashtags).join(' ');
      suffix = tags + suffix;
    }

    // Calculate available space
    const available = limits.chars - suffix.length - 4; // -4 for "... "

    let truncated;
    if (mainContent.length <= available) {
      truncated = mainContent + (suffix ? ' ' + suffix : '');
    } else {
      // Truncate at word boundary
      let cut = mainContent.substring(0, available);
      const lastSpace = cut.lastIndexOf(' ');
      if (lastSpace > available * 0.5) {
        cut = cut.substring(0, lastSpace);
      }
      truncated = cut + '...' + (suffix ? ' ' + suffix : '');
    }

    return {
      truncated,
      original: content,
      platform,
      charCount: truncated.length,
      charLimit: limits.chars,
      wasTruncated: truncated !== content
    };
  }

  /**
   * Generate hashtags from content
   */
  async generateHashtags(params) {
    const { content, topic, count = 5, platform = 'instagram' } = params;

    const limits = this.platformLimits[platform] || { hashtags: 10 };
    const maxHashtags = Math.min(count, limits.hashtags);

    // Extract keywords from content
    const text = (content || '') + ' ' + (topic || '');
    const words = text.toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length > 3);

    // Count word frequency
    const freq = {};
    words.forEach(word => {
      freq[word] = (freq[word] || 0) + 1;
    });

    // Sort by frequency and get top words
    const topWords = Object.entries(freq)
      .sort((a, b) => b[1] - a[1])
      .slice(0, maxHashtags)
      .map(([word]) => '#' + word);

    // Add topic-based hashtags if topic provided
    if (topic) {
      const topicTags = topic.toLowerCase()
        .split(/\s+/)
        .filter(w => w.length > 2)
        .map(w => '#' + w.replace(/[^\w]/g, ''));

      topicTags.forEach(tag => {
        if (!topWords.includes(tag) && topWords.length < maxHashtags) {
          topWords.unshift(tag);
        }
      });
    }

    return {
      hashtags: topWords.slice(0, maxHashtags),
      count: Math.min(topWords.length, maxHashtags),
      platform,
      limit: limits.hashtags
    };
  }

  /**
   * Parse hashtags from text
   */
  async parseHashtags(params) {
    const { content } = params;

    if (!content) {
      return { hashtags: [], count: 0 };
    }

    const matches = content.match(/#[\w\u0590-\u05ff\u0621-\u064a]+/g) || [];
    const unique = [...new Set(matches.map(h => h.toLowerCase()))];

    return {
      hashtags: unique,
      count: unique.length,
      positions: matches.map(h => ({
        tag: h,
        index: content.indexOf(h)
      }))
    };
  }

  /**
   * Parse mentions from text
   */
  async parseMentions(params) {
    const { content, platform = 'twitter' } = params;

    if (!content) {
      return { mentions: [], count: 0 };
    }

    const matches = content.match(/@[\w]+/g) || [];
    const unique = [...new Set(matches.map(m => m.toLowerCase()))];

    return {
      mentions: unique,
      count: unique.length,
      handles: unique.map(m => m.substring(1)),
      positions: matches.map(m => ({
        mention: m,
        index: content.indexOf(m)
      }))
    };
  }

  /**
   * Validate social media handle
   */
  async validateHandle(params) {
    const { handle, platform = 'twitter' } = params;

    if (!handle) {
      return { valid: false, error: 'Handle is required' };
    }

    // Remove @ if present
    const cleanHandle = handle.replace(/^@/, '');

    const rules = {
      twitter: { min: 1, max: 15, pattern: /^[a-zA-Z0-9_]+$/ },
      instagram: { min: 1, max: 30, pattern: /^[a-zA-Z0-9_.]+$/ },
      facebook: { min: 5, max: 50, pattern: /^[a-zA-Z0-9.]+$/ },
      linkedin: { min: 3, max: 100, pattern: /^[a-zA-Z0-9-]+$/ },
      tiktok: { min: 2, max: 24, pattern: /^[a-zA-Z0-9_.]+$/ },
      youtube: { min: 3, max: 30, pattern: /^[a-zA-Z0-9_-]+$/ }
    };

    const platformRules = rules[platform] || rules.twitter;
    const issues = [];

    if (cleanHandle.length < platformRules.min) {
      issues.push(`Handle too short (min ${platformRules.min} chars)`);
    }
    if (cleanHandle.length > platformRules.max) {
      issues.push(`Handle too long (max ${platformRules.max} chars)`);
    }
    if (!platformRules.pattern.test(cleanHandle)) {
      issues.push('Handle contains invalid characters');
    }

    return {
      valid: issues.length === 0,
      handle: cleanHandle,
      formatted: '@' + cleanHandle,
      platform,
      issues
    };
  }

  /**
   * Format handle for platform
   */
  async formatHandle(params) {
    const { handle, platform = 'twitter', includeAt = true } = params;

    if (!handle) {
      throw new Error('handle is required');
    }

    const cleanHandle = handle.replace(/^@/, '').trim();
    const formatted = includeAt ? '@' + cleanHandle : cleanHandle;

    const profileUrls = {
      twitter: `https://twitter.com/${cleanHandle}`,
      instagram: `https://instagram.com/${cleanHandle}`,
      facebook: `https://facebook.com/${cleanHandle}`,
      linkedin: `https://linkedin.com/in/${cleanHandle}`,
      tiktok: `https://tiktok.com/@${cleanHandle}`,
      youtube: `https://youtube.com/@${cleanHandle}`,
      threads: `https://threads.net/@${cleanHandle}`
    };

    return {
      handle: cleanHandle,
      formatted,
      platform,
      profileUrl: profileUrls[platform] || null
    };
  }

  /**
   * Generate embed code
   */
  async generateEmbed(params) {
    const { url, platform, width = '100%', height = 'auto' } = params;

    if (!url) {
      throw new Error('url is required');
    }

    const embedTemplates = {
      youtube: (id) => `<iframe width="${width}" height="${height === 'auto' ? '315' : height}" src="https://www.youtube.com/embed/${id}" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`,
      vimeo: (id) => `<iframe src="https://player.vimeo.com/video/${id}" width="${width}" height="${height === 'auto' ? '360' : height}" frameborder="0" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>`,
      twitter: (id) => `<blockquote class="twitter-tweet"><a href="${url}"></a></blockquote><script async src="https://platform.twitter.com/widgets.js"></script>`,
      instagram: () => `<blockquote class="instagram-media" data-instgrm-permalink="${url}"></blockquote><script async src="//www.instagram.com/embed.js"></script>`
    };

    // Extract video ID from URL
    let videoId = null;
    let detectedPlatform = platform;

    if (url.includes('youtube.com') || url.includes('youtu.be')) {
      detectedPlatform = 'youtube';
      const match = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([^&\s?]+)/);
      videoId = match ? match[1] : null;
    } else if (url.includes('vimeo.com')) {
      detectedPlatform = 'vimeo';
      const match = url.match(/vimeo\.com\/(\d+)/);
      videoId = match ? match[1] : null;
    } else if (url.includes('twitter.com') || url.includes('x.com')) {
      detectedPlatform = 'twitter';
    } else if (url.includes('instagram.com')) {
      detectedPlatform = 'instagram';
    }

    const template = embedTemplates[detectedPlatform];
    if (!template) {
      return {
        embed: null,
        error: 'Unsupported platform',
        platform: detectedPlatform
      };
    }

    return {
      embed: template(videoId),
      platform: detectedPlatform,
      videoId,
      url
    };
  }

  /**
   * Calculate engagement metrics
   */
  async calculateEngagement(params) {
    const { likes = 0, comments = 0, shares = 0, saves = 0, clicks = 0, impressions = 0, followers = 0 } = params;

    const totalEngagements = likes + comments + shares + saves + clicks;

    // Engagement rate (by followers)
    const engagementRate = followers > 0
      ? ((totalEngagements / followers) * 100).toFixed(2)
      : 0;

    // Engagement rate (by impressions)
    const engagementByImpressions = impressions > 0
      ? ((totalEngagements / impressions) * 100).toFixed(2)
      : 0;

    // Click-through rate
    const ctr = impressions > 0
      ? ((clicks / impressions) * 100).toFixed(2)
      : 0;

    return {
      metrics: {
        likes,
        comments,
        shares,
        saves,
        clicks,
        impressions,
        followers
      },
      totalEngagements,
      engagementRate: parseFloat(engagementRate),
      engagementByImpressions: parseFloat(engagementByImpressions),
      ctr: parseFloat(ctr),
      breakdown: {
        likesPercent: totalEngagements > 0 ? ((likes / totalEngagements) * 100).toFixed(1) : 0,
        commentsPercent: totalEngagements > 0 ? ((comments / totalEngagements) * 100).toFixed(1) : 0,
        sharesPercent: totalEngagements > 0 ? ((shares / totalEngagements) * 100).toFixed(1) : 0
      }
    };
  }

  /**
   * Calculate engagement rate with benchmarks
   */
  async engagementRate(params) {
    const { engagements, audience, platform = 'instagram' } = params;

    const eng = parseFloat(engagements) || 0;
    const aud = parseFloat(audience) || 0;

    if (aud === 0) {
      return { rate: 0, benchmark: 'N/A' };
    }

    const rate = (eng / aud) * 100;

    // Industry benchmarks by platform
    const benchmarks = {
      instagram: { low: 1, average: 3, good: 6, excellent: 10 },
      twitter: { low: 0.02, average: 0.05, good: 0.1, excellent: 0.2 },
      facebook: { low: 0.5, average: 1, good: 2, excellent: 4 },
      linkedin: { low: 0.5, average: 2, good: 4, excellent: 6 },
      tiktok: { low: 3, average: 6, good: 10, excellent: 15 }
    };

    const platformBenchmark = benchmarks[platform] || benchmarks.instagram;

    let rating;
    if (rate >= platformBenchmark.excellent) rating = 'excellent';
    else if (rate >= platformBenchmark.good) rating = 'good';
    else if (rate >= platformBenchmark.average) rating = 'average';
    else rating = 'below average';

    return {
      rate: Math.round(rate * 100) / 100,
      rateFormatted: rate.toFixed(2) + '%',
      rating,
      platform,
      benchmarks: platformBenchmark
    };
  }

  /**
   * Suggest optimal posting times
   */
  async suggestPostingTime(params) {
    const { platform = 'instagram', timezone = 'UTC', audience = 'general' } = params;

    // General best posting times (would be personalized with real analytics)
    const optimalTimes = {
      instagram: {
        weekday: ['9:00', '11:00', '14:00', '17:00'],
        weekend: ['10:00', '11:00', '14:00'],
        best: { day: 'Tuesday', time: '11:00' }
      },
      twitter: {
        weekday: ['8:00', '12:00', '17:00', '18:00'],
        weekend: ['9:00', '12:00'],
        best: { day: 'Wednesday', time: '9:00' }
      },
      facebook: {
        weekday: ['9:00', '13:00', '16:00'],
        weekend: ['12:00', '13:00'],
        best: { day: 'Thursday', time: '13:00' }
      },
      linkedin: {
        weekday: ['7:30', '8:00', '12:00', '17:00'],
        weekend: ['10:00'],
        best: { day: 'Tuesday', time: '10:00' }
      },
      tiktok: {
        weekday: ['7:00', '12:00', '15:00', '19:00'],
        weekend: ['9:00', '12:00', '19:00'],
        best: { day: 'Tuesday', time: '19:00' }
      }
    };

    const times = optimalTimes[platform] || optimalTimes.instagram;

    return {
      platform,
      timezone,
      weekdayTimes: times.weekday,
      weekendTimes: times.weekend,
      bestTime: times.best,
      note: 'These are general recommendations. Analyze your specific audience for optimal results.'
    };
  }

  /**
   * Count characters with platform awareness
   */
  async characterCount(params) {
    const { content, platform = 'twitter' } = params;

    if (!content) {
      return { count: 0, limit: this.platformLimits[platform]?.chars || 280, remaining: this.platformLimits[platform]?.chars || 280 };
    }

    const limits = this.platformLimits[platform] || this.platformLimits.twitter;
    const count = content.length;
    const remaining = limits.chars - count;

    return {
      count,
      limit: limits.chars,
      remaining,
      isOverLimit: count > limits.chars,
      percentUsed: ((count / limits.chars) * 100).toFixed(1) + '%'
    };
  }
}

module.exports = new SocialHandler();
