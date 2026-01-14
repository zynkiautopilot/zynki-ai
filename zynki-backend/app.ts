import express, { Request, Response, NextFunction, Application } from 'express';
import cors from 'cors';
import axios, { AxiosError } from 'axios';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { body, validationResult, ValidationError } from 'express-validator';

const app: Application = express();

// Validate required environment variables
if (!process.env.GEMINI_API_KEY) {
  console.error('❌ FATAL ERROR: GEMINI_API_KEY environment variable is required');
  process.exit(1);
}

// Store API key securely (from environment variable only - no fallback)
const GEMINI_API_KEY: string = process.env.GEMINI_API_KEY;

// Type definitions for Gemini API
interface GeminiTextPart {
  text: string;
}

interface GeminiContentPart {
  parts: GeminiTextPart[];
}

interface GeminiCandidate {
  content: GeminiContentPart;
}

interface GeminiResponse {
  candidates: GeminiCandidate[];
}

interface GenerateStrategyRequest {
  businessType: string;
  language: 'he' | 'en';
}

// Security headers with helmet
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "https://cdn.tailwindcss.com"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["https://fonts.gstatic.com"],
      connectSrc: ["'self'"],
      imgSrc: ["'self'", "data:"]
    }
  },
  crossOriginEmbedderPolicy: false // Allow CDN resources
}));

// Request size limiting
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// CORS configuration with proper origin validation
const allowedOrigins: string[] = process.env.NODE_ENV === 'production'
  ? ['https://zynki.ai']
  : ['https://zynki.ai', 'http://localhost:3000', 'http://localhost'];

app.use(cors({
  origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
    // Allow requests with no origin (mobile apps, Postman, etc.)
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  methods: ['GET', 'POST'],
  credentials: false // Disable credentials since not using cookies
}));

// Rate limiting for API endpoints (disabled in test environment)
const apiLimiter = process.env.NODE_ENV === 'test'
  ? (req: Request, res: Response, next: NextFunction) => next() // Skip rate limiting in tests
  : rateLimit({
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 10, // 10 requests per window per IP
      message: { error: 'Too many requests, please try again later.' },
      standardHeaders: true,
      legacyHeaders: false
    });

// Health check endpoint
app.get('/health', (req: Request, res: Response) => {
  res.json({ status: 'Backend is running securely' });
});

// Secure Gemini API endpoint with validation and rate limiting
app.post('/api/generate-strategy',
  apiLimiter, // Apply rate limiting
  // Input validation middleware
  body('businessType')
    .exists().withMessage('Business type is required')
    .isString().withMessage('Business type must be a string')
    .trim()
    .isLength({ min: 10, max: 500 }).withMessage('Business type must be between 10 and 500 characters')
    .escape(), // Sanitize to prevent XSS
  body('language')
    .exists().withMessage('Language is required')
    .isIn(['he', 'en']).withMessage('Language must be either "he" or "en"'),
  async (req: Request, res: Response): Promise<void> => {
    try {
      // Check validation results
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({
          error: 'Invalid input',
          details: errors.array().map((err: ValidationError) => err.msg)
        });
        return;
      }

      const { businessType, language } = req.body as GenerateStrategyRequest;

      // System prompt based on language
      const systemPrompt: string = language === 'he'
        ? `אני זינקי, יועצה אסטרטגית בעטי Zynki AI. אין לי עזרים אחרים. אני היועצה והסטרטגיט שלהעסק. המטרה שלי היא להציע 3 רעיונות פשוטים לאוטומציה לעסק. השיבי בעברית בלבד. פורמט: 1. רעיון ראשון. 2. רעיון שני. 3. רעיון שלישי.`
        : `I am Zynki, a strategic consultant at Zynki AI. I work alone - there are no other consultants. I am the consultant and the strategy maker. My goal is to suggest 3 simple automation ideas for your business.
Start your response with: Here are 3 simple automation ideas...
Keep the text simple and clear. Do not use complex technical words like 'API', 'integrations', 'pipelines', or 'modules'.
Instead, use terms like: 'automatic connection', 'message sent by itself', 'customer orders', 'robot doing boring work'.
Focus on results: how it saves the business owner time and brings them more customers.
Answer in English only. Format: 1. First idea. 2. Second idea. 3. Third idea.`;

      // Call Gemini API from backend (API key is hidden)
      const response = await axios.post<GeminiResponse>(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`,
        {
          contents: [{ parts: [{ text: `Business type: ${businessType}` }] }],
          systemInstruction: { parts: [{ text: systemPrompt }] }
        },
        {
          headers: { 'Content-Type': 'application/json' },
          timeout: 30000 // 30 second timeout
        }
      );

      // Validate API response structure
      if (!response.data || !response.data.candidates || !Array.isArray(response.data.candidates)) {
        console.error('Invalid API response structure:', JSON.stringify(response.data));
        res.status(500).json({ error: 'Failed to generate strategy. Please try again.' });
        return;
      }

      // Extract the generated text with proper validation
      const generatedText = response.data.candidates?.[0]?.content?.parts?.[0]?.text;

      if (!generatedText || typeof generatedText !== 'string') {
        console.error('No valid text in API response');
        res.status(500).json({ error: 'Failed to generate strategy. Please try again.' });
        return;
      }

      res.json({ strategy: generatedText });
    } catch (error) {
      const axiosError = error as AxiosError;

      // Log full error server-side for debugging (never expose to client)
      console.error('Error calling Gemini API:', {
        message: axiosError.message,
        status: axiosError.response?.status,
        statusText: axiosError.response?.statusText,
        timestamp: new Date().toISOString()
      });

      // Handle specific error cases with user-friendly messages (no internal details)
      if (axiosError.code === 'ECONNABORTED' || axiosError.code === 'ETIMEDOUT') {
        res.status(504).json({ error: 'Request timed out. Please try again.' });
        return;
      }

      if (axiosError.response?.status === 429) {
        res.status(429).json({ error: 'API rate limit exceeded. Please try again later.' });
        return;
      }

      if (axiosError.response?.status === 401 || axiosError.response?.status === 403) {
        console.error('API authentication failed - check API key');
        res.status(500).json({ error: 'Service configuration error. Please contact support.' });
        return;
      }

      // Generic error response (no internal details exposed)
      res.status(500).json({ error: 'Failed to generate strategy. Please try again.' });
    }
  }
);

export default app;
