// Redis Configuration
// Optional Redis connection for caching and session management

const redis = require('redis');
const { logger } = require('../utils/logger');

let client = null;
let isConnected = false;

// Redis configuration
const redisConfig = {
    socket: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT) || 6379,
        reconnectStrategy: (retries) => {
            if (retries > 10) {
                logger.error('Redis: Maximum reconnection attempts reached');
                return new Error('Redis connection failed');
            }
            return Math.min(retries * 100, 3000);
        }
    }
};

// Add password if provided
if (process.env.REDIS_PASSWORD) {
    redisConfig.password = process.env.REDIS_PASSWORD;
}

// Initialize Redis connection
async function initializeRedis() {
    try {
        // Check if Redis is enabled
        if (process.env.REDIS_ENABLED !== 'true') {
            logger.info('Redis is disabled in configuration');
            return false;
        }
        
        // Create client
        client = redis.createClient(redisConfig);
        
        // Handle connection events
        client.on('connect', () => {
            logger.info('Redis client connected');
            isConnected = true;
        });
        
        client.on('ready', () => {
            logger.info('Redis client ready');
        });
        
        client.on('error', (err) => {
            logger.error('Redis client error:', err);
            isConnected = false;
        });
        
        client.on('end', () => {
            logger.info('Redis client disconnected');
            isConnected = false;
        });
        
        // Connect to Redis
        await client.connect();
        
        // Test connection
        await client.ping();
        
        return true;
    } catch (error) {
        logger.error('Failed to initialize Redis:', error);
        client = null;
        isConnected = false;
        return false;
    }
}

// Cache wrapper functions
const cache = {
    // Get value from cache
    async get(key) {
        if (!isConnected) return null;
        
        try {
            const value = await client.get(key);
            return value ? JSON.parse(value) : null;
        } catch (error) {
            logger.error(`Cache get error for key ${key}:`, error);
            return null;
        }
    },
    
    // Set value in cache
    async set(key, value, ttl = 3600) {
        if (!isConnected) return false;
        
        try {
            const serialized = JSON.stringify(value);
            
            if (ttl) {
                await client.setEx(key, ttl, serialized);
            } else {
                await client.set(key, serialized);
            }
            
            return true;
        } catch (error) {
            logger.error(`Cache set error for key ${key}:`, error);
            return false;
        }
    },
    
    // Delete from cache
    async del(key) {
        if (!isConnected) return false;
        
        try {
            await client.del(key);
            return true;
        } catch (error) {
            logger.error(`Cache delete error for key ${key}:`, error);
            return false;
        }
    },
    
    // Clear cache pattern
    async clearPattern(pattern) {
        if (!isConnected) return false;
        
        try {
            const keys = await client.keys(pattern);
            if (keys.length > 0) {
                await client.del(keys);
            }
            return true;
        } catch (error) {
            logger.error(`Cache clear pattern error for ${pattern}:`, error);
            return false;
        }
    },
    
    // Check if key exists
    async exists(key) {
        if (!isConnected) return false;
        
        try {
            const exists = await client.exists(key);
            return exists === 1;
        } catch (error) {
            logger.error(`Cache exists error for key ${key}:`, error);
            return false;
        }
    },
    
    // Increment counter
    async incr(key, ttl = null) {
        if (!isConnected) return 0;
        
        try {
            const value = await client.incr(key);
            
            if (ttl) {
                await client.expire(key, ttl);
            }
            
            return value;
        } catch (error) {
            logger.error(`Cache incr error for key ${key}:`, error);
            return 0;
        }
    },
    
    // Get TTL
    async ttl(key) {
        if (!isConnected) return -1;
        
        try {
            return await client.ttl(key);
        } catch (error) {
            logger.error(`Cache TTL error for key ${key}:`, error);
            return -1;
        }
    }
};

// Session management
const sessions = {
    // Create session
    async create(sessionId, userData, ttl = 86400) { // 24 hours default
        const key = `session:${sessionId}`;
        return await cache.set(key, userData, ttl);
    },
    
    // Get session
    async get(sessionId) {
        const key = `session:${sessionId}`;
        return await cache.get(key);
    },
    
    // Update session
    async update(sessionId, userData) {
        const key = `session:${sessionId}`;
        const ttl = await cache.ttl(key);
        return await cache.set(key, userData, ttl > 0 ? ttl : 86400);
    },
    
    // Destroy session
    async destroy(sessionId) {
        const key = `session:${sessionId}`;
        return await cache.del(key);
    },
    
    // Extend session
    async extend(sessionId, ttl = 86400) {
        const key = `session:${sessionId}`;
        const session = await cache.get(key);
        if (session) {
            return await cache.set(key, session, ttl);
        }
        return false;
    }
};

// Rate limiting
const rateLimiter = {
    // Check rate limit
    async check(identifier, limit = 100, window = 900) { // 100 requests per 15 minutes default
        if (!isConnected) return { allowed: true, remaining: limit };
        
        const key = `rate:${identifier}`;
        const current = await cache.incr(key, window);
        
        return {
            allowed: current <= limit,
            remaining: Math.max(0, limit - current),
            reset: await cache.ttl(key)
        };
    },
    
    // Reset rate limit
    async reset(identifier) {
        const key = `rate:${identifier}`;
        return await cache.del(key);
    }
};

// Cache middleware
function cacheMiddleware(keyPrefix, ttl = 3600) {
    return async (req, res, next) => {
        if (!isConnected) {
            return next();
        }
        
        // Only cache GET requests
        if (req.method !== 'GET') {
            return next();
        }
        
        // Generate cache key
        const key = `${keyPrefix}:${req.originalUrl}`;
        
        try {
            // Check cache
            const cached = await cache.get(key);
            
            if (cached) {
                logger.debug(`Cache hit for ${key}`);
                return res.json(cached);
            }
            
            // Store original json method
            const originalJson = res.json;
            
            // Override json method to cache response
            res.json = function(data) {
                // Cache the response
                cache.set(key, data, ttl).catch(err => {
                    logger.error('Failed to cache response:', err);
                });
                
                // Send response
                originalJson.call(this, data);
            };
            
            next();
        } catch (error) {
            logger.error('Cache middleware error:', error);
            next();
        }
    };
}

// Invalidate cache middleware
function invalidateCache(patterns) {
    return async (req, res, next) => {
        if (!isConnected) {
            return next();
        }
        
        // Store original json method
        const originalJson = res.json;
        
        // Override json method to invalidate cache after successful response
        res.json = function(data) {
            // Only invalidate on successful responses
            if (res.statusCode >= 200 && res.statusCode < 300) {
                // Invalidate cache patterns
                for (const pattern of patterns) {
                    cache.clearPattern(pattern).catch(err => {
                        logger.error(`Failed to invalidate cache pattern ${pattern}:`, err);
                    });
                }
            }
            
            // Send response
            originalJson.call(this, data);
        };
        
        next();
    };
}

module.exports = {
    client,
    initializeRedis,
    cache,
    sessions,
    rateLimiter,
    cacheMiddleware,
    invalidateCache,
    isConnected: () => isConnected
};
