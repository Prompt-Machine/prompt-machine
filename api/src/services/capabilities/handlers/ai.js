/**
 * AI Capability Handlers
 * Handles AI text generation, image processing, and embeddings
 */

const Anthropic = require('@anthropic-ai/sdk');
const OpenAI = require('openai');

class AIHandler {
  constructor() {
    this.anthropic = null;
    this.openai = null;
  }

  getAnthropicClient() {
    if (!this.anthropic && process.env.ANTHROPIC_API_KEY) {
      this.anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    }
    return this.anthropic;
  }

  getOpenAIClient() {
    if (!this.openai && process.env.OPENAI_API_KEY) {
      this.openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    }
    return this.openai;
  }

  async execute(capabilityKey, params, context) {
    const handlers = {
      'ai.text.generate': () => this.generateText(params, context),
      'ai.text.summarize': () => this.summarizeText(params, context),
      'ai.text.analyze': () => this.analyzeText(params, context),
      'ai.text.translate': () => this.translateText(params, context),
      'ai.text.sentiment': () => this.analyzeSentiment(params, context),
      'ai.text.extract': () => this.extractEntities(params, context),
      'ai.text.classify': () => this.classifyText(params, context),
      'ai.image.analyze': () => this.analyzeImage(params, context),
      'ai.image.describe': () => this.describeImage(params, context),
      'ai.embedding.create': () => this.createEmbedding(params, context),
      'ai.embedding.similarity': () => this.calculateSimilarity(params, context),
      'ai.moderation': () => this.moderateContent(params, context)
    };

    const handler = handlers[capabilityKey];
    if (!handler) {
      throw new Error(`Unknown AI capability: ${capabilityKey}`);
    }

    return await handler();
  }

  async generateText(params, context) {
    const { prompt, model = 'claude', maxTokens = 1024, temperature = 0.7, systemPrompt } = params;
    if (!prompt) throw new Error('prompt is required');

    if (model.startsWith('claude') || model === 'claude') {
      return await this.generateWithClaude(prompt, { maxTokens, temperature, systemPrompt });
    }

    if (model.startsWith('gpt') || model === 'openai') {
      return await this.generateWithOpenAI(prompt, { maxTokens, temperature, systemPrompt });
    }

    // Default to Claude
    return await this.generateWithClaude(prompt, { maxTokens, temperature, systemPrompt });
  }

  async generateWithClaude(prompt, options) {
    const client = this.getAnthropicClient();
    if (!client) {
      throw new Error('Anthropic API key not configured');
    }

    const messages = [{ role: 'user', content: prompt }];

    const response = await client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: options.maxTokens,
      system: options.systemPrompt || undefined,
      messages
    });

    return {
      text: response.content[0].text,
      model: response.model,
      usage: {
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens
      },
      stopReason: response.stop_reason
    };
  }

  async generateWithOpenAI(prompt, options) {
    const client = this.getOpenAIClient();
    if (!client) {
      throw new Error('OpenAI API key not configured');
    }

    const messages = [];
    if (options.systemPrompt) {
      messages.push({ role: 'system', content: options.systemPrompt });
    }
    messages.push({ role: 'user', content: prompt });

    const response = await client.chat.completions.create({
      model: 'gpt-4o',
      max_tokens: options.maxTokens,
      temperature: options.temperature,
      messages
    });

    return {
      text: response.choices[0].message.content,
      model: response.model,
      usage: {
        inputTokens: response.usage.prompt_tokens,
        outputTokens: response.usage.completion_tokens
      },
      stopReason: response.choices[0].finish_reason
    };
  }

  async summarizeText(params, context) {
    const { text, length = 'medium', format = 'paragraph' } = params;
    if (!text) throw new Error('text is required');

    const lengthInstructions = {
      short: 'in 1-2 sentences',
      medium: 'in a brief paragraph (3-5 sentences)',
      long: 'in a detailed summary (2-3 paragraphs)'
    };

    const formatInstructions = {
      paragraph: 'as flowing prose',
      bullets: 'as bullet points',
      numbered: 'as a numbered list'
    };

    const prompt = `Summarize the following text ${lengthInstructions[length]} ${formatInstructions[format]}:

${text}`;

    const result = await this.generateText({ prompt, maxTokens: 500 }, context);

    return {
      summary: result.text,
      originalLength: text.length,
      summaryLength: result.text.length,
      compressionRatio: (result.text.length / text.length).toFixed(2),
      usage: result.usage
    };
  }

  async analyzeText(params, context) {
    const { text, aspects = ['sentiment', 'topics', 'entities'] } = params;
    if (!text) throw new Error('text is required');

    const prompt = `Analyze the following text and provide a JSON response with these aspects: ${aspects.join(', ')}.

Text: "${text}"

Respond with valid JSON only, structured like:
{
  "sentiment": { "label": "positive/negative/neutral", "score": 0.0-1.0 },
  "topics": ["topic1", "topic2"],
  "entities": [{ "text": "entity", "type": "PERSON/ORG/LOCATION/etc" }],
  "summary": "brief summary"
}`;

    const result = await this.generateText({
      prompt,
      maxTokens: 500,
      systemPrompt: 'You are a text analysis expert. Respond only with valid JSON.'
    }, context);

    try {
      const analysis = JSON.parse(result.text);
      return {
        analysis,
        usage: result.usage
      };
    } catch (e) {
      return {
        analysis: { raw: result.text },
        error: 'Failed to parse structured response',
        usage: result.usage
      };
    }
  }

  async translateText(params, context) {
    const { text, targetLanguage, sourceLanguage = 'auto' } = params;
    if (!text) throw new Error('text is required');
    if (!targetLanguage) throw new Error('targetLanguage is required');

    const prompt = `Translate the following text ${sourceLanguage !== 'auto' ? `from ${sourceLanguage}` : ''} to ${targetLanguage}. Respond with only the translation, no explanations:

${text}`;

    const result = await this.generateText({ prompt, maxTokens: 2000 }, context);

    return {
      translation: result.text,
      targetLanguage,
      sourceLanguage: sourceLanguage === 'auto' ? 'detected' : sourceLanguage,
      usage: result.usage
    };
  }

  async analyzeSentiment(params, context) {
    const { text, detailed = false } = params;
    if (!text) throw new Error('text is required');

    const prompt = detailed
      ? `Analyze the sentiment of this text in detail. Provide:
1. Overall sentiment (positive/negative/neutral/mixed)
2. Confidence score (0-1)
3. Emotional tones detected
4. Key phrases that indicate sentiment

Text: "${text}"

Respond with valid JSON only.`
      : `Analyze the sentiment of this text and respond with JSON containing "sentiment" (positive/negative/neutral) and "score" (0-1):

"${text}"`;

    const result = await this.generateText({
      prompt,
      maxTokens: 300,
      systemPrompt: 'You are a sentiment analysis expert. Respond only with valid JSON.'
    }, context);

    try {
      const sentiment = JSON.parse(result.text);
      return {
        ...sentiment,
        usage: result.usage
      };
    } catch (e) {
      return {
        sentiment: 'unknown',
        raw: result.text,
        usage: result.usage
      };
    }
  }

  async extractEntities(params, context) {
    const { text, entityTypes = ['PERSON', 'ORG', 'LOCATION', 'DATE', 'MONEY'] } = params;
    if (!text) throw new Error('text is required');

    const prompt = `Extract named entities from this text. Look for these types: ${entityTypes.join(', ')}.

Text: "${text}"

Respond with valid JSON array of entities:
[{ "text": "entity text", "type": "TYPE", "startIndex": 0, "endIndex": 10 }]`;

    const result = await this.generateText({
      prompt,
      maxTokens: 500,
      systemPrompt: 'You are a named entity recognition expert. Respond only with valid JSON array.'
    }, context);

    try {
      const entities = JSON.parse(result.text);
      return {
        entities,
        count: entities.length,
        usage: result.usage
      };
    } catch (e) {
      return {
        entities: [],
        raw: result.text,
        error: 'Failed to parse entities',
        usage: result.usage
      };
    }
  }

  async classifyText(params, context) {
    const { text, categories, multiLabel = false } = params;
    if (!text) throw new Error('text is required');
    if (!categories || !Array.isArray(categories)) throw new Error('categories array is required');

    const prompt = `Classify the following text into ${multiLabel ? 'one or more of' : 'exactly one of'} these categories: ${categories.join(', ')}.

Text: "${text}"

Respond with valid JSON:
{
  "category": "${multiLabel ? 'categories' : 'category'}",
  "confidence": 0.0-1.0,
  "explanation": "brief reason"
}`;

    const result = await this.generateText({
      prompt,
      maxTokens: 200,
      systemPrompt: 'You are a text classification expert. Respond only with valid JSON.'
    }, context);

    try {
      const classification = JSON.parse(result.text);
      return {
        ...classification,
        usage: result.usage
      };
    } catch (e) {
      return {
        category: 'unknown',
        raw: result.text,
        usage: result.usage
      };
    }
  }

  async analyzeImage(params, context) {
    const { imageUrl, imageBase64, aspects = ['content', 'objects', 'text'] } = params;
    if (!imageUrl && !imageBase64) throw new Error('imageUrl or imageBase64 is required');

    const client = this.getAnthropicClient();
    if (!client) {
      throw new Error('Anthropic API key not configured');
    }

    const content = [];

    if (imageBase64) {
      content.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: params.mediaType || 'image/png',
          data: imageBase64
        }
      });
    } else {
      content.push({
        type: 'image',
        source: {
          type: 'url',
          url: imageUrl
        }
      });
    }

    content.push({
      type: 'text',
      text: `Analyze this image and provide information about: ${aspects.join(', ')}. Respond with valid JSON.`
    });

    const response = await client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 1024,
      messages: [{ role: 'user', content }]
    });

    try {
      const analysis = JSON.parse(response.content[0].text);
      return {
        analysis,
        usage: {
          inputTokens: response.usage.input_tokens,
          outputTokens: response.usage.output_tokens
        }
      };
    } catch (e) {
      return {
        description: response.content[0].text,
        usage: {
          inputTokens: response.usage.input_tokens,
          outputTokens: response.usage.output_tokens
        }
      };
    }
  }

  async describeImage(params, context) {
    const { imageUrl, imageBase64, detail = 'medium' } = params;

    const detailPrompts = {
      brief: 'Describe this image in one sentence.',
      medium: 'Describe this image in detail, covering the main subjects, setting, and any notable elements.',
      detailed: 'Provide a comprehensive description of this image, including all visible elements, colors, composition, mood, and any text present.'
    };

    const result = await this.analyzeImage({
      imageUrl,
      imageBase64,
      mediaType: params.mediaType,
      aspects: [detailPrompts[detail] || detailPrompts.medium]
    }, context);

    return {
      description: result.description || result.analysis?.description,
      usage: result.usage
    };
  }

  async createEmbedding(params, context) {
    const { text, texts, model = 'openai' } = params;
    if (!text && !texts) throw new Error('text or texts is required');

    const client = this.getOpenAIClient();
    if (!client) {
      throw new Error('OpenAI API key not configured for embeddings');
    }

    const input = texts || [text];

    const response = await client.embeddings.create({
      model: 'text-embedding-3-small',
      input
    });

    return {
      embeddings: response.data.map(d => d.embedding),
      model: response.model,
      dimensions: response.data[0].embedding.length,
      usage: {
        totalTokens: response.usage.total_tokens
      }
    };
  }

  async calculateSimilarity(params, context) {
    const { text1, text2, embedding1, embedding2 } = params;

    let emb1 = embedding1;
    let emb2 = embedding2;

    // Generate embeddings if text provided
    if (text1 && text2) {
      const result = await this.createEmbedding({ texts: [text1, text2] }, context);
      emb1 = result.embeddings[0];
      emb2 = result.embeddings[1];
    }

    if (!emb1 || !emb2) {
      throw new Error('Either text1/text2 or embedding1/embedding2 are required');
    }

    // Calculate cosine similarity
    const dotProduct = emb1.reduce((sum, val, i) => sum + val * emb2[i], 0);
    const norm1 = Math.sqrt(emb1.reduce((sum, val) => sum + val * val, 0));
    const norm2 = Math.sqrt(emb2.reduce((sum, val) => sum + val * val, 0));
    const similarity = dotProduct / (norm1 * norm2);

    return {
      similarity,
      similarityPercent: (similarity * 100).toFixed(2) + '%',
      interpretation: this.interpretSimilarity(similarity)
    };
  }

  interpretSimilarity(score) {
    if (score > 0.9) return 'Very similar / Near identical';
    if (score > 0.8) return 'Highly similar';
    if (score > 0.6) return 'Moderately similar';
    if (score > 0.4) return 'Somewhat similar';
    if (score > 0.2) return 'Slightly similar';
    return 'Not similar';
  }

  async moderateContent(params, context) {
    const { text, categories = ['violence', 'hate', 'sexual', 'self-harm', 'harassment'] } = params;
    if (!text) throw new Error('text is required');

    const prompt = `Analyze this content for moderation. Check for: ${categories.join(', ')}.

Content: "${text}"

Respond with valid JSON:
{
  "flagged": true/false,
  "categories": { "violence": { "flagged": false, "score": 0.0-1.0 }, ... },
  "severity": "none/low/medium/high",
  "reason": "explanation if flagged"
}`;

    const result = await this.generateText({
      prompt,
      maxTokens: 300,
      systemPrompt: 'You are a content moderation expert. Be accurate but not overly sensitive. Respond only with valid JSON.'
    }, context);

    try {
      const moderation = JSON.parse(result.text);
      return {
        ...moderation,
        usage: result.usage
      };
    } catch (e) {
      return {
        flagged: false,
        raw: result.text,
        usage: result.usage
      };
    }
  }
}

module.exports = new AIHandler();
