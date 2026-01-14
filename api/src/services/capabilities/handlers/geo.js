/**
 * Geo & Location Capability Handler
 * Geographic calculations and location utilities
 *
 * Capabilities:
 * - geo.distance: Calculate distance between coordinates
 * - geo.bounds: Check if point is within bounds
 * - geo.center: Find center point of coordinates
 * - geo.bearing: Calculate bearing between points
 * - geo.destination: Find destination from point, bearing, distance
 * - geo.validate: Validate coordinates
 * - geo.format: Format coordinates
 * - geo.country: Country code utilities
 */

const { logger } = require('../../../utils/logger');

class GeoHandler {
  constructor() {
    this.capabilities = {
      'geo.distance': this.calculateDistance.bind(this),
      'geo.bounds': this.checkBounds.bind(this),
      'geo.center': this.findCenter.bind(this),
      'geo.bearing': this.calculateBearing.bind(this),
      'geo.destination': this.findDestination.bind(this),
      'geo.validate': this.validateCoordinates.bind(this),
      'geo.format': this.formatCoordinates.bind(this),
      'geo.bbox': this.boundingBox.bind(this),
      'geo.nearby': this.findNearby.bind(this),
      'geo.country.info': this.countryInfo.bind(this)
    };

    this.EARTH_RADIUS_KM = 6371;
    this.EARTH_RADIUS_MI = 3959;

    // Basic country data
    this.countries = {
      'US': { name: 'United States', code: 'US', phoneCode: '+1', currency: 'USD' },
      'CA': { name: 'Canada', code: 'CA', phoneCode: '+1', currency: 'CAD' },
      'GB': { name: 'United Kingdom', code: 'GB', phoneCode: '+44', currency: 'GBP' },
      'DE': { name: 'Germany', code: 'DE', phoneCode: '+49', currency: 'EUR' },
      'FR': { name: 'France', code: 'FR', phoneCode: '+33', currency: 'EUR' },
      'JP': { name: 'Japan', code: 'JP', phoneCode: '+81', currency: 'JPY' },
      'AU': { name: 'Australia', code: 'AU', phoneCode: '+61', currency: 'AUD' },
      'BR': { name: 'Brazil', code: 'BR', phoneCode: '+55', currency: 'BRL' },
      'IN': { name: 'India', code: 'IN', phoneCode: '+91', currency: 'INR' },
      'CN': { name: 'China', code: 'CN', phoneCode: '+86', currency: 'CNY' },
      'MX': { name: 'Mexico', code: 'MX', phoneCode: '+52', currency: 'MXN' },
      'ES': { name: 'Spain', code: 'ES', phoneCode: '+34', currency: 'EUR' },
      'IT': { name: 'Italy', code: 'IT', phoneCode: '+39', currency: 'EUR' },
      'NL': { name: 'Netherlands', code: 'NL', phoneCode: '+31', currency: 'EUR' },
      'SE': { name: 'Sweden', code: 'SE', phoneCode: '+46', currency: 'SEK' },
      'CH': { name: 'Switzerland', code: 'CH', phoneCode: '+41', currency: 'CHF' },
      'KR': { name: 'South Korea', code: 'KR', phoneCode: '+82', currency: 'KRW' },
      'RU': { name: 'Russia', code: 'RU', phoneCode: '+7', currency: 'RUB' },
      'ZA': { name: 'South Africa', code: 'ZA', phoneCode: '+27', currency: 'ZAR' },
      'SG': { name: 'Singapore', code: 'SG', phoneCode: '+65', currency: 'SGD' }
    };
  }

  async execute(capabilityKey, params, context = {}) {
    const handler = this.capabilities[capabilityKey];
    if (!handler) {
      throw new Error(`Unknown geo capability: ${capabilityKey}`);
    }

    try {
      const result = await handler(params, context);
      return { success: true, ...result };
    } catch (error) {
      logger.error(`Geo capability error [${capabilityKey}]:`, error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Calculate distance between two points using Haversine formula
   */
  async calculateDistance(params) {
    const { lat1, lon1, lat2, lon2, unit = 'km' } = params;

    this.validateCoord(lat1, 'lat1');
    this.validateCoord(lon1, 'lon1');
    this.validateCoord(lat2, 'lat2');
    this.validateCoord(lon2, 'lon2');

    const R = unit === 'mi' ? this.EARTH_RADIUS_MI : this.EARTH_RADIUS_KM;
    const dLat = this.toRad(lat2 - lat1);
    const dLon = this.toRad(lon2 - lon1);

    const a = Math.sin(dLat / 2) ** 2 +
              Math.cos(this.toRad(lat1)) * Math.cos(this.toRad(lat2)) *
              Math.sin(dLon / 2) ** 2;

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c;

    return {
      distance: Math.round(distance * 100) / 100,
      unit,
      from: { lat: lat1, lon: lon1 },
      to: { lat: lat2, lon: lon2 }
    };
  }

  /**
   * Check if point is within bounding box
   */
  async checkBounds(params) {
    const { lat, lon, bounds } = params;

    this.validateCoord(lat, 'lat');
    this.validateCoord(lon, 'lon');

    if (!bounds || !bounds.north || !bounds.south || !bounds.east || !bounds.west) {
      throw new Error('bounds must include north, south, east, west');
    }

    const within = lat <= bounds.north &&
                   lat >= bounds.south &&
                   lon <= bounds.east &&
                   lon >= bounds.west;

    return {
      within,
      point: { lat, lon },
      bounds
    };
  }

  /**
   * Find center point of multiple coordinates
   */
  async findCenter(params) {
    const { points } = params;

    if (!Array.isArray(points) || points.length === 0) {
      throw new Error('points must be a non-empty array');
    }

    let totalX = 0, totalY = 0, totalZ = 0;

    points.forEach(p => {
      const lat = this.toRad(p.lat);
      const lon = this.toRad(p.lon);

      totalX += Math.cos(lat) * Math.cos(lon);
      totalY += Math.cos(lat) * Math.sin(lon);
      totalZ += Math.sin(lat);
    });

    const n = points.length;
    const avgX = totalX / n;
    const avgY = totalY / n;
    const avgZ = totalZ / n;

    const lon = Math.atan2(avgY, avgX);
    const hyp = Math.sqrt(avgX ** 2 + avgY ** 2);
    const lat = Math.atan2(avgZ, hyp);

    return {
      center: {
        lat: this.toDeg(lat),
        lon: this.toDeg(lon)
      },
      pointCount: n
    };
  }

  /**
   * Calculate bearing between two points
   */
  async calculateBearing(params) {
    const { lat1, lon1, lat2, lon2 } = params;

    this.validateCoord(lat1, 'lat1');
    this.validateCoord(lon1, 'lon1');
    this.validateCoord(lat2, 'lat2');
    this.validateCoord(lon2, 'lon2');

    const dLon = this.toRad(lon2 - lon1);
    const lat1Rad = this.toRad(lat1);
    const lat2Rad = this.toRad(lat2);

    const y = Math.sin(dLon) * Math.cos(lat2Rad);
    const x = Math.cos(lat1Rad) * Math.sin(lat2Rad) -
              Math.sin(lat1Rad) * Math.cos(lat2Rad) * Math.cos(dLon);

    let bearing = this.toDeg(Math.atan2(y, x));
    bearing = (bearing + 360) % 360;

    const direction = this.bearingToDirection(bearing);

    return {
      bearing: Math.round(bearing * 100) / 100,
      direction,
      from: { lat: lat1, lon: lon1 },
      to: { lat: lat2, lon: lon2 }
    };
  }

  /**
   * Find destination from point given bearing and distance
   */
  async findDestination(params) {
    const { lat, lon, bearing, distance, unit = 'km' } = params;

    this.validateCoord(lat, 'lat');
    this.validateCoord(lon, 'lon');

    const R = unit === 'mi' ? this.EARTH_RADIUS_MI : this.EARTH_RADIUS_KM;
    const d = distance / R;
    const brng = this.toRad(bearing);
    const lat1 = this.toRad(lat);
    const lon1 = this.toRad(lon);

    const lat2 = Math.asin(
      Math.sin(lat1) * Math.cos(d) +
      Math.cos(lat1) * Math.sin(d) * Math.cos(brng)
    );

    const lon2 = lon1 + Math.atan2(
      Math.sin(brng) * Math.sin(d) * Math.cos(lat1),
      Math.cos(d) - Math.sin(lat1) * Math.sin(lat2)
    );

    return {
      destination: {
        lat: this.toDeg(lat2),
        lon: this.toDeg(lon2)
      },
      origin: { lat, lon },
      bearing,
      distance,
      unit
    };
  }

  /**
   * Validate coordinates
   */
  async validateCoordinates(params) {
    const { lat, lon, points } = params;

    if (points && Array.isArray(points)) {
      const results = points.map((p, i) => ({
        index: i,
        valid: this.isValidLat(p.lat) && this.isValidLon(p.lon),
        lat: p.lat,
        lon: p.lon
      }));
      return { valid: results.every(r => r.valid), results };
    }

    const latValid = this.isValidLat(lat);
    const lonValid = this.isValidLon(lon);

    return {
      valid: latValid && lonValid,
      lat: { value: lat, valid: latValid, error: latValid ? null : 'Latitude must be between -90 and 90' },
      lon: { value: lon, valid: lonValid, error: lonValid ? null : 'Longitude must be between -180 and 180' }
    };
  }

  /**
   * Format coordinates
   */
  async formatCoordinates(params) {
    const { lat, lon, format = 'decimal' } = params;

    this.validateCoord(lat, 'lat');
    this.validateCoord(lon, 'lon');

    let result;
    switch (format) {
      case 'dms':
        result = `${this.toDMS(lat, true)}, ${this.toDMS(lon, false)}`;
        break;
      case 'dm':
        result = `${this.toDM(lat, true)}, ${this.toDM(lon, false)}`;
        break;
      case 'decimal':
      default:
        result = `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
    }

    return {
      formatted: result,
      decimal: { lat, lon },
      dms: {
        lat: this.toDMS(lat, true),
        lon: this.toDMS(lon, false)
      }
    };
  }

  /**
   * Calculate bounding box around point
   */
  async boundingBox(params) {
    const { lat, lon, radius, unit = 'km' } = params;

    this.validateCoord(lat, 'lat');
    this.validateCoord(lon, 'lon');

    const R = unit === 'mi' ? this.EARTH_RADIUS_MI : this.EARTH_RADIUS_KM;
    const latDelta = this.toDeg(radius / R);
    const lonDelta = this.toDeg(radius / (R * Math.cos(this.toRad(lat))));

    return {
      bounds: {
        north: lat + latDelta,
        south: lat - latDelta,
        east: lon + lonDelta,
        west: lon - lonDelta
      },
      center: { lat, lon },
      radius,
      unit
    };
  }

  /**
   * Find nearby points
   */
  async findNearby(params) {
    const { lat, lon, points, maxDistance, unit = 'km', limit = 10 } = params;

    this.validateCoord(lat, 'lat');
    this.validateCoord(lon, 'lon');

    if (!Array.isArray(points)) {
      throw new Error('points must be an array');
    }

    const results = await Promise.all(points.map(async (p, i) => {
      const distResult = await this.calculateDistance({
        lat1: lat, lon1: lon,
        lat2: p.lat, lon2: p.lon,
        unit
      });
      return {
        ...p,
        index: i,
        distance: distResult.distance
      };
    }));

    let filtered = results.sort((a, b) => a.distance - b.distance);

    if (maxDistance) {
      filtered = filtered.filter(p => p.distance <= maxDistance);
    }

    return {
      nearby: filtered.slice(0, limit),
      total: filtered.length,
      origin: { lat, lon },
      maxDistance,
      unit
    };
  }

  /**
   * Get country information
   */
  async countryInfo(params) {
    const { code } = params;

    if (!code) {
      return { countries: Object.values(this.countries) };
    }

    const country = this.countries[code.toUpperCase()];
    if (!country) {
      throw new Error(`Unknown country code: ${code}`);
    }

    return { country };
  }

  // Helper methods
  toRad(deg) {
    return deg * Math.PI / 180;
  }

  toDeg(rad) {
    return rad * 180 / Math.PI;
  }

  isValidLat(lat) {
    return typeof lat === 'number' && lat >= -90 && lat <= 90;
  }

  isValidLon(lon) {
    return typeof lon === 'number' && lon >= -180 && lon <= 180;
  }

  validateCoord(value, name) {
    if (typeof value !== 'number' || isNaN(value)) {
      throw new Error(`${name} must be a valid number`);
    }
  }

  toDMS(coord, isLat) {
    const direction = isLat ? (coord >= 0 ? 'N' : 'S') : (coord >= 0 ? 'E' : 'W');
    const abs = Math.abs(coord);
    const deg = Math.floor(abs);
    const minFloat = (abs - deg) * 60;
    const min = Math.floor(minFloat);
    const sec = ((minFloat - min) * 60).toFixed(2);
    return `${deg}° ${min}' ${sec}" ${direction}`;
  }

  toDM(coord, isLat) {
    const direction = isLat ? (coord >= 0 ? 'N' : 'S') : (coord >= 0 ? 'E' : 'W');
    const abs = Math.abs(coord);
    const deg = Math.floor(abs);
    const min = ((abs - deg) * 60).toFixed(4);
    return `${deg}° ${min}' ${direction}`;
  }

  bearingToDirection(bearing) {
    const directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
                        'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    const index = Math.round(bearing / 22.5) % 16;
    return directions[index];
  }
}

module.exports = new GeoHandler();
