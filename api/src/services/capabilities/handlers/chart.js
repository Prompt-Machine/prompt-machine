/**
 * Chart & Visualization Capability Handler
 * Generates chart data structures for frontend rendering
 *
 * Capabilities:
 * - chart.data.line: Prepare line chart data
 * - chart.data.bar: Prepare bar chart data
 * - chart.data.pie: Prepare pie chart data
 * - chart.data.scatter: Prepare scatter plot data
 * - chart.data.histogram: Generate histogram bins
 * - chart.transform.normalize: Normalize data to 0-100 range
 * - chart.transform.aggregate: Aggregate data by period
 * - chart.colors.palette: Generate color palettes
 */

const { logger } = require('../../../utils/logger');

class ChartHandler {
  constructor() {
    this.capabilities = {
      'chart.data.line': this.prepareLineChart.bind(this),
      'chart.data.bar': this.prepareBarChart.bind(this),
      'chart.data.pie': this.preparePieChart.bind(this),
      'chart.data.scatter': this.prepareScatterChart.bind(this),
      'chart.data.histogram': this.prepareHistogram.bind(this),
      'chart.data.area': this.prepareAreaChart.bind(this),
      'chart.transform.normalize': this.normalizeData.bind(this),
      'chart.transform.aggregate': this.aggregateData.bind(this),
      'chart.transform.cumulative': this.cumulativeData.bind(this),
      'chart.colors.palette': this.generatePalette.bind(this),
      'chart.colors.gradient': this.generateGradient.bind(this),
      'chart.stats.trend': this.calculateTrend.bind(this)
    };

    this.defaultColors = [
      '#6366F1', '#8B5CF6', '#EC4899', '#EF4444', '#F97316',
      '#F59E0B', '#84CC16', '#22C55E', '#14B8A6', '#06B6D4',
      '#3B82F6', '#6366F1'
    ];
  }

  async execute(capabilityKey, params, context = {}) {
    const handler = this.capabilities[capabilityKey];
    if (!handler) {
      throw new Error(`Unknown chart capability: ${capabilityKey}`);
    }

    try {
      const result = await handler(params, context);
      return { success: true, ...result };
    } catch (error) {
      logger.error(`Chart capability error [${capabilityKey}]:`, error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Prepare line chart data
   */
  async prepareLineChart(params) {
    const { data, xKey, yKeys, labels, colors, smooth = false } = params;

    if (!Array.isArray(data)) {
      throw new Error('data must be an array');
    }

    const series = (Array.isArray(yKeys) ? yKeys : [yKeys]).map((key, i) => ({
      name: labels?.[i] || key,
      data: data.map(d => ({
        x: d[xKey],
        y: parseFloat(d[key]) || 0
      })),
      color: colors?.[i] || this.defaultColors[i % this.defaultColors.length],
      smooth
    }));

    return {
      type: 'line',
      series,
      xAxis: { data: data.map(d => d[xKey]) },
      config: { smooth }
    };
  }

  /**
   * Prepare bar chart data
   */
  async prepareBarChart(params) {
    const { data, labelKey, valueKey, valueKeys, colors, horizontal = false, stacked = false } = params;

    if (!Array.isArray(data)) {
      throw new Error('data must be an array');
    }

    const labels = data.map(d => d[labelKey]);
    let series;

    if (valueKeys && Array.isArray(valueKeys)) {
      // Multiple series
      series = valueKeys.map((key, i) => ({
        name: key,
        data: data.map(d => parseFloat(d[key]) || 0),
        color: colors?.[i] || this.defaultColors[i % this.defaultColors.length]
      }));
    } else {
      // Single series
      series = [{
        name: valueKey,
        data: data.map(d => parseFloat(d[valueKey]) || 0),
        color: colors?.[0] || this.defaultColors[0]
      }];
    }

    return {
      type: horizontal ? 'horizontalBar' : 'bar',
      labels,
      series,
      config: { stacked, horizontal }
    };
  }

  /**
   * Prepare pie chart data
   */
  async preparePieChart(params) {
    const { data, labelKey, valueKey, colors, donut = false } = params;

    if (!Array.isArray(data)) {
      throw new Error('data must be an array');
    }

    const total = data.reduce((sum, d) => sum + (parseFloat(d[valueKey]) || 0), 0);

    const segments = data.map((d, i) => {
      const value = parseFloat(d[valueKey]) || 0;
      return {
        label: d[labelKey],
        value,
        percentage: total > 0 ? (value / total * 100).toFixed(1) : 0,
        color: colors?.[i] || this.defaultColors[i % this.defaultColors.length]
      };
    });

    return {
      type: donut ? 'donut' : 'pie',
      segments,
      total,
      config: { donut }
    };
  }

  /**
   * Prepare scatter plot data
   */
  async prepareScatterChart(params) {
    const { data, xKey, yKey, sizeKey, colorKey, groupKey } = params;

    if (!Array.isArray(data)) {
      throw new Error('data must be an array');
    }

    let series;
    if (groupKey) {
      // Group data by category
      const groups = {};
      data.forEach(d => {
        const group = d[groupKey] || 'default';
        if (!groups[group]) groups[group] = [];
        groups[group].push(d);
      });

      series = Object.entries(groups).map(([name, items], i) => ({
        name,
        data: items.map(d => ({
          x: parseFloat(d[xKey]) || 0,
          y: parseFloat(d[yKey]) || 0,
          size: sizeKey ? parseFloat(d[sizeKey]) || 5 : 5
        })),
        color: this.defaultColors[i % this.defaultColors.length]
      }));
    } else {
      series = [{
        name: 'data',
        data: data.map(d => ({
          x: parseFloat(d[xKey]) || 0,
          y: parseFloat(d[yKey]) || 0,
          size: sizeKey ? parseFloat(d[sizeKey]) || 5 : 5
        })),
        color: this.defaultColors[0]
      }];
    }

    return { type: 'scatter', series };
  }

  /**
   * Generate histogram from data
   */
  async prepareHistogram(params) {
    const { data, valueKey, bins = 10, minValue, maxValue } = params;

    if (!Array.isArray(data)) {
      throw new Error('data must be an array');
    }

    const values = data.map(d => parseFloat(d[valueKey] ?? d) || 0).filter(v => !isNaN(v));
    if (values.length === 0) {
      return { type: 'histogram', bins: [], stats: {} };
    }

    const min = minValue ?? Math.min(...values);
    const max = maxValue ?? Math.max(...values);
    const binWidth = (max - min) / bins;

    const histogram = Array(bins).fill(0).map((_, i) => ({
      binStart: min + i * binWidth,
      binEnd: min + (i + 1) * binWidth,
      count: 0,
      label: `${(min + i * binWidth).toFixed(1)} - ${(min + (i + 1) * binWidth).toFixed(1)}`
    }));

    values.forEach(v => {
      let binIndex = Math.floor((v - min) / binWidth);
      if (binIndex >= bins) binIndex = bins - 1;
      if (binIndex < 0) binIndex = 0;
      histogram[binIndex].count++;
    });

    return {
      type: 'histogram',
      bins: histogram,
      stats: {
        count: values.length,
        min,
        max,
        binWidth
      }
    };
  }

  /**
   * Prepare area chart data
   */
  async prepareAreaChart(params) {
    const { data, xKey, yKeys, labels, colors, stacked = false, fill = 0.3 } = params;

    const lineData = await this.prepareLineChart({ data, xKey, yKeys, labels, colors });

    return {
      ...lineData,
      type: 'area',
      config: { stacked, fill }
    };
  }

  /**
   * Normalize data to 0-100 range
   */
  async normalizeData(params) {
    const { data, valueKey, targetMin = 0, targetMax = 100 } = params;

    if (!Array.isArray(data)) {
      throw new Error('data must be an array');
    }

    const values = data.map(d => parseFloat(d[valueKey] ?? d) || 0);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;

    const normalized = data.map((d, i) => {
      const original = values[i];
      const norm = ((original - min) / range) * (targetMax - targetMin) + targetMin;
      return typeof d === 'object' ? { ...d, [valueKey + '_normalized']: norm } : norm;
    });

    return {
      data: normalized,
      originalMin: min,
      originalMax: max,
      targetMin,
      targetMax
    };
  }

  /**
   * Aggregate data by time period
   */
  async aggregateData(params) {
    const { data, dateKey, valueKey, period = 'day', aggregation = 'sum' } = params;

    if (!Array.isArray(data)) {
      throw new Error('data must be an array');
    }

    const groups = {};
    data.forEach(d => {
      const date = new Date(d[dateKey]);
      let key;

      switch (period) {
        case 'hour':
          key = `${date.toISOString().slice(0, 13)}:00`;
          break;
        case 'day':
          key = date.toISOString().slice(0, 10);
          break;
        case 'week':
          const weekStart = new Date(date);
          weekStart.setDate(date.getDate() - date.getDay());
          key = weekStart.toISOString().slice(0, 10);
          break;
        case 'month':
          key = date.toISOString().slice(0, 7);
          break;
        case 'year':
          key = date.getFullYear().toString();
          break;
        default:
          key = date.toISOString().slice(0, 10);
      }

      if (!groups[key]) groups[key] = [];
      groups[key].push(parseFloat(d[valueKey]) || 0);
    });

    const aggregated = Object.entries(groups).map(([period, values]) => {
      let value;
      switch (aggregation) {
        case 'sum':
          value = values.reduce((a, b) => a + b, 0);
          break;
        case 'avg':
        case 'average':
          value = values.reduce((a, b) => a + b, 0) / values.length;
          break;
        case 'count':
          value = values.length;
          break;
        case 'min':
          value = Math.min(...values);
          break;
        case 'max':
          value = Math.max(...values);
          break;
        default:
          value = values.reduce((a, b) => a + b, 0);
      }
      return { period, value, count: values.length };
    }).sort((a, b) => a.period.localeCompare(b.period));

    return { data: aggregated, period, aggregation };
  }

  /**
   * Convert to cumulative data
   */
  async cumulativeData(params) {
    const { data, valueKey } = params;

    if (!Array.isArray(data)) {
      throw new Error('data must be an array');
    }

    let cumulative = 0;
    const result = data.map(d => {
      const value = parseFloat(d[valueKey] ?? d) || 0;
      cumulative += value;
      return typeof d === 'object'
        ? { ...d, [valueKey + '_cumulative']: cumulative }
        : cumulative;
    });

    return { data: result, total: cumulative };
  }

  /**
   * Generate color palette
   */
  async generatePalette(params) {
    const { count = 5, type = 'categorical', baseColor } = params;

    let colors;
    switch (type) {
      case 'categorical':
        colors = this.defaultColors.slice(0, count);
        while (colors.length < count) {
          colors.push(this.randomColor());
        }
        break;

      case 'sequential':
        colors = this.generateSequential(baseColor || '#6366F1', count);
        break;

      case 'diverging':
        colors = this.generateDiverging(count);
        break;

      default:
        colors = this.defaultColors.slice(0, count);
    }

    return { colors, count, type };
  }

  /**
   * Generate gradient colors
   */
  async generateGradient(params) {
    const { startColor = '#6366F1', endColor = '#EC4899', steps = 5 } = params;

    const start = this.hexToRgb(startColor);
    const end = this.hexToRgb(endColor);

    const colors = [];
    for (let i = 0; i < steps; i++) {
      const ratio = i / (steps - 1);
      const r = Math.round(start.r + (end.r - start.r) * ratio);
      const g = Math.round(start.g + (end.g - start.g) * ratio);
      const b = Math.round(start.b + (end.b - start.b) * ratio);
      colors.push(this.rgbToHex(r, g, b));
    }

    return { colors, startColor, endColor };
  }

  /**
   * Calculate trend line
   */
  async calculateTrend(params) {
    const { data, xKey, yKey } = params;

    if (!Array.isArray(data) || data.length < 2) {
      throw new Error('data must be an array with at least 2 points');
    }

    // Simple linear regression
    const n = data.length;
    const points = data.map((d, i) => ({
      x: xKey ? parseFloat(d[xKey]) || i : i,
      y: parseFloat(d[yKey] ?? d) || 0
    }));

    const sumX = points.reduce((s, p) => s + p.x, 0);
    const sumY = points.reduce((s, p) => s + p.y, 0);
    const sumXY = points.reduce((s, p) => s + p.x * p.y, 0);
    const sumX2 = points.reduce((s, p) => s + p.x * p.x, 0);

    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;

    const trendLine = points.map(p => ({
      x: p.x,
      y: slope * p.x + intercept
    }));

    const direction = slope > 0.01 ? 'increasing' : slope < -0.01 ? 'decreasing' : 'stable';

    return {
      slope,
      intercept,
      direction,
      trendLine,
      equation: `y = ${slope.toFixed(4)}x + ${intercept.toFixed(4)}`
    };
  }

  // Helper methods
  hexToRgb(hex) {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
      r: parseInt(result[1], 16),
      g: parseInt(result[2], 16),
      b: parseInt(result[3], 16)
    } : { r: 0, g: 0, b: 0 };
  }

  rgbToHex(r, g, b) {
    return '#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('');
  }

  randomColor() {
    return '#' + Math.floor(Math.random() * 16777215).toString(16).padStart(6, '0');
  }

  generateSequential(baseColor, count) {
    const base = this.hexToRgb(baseColor);
    return Array(count).fill(0).map((_, i) => {
      const factor = 0.3 + (i / count) * 0.7;
      return this.rgbToHex(
        Math.round(255 - (255 - base.r) * factor),
        Math.round(255 - (255 - base.g) * factor),
        Math.round(255 - (255 - base.b) * factor)
      );
    });
  }

  generateDiverging(count) {
    const mid = Math.floor(count / 2);
    const blues = this.generateSequential('#3B82F6', mid).reverse();
    const reds = this.generateSequential('#EF4444', count - mid);
    return [...blues, ...reds];
  }
}

module.exports = new ChartHandler();
