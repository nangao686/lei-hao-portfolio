const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');
const crypto = require('crypto');

const PORT = process.env.PORT || 8765;
const DATA_DIR = path.join(__dirname, 'data');
const FILES_DIR = path.join(DATA_DIR, 'files');
const THUMBS_DIR = path.join(DATA_DIR, 'thumbs');
const CATEGORIES_FILE = path.join(DATA_DIR, 'categories.json');
const VIDEOS_FILE = path.join(DATA_DIR, 'videos.json');

[DATA_DIR, FILES_DIR, THUMBS_DIR].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

const DEFAULT_CATEGORIES = ['椋庢櫙', '浜虹墿', '鍩庡競', '鍒涙剰', '鍏朵粬'];

function readJSON(filePath, defaultVal) {
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf8');
      return JSON.parse(raw);
    }
  } catch (e) {
    console.error('Error reading', filePath, e.message);
  }
  return defaultVal;
}

function writeJSON(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function getCategories() {
  let cats = readJSON(CATEGORIES_FILE, null);
  if (!cats || !Array.isArray(cats) || cats.length === 0) {
    cats = DEFAULT_CATEGORIES.slice();
    writeJSON(CATEGORIES_FILE, cats);
  }
  return cats;
}

function setCategories(cats) {
  writeJSON(CATEGORIES_FILE, cats);
}

function getVideos() {
  return readJSON(VIDEOS_FILE, []);
}

function setVideos(videos) {
  writeJSON(VIDEOS_FILE, videos);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
};

function getMime(ext) {
  return MIME[ext.toLowerCase()] || 'application/octet-stream';
}

function serveStatic(res, filePath) {
  const ext = path.extname(filePath);
  const mime = getMime(ext);
  try {
    if (mime.includes('charset=utf-8')) {
      const content = fs.readFileSync(filePath, 'utf8');
      res.writeHead(200, { 'Content-Type': mime });
      res.end(content);
    } else {
      const content = fs.readFileSync(filePath);
      res.writeHead(200, { 'Content-Type': mime });
      res.end(content);
    }
  } catch (e) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
  }
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        resolve(JSON.parse(body));
      } catch (e) {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

async function handleAPI(req, res, parsed) {
  const method = req.method;
  const pathname = parsed.pathname;

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // GET /api/categories
  if (pathname === '/api/categories') {
    if (method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(getCategories()));
    } else if (method === 'POST') {
      try {
        const body = await parseBody(req);
        const newCat = body.name || body;
        let cats = getCategories();
        if (typeof newCat === 'string' && newCat && !cats.includes(newCat)) {
          cats.push(newCat);
          setCategories(cats);
        }
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(cats));
      } catch (e) {
        res.writeHead(400);
        res.end(JSON.stringify({ error: e.message }));
      }
    } else {
      res.writeHead(405);
      res.end();
    }
    return;
  }

  // POST /api/categories/rename
  if (pathname === '/api/categories/rename' && method === 'POST') {
    try {
      const { oldName, newName } = await parseBody(req);
      let cats = getCategories();
      const idx = cats.indexOf(oldName);
      if (idx !== -1) {
        cats[idx] = newName;
        setCategories(cats);
        let videos = getVideos();
        videos.forEach(v => { if (v.category === oldName) v.category = newName; });
        setVideos(videos);
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(cats));
    } catch (e) {
      res.writeHead(400);
      res.end(JSON.stringify({ error: e.message }));
    }
    return;
  }

  // POST /api/categories/del
  if (pathname === '/api/categories/del' && method === 'POST') {
    try {
      const { name } = await parseBody(req);
      let cats = getCategories();
      cats = cats.filter(c => c !== name);
      setCategories(cats);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(cats));
    } catch (e) {
      res.writeHead(400);
      res.end(JSON.stringify({ error: e.message }));
    }
    return;
  }

  // GET+POST+PUT /api/videos
  if (pathname === '/api/videos') {
    if (method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(getVideos()));
    } else if (method === 'POST') {
      try {
        const video = await parseBody(req);
        let videos = getVideos();
        video.id = 'v_' + Date.now() + '_' + crypto.randomBytes(3).toString('hex');
        videos.push(video);
        setVideos(videos);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(video));
      } catch (e) {
        res.writeHead(400);
        res.end(JSON.stringify({ error: e.message }));
      }
    } else if (method === 'PUT') {
      try {
        const updated = await parseBody(req);
        let videos = getVideos();
        const idx = videos.findIndex(v => v.id === updated.id);
        if (idx !== -1) {
          videos[idx] = updated;
          setVideos(videos);
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify(updated));
        } else {
          res.writeHead(404);
          res.end(JSON.stringify({ error: 'Video not found' }));
        }
      } catch (e) {
        res.writeHead(400);
        res.end(JSON.stringify({ error: e.message }));
      }
    } else {
      res.writeHead(405);
      res.end();
    }
    return;
  }

  // DELETE /api/videos/:id
  if (pathname.startsWith('/api/videos/') && method === 'DELETE') {
    const id = pathname.replace('/api/videos/', '');
    let videos = getVideos();
    const video = videos.find(v => v.id === id);
    videos = videos.filter(v => v.id !== id);
    setVideos(videos);
    if (video && video.filePath) {
      const filePath = path.join(FILES_DIR, path.basename(video.filePath));
      if (fs.existsSync(filePath)) try { fs.unlinkSync(filePath); } catch(e) {}
      if (video.thumbPath) {
        const thumbPath = path.join(THUMBS_DIR, path.basename(video.thumbPath));
        if (fs.existsSync(thumbPath)) try { fs.unlinkSync(thumbPath); } catch(e) {}
      }
    }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ success: true }));
    return;
  }

  // POST /api/upload-base64
  if (pathname === '/api/upload-base64' && method === 'POST') {
    try {
      const { filename, data } = await parseBody(req);
      const matches = data.match(/^data:([^;]+);base64,(.+)$/);
      if (!matches) {
        res.writeHead(400);
        res.end(JSON.stringify({ error: 'Invalid data URL' }));
        return;
      }
      const ext = path.extname(filename) || '.mp4';
      const safeName = Date.now() + '_' + path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_');
      const filePath = path.join(FILES_DIR, safeName);
      fs.writeFileSync(filePath, Buffer.from(matches[2], 'base64'));
      const fileUrl = '/data/files/' + safeName;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ url: fileUrl, filename: safeName }));
    } catch (e) {
      res.writeHead(400);
      res.end(JSON.stringify({ error: e.message }));
    }
    return;
  }

  // POST /api/save-thumbnail
  if (pathname === '/api/save-thumbnail' && method === 'POST') {
    try {
      const { videoId, imageData } = await parseBody(req);
      const imgBuffer = Buffer.from(imageData, 'base64');
      const thumbName = 'thumb_' + videoId + '.jpg';
      const thumbPath = path.join(THUMBS_DIR, thumbName);
      fs.writeFileSync(thumbPath, imgBuffer);
      const thumbUrl = '/data/thumbs/' + thumbName;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ url: thumbUrl }));
    } catch (e) {
      res.writeHead(400);
      res.end(JSON.stringify({ error: e.message }));
    }
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ error: 'Not found' }));
}

async function onRequest(req, res) {
  const parsed = url.parse(req.url, true);
  const pathname = parsed.pathname;
  try {
    if (pathname.startsWith('/api/')) {
      await handleAPI(req, res, parsed);
      return;
    }
    let filePath;
    if (pathname === '/' || pathname === '') {
      filePath = path.join(__dirname, 'index.html');
    } else {
      filePath = path.join(__dirname, pathname);
    }
    const realPath = path.resolve(filePath);
    if (!realPath.startsWith(path.resolve(__dirname))) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    if (fs.existsSync(realPath) && fs.statSync(realPath).isFile()) {
      serveStatic(res, realPath);
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
    }
  } catch (e) {
    console.error('Request error:', e);
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Server Error');
  }
}

const server = http.createServer(onRequest);
server.listen(PORT, '0.0.0.0', () => {
  console.log('Server running on http://127.0.0.1:' + PORT);
});
