/**
 * E-commerce Capability Handler
 * Shopping cart, pricing, and e-commerce utilities
 *
 * Capabilities:
 * - ecommerce.cart.calculate: Calculate cart totals
 * - ecommerce.cart.discount: Apply discounts
 * - ecommerce.price.format: Format prices
 * - ecommerce.price.convert: Currency conversion
 * - ecommerce.tax.calculate: Calculate taxes
 * - ecommerce.shipping.estimate: Estimate shipping
 * - ecommerce.inventory.check: Check inventory status
 * - ecommerce.sku.generate: Generate SKU codes
 * - ecommerce.order.number: Generate order numbers
 * - ecommerce.coupon.validate: Validate coupon codes
 */

const { logger } = require('../../../utils/logger');

class EcommerceHandler {
  constructor() {
    this.capabilities = {
      'ecommerce.cart.calculate': this.calculateCart.bind(this),
      'ecommerce.cart.discount': this.applyDiscount.bind(this),
      'ecommerce.price.format': this.formatPrice.bind(this),
      'ecommerce.price.convert': this.convertCurrency.bind(this),
      'ecommerce.tax.calculate': this.calculateTax.bind(this),
      'ecommerce.shipping.estimate': this.estimateShipping.bind(this),
      'ecommerce.shipping.rates': this.getShippingRates.bind(this),
      'ecommerce.inventory.check': this.checkInventory.bind(this),
      'ecommerce.inventory.status': this.inventoryStatus.bind(this),
      'ecommerce.sku.generate': this.generateSKU.bind(this),
      'ecommerce.order.number': this.generateOrderNumber.bind(this),
      'ecommerce.coupon.validate': this.validateCoupon.bind(this),
      'ecommerce.margin.calculate': this.calculateMargin.bind(this),
      'ecommerce.bundle.price': this.calculateBundlePrice.bind(this)
    };

    // Basic exchange rates (would use real API in production)
    this.exchangeRates = {
      USD: 1,
      EUR: 0.92,
      GBP: 0.79,
      CAD: 1.36,
      AUD: 1.53,
      JPY: 149.50,
      CNY: 7.24,
      INR: 83.12,
      MXN: 17.15,
      BRL: 4.97
    };

    // Basic tax rates by region
    this.taxRates = {
      US: { default: 0, CA: 0.0725, NY: 0.08, TX: 0.0625, FL: 0.06 },
      CA: { default: 0.05, ON: 0.13, QC: 0.14975, BC: 0.12, AB: 0.05 },
      GB: { default: 0.20 },
      DE: { default: 0.19 },
      FR: { default: 0.20 },
      AU: { default: 0.10 }
    };
  }

  async execute(capabilityKey, params, context = {}) {
    const handler = this.capabilities[capabilityKey];
    if (!handler) {
      throw new Error(`Unknown ecommerce capability: ${capabilityKey}`);
    }

    try {
      const result = await handler(params, context);
      return { success: true, ...result };
    } catch (error) {
      logger.error(`Ecommerce capability error [${capabilityKey}]:`, error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Calculate cart totals
   */
  async calculateCart(params) {
    const { items, currency = 'USD', includeItemTotals = true } = params;

    if (!Array.isArray(items) || items.length === 0) {
      throw new Error('items must be a non-empty array');
    }

    let subtotal = 0;
    const processedItems = items.map((item, index) => {
      const price = parseFloat(item.price) || 0;
      const quantity = parseInt(item.quantity) || 1;
      const itemTotal = price * quantity;
      subtotal += itemTotal;

      return includeItemTotals ? {
        ...item,
        index,
        price,
        quantity,
        total: Math.round(itemTotal * 100) / 100
      } : item;
    });

    const itemCount = items.reduce((sum, item) => sum + (parseInt(item.quantity) || 1), 0);

    return {
      items: processedItems,
      summary: {
        itemCount,
        uniqueItems: items.length,
        subtotal: Math.round(subtotal * 100) / 100,
        currency
      }
    };
  }

  /**
   * Apply discount to amount
   */
  async applyDiscount(params) {
    const { amount, discount, type = 'percentage', minPurchase = 0, maxDiscount } = params;

    if (typeof amount !== 'number' || amount < 0) {
      throw new Error('amount must be a positive number');
    }

    if (amount < minPurchase) {
      return {
        original: amount,
        discount: 0,
        final: amount,
        applied: false,
        reason: `Minimum purchase of ${minPurchase} required`
      };
    }

    let discountAmount;
    if (type === 'percentage') {
      discountAmount = amount * (parseFloat(discount) / 100);
    } else if (type === 'fixed') {
      discountAmount = parseFloat(discount);
    } else {
      throw new Error('type must be "percentage" or "fixed"');
    }

    // Apply max discount cap if specified
    if (maxDiscount && discountAmount > maxDiscount) {
      discountAmount = maxDiscount;
    }

    // Discount cannot exceed amount
    discountAmount = Math.min(discountAmount, amount);
    discountAmount = Math.round(discountAmount * 100) / 100;

    const final = Math.round((amount - discountAmount) * 100) / 100;

    return {
      original: amount,
      discount: discountAmount,
      final,
      applied: true,
      savings: discountAmount,
      savingsPercent: ((discountAmount / amount) * 100).toFixed(1) + '%'
    };
  }

  /**
   * Format price for display
   */
  async formatPrice(params) {
    const { amount, currency = 'USD', locale = 'en-US', showSymbol = true } = params;

    const num = parseFloat(amount);
    if (isNaN(num)) {
      throw new Error('amount must be a valid number');
    }

    const formatted = new Intl.NumberFormat(locale, {
      style: showSymbol ? 'currency' : 'decimal',
      currency: currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(num);

    return {
      formatted,
      amount: Math.round(num * 100) / 100,
      currency,
      locale
    };
  }

  /**
   * Convert between currencies
   */
  async convertCurrency(params) {
    const { amount, from = 'USD', to = 'EUR' } = params;

    const num = parseFloat(amount);
    if (isNaN(num)) {
      throw new Error('amount must be a valid number');
    }

    const fromRate = this.exchangeRates[from.toUpperCase()];
    const toRate = this.exchangeRates[to.toUpperCase()];

    if (!fromRate) throw new Error(`Unsupported currency: ${from}`);
    if (!toRate) throw new Error(`Unsupported currency: ${to}`);

    // Convert to USD first, then to target currency
    const inUSD = num / fromRate;
    const converted = inUSD * toRate;

    return {
      original: { amount: num, currency: from },
      converted: { amount: Math.round(converted * 100) / 100, currency: to },
      rate: toRate / fromRate,
      timestamp: new Date().toISOString()
    };
  }

  /**
   * Calculate tax
   */
  async calculateTax(params) {
    const { amount, country = 'US', region, rate, taxIncluded = false } = params;

    const num = parseFloat(amount);
    if (isNaN(num)) {
      throw new Error('amount must be a valid number');
    }

    // Determine tax rate
    let taxRate = rate;
    if (taxRate === undefined) {
      const countryRates = this.taxRates[country.toUpperCase()];
      if (countryRates) {
        taxRate = region && countryRates[region.toUpperCase()]
          ? countryRates[region.toUpperCase()]
          : countryRates.default;
      } else {
        taxRate = 0;
      }
    }

    let subtotal, tax, total;
    if (taxIncluded) {
      // Amount includes tax, calculate backwards
      subtotal = num / (1 + taxRate);
      tax = num - subtotal;
      total = num;
    } else {
      subtotal = num;
      tax = num * taxRate;
      total = num + tax;
    }

    return {
      subtotal: Math.round(subtotal * 100) / 100,
      tax: Math.round(tax * 100) / 100,
      total: Math.round(total * 100) / 100,
      taxRate,
      taxRatePercent: (taxRate * 100).toFixed(2) + '%',
      country,
      region
    };
  }

  /**
   * Estimate shipping cost
   */
  async estimateShipping(params) {
    const { weight, dimensions, origin, destination, method = 'standard' } = params;

    // Basic shipping calculation
    const weightKg = parseFloat(weight) || 1;

    // Calculate dimensional weight if dimensions provided
    let dimWeight = 0;
    if (dimensions) {
      const { length = 0, width = 0, height = 0 } = dimensions;
      dimWeight = (length * width * height) / 5000; // Standard dim factor
    }

    const billableWeight = Math.max(weightKg, dimWeight);

    // Base rates by method
    const rates = {
      economy: { base: 5.99, perKg: 0.50, days: '7-14' },
      standard: { base: 9.99, perKg: 1.00, days: '3-7' },
      express: { base: 19.99, perKg: 2.00, days: '1-3' },
      overnight: { base: 39.99, perKg: 4.00, days: '1' }
    };

    const rate = rates[method] || rates.standard;
    const cost = rate.base + (billableWeight * rate.perKg);

    return {
      method,
      cost: Math.round(cost * 100) / 100,
      currency: 'USD',
      billableWeight: Math.round(billableWeight * 100) / 100,
      actualWeight: weightKg,
      dimensionalWeight: dimWeight > 0 ? Math.round(dimWeight * 100) / 100 : null,
      estimatedDays: rate.days,
      origin,
      destination
    };
  }

  /**
   * Get all shipping rates
   */
  async getShippingRates(params) {
    const { weight, dimensions, origin, destination } = params;

    const methods = ['economy', 'standard', 'express', 'overnight'];
    const rates = await Promise.all(
      methods.map(method =>
        this.estimateShipping({ weight, dimensions, origin, destination, method })
      )
    );

    return {
      rates,
      cheapest: rates[0],
      fastest: rates[rates.length - 1],
      recommended: rates[1] // standard
    };
  }

  /**
   * Check inventory levels
   */
  async checkInventory(params) {
    const { items, lowStockThreshold = 10 } = params;

    if (!Array.isArray(items)) {
      throw new Error('items must be an array');
    }

    const results = items.map(item => {
      const quantity = parseInt(item.quantity) || 0;
      const requested = parseInt(item.requested) || 1;

      let status, available;
      if (quantity === 0) {
        status = 'out_of_stock';
        available = false;
      } else if (quantity < requested) {
        status = 'insufficient';
        available = false;
      } else if (quantity <= lowStockThreshold) {
        status = 'low_stock';
        available = true;
      } else {
        status = 'in_stock';
        available = true;
      }

      return {
        sku: item.sku,
        name: item.name,
        quantity,
        requested,
        status,
        available,
        shortfall: available ? 0 : requested - quantity
      };
    });

    const allAvailable = results.every(r => r.available);
    const outOfStock = results.filter(r => r.status === 'out_of_stock');
    const lowStock = results.filter(r => r.status === 'low_stock');

    return {
      items: results,
      summary: {
        allAvailable,
        totalItems: results.length,
        outOfStock: outOfStock.length,
        lowStock: lowStock.length,
        available: results.filter(r => r.available).length
      }
    };
  }

  /**
   * Get inventory status label
   */
  async inventoryStatus(params) {
    const { quantity, lowThreshold = 10, reorderPoint = 25 } = params;

    const qty = parseInt(quantity) || 0;

    let status, label, color, action;
    if (qty === 0) {
      status = 'out_of_stock';
      label = 'Out of Stock';
      color = 'red';
      action = 'reorder_urgent';
    } else if (qty <= lowThreshold) {
      status = 'low_stock';
      label = 'Low Stock';
      color = 'orange';
      action = 'reorder_soon';
    } else if (qty <= reorderPoint) {
      status = 'reorder_point';
      label = 'Reorder Point';
      color = 'yellow';
      action = 'consider_reorder';
    } else {
      status = 'in_stock';
      label = 'In Stock';
      color = 'green';
      action = 'none';
    }

    return {
      quantity: qty,
      status,
      label,
      color,
      action,
      thresholds: { lowThreshold, reorderPoint }
    };
  }

  /**
   * Generate SKU code
   */
  async generateSKU(params) {
    const { prefix = '', category, product, variant, random = false } = params;

    const parts = [prefix.toUpperCase()];

    if (category) {
      parts.push(this.slugify(category).substring(0, 3).toUpperCase());
    }

    if (product) {
      parts.push(this.slugify(product).substring(0, 6).toUpperCase());
    }

    if (variant) {
      parts.push(this.slugify(variant).substring(0, 4).toUpperCase());
    }

    if (random) {
      parts.push(Math.random().toString(36).substring(2, 6).toUpperCase());
    }

    const sku = parts.filter(p => p).join('-');

    return {
      sku,
      parts: {
        prefix: prefix || null,
        category: category || null,
        product: product || null,
        variant: variant || null
      }
    };
  }

  /**
   * Generate order number
   */
  async generateOrderNumber(params) {
    const { prefix = 'ORD', includeDate = true, length = 8 } = params;

    const parts = [prefix];

    if (includeDate) {
      const date = new Date();
      parts.push(
        date.getFullYear().toString().slice(-2) +
        String(date.getMonth() + 1).padStart(2, '0') +
        String(date.getDate()).padStart(2, '0')
      );
    }

    // Generate random alphanumeric string
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Excluding confusable characters
    let random = '';
    for (let i = 0; i < length; i++) {
      random += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    parts.push(random);

    const orderNumber = parts.join('-');

    return {
      orderNumber,
      timestamp: new Date().toISOString()
    };
  }

  /**
   * Validate coupon code
   */
  async validateCoupon(params) {
    const { code, coupons, cartTotal, currentDate } = params;

    if (!code) {
      return { valid: false, error: 'No coupon code provided' };
    }

    if (!Array.isArray(coupons)) {
      return { valid: false, error: 'Coupon list not provided' };
    }

    const coupon = coupons.find(c =>
      c.code && c.code.toUpperCase() === code.toUpperCase()
    );

    if (!coupon) {
      return { valid: false, error: 'Invalid coupon code' };
    }

    // Check expiration
    if (coupon.expiresAt) {
      const now = currentDate ? new Date(currentDate) : new Date();
      const expires = new Date(coupon.expiresAt);
      if (now > expires) {
        return { valid: false, error: 'Coupon has expired', coupon };
      }
    }

    // Check minimum purchase
    if (coupon.minPurchase && cartTotal < coupon.minPurchase) {
      return {
        valid: false,
        error: `Minimum purchase of ${coupon.minPurchase} required`,
        coupon
      };
    }

    // Check usage limit
    if (coupon.maxUses && coupon.usedCount >= coupon.maxUses) {
      return { valid: false, error: 'Coupon usage limit reached', coupon };
    }

    return {
      valid: true,
      coupon: {
        code: coupon.code,
        type: coupon.type || 'percentage',
        value: coupon.value,
        description: coupon.description
      }
    };
  }

  /**
   * Calculate profit margin
   */
  async calculateMargin(params) {
    const { cost, price, type = 'markup' } = params;

    const costNum = parseFloat(cost);
    const priceNum = parseFloat(price);

    if (isNaN(costNum) || isNaN(priceNum)) {
      throw new Error('cost and price must be valid numbers');
    }

    const profit = priceNum - costNum;
    const markup = costNum > 0 ? (profit / costNum) * 100 : 0;
    const margin = priceNum > 0 ? (profit / priceNum) * 100 : 0;

    return {
      cost: costNum,
      price: priceNum,
      profit: Math.round(profit * 100) / 100,
      markup: Math.round(markup * 100) / 100,
      markupPercent: markup.toFixed(2) + '%',
      margin: Math.round(margin * 100) / 100,
      marginPercent: margin.toFixed(2) + '%'
    };
  }

  /**
   * Calculate bundle price
   */
  async calculateBundlePrice(params) {
    const { items, discountPercent = 0, discountFixed = 0 } = params;

    if (!Array.isArray(items) || items.length === 0) {
      throw new Error('items must be a non-empty array');
    }

    const individualTotal = items.reduce((sum, item) => {
      return sum + (parseFloat(item.price) || 0) * (parseInt(item.quantity) || 1);
    }, 0);

    let bundlePrice = individualTotal;

    // Apply percentage discount first
    if (discountPercent > 0) {
      bundlePrice = bundlePrice * (1 - discountPercent / 100);
    }

    // Then apply fixed discount
    if (discountFixed > 0) {
      bundlePrice = bundlePrice - discountFixed;
    }

    bundlePrice = Math.max(0, bundlePrice);
    const savings = individualTotal - bundlePrice;

    return {
      items: items.map(item => ({
        name: item.name,
        price: parseFloat(item.price) || 0,
        quantity: parseInt(item.quantity) || 1
      })),
      individualTotal: Math.round(individualTotal * 100) / 100,
      bundlePrice: Math.round(bundlePrice * 100) / 100,
      savings: Math.round(savings * 100) / 100,
      savingsPercent: ((savings / individualTotal) * 100).toFixed(1) + '%',
      itemCount: items.reduce((sum, item) => sum + (parseInt(item.quantity) || 1), 0)
    };
  }

  // Helper methods
  slugify(text) {
    return text
      .toString()
      .toLowerCase()
      .trim()
      .replace(/\s+/g, '-')
      .replace(/[^\w-]+/g, '')
      .replace(/--+/g, '-');
  }
}

module.exports = new EcommerceHandler();
