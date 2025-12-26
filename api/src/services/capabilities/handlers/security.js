/**
 * Security Capability Handlers
 * Handles encryption, hashing, and security utilities
 */

const crypto = require('crypto');

class SecurityHandler {
  async execute(capabilityKey, params, context) {
    const handlers = {
      'security.hash.sha256': () => this.hashSHA256(params),
      'security.hash.sha512': () => this.hashSHA512(params),
      'security.hash.md5': () => this.hashMD5(params),
      'security.hash.bcrypt': () => this.hashBcrypt(params),
      'security.encrypt.aes': () => this.encryptAES(params, context),
      'security.decrypt.aes': () => this.decryptAES(params, context),
      'security.token.generate': () => this.generateToken(params),
      'security.token.jwt': () => this.generateJWT(params, context),
      'security.random': () => this.generateRandom(params),
      'security.uuid': () => this.generateUUID(params),
      'security.hmac': () => this.generateHMAC(params),
      'security.password.hash': () => this.hashPassword(params),
      'security.password.verify': () => this.verifyPassword(params)
    };

    const handler = handlers[capabilityKey];
    if (!handler) {
      throw new Error(`Unknown security capability: ${capabilityKey}`);
    }

    return await handler();
  }

  hashSHA256(params) {
    const { data, encoding = 'hex' } = params;
    if (!data) throw new Error('data is required');

    const hash = crypto.createHash('sha256').update(data).digest(encoding);

    return {
      algorithm: 'sha256',
      hash,
      encoding
    };
  }

  hashSHA512(params) {
    const { data, encoding = 'hex' } = params;
    if (!data) throw new Error('data is required');

    const hash = crypto.createHash('sha512').update(data).digest(encoding);

    return {
      algorithm: 'sha512',
      hash,
      encoding
    };
  }

  hashMD5(params) {
    const { data, encoding = 'hex' } = params;
    if (!data) throw new Error('data is required');

    const hash = crypto.createHash('md5').update(data).digest(encoding);

    return {
      algorithm: 'md5',
      hash,
      encoding,
      warning: 'MD5 is cryptographically broken and should not be used for security purposes'
    };
  }

  async hashBcrypt(params) {
    const { data, rounds = 10 } = params;
    if (!data) throw new Error('data is required');

    const bcrypt = require('bcryptjs');
    const salt = await bcrypt.genSalt(rounds);
    const hash = await bcrypt.hash(data, salt);

    return {
      algorithm: 'bcrypt',
      hash,
      rounds
    };
  }

  encryptAES(params, context) {
    const { data, key, iv } = params;
    if (!data) throw new Error('data is required');

    // Use provided key or generate one
    const encryptionKey = key ? Buffer.from(key, 'hex') : crypto.randomBytes(32);
    const initVector = iv ? Buffer.from(iv, 'hex') : crypto.randomBytes(16);

    const cipher = crypto.createCipheriv('aes-256-cbc', encryptionKey, initVector);
    let encrypted = cipher.update(data, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    return {
      algorithm: 'aes-256-cbc',
      ciphertext: encrypted,
      iv: initVector.toString('hex'),
      key: key ? undefined : encryptionKey.toString('hex'), // Only return key if we generated it
      note: key ? undefined : 'Store this key securely - it is required for decryption'
    };
  }

  decryptAES(params, context) {
    const { ciphertext, key, iv } = params;
    if (!ciphertext) throw new Error('ciphertext is required');
    if (!key) throw new Error('key is required');
    if (!iv) throw new Error('iv is required');

    try {
      const decipher = crypto.createDecipheriv(
        'aes-256-cbc',
        Buffer.from(key, 'hex'),
        Buffer.from(iv, 'hex')
      );
      let decrypted = decipher.update(ciphertext, 'hex', 'utf8');
      decrypted += decipher.final('utf8');

      return {
        algorithm: 'aes-256-cbc',
        plaintext: decrypted,
        success: true
      };
    } catch (error) {
      return {
        algorithm: 'aes-256-cbc',
        success: false,
        error: 'Decryption failed - invalid key, IV, or ciphertext'
      };
    }
  }

  generateToken(params) {
    const { length = 32, type = 'hex' } = params;

    let token;
    switch (type) {
      case 'hex':
        token = crypto.randomBytes(length / 2).toString('hex');
        break;
      case 'base64':
        token = crypto.randomBytes(length).toString('base64').slice(0, length);
        break;
      case 'alphanumeric':
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        token = Array.from(crypto.randomBytes(length))
          .map(byte => chars[byte % chars.length])
          .join('');
        break;
      case 'urlsafe':
        token = crypto.randomBytes(length)
          .toString('base64')
          .replace(/\+/g, '-')
          .replace(/\//g, '_')
          .replace(/=/g, '')
          .slice(0, length);
        break;
      default:
        token = crypto.randomBytes(length).toString('hex');
    }

    return {
      token,
      type,
      length: token.length
    };
  }

  generateJWT(params, context) {
    const { payload, expiresIn = '1h', algorithm = 'HS256' } = params;
    if (!payload) throw new Error('payload is required');

    const jwt = require('jsonwebtoken');

    // Use tool-specific secret or generate one
    const secret = context.jwtSecret || crypto.randomBytes(32).toString('hex');

    const token = jwt.sign(payload, secret, {
      expiresIn,
      algorithm
    });

    // Decode to get expiration
    const decoded = jwt.decode(token);

    return {
      token,
      algorithm,
      expiresAt: new Date(decoded.exp * 1000).toISOString(),
      issuedAt: new Date(decoded.iat * 1000).toISOString(),
      secret: context.jwtSecret ? undefined : secret,
      note: context.jwtSecret ? undefined : 'Store this secret securely - it is required for verification'
    };
  }

  generateRandom(params) {
    const { type = 'bytes', length = 16, min, max } = params;

    let result;
    switch (type) {
      case 'bytes':
        result = {
          value: crypto.randomBytes(length).toString('hex'),
          type: 'bytes',
          length
        };
        break;

      case 'integer':
        const range = (max || 100) - (min || 0);
        const randomInt = crypto.randomInt(range) + (min || 0);
        result = {
          value: randomInt,
          type: 'integer',
          min: min || 0,
          max: max || 100
        };
        break;

      case 'float':
        const randomFloat = crypto.randomBytes(4).readUInt32BE() / 0xFFFFFFFF;
        const scaledFloat = randomFloat * ((max || 1) - (min || 0)) + (min || 0);
        result = {
          value: scaledFloat,
          type: 'float',
          min: min || 0,
          max: max || 1
        };
        break;

      default:
        result = {
          value: crypto.randomBytes(length).toString('hex'),
          type: 'bytes',
          length
        };
    }

    return result;
  }

  generateUUID(params) {
    const { version = 4 } = params;
    const { v4: uuidv4, v1: uuidv1 } = require('uuid');

    let uuid;
    switch (version) {
      case 1:
        uuid = uuidv1();
        break;
      case 4:
      default:
        uuid = uuidv4();
        break;
    }

    return {
      uuid,
      version
    };
  }

  generateHMAC(params) {
    const { data, key, algorithm = 'sha256', encoding = 'hex' } = params;
    if (!data) throw new Error('data is required');
    if (!key) throw new Error('key is required');

    const hmac = crypto.createHmac(algorithm, key).update(data).digest(encoding);

    return {
      algorithm,
      hmac,
      encoding
    };
  }

  async hashPassword(params) {
    const { password, algorithm = 'bcrypt', rounds = 10 } = params;
    if (!password) throw new Error('password is required');

    if (algorithm === 'bcrypt') {
      const bcrypt = require('bcryptjs');
      const salt = await bcrypt.genSalt(rounds);
      const hash = await bcrypt.hash(password, salt);

      return {
        algorithm: 'bcrypt',
        hash,
        rounds
      };
    }

    if (algorithm === 'argon2') {
      // Fallback to bcrypt if argon2 not available
      const bcrypt = require('bcryptjs');
      const salt = await bcrypt.genSalt(rounds);
      const hash = await bcrypt.hash(password, salt);

      return {
        algorithm: 'bcrypt',
        hash,
        rounds,
        note: 'Argon2 not available, using bcrypt'
      };
    }

    if (algorithm === 'pbkdf2') {
      const salt = crypto.randomBytes(16);
      const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512');

      return {
        algorithm: 'pbkdf2',
        hash: hash.toString('hex'),
        salt: salt.toString('hex'),
        iterations: 100000
      };
    }

    throw new Error(`Unknown algorithm: ${algorithm}`);
  }

  async verifyPassword(params) {
    const { password, hash, algorithm = 'bcrypt', salt, iterations } = params;
    if (!password) throw new Error('password is required');
    if (!hash) throw new Error('hash is required');

    if (algorithm === 'bcrypt') {
      const bcrypt = require('bcryptjs');
      const valid = await bcrypt.compare(password, hash);

      return {
        valid,
        algorithm: 'bcrypt'
      };
    }

    if (algorithm === 'pbkdf2') {
      if (!salt) throw new Error('salt is required for PBKDF2');

      const derivedKey = crypto.pbkdf2Sync(
        password,
        Buffer.from(salt, 'hex'),
        iterations || 100000,
        64,
        'sha512'
      );

      const valid = derivedKey.toString('hex') === hash;

      return {
        valid,
        algorithm: 'pbkdf2'
      };
    }

    throw new Error(`Unknown algorithm: ${algorithm}`);
  }
}

module.exports = new SecurityHandler();
