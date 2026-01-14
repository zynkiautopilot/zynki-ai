require('dotenv').config();
const app = require('./app');
const logger = require('./logger');

const PORT = process.env.PORT || 3000;

// Start server
app.listen(PORT, '0.0.0.0', () => {
  logger.info(`✅ Secure Backend Server running on port ${PORT}`);
  logger.info(`🔒 API Key is protected and hidden from frontend`);
  logger.info(`📍 Listening on all interfaces (0.0.0.0:${PORT})`);
});
