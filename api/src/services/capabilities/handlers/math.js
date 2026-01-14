/**
 * Math & Calculation Capability Handler
 * Provides mathematical operations, statistics, and conversions
 *
 * Capabilities:
 * - math.basic: Basic arithmetic (add, subtract, multiply, divide)
 * - math.percentage: Percentage calculations
 * - math.round: Rounding operations
 * - math.stats.sum: Sum of numbers
 * - math.stats.average: Average/mean
 * - math.stats.minmax: Min and max values
 * - math.stats.median: Median value
 * - math.convert.units: Unit conversions
 * - math.convert.currency: Currency conversion (rates)
 * - math.random: Random number generation
 * - math.financial.interest: Interest calculations
 * - math.financial.loan: Loan payment calculations
 */

const { logger } = require('../../../utils/logger');

class MathHandler {
  constructor() {
    this.capabilities = {
      'math.basic': this.basicMath.bind(this),
      'math.percentage': this.percentage.bind(this),
      'math.round': this.round.bind(this),
      'math.stats.sum': this.sum.bind(this),
      'math.stats.average': this.average.bind(this),
      'math.stats.minmax': this.minMax.bind(this),
      'math.stats.median': this.median.bind(this),
      'math.stats.stddev': this.stdDev.bind(this),
      'math.convert.units': this.convertUnits.bind(this),
      'math.random': this.random.bind(this),
      'math.financial.interest': this.calculateInterest.bind(this),
      'math.financial.loan': this.calculateLoan.bind(this),
      'math.financial.compound': this.compoundInterest.bind(this)
    };

    // Unit conversion factors (to base unit)
    this.unitConversions = {
      // Length (base: meters)
      length: {
        m: 1,
        km: 1000,
        cm: 0.01,
        mm: 0.001,
        mi: 1609.344,
        yd: 0.9144,
        ft: 0.3048,
        in: 0.0254
      },
      // Weight (base: grams)
      weight: {
        g: 1,
        kg: 1000,
        mg: 0.001,
        lb: 453.592,
        oz: 28.3495,
        ton: 907185
      },
      // Volume (base: liters)
      volume: {
        l: 1,
        ml: 0.001,
        gal: 3.78541,
        qt: 0.946353,
        pt: 0.473176,
        cup: 0.236588,
        floz: 0.0295735
      },
      // Temperature (special handling)
      temperature: {
        c: 'celsius',
        f: 'fahrenheit',
        k: 'kelvin'
      },
      // Time (base: seconds)
      time: {
        s: 1,
        ms: 0.001,
        min: 60,
        h: 3600,
        d: 86400,
        wk: 604800,
        mo: 2592000,
        yr: 31536000
      },
      // Data (base: bytes)
      data: {
        b: 1,
        kb: 1024,
        mb: 1048576,
        gb: 1073741824,
        tb: 1099511627776
      }
    };
  }

  async execute(capabilityKey, params, context = {}) {
    const handler = this.capabilities[capabilityKey];
    if (!handler) {
      throw new Error(`Unknown math capability: ${capabilityKey}`);
    }

    try {
      const result = await handler(params, context);
      return { success: true, ...result };
    } catch (error) {
      logger.error(`Math capability error [${capabilityKey}]:`, error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Basic arithmetic operations
   */
  async basicMath(params) {
    const { operation, a, b, numbers } = params;

    // Handle array of numbers
    if (numbers && Array.isArray(numbers)) {
      return this.arrayMath(operation, numbers);
    }

    if (a === undefined || b === undefined) {
      throw new Error('a and b values are required');
    }

    const numA = parseFloat(a);
    const numB = parseFloat(b);

    if (isNaN(numA) || isNaN(numB)) {
      throw new Error('a and b must be valid numbers');
    }

    let result;
    switch (operation?.toLowerCase()) {
      case 'add':
      case '+':
        result = numA + numB;
        break;
      case 'subtract':
      case '-':
        result = numA - numB;
        break;
      case 'multiply':
      case '*':
        result = numA * numB;
        break;
      case 'divide':
      case '/':
        if (numB === 0) throw new Error('Cannot divide by zero');
        result = numA / numB;
        break;
      case 'modulo':
      case 'mod':
      case '%':
        if (numB === 0) throw new Error('Cannot modulo by zero');
        result = numA % numB;
        break;
      case 'power':
      case 'pow':
      case '^':
        result = Math.pow(numA, numB);
        break;
      default:
        throw new Error(`Unknown operation: ${operation}`);
    }

    return { result, operation, a: numA, b: numB };
  }

  arrayMath(operation, numbers) {
    const nums = numbers.map(n => parseFloat(n)).filter(n => !isNaN(n));
    if (nums.length === 0) {
      throw new Error('No valid numbers provided');
    }

    let result;
    switch (operation?.toLowerCase()) {
      case 'add':
      case 'sum':
      case '+':
        result = nums.reduce((a, b) => a + b, 0);
        break;
      case 'multiply':
      case 'product':
      case '*':
        result = nums.reduce((a, b) => a * b, 1);
        break;
      default:
        throw new Error(`Operation ${operation} not supported for arrays`);
    }

    return { result, operation, numbers: nums };
  }

  /**
   * Percentage calculations
   */
  async percentage(params) {
    const { type, value, total, percentage, original } = params;

    switch (type?.toLowerCase()) {
      case 'of':
        // What is X% of Y?
        if (percentage === undefined || total === undefined) {
          throw new Error('percentage and total are required');
        }
        return {
          result: (parseFloat(percentage) / 100) * parseFloat(total),
          calculation: `${percentage}% of ${total}`
        };

      case 'is':
        // X is what % of Y?
        if (value === undefined || total === undefined) {
          throw new Error('value and total are required');
        }
        if (parseFloat(total) === 0) throw new Error('total cannot be zero');
        return {
          result: (parseFloat(value) / parseFloat(total)) * 100,
          calculation: `${value} is what % of ${total}`
        };

      case 'change':
        // Percentage change from X to Y
        if (original === undefined || value === undefined) {
          throw new Error('original and value are required');
        }
        if (parseFloat(original) === 0) throw new Error('original cannot be zero');
        const change = ((parseFloat(value) - parseFloat(original)) / parseFloat(original)) * 100;
        return {
          result: change,
          direction: change >= 0 ? 'increase' : 'decrease',
          calculation: `Change from ${original} to ${value}`
        };

      case 'add':
        // Add X% to Y
        if (percentage === undefined || value === undefined) {
          throw new Error('percentage and value are required');
        }
        return {
          result: parseFloat(value) * (1 + parseFloat(percentage) / 100),
          calculation: `${value} + ${percentage}%`
        };

      case 'subtract':
        // Subtract X% from Y
        if (percentage === undefined || value === undefined) {
          throw new Error('percentage and value are required');
        }
        return {
          result: parseFloat(value) * (1 - parseFloat(percentage) / 100),
          calculation: `${value} - ${percentage}%`
        };

      default:
        throw new Error(`Unknown percentage type: ${type}`);
    }
  }

  /**
   * Rounding operations
   */
  async round(params) {
    const { value, decimals = 0, mode = 'round' } = params;

    if (value === undefined) {
      throw new Error('value is required');
    }

    const num = parseFloat(value);
    if (isNaN(num)) {
      throw new Error('value must be a valid number');
    }

    const factor = Math.pow(10, decimals);
    let result;

    switch (mode.toLowerCase()) {
      case 'round':
        result = Math.round(num * factor) / factor;
        break;
      case 'floor':
      case 'down':
        result = Math.floor(num * factor) / factor;
        break;
      case 'ceil':
      case 'up':
        result = Math.ceil(num * factor) / factor;
        break;
      case 'trunc':
        result = Math.trunc(num * factor) / factor;
        break;
      default:
        throw new Error(`Unknown rounding mode: ${mode}`);
    }

    return { result, original: num, decimals, mode };
  }

  /**
   * Sum of numbers
   */
  async sum(params) {
    const { numbers } = params;

    if (!Array.isArray(numbers)) {
      throw new Error('numbers must be an array');
    }

    const nums = numbers.map(n => parseFloat(n)).filter(n => !isNaN(n));
    const result = nums.reduce((a, b) => a + b, 0);

    return { result, count: nums.length };
  }

  /**
   * Average/mean
   */
  async average(params) {
    const { numbers, type = 'mean' } = params;

    if (!Array.isArray(numbers)) {
      throw new Error('numbers must be an array');
    }

    const nums = numbers.map(n => parseFloat(n)).filter(n => !isNaN(n));
    if (nums.length === 0) {
      throw new Error('No valid numbers provided');
    }

    let result;
    switch (type.toLowerCase()) {
      case 'mean':
      case 'arithmetic':
        result = nums.reduce((a, b) => a + b, 0) / nums.length;
        break;
      case 'geometric':
        const product = nums.reduce((a, b) => a * b, 1);
        result = Math.pow(product, 1 / nums.length);
        break;
      case 'harmonic':
        const sumReciprocals = nums.reduce((a, b) => a + 1 / b, 0);
        result = nums.length / sumReciprocals;
        break;
      default:
        throw new Error(`Unknown average type: ${type}`);
    }

    return { result, type, count: nums.length };
  }

  /**
   * Min and max
   */
  async minMax(params) {
    const { numbers } = params;

    if (!Array.isArray(numbers)) {
      throw new Error('numbers must be an array');
    }

    const nums = numbers.map(n => parseFloat(n)).filter(n => !isNaN(n));
    if (nums.length === 0) {
      throw new Error('No valid numbers provided');
    }

    return {
      min: Math.min(...nums),
      max: Math.max(...nums),
      range: Math.max(...nums) - Math.min(...nums),
      count: nums.length
    };
  }

  /**
   * Median
   */
  async median(params) {
    const { numbers } = params;

    if (!Array.isArray(numbers)) {
      throw new Error('numbers must be an array');
    }

    const nums = numbers.map(n => parseFloat(n)).filter(n => !isNaN(n)).sort((a, b) => a - b);
    if (nums.length === 0) {
      throw new Error('No valid numbers provided');
    }

    const mid = Math.floor(nums.length / 2);
    const result = nums.length % 2 !== 0
      ? nums[mid]
      : (nums[mid - 1] + nums[mid]) / 2;

    return { result, count: nums.length };
  }

  /**
   * Standard deviation
   */
  async stdDev(params) {
    const { numbers, sample = true } = params;

    if (!Array.isArray(numbers)) {
      throw new Error('numbers must be an array');
    }

    const nums = numbers.map(n => parseFloat(n)).filter(n => !isNaN(n));
    if (nums.length < 2) {
      throw new Error('At least 2 numbers required');
    }

    const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
    const squaredDiffs = nums.map(n => Math.pow(n - mean, 2));
    const variance = squaredDiffs.reduce((a, b) => a + b, 0) / (sample ? nums.length - 1 : nums.length);
    const stdDev = Math.sqrt(variance);

    return {
      standardDeviation: stdDev,
      variance,
      mean,
      count: nums.length,
      type: sample ? 'sample' : 'population'
    };
  }

  /**
   * Unit conversion
   */
  async convertUnits(params) {
    const { value, from, to, category } = params;

    if (value === undefined) {
      throw new Error('value is required');
    }

    const num = parseFloat(value);
    if (isNaN(num)) {
      throw new Error('value must be a valid number');
    }

    const cat = category?.toLowerCase();

    // Temperature special handling
    if (cat === 'temperature') {
      return this.convertTemperature(num, from.toLowerCase(), to.toLowerCase());
    }

    const conversions = this.unitConversions[cat];
    if (!conversions) {
      throw new Error(`Unknown category: ${category}. Available: ${Object.keys(this.unitConversions).join(', ')}`);
    }

    const fromFactor = conversions[from.toLowerCase()];
    const toFactor = conversions[to.toLowerCase()];

    if (fromFactor === undefined) {
      throw new Error(`Unknown unit: ${from}`);
    }
    if (toFactor === undefined) {
      throw new Error(`Unknown unit: ${to}`);
    }

    // Convert to base unit, then to target
    const baseValue = num * fromFactor;
    const result = baseValue / toFactor;

    return { result, from, to, original: num };
  }

  convertTemperature(value, from, to) {
    let celsius;

    // Convert to Celsius first
    switch (from) {
      case 'c':
      case 'celsius':
        celsius = value;
        break;
      case 'f':
      case 'fahrenheit':
        celsius = (value - 32) * 5 / 9;
        break;
      case 'k':
      case 'kelvin':
        celsius = value - 273.15;
        break;
      default:
        throw new Error(`Unknown temperature unit: ${from}`);
    }

    // Convert from Celsius to target
    let result;
    switch (to) {
      case 'c':
      case 'celsius':
        result = celsius;
        break;
      case 'f':
      case 'fahrenheit':
        result = celsius * 9 / 5 + 32;
        break;
      case 'k':
      case 'kelvin':
        result = celsius + 273.15;
        break;
      default:
        throw new Error(`Unknown temperature unit: ${to}`);
    }

    return { result, from, to, original: value };
  }

  /**
   * Random number generation
   */
  async random(params) {
    const { min = 0, max = 100, count = 1, decimals = 0, unique = false } = params;

    const minNum = parseFloat(min);
    const maxNum = parseFloat(max);

    if (minNum >= maxNum) {
      throw new Error('min must be less than max');
    }

    const results = [];
    const maxAttempts = count * 10;
    let attempts = 0;

    while (results.length < count && attempts < maxAttempts) {
      const raw = Math.random() * (maxNum - minNum) + minNum;
      const value = decimals === 0 ? Math.floor(raw) : parseFloat(raw.toFixed(decimals));

      if (!unique || !results.includes(value)) {
        results.push(value);
      }
      attempts++;
    }

    return {
      result: count === 1 ? results[0] : results,
      count: results.length,
      min: minNum,
      max: maxNum
    };
  }

  /**
   * Simple interest calculation
   */
  async calculateInterest(params) {
    const { principal, rate, time, type = 'simple' } = params;

    const p = parseFloat(principal);
    const r = parseFloat(rate) / 100;
    const t = parseFloat(time);

    if (isNaN(p) || isNaN(r) || isNaN(t)) {
      throw new Error('principal, rate, and time must be valid numbers');
    }

    let interest, total;

    if (type === 'simple') {
      interest = p * r * t;
      total = p + interest;
    } else {
      throw new Error('Use math.financial.compound for compound interest');
    }

    return { interest, total, principal: p, rate: r * 100, time: t };
  }

  /**
   * Compound interest
   */
  async compoundInterest(params) {
    const { principal, rate, time, compounds = 12 } = params;

    const p = parseFloat(principal);
    const r = parseFloat(rate) / 100;
    const t = parseFloat(time);
    const n = parseFloat(compounds);

    if (isNaN(p) || isNaN(r) || isNaN(t) || isNaN(n)) {
      throw new Error('All parameters must be valid numbers');
    }

    const total = p * Math.pow(1 + r / n, n * t);
    const interest = total - p;

    return {
      total,
      interest,
      principal: p,
      rate: r * 100,
      time: t,
      compoundsPerYear: n
    };
  }

  /**
   * Loan payment calculation (PMT)
   */
  async calculateLoan(params) {
    const { principal, rate, months, type = 'payment' } = params;

    const p = parseFloat(principal);
    const annualRate = parseFloat(rate) / 100;
    const r = annualRate / 12;
    const n = parseFloat(months);

    if (isNaN(p) || isNaN(r) || isNaN(n)) {
      throw new Error('principal, rate, and months must be valid numbers');
    }

    // Monthly payment
    const payment = r === 0
      ? p / n
      : p * (r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);

    const totalPayment = payment * n;
    const totalInterest = totalPayment - p;

    return {
      monthlyPayment: payment,
      totalPayment,
      totalInterest,
      principal: p,
      annualRate: annualRate * 100,
      months: n
    };
  }
}

module.exports = new MathHandler();
