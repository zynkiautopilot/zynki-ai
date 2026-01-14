# Deployment Guide - Zynki AI

## Quick Start (AWS EC2)

### 1. SSH into your EC2 instance
```bash
ssh -i your-key.pem ec2-user@your-ec2-ip
```

### 2. Navigate to web directory
```bash
cd /var/www/html
```

### 3. Extract project files
```bash
unzip zynki-ai-project.zip
cd zynki-ai-project
```

### 4. Install backend dependencies
```bash
cd zynki-backend
npm install
```

### 5. Create .env file with your API key
```bash
nano .env
# Add: GEMINI_API_KEY=your_key_here
# Save: Ctrl+X, Y, Enter
```

### 6. Start backend with PM2
```bash
sudo npm install -g pm2
pm2 start server.js --name "zynki-backend"
pm2 startup
pm2 save
```

### 7. Configure Apache proxy
```bash
sudo nano /etc/apache2/sites-available/000-default.conf
```

Add these lines inside `<VirtualHost>`:
```apache
ProxyPass /api http://localhost:3000/api
ProxyPassReverse /api http://localhost:3000/api
```

### 8. Enable Apache modules and restart
```bash
sudo a2enmod proxy
sudo a2enmod proxy_http
sudo systemctl restart apache2
```

### 9. Verify deployment
- Visit: https://your-domain.com
- Test: Fill form and click "Generate Strategy"
- Check logs: `pm2 logs`

## Troubleshooting

**Backend not starting:**
```bash
pm2 logs zynki-backend
```

**Port 3000 already in use:**
```bash
sudo lsof -i :3000
sudo kill -9 <PID>
```

**CORS errors:**
Check that Apache proxy is configured correctly and restarted.

**API key not working:**
- Verify key in `.env`
- Check Google Cloud Console billing
- Restart backend: `pm2 restart zynki-backend`

## Maintenance

**View running processes:**
```bash
pm2 list
```

**View logs:**
```bash
pm2 logs
```

**Restart backend:**
```bash
pm2 restart zynki-backend
```

**Update code:**
```bash
cd /var/www/html/zynki-ai-project
git pull origin main  # if using GitHub
pm2 restart zynki-backend
```

## SSL/HTTPS Setup

If using AWS ACM certificate:
```bash
sudo nano /etc/apache2/sites-available/000-default-ssl.conf
# Configure SSL paths to your certificate
sudo a2enmod ssl
sudo systemctl restart apache2
```

---

**Need help?** Check PM2 logs first: `pm2 logs`
