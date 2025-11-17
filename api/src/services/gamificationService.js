// Gamification Service
// Handles achievements, badges, and user engagement rewards

const { query } = require('../config/database');
const { logger } = require('../utils/logger');

/**
 * Achievement definitions
 */
const ACHIEVEMENTS = {
    // Creation achievements
    FIRST_APP: {
        code: 'first_app',
        name: 'First Creation',
        description: 'Created your first InstaVibe app',
        icon: '🎉',
        tier: 'bronze',
        points: 10
    },
    APP_CREATOR_5: {
        code: 'app_creator_5',
        name: 'App Creator',
        description: 'Created 5 apps',
        icon: '⭐',
        tier: 'silver',
        points: 50
    },
    APP_CREATOR_10: {
        code: 'app_creator_10',
        name: 'App Master',
        description: 'Created 10 apps',
        icon: '🏆',
        tier: 'gold',
        points: 100
    },
    APP_CREATOR_25: {
        code: 'app_creator_25',
        name: 'App Legend',
        description: 'Created 25 apps',
        icon: '👑',
        tier: 'platinum',
        points: 250
    },

    // Deployment achievements
    FIRST_DEPLOYMENT: {
        code: 'first_deployment',
        name: 'Going Live',
        description: 'Deployed your first app',
        icon: '🚀',
        tier: 'bronze',
        points: 20
    },
    DEPLOYED_5: {
        code: 'deployed_5',
        name: 'Publisher',
        description: 'Deployed 5 apps',
        icon: '📡',
        tier: 'silver',
        points: 75
    },
    DEPLOYED_10: {
        code: 'deployed_10',
        name: 'Pro Publisher',
        description: 'Deployed 10 apps',
        icon: '🌐',
        tier: 'gold',
        points: 150
    },

    // Traffic achievements
    FIRST_100_VIEWS: {
        code: 'first_100_views',
        name: 'Getting Noticed',
        description: 'Reached 100 views on an app',
        icon: '👀',
        tier: 'bronze',
        points: 15
    },
    FIRST_1K_VIEWS: {
        code: 'first_1k_views',
        name: 'Viral Success',
        description: 'Reached 1,000 views on an app',
        icon: '🔥',
        tier: 'silver',
        points: 100
    },
    FIRST_10K_VIEWS: {
        code: 'first_10k_views',
        name: 'Trending',
        description: 'Reached 10,000 views on an app',
        icon: '💥',
        tier: 'gold',
        points: 250
    },
    FIRST_100K_VIEWS: {
        code: 'first_100k_views',
        name: 'Viral Star',
        description: 'Reached 100,000 views on an app',
        icon: '🌟',
        tier: 'platinum',
        points: 500
    },

    // Social achievements
    FIRST_SHARE: {
        code: 'first_share',
        name: 'Spread the Word',
        description: 'Shared an app for the first time',
        icon: '📢',
        tier: 'bronze',
        points: 5
    },
    SHARED_10: {
        code: 'shared_10',
        name: 'Social Butterfly',
        description: 'Shared apps 10 times',
        icon: '🦋',
        tier: 'silver',
        points: 30
    },
    SHARED_50: {
        code: 'shared_50',
        name: 'Influencer',
        description: 'Shared apps 50 times',
        icon: '📱',
        tier: 'gold',
        points: 100
    },

    // Quality achievements
    HIGH_QUALITY_APP: {
        code: 'high_quality_app',
        name: 'Quality Craftsman',
        description: 'Created an app with 90+ quality score',
        icon: '💎',
        tier: 'silver',
        points: 50
    },
    PERFECT_SCORE: {
        code: 'perfect_score',
        name: 'Perfectionist',
        description: 'Created an app with 100 quality score',
        icon: '✨',
        tier: 'platinum',
        points: 200
    },

    // Performance achievements
    FAST_APP: {
        code: 'fast_app',
        name: 'Speed Demon',
        description: 'Created an app with all Core Web Vitals in "good" range',
        icon: '⚡',
        tier: 'gold',
        points: 100
    },

    // Engagement achievements
    ENGAGED_USER: {
        code: 'engaged_user',
        name: 'Power User',
        description: 'Used InstaVibe for 7 consecutive days',
        icon: '🎯',
        tier: 'silver',
        points: 50
    }
};

/**
 * Award achievement to user
 */
async function awardAchievement(userId, achievementCode) {
    try {
        const achievement = Object.values(ACHIEVEMENTS).find(a => a.code === achievementCode);

        if (!achievement) {
            logger.warn(`Achievement not found: ${achievementCode}`);
            return { success: false, error: 'Achievement not found' };
        }

        // Check if user already has this achievement
        const existing = await query(
            'SELECT id FROM user_achievements WHERE user_id = $1 AND achievement_code = $2',
            [userId, achievementCode]
        );

        if (existing.rows.length > 0) {
            return { success: false, alreadyHas: true };
        }

        // Award achievement
        const result = await query(`
            INSERT INTO user_achievements (
                user_id, achievement_code, achievement_name, achievement_description,
                achievement_icon, achievement_tier, points_awarded, metadata
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            RETURNING *
        `, [
            userId,
            achievement.code,
            achievement.name,
            achievement.description,
            achievement.icon,
            achievement.tier,
            achievement.points,
            JSON.stringify({ awarded_at: new Date().toISOString() })
        ]);

        logger.info(`Achievement awarded: ${achievement.name} to user ${userId}`);

        return {
            success: true,
            achievement: result.rows[0],
            newUnlock: true
        };

    } catch (error) {
        logger.error('Error awarding achievement:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Check and award achievements based on user activity
 */
async function checkAndAwardAchievements(userId, eventType, eventData = {}) {
    const achievements = [];

    try {
        switch (eventType) {
            case 'app_created':
                // Count total apps created
                const appCount = await query(
                    'SELECT COUNT(*) FROM instavibe_projects WHERE user_id = $1',
                    [userId]
                );
                const count = parseInt(appCount.rows[0].count);

                if (count === 1) achievements.push(await awardAchievement(userId, 'first_app'));
                if (count === 5) achievements.push(await awardAchievement(userId, 'app_creator_5'));
                if (count === 10) achievements.push(await awardAchievement(userId, 'app_creator_10'));
                if (count === 25) achievements.push(await awardAchievement(userId, 'app_creator_25'));
                break;

            case 'app_deployed':
                const deployedCount = await query(
                    'SELECT COUNT(*) FROM instavibe_projects WHERE user_id = $1 AND is_deployed = true',
                    [userId]
                );
                const deployed = parseInt(deployedCount.rows[0].count);

                if (deployed === 1) achievements.push(await awardAchievement(userId, 'first_deployment'));
                if (deployed === 5) achievements.push(await awardAchievement(userId, 'deployed_5'));
                if (deployed === 10) achievements.push(await awardAchievement(userId, 'deployed_10'));
                break;

            case 'app_shared':
                const shareCount = await query(
                    'SELECT COALESCE(SUM(share_count), 0) as total FROM instavibe_projects WHERE user_id = $1',
                    [userId]
                );
                const shares = parseInt(shareCount.rows[0].total);

                if (shares === 1) achievements.push(await awardAchievement(userId, 'first_share'));
                if (shares === 10) achievements.push(await awardAchievement(userId, 'shared_10'));
                if (shares === 50) achievements.push(await awardAchievement(userId, 'shared_50'));
                break;

            case 'views_milestone':
                const views = eventData.views || 0;
                const projectId = eventData.projectId;

                if (views >= 100) achievements.push(await awardAchievement(userId, 'first_100_views'));
                if (views >= 1000) achievements.push(await awardAchievement(userId, 'first_1k_views'));
                if (views >= 10000) achievements.push(await awardAchievement(userId, 'first_10k_views'));
                if (views >= 100000) achievements.push(await awardAchievement(userId, 'first_100k_views'));
                break;

            case 'high_quality_code':
                const qualityScore = eventData.qualityScore || 0;

                if (qualityScore >= 90) achievements.push(await awardAchievement(userId, 'high_quality_app'));
                if (qualityScore === 100) achievements.push(await awardAchievement(userId, 'perfect_score'));
                break;

            case 'good_performance':
                achievements.push(await awardAchievement(userId, 'fast_app'));
                break;
        }

        // Filter out failed achievements
        return achievements.filter(a => a && a.success && a.newUnlock);

    } catch (error) {
        logger.error('Error checking achievements:', error);
        return [];
    }
}

/**
 * Get user's achievements
 */
async function getUserAchievements(userId) {
    try {
        const result = await query(`
            SELECT * FROM user_achievements
            WHERE user_id = $1
            ORDER BY unlocked_at DESC
        `, [userId]);

        const totalPoints = result.rows.reduce((sum, a) => sum + (a.points_awarded || 0), 0);

        return {
            success: true,
            achievements: result.rows,
            totalAchievements: result.rows.length,
            totalPoints,
            availableAchievements: Object.keys(ACHIEVEMENTS).length
        };

    } catch (error) {
        logger.error('Error fetching user achievements:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Get achievement leaderboard
 */
async function getLeaderboard(limit = 10) {
    try {
        const result = await query(`
            SELECT
                u.id,
                u.username,
                u.email,
                COUNT(ua.id) as achievement_count,
                COALESCE(SUM(ua.points_awarded), 0) as total_points
            FROM users u
            LEFT JOIN user_achievements ua ON u.id = ua.user_id
            GROUP BY u.id, u.username, u.email
            ORDER BY total_points DESC, achievement_count DESC
            LIMIT $1
        `, [limit]);

        return {
            success: true,
            leaderboard: result.rows
        };

    } catch (error) {
        logger.error('Error fetching leaderboard:', error);
        return { success: false, error: error.message };
    }
}

module.exports = {
    ACHIEVEMENTS,
    awardAchievement,
    checkAndAwardAchievements,
    getUserAchievements,
    getLeaderboard
};
