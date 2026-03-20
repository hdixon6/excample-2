const express = require('express');
const redis = require('redis');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const REDIS_HOST = process.env.REDIS_HOST || 'localhost';
const REDIS_PORT = process.env.REDIS_PORT || 6379;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// --- Redis connection with retry logic ---
let client;

async function connectRedis() {
  client = redis.createClient({
    url: `redis://${REDIS_HOST}:${REDIS_PORT}`
  });

  client.on('error', (err) => console.error('Redis connection error:', err.message));
  client.on('connect', () => console.log(`Connected to Redis at ${REDIS_HOST}:${REDIS_PORT}`));

  await client.connect();
}

// --- API routes ---

// Health check
app.get('/api/health', async (req, res) => {
  try {
    await client.ping();
    res.json({
      status: 'healthy',
      redis: 'connected',
      environment: process.env.NODE_ENV || 'development',
      hostname: require('os').hostname(),
      uptime: process.uptime()
    });
  } catch (err) {
    res.status(503).json({ status: 'unhealthy', redis: 'disconnected', error: err.message });
  }
});

// Get all bookmarks
app.get('/api/bookmarks', async (req, res) => {
  try {
    const bookmarks = await client.lRange('bookmarks', 0, -1);
    res.json(bookmarks.map(b => JSON.parse(b)));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Add a bookmark
app.post('/api/bookmarks', async (req, res) => {
  try {
    const { title, url, tags } = req.body;
    if (!title || !url) {
      return res.status(400).json({ error: 'Title and URL are required' });
    }
    const bookmark = {
      id: Date.now().toString(),
      title,
      url,
      tags: tags || [],
      createdAt: new Date().toISOString()
    };
    await client.lPush('bookmarks', JSON.stringify(bookmark));
    res.status(201).json(bookmark);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete a bookmark by ID
app.delete('/api/bookmarks/:id', async (req, res) => {
  try {
    const bookmarks = await client.lRange('bookmarks', 0, -1);
    const updated = bookmarks.filter(b => JSON.parse(b).id !== req.params.id);
    await client.del('bookmarks');
    for (const b of updated.reverse()) {
      await client.lPush('bookmarks', b);
    }
    res.json({ message: 'Bookmark deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get bookmark count
app.get('/api/stats', async (req, res) => {
  try {
    const count = await client.lLen('bookmarks');
    res.json({ totalBookmarks: count });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- Start server ---
connectRedis().then(() => {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Bookmark API running on port ${PORT}`);
    console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
  });
}).catch((err) => {
  console.error('Failed to start:', err.message);
  process.exit(1);
});
