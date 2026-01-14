# Zynki AI - Marketing Automation Strategy Generator

## Project Structure

```
zynki-ai-project/
├── index.html              # Frontend (HTML/CSS/JavaScript)
├── zynki-backend/          # Backend (Node.js/Express)
│   ├── server.js          # Main backend server
│   ├── .env               # Environment variables (API keys)
│   ├── package.json       # Dependencies
│   └── node_modules/      # Installed packages
└── README.md              # This file
```

## Features

- **Bilingual Support:** Hebrew (RTL) and English (LTR)
- **AI Strategy Generator:** Uses Gemini 2.5 Flash API
- **Interactive Background:** Mouse-tracking particle system
- **Modern UI:** Sage green branding, animated loaders
- **Secure Backend:** API key hidden on backend, not exposed to frontend
- **Responsive Design:** Works on mobile, tablet, desktop

## Installation & Deployment

### Prerequisites
- Node.js v20+
- npm or pnpm
- AWS EC2 instance (or any Linux server)
- Apache/Nginx web server
- Gemini API key from Google Cloud

### Local Development

1. **Install backend dependencies:**
```bash
cd zynki-backend
npm install
```

2. **Set up environment variables:**
Create `.env` file in `zynki-backend/`:
```
GEMINI_API_KEY=your_api_key_here
PORT=3000
```

3. **Start backend server:**
```bash
npm start
```

4. **Open frontend:**
Open `index.html` in your browser (or serve via local web server)

### Production Deployment (AWS EC2)

1. **Copy files to EC2:**
```bash
scp -r zynki-ai-project/ ec2-user@your-ec2-ip:/tmp/
ssh ec2-user@your-ec2-ip
sudo cp -r /tmp/zynki-ai-project/* /var/www/html/
```

2. **Install dependencies on EC2:**
```bash
cd /var/www/html/zynki-backend
npm install
```

3. **Set up PM2 for auto-restart:**
```bash
sudo npm install -g pm2
pm2 start server.js
pm2 startup
pm2 save
```

4. **Configure Apache proxy:**
Add to Apache config:
```apache
ProxyPass /api http://localhost:3000/api
ProxyPassReverse /api http://localhost:3000/api
```

5. **Restart Apache:**
```bash
sudo systemctl restart apache2
```

## API Endpoints

### Generate Strategy
- **Endpoint:** `POST /api/generate-strategy`
- **Body:** 
```json
{
  "niche": "Your business niche",
  "language": "he" or "en"
}
```
- **Response:**
```json
{
  "strategy": "Generated automation ideas..."
}
```

## Environment Variables

| Variable | Description |
|----------|-------------|
| `GEMINI_API_KEY` | Google Gemini API key |
| `PORT` | Backend server port (default: 3000) |

## Security Notes

- ✅ API key is stored on backend only (not in frontend)
- ✅ Frontend calls backend API, not direct Gemini API
- ✅ CORS configured for production domain
- ✅ HTTPS enabled via AWS ACM certificate

## Customization

### Change Brand Colors
Edit in `index.html` CSS variables:
```css
--sage-green: #78908a;
--blush-cream: #fdf6f4;
--brand-charcoal: #37474f;
```

### Modify AI Prompt
Edit in `zynki-backend/server.js`:
```javascript
const systemPrompt = "Your custom prompt here...";
```

### Update Translations
Edit translations object in `index.html`:
```javascript
const translations = {
  he: { /* Hebrew translations */ },
  en: { /* English translations */ }
};
```

## Troubleshooting

**Backend not responding:**
- Check PM2 status: `pm2 status`
- View logs: `pm2 logs`
- Verify API key in `.env`

**CORS errors:**
- Ensure backend has correct CORS headers
- Check Apache proxy configuration

**API rate limit (429):**
- Add payment method to Google Cloud Console
- Wait for rate limit to reset

## Support

For issues or questions, check:
1. Backend logs: `pm2 logs`
2. Browser console: F12 → Console tab
3. Network tab: Check API responses

---

**Version:** 1.0  
**Last Updated:** January 2026  
**Status:** Production Ready
