const logger = require('./logger');

// Store request patterns in memory (in production, use Redis)
const requestStore = new Map();

// Suspicious patterns to detect
const SUSPICIOUS_PATTERNS = {
  MAX_REQUESTS_PER_MINUTE: 20,
  MAX_IDENTICAL_REQUESTS: 3,
  MAX_FAILED_REQUESTS: 5,
  SUSPICIOUS_KEYWORDS: ['test', 'asdf', 'aaaa', 'bbb', '123456', 'xxxxx'],
  MIN_UNIQUE_CHARS: 5
};

function getClientKey(req) {
  // Use IP address and user agent as identifier
  const ip = req.ip || req.connection.remoteAddress;
  const userAgent = req.get('user-agent') || 'unknown';
  return `${ip}:${userAgent}`;
}

function cleanupOldRequests() {
  const now = Date.now();
  const CLEANUP_THRESHOLD = 60 * 60 * 1000; // 1 hour

  requestStore.forEach((value, key) => {
    if (now - value.lastSeen > CLEANUP_THRESHOLD) {
      requestStore.delete(key);
    }
  });
}

// Run cleanup every 10 minutes
setInterval(cleanupOldRequests, 10 * 60 * 1000);

function detectAbuse(req, res, next) {
  // Skip abuse detection in test environment
  if (process.env.NODE_ENV === 'test') {
    return next();
  }

  const clientKey = getClientKey(req);
  const now = Date.now();
  const oneMinuteAgo = now - 60000;

  // Initialize client tracking
  if (!requestStore.has(clientKey)) {
    requestStore.set(clientKey, {
      requests: [],
      identicalRequests: new Map(),
      failedRequests: 0,
      lastSeen: now,
      blocked: false,
      blockUntil: null
    });
  }

  const clientData = requestStore.get(clientKey);
  clientData.lastSeen = now;

  // Check if client is blocked
  if (clientData.blocked && clientData.blockUntil > now) {
    logger.warn('Blocked client attempted request', {
      ip: req.ip,
      blockedUntil: new Date(clientData.blockUntil).toISOString()
    });
    return res.status(429).json({
      error: 'Too many suspicious requests. Please try again later.',
      retryAfter: Math.ceil((clientData.blockUntil - now) / 1000)
    });
  }

  // Unblock if block period expired
  if (clientData.blocked && clientData.blockUntil <= now) {
    clientData.blocked = false;
    clientData.blockUntil = null;
    clientData.failedRequests = 0;
    logger.info('Client unblocked', { ip: req.ip });
  }

  // Add current request
  clientData.requests.push(now);

  // Remove requests older than 1 minute
  clientData.requests = clientData.requests.filter(time => time > oneMinuteAgo);

  // Check 1: Too many requests per minute
  if (clientData.requests.length > SUSPICIOUS_PATTERNS.MAX_REQUESTS_PER_MINUTE) {
    logger.warn('Abuse detected: Too many requests per minute', {
      ip: req.ip,
      requestCount: clientData.requests.length
    });
    blockClient(clientData, clientKey, 15); // Block for 15 minutes
    return res.status(429).json({
      error: 'Too many requests detected. Your access has been temporarily blocked.'
    });
  }

  // Check 2: Identical requests (bot detection)
  if (req.body && req.body.businessType) {
    const requestHash = req.body.businessType.toLowerCase().trim();
    const identicalCount = (clientData.identicalRequests.get(requestHash) || 0) + 1;
    clientData.identicalRequests.set(requestHash, identicalCount);

    if (identicalCount > SUSPICIOUS_PATTERNS.MAX_IDENTICAL_REQUESTS) {
      logger.warn('Abuse detected: Identical requests', {
        ip: req.ip,
        requestHash,
        count: identicalCount
      });
      blockClient(clientData, clientKey, 30); // Block for 30 minutes
      return res.status(429).json({
        error: 'Suspicious activity detected. Your access has been temporarily blocked.'
      });
    }
  }

  // Check 3: Suspicious input patterns
  if (req.body && req.body.businessType) {
    const input = req.body.businessType.toLowerCase();

    // Check for repeated characters (e.g., "aaaaaaa")
    const hasRepeatedChars = /(.)\1{9,}/.test(input);

    // Check for suspicious keywords
    const hasSuspiciousKeywords = SUSPICIOUS_PATTERNS.SUSPICIOUS_KEYWORDS.some(
      keyword => input.includes(keyword) && input.length < 20
    );

    // Check unique character count
    const uniqueChars = new Set(input.replace(/\s/g, '')).size;

    if (hasRepeatedChars || (hasSuspiciousKeywords && uniqueChars < SUSPICIOUS_PATTERNS.MIN_UNIQUE_CHARS)) {
      logger.warn('Abuse detected: Suspicious input pattern', {
        ip: req.ip,
        input: input.substring(0, 50), // Log first 50 chars only
        hasRepeatedChars,
        hasSuspiciousKeywords,
        uniqueChars
      });

      // Don't block immediately, but count as suspicious
      clientData.suspiciousCount = (clientData.suspiciousCount || 0) + 1;

      if (clientData.suspiciousCount > 3) {
        blockClient(clientData, clientKey, 10); // Block for 10 minutes
        return res.status(400).json({
          error: 'Invalid input detected repeatedly. Please provide meaningful business information.'
        });
      }
    }
  }

  // Track response for failed request detection
  const originalSend = res.json;
  res.json = function(data) {
    if (res.statusCode >= 400) {
      clientData.failedRequests++;

      if (clientData.failedRequests > SUSPICIOUS_PATTERNS.MAX_FAILED_REQUESTS) {
        logger.warn('Abuse detected: Too many failed requests', {
          ip: req.ip,
          failedCount: clientData.failedRequests
        });
        blockClient(clientData, clientKey, 20); // Block for 20 minutes
      }
    } else {
      // Reset failed requests on success
      clientData.failedRequests = Math.max(0, clientData.failedRequests - 1);
    }

    return originalSend.call(this, data);
  };

  next();
}

function blockClient(clientData, clientKey, minutes) {
  const blockDuration = minutes * 60 * 1000;
  clientData.blocked = true;
  clientData.blockUntil = Date.now() + blockDuration;

  logger.error('Client blocked due to abuse', {
    clientKey,
    blockDurationMinutes: minutes,
    blockUntil: new Date(clientData.blockUntil).toISOString()
  });
}

// Export statistics for monitoring
function getAbuseStats() {
  const stats = {
    totalClients: requestStore.size,
    blockedClients: 0,
    suspiciousClients: 0
  };

  requestStore.forEach((clientData) => {
    if (clientData.blocked) stats.blockedClients++;
    if (clientData.suspiciousCount > 0) stats.suspiciousClients++;
  });

  return stats;
}

module.exports = {
  detectAbuse,
  getAbuseStats
};
