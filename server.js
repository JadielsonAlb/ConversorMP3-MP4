const http  = require('http');
const url   = require('url');
const fs    = require('fs');
const path  = require('path');
const { exec } = require('child_process');
const os    = require('os');

const PORT = 8080;

// Detecta se o yt-dlp.exe está na pasta do projeto ou no PATH
const YTDLP = fs.existsSync(path.join(__dirname, 'yt-dlp.exe'))
  ? path.join(__dirname, 'yt-dlp.exe')
  : 'yt-dlp';

console.log('[yt-dlp] Usando:', YTDLP);

const MIME_TYPES = {
  '.html': 'text/html',
  '.js'  : 'application/javascript',
  '.css' : 'text/css',
  '.png' : 'image/png',
  '.jpg' : 'image/jpeg',
  '.ico' : 'image/x-icon',
  '.json': 'application/json',
};

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  const parsed = url.parse(req.url, true);

  // ── API: /api/download?videoId=XXX&format=mp3&quality=128 ───────────────
  if (parsed.pathname === '/api/download') {
    const { videoId, format, quality } = parsed.query;
    const ytUrl   = `https://www.youtube.com/watch?v=${videoId}`;
    const tmpDir  = os.tmpdir();
    const outFile = path.join(tmpDir, `${videoId}.${format}`);

    let cmd;
    if (format === 'mp3') {
      cmd = `"${YTDLP}" -x --audio-format mp3 --audio-quality ${quality || '128'}K -o "${outFile}" "${ytUrl}"`;
    } else {
      const h = quality || '720';
      cmd = `"${YTDLP}" -f "bestvideo[height<=${h}][ext=mp4]+bestaudio[ext=m4a]/best[height<=${h}][ext=mp4]/best" --merge-output-format mp4 -o "${outFile}" "${ytUrl}"`;
    }

    console.log('[yt-dlp] Rodando:', cmd);

    exec(`"${YTDLP}" --get-title "${ytUrl}"`, (err, titleOut) => {
      const title = (titleOut || 'video').trim().replace(/[^\w\s-]/g, '');

      exec(cmd, (err, stdout, stderr) => {
        if (err) {
          console.error('[yt-dlp erro]', stderr);
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: stderr || err.message }));
          return;
        }

        const files = fs.readdirSync(tmpDir).filter(f =>
          f.startsWith(videoId) && (f.endsWith('.mp3') || f.endsWith('.mp4'))
        );
        if (!files.length) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Arquivo não gerado.' }));
          return;
        }

        const finalFile = path.join(tmpDir, files[0]);
        const ext       = path.extname(files[0]);
        const stat      = fs.statSync(finalFile);

        res.writeHead(200, {
          'Content-Type'       : ext === '.mp3' ? 'audio/mpeg' : 'video/mp4',
          'Content-Disposition': `attachment; filename="${title}${ext}"`,
          'Content-Length'     : stat.size
        });

        const stream = fs.createReadStream(finalFile);
        stream.pipe(res);
        stream.on('end', () => {
          try { fs.unlinkSync(finalFile); } catch(e) {}
        });
      });
    });
    return;
  }

  // ── API: /api/info?videoId=XXX ──────────────────────────────────────────
  if (parsed.pathname === '/api/info') {
    const { videoId } = parsed.query;
    const ytUrl = `https://www.youtube.com/watch?v=${videoId}`;

    exec(`"${YTDLP}" --get-title --get-thumbnail "${ytUrl}"`, (err, stdout, stderr) => {
      if (err) {
        console.error('[yt-dlp info erro]', stderr);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Vídeo não encontrado.' }));
        return;
      }
      const lines = stdout.trim().split('\n');
      const title = lines[0] || 'Vídeo YouTube';
      const thumb = lines[1] || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ title, thumb }));
    });
    return;
  }

  // ── Arquivos estáticos ──────────────────────────────────────────────────
  let filePath = parsed.pathname === '/' ? '/index.html' : parsed.pathname;
  filePath = path.join(__dirname, filePath);
  const ext      = path.extname(filePath);
  const mimeType = MIME_TYPES[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); res.end('Não encontrado: ' + parsed.pathname); return; }
    res.writeHead(200, { 'Content-Type': mimeType });
    res.end(data);
  });
});

server.listen(PORT, () => {
  console.log('✅ Servidor rodando em http://localhost:' + PORT);
});