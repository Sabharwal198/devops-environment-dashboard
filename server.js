import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = express();
const PORT = process.env.PORT || 3000;
const APP_ENV = process.env.APP_ENV || 'DEV';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.get('/health', (_req, res) => {
  res.status(200).json({
    status: 'healthy',
    application: 'Pulse Environment Dashboard',
    environment: APP_ENV,
    timestamp: new Date().toISOString()
  });
});

app.use(express.static(path.join(__dirname, 'dist')));

app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Pulse dashboard running on port ${PORT} (${APP_ENV})`);
});
