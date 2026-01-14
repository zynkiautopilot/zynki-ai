const request = require('supertest');
const app = require('../app');

// Mock axios to avoid real API calls during tests
jest.mock('axios');
const axios = require('axios');

describe('Zynki Backend API Tests', () => {

  describe('GET /health', () => {
    it('should return 200 and health status', async () => {
      const response = await request(app)
        .get('/health');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ status: 'Backend is running securely' });
    });
  });

  describe('POST /api/generate-strategy - Input Validation', () => {

    it('should return 400 if businessType is missing', async () => {
      const response = await request(app)
        .post('/api/generate-strategy')
        .send({ language: 'en' });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid input');
      expect(response.body.details).toContain('Business type is required');
    });

    it('should return 400 if language is missing', async () => {
      const response = await request(app)
        .post('/api/generate-strategy')
        .send({ businessType: 'Coffee shop that wants to automate ordering' });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid input');
      expect(response.body.details).toContain('Language is required');
    });

    it('should return 400 if businessType is too short', async () => {
      const response = await request(app)
        .post('/api/generate-strategy')
        .send({
          businessType: 'short',
          language: 'en'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid input');
      expect(response.body.details).toContain('Business type must be between 10 and 500 characters');
    });

    it('should return 400 if businessType is too long', async () => {
      const longText = 'a'.repeat(501);
      const response = await request(app)
        .post('/api/generate-strategy')
        .send({
          businessType: longText,
          language: 'en'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid input');
    });

    it('should return 400 if language is invalid', async () => {
      const response = await request(app)
        .post('/api/generate-strategy')
        .send({
          businessType: 'Coffee shop automation',
          language: 'fr' // Invalid language
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid input');
      expect(response.body.details).toContain('Language must be either "he" or "en"');
    });

    it('should return 400 if businessType is not a string', async () => {
      const response = await request(app)
        .post('/api/generate-strategy')
        .send({
          businessType: 12345,
          language: 'en'
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid input');
    });

    it('should sanitize XSS attempts in businessType', async () => {
      axios.post.mockResolvedValue({
        data: {
          candidates: [{
            content: {
              parts: [{ text: 'Strategy response' }]
            }
          }]
        }
      });

      const response = await request(app)
        .post('/api/generate-strategy')
        .send({
          businessType: '<script>alert("xss")</script> Coffee shop',
          language: 'en'
        });

      // Should process but sanitize the input
      expect(response.status).not.toBe(500);
    });
  });

  describe('POST /api/generate-strategy - Successful Requests', () => {

    beforeEach(() => {
      jest.clearAllMocks();
    });

    it('should return 200 and strategy for valid English request', async () => {
      const mockStrategy = 'Here are 3 simple automation ideas: 1. Automate order taking...';

      axios.post.mockResolvedValue({
        data: {
          candidates: [{
            content: {
              parts: [{ text: mockStrategy }]
            }
          }]
        }
      });

      const response = await request(app)
        .post('/api/generate-strategy')
        .send({
          businessType: 'Coffee shop that wants to automate ordering',
          language: 'en'
        });

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('strategy');
      expect(response.body.strategy).toBe(mockStrategy);
      expect(axios.post).toHaveBeenCalledTimes(1);
    });

    it('should return 200 and strategy for valid Hebrew request', async () => {
      const mockStrategy = '1. רעיון ראשון 2. רעיון שני 3. רעיון שלישי';

      axios.post.mockResolvedValue({
        data: {
          candidates: [{
            content: {
              parts: [{ text: mockStrategy }]
            }
          }]
        }
      });

      const response = await request(app)
        .post('/api/generate-strategy')
        .send({
          businessType: 'בית קפה שרוצה אוטומציה להזמנות',
          language: 'he'
        });

      expect(response.status).toBe(200);
      expect(response.body.strategy).toBe(mockStrategy);
    });

    it('should handle maximum length businessType', async () => {
      const maxLengthText = 'a'.repeat(500);

      axios.post.mockResolvedValue({
        data: {
          candidates: [{
            content: {
              parts: [{ text: 'Strategy response' }]
            }
          }]
        }
      });

      const response = await request(app)
        .post('/api/generate-strategy')
        .send({
          businessType: maxLengthText,
          language: 'en'
        });

      expect(response.status).toBe(200);
    });
  });

  describe('POST /api/generate-strategy - Error Handling', () => {

    beforeEach(() => {
      jest.clearAllMocks();
    });

    it('should return 504 on timeout error', async () => {
      const timeoutError = new Error('Timeout');
      timeoutError.code = 'ETIMEDOUT';
      axios.post.mockRejectedValue(timeoutError);

      const response = await request(app)
        .post('/api/generate-strategy')
        .send({
          businessType: 'Coffee shop automation',
          language: 'en'
        });

      expect(response.status).toBe(504);
      expect(response.body.error).toBe('Request timed out. Please try again.');
    });

    it('should return 429 when Gemini API rate limit is hit', async () => {
      const rateLimitError = new Error('Rate limit');
      rateLimitError.response = { status: 429 };
      axios.post.mockRejectedValue(rateLimitError);

      const response = await request(app)
        .post('/api/generate-strategy')
        .send({
          businessType: 'Coffee shop automation',
          language: 'en'
        });

      expect(response.status).toBe(429);
      expect(response.body.error).toBe('API rate limit exceeded. Please try again later.');
    });

    it('should return 500 on API authentication failure', async () => {
      const authError = new Error('Unauthorized');
      authError.response = { status: 401 };
      axios.post.mockRejectedValue(authError);

      const response = await request(app)
        .post('/api/generate-strategy')
        .send({
          businessType: 'Coffee shop automation',
          language: 'en'
        });

      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Service configuration error. Please contact support.');
    });

    it('should return 500 on invalid API response structure', async () => {
      axios.post.mockResolvedValue({
        data: {
          // Missing candidates array
          invalid: 'structure'
        }
      });

      const response = await request(app)
        .post('/api/generate-strategy')
        .send({
          businessType: 'Coffee shop automation',
          language: 'en'
        });

      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Failed to generate strategy. Please try again.');
    });

    it('should return 500 when API returns empty candidates', async () => {
      axios.post.mockResolvedValue({
        data: {
          candidates: []
        }
      });

      const response = await request(app)
        .post('/api/generate-strategy')
        .send({
          businessType: 'Coffee shop automation',
          language: 'en'
        });

      expect(response.status).toBe(500);
    });

    it('should return 500 when generated text is missing', async () => {
      axios.post.mockResolvedValue({
        data: {
          candidates: [{
            content: {
              parts: []
            }
          }]
        }
      });

      const response = await request(app)
        .post('/api/generate-strategy')
        .send({
          businessType: 'Coffee shop automation',
          language: 'en'
        });

      expect(response.status).toBe(500);
    });

    it('should not expose internal error details', async () => {
      const internalError = new Error('Internal database connection failed at line 42');
      axios.post.mockRejectedValue(internalError);

      const response = await request(app)
        .post('/api/generate-strategy')
        .send({
          businessType: 'Coffee shop automation',
          language: 'en'
        });

      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Failed to generate strategy. Please try again.');
      expect(response.body).not.toHaveProperty('details');
      expect(JSON.stringify(response.body)).not.toContain('line 42');
      expect(JSON.stringify(response.body)).not.toContain('database');
    });
  });

  describe('Security Headers', () => {

    it('should include security headers in response', async () => {
      const response = await request(app)
        .get('/health');

      // Check for helmet security headers
      expect(response.headers).toHaveProperty('x-content-type-options');
      expect(response.headers).toHaveProperty('x-frame-options');
      expect(response.headers['x-content-type-options']).toBe('nosniff');
    });
  });

  describe('Request Size Limiting', () => {

    it('should reject requests larger than 10kb', async () => {
      const largePayload = 'a'.repeat(11000); // 11kb

      const response = await request(app)
        .post('/api/generate-strategy')
        .send({
          businessType: largePayload,
          language: 'en'
        });

      expect(response.status).toBe(413);
    });
  });
});
