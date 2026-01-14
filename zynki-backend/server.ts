import 'dotenv/config';
import app from './app';

const PORT: number = parseInt(process.env.PORT || '3000', 10);

// Start server
app.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ Secure Backend Server running on port ${PORT}`);
  console.log(`🔒 API Key is protected and hidden from frontend`);
  console.log(`📍 Listening on all interfaces (0.0.0.0:${PORT})`);
});
