// ─── Estado global ───────────────────────────────────────────────────────────
let currentMode    = 'mp3';
let selectedQuality = '128';
let videoData       = null; // guarda resposta da API após análise

// ─── Helpers visuais ─────────────────────────────────────────────────────────
function setStatus(msg, type = '') {
  const el = document.getElementById('statusMsg');
  el.textContent = msg;
  el.className   = 'status-msg' + (type ? ' ' + type : '');
}

function setProgress(pct) {
  const wrap = document.getElementById('progressWrap');
  const fill = document.getElementById('progressFill');
  wrap.style.display = 'block';
  fill.style.width   = pct + '%';
}

function hideProgress() {
  document.getElementById('progressWrap').style.display = 'none';
  document.getElementById('progressFill').style.width   = '0%';
}

function extractVideoId(url) {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/v\/)([^&\n?#]+)/,
    /youtube\.com\/shorts\/([^&\n?#]+)/
  ];
  for (const p of patterns) {
    const m = url.match(p);
    if (m) return m[1];
  }
  return null;
}

// ─── Troca de aba MP3 / MP4 ──────────────────────────────────────────────────
function setMode(mode) {
  currentMode = mode;
  videoData   = null;

  const tabMp3       = document.getElementById('tabMp3');
  const tabMp4       = document.getElementById('tabMp4');
  const btn          = document.getElementById('convertBtn');
  const fill         = document.getElementById('progressFill');
  const qualityLabel = document.getElementById('qualityLabel');

  tabMp3.className = 'tab-btn';
  tabMp4.className = 'tab-btn';
  document.querySelectorAll('.quality-chip').forEach(c => c.className = 'quality-chip');

  // Esconde resultado anterior
  document.getElementById('resultCard').style.display = 'none';
  setStatus('');
  hideProgress();

  if (mode === 'mp3') {
    tabMp3.className = 'tab-btn active-mp3';
    btn.className    = 'convert-btn mp3-mode';
    btn.textContent  = '🎵 Converter para MP3';
    fill.className   = 'progress-bar-fill';
    qualityLabel.textContent = 'Qualidade de áudio:';
    document.getElementById('qualityRow').innerHTML = `
      <div class="quality-chip active" onclick="selectQuality(this,'128')">128 kbps</div>
      <div class="quality-chip" onclick="selectQuality(this,'192')">192 kbps</div>
      <div class="quality-chip" onclick="selectQuality(this,'320')">320 kbps</div>
    `;
    selectedQuality = '128';
    document.getElementById('downloadBtn').className = 'download-btn mp3-dl';
  } else {
    tabMp4.className = 'tab-btn active-mp4';
    btn.className    = 'convert-btn mp4-mode';
    btn.textContent  = '🎬 Converter para MP4';
    fill.className   = 'progress-bar-fill mp4';
    qualityLabel.textContent = 'Resolução do vídeo:';
    document.getElementById('qualityRow').innerHTML = `
      <div class="quality-chip active-blue" onclick="selectQuality(this,'360')">360p</div>
      <div class="quality-chip" onclick="selectQuality(this,'480')">480p</div>
      <div class="quality-chip" onclick="selectQuality(this,'720')">720p HD</div>
      <div class="quality-chip" onclick="selectQuality(this,'1080')">1080p FHD</div>
    `;
    selectedQuality = '360';
    document.getElementById('downloadBtn').className = 'download-btn mp4-dl';
  }
}

function selectQuality(el, q) {
  selectedQuality = q;
  document.querySelectorAll('.quality-chip').forEach(c => c.className = 'quality-chip');
  el.className = currentMode === 'mp3' ? 'quality-chip active' : 'quality-chip active-blue';
}

async function pasteFromClipboard() {
  try {
    const text = await navigator.clipboard.readText();
    document.getElementById('urlInput').value = text;
  } catch (e) {
    setStatus('Cole o link manualmente no campo acima.', 'error');
  }
}

// ─── Conversão principal ─────────────────────────────────────────────────────
// Usa o endpoint público do yt1s.com (y2mate) que responde JSON sem CORS.
// Fluxo: 1) analyze  →  2) convert  →  3) exibe link de download

async function startConvert() {
  const rawUrl = document.getElementById('urlInput').value.trim();
  if (!rawUrl) { setStatus('Cole o link do YouTube antes de converter.', 'error'); return; }

  const videoId = extractVideoId(rawUrl);
  if (!videoId) { setStatus('Link inválido.', 'error'); return; }

  const btn = document.getElementById('convertBtn');
  btn.disabled  = true;
  btn.innerHTML = '<span class="spinner"></span> Buscando informações...';
  document.getElementById('resultCard').style.display = 'none';
  setProgress(10);
  setStatus('Buscando informações do vídeo...');

  try {
    const format  = currentMode === 'mp3' ? 'mp3' : 'mp4';
    const quality = selectedQuality;

    // Pega título e thumbnail
    const infoRes = await fetch(`/api/info?videoId=${videoId}`);
    const info    = await infoRes.json();
    if (info.error) throw new Error(info.error);

    setProgress(30);
    btn.innerHTML = '<span class="spinner"></span> Baixando e convertendo...';
    setStatus('Baixando... pode levar alguns segundos.');

    document.getElementById('resultThumb').src = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
    document.getElementById('resultTitle').textContent = info.title;
    document.getElementById('resultMeta').textContent =
      `${format.toUpperCase()} · ${quality}${currentMode === 'mp3' ? ' kbps' : 'p'}`;

    // Monta link de download direto (o servidor vai fazer streaming do arquivo)
    const downloadUrl = `/api/download?videoId=${videoId}&format=${format}&quality=${quality}`;

    setProgress(100);
    setStatus('✅ Pronto! Clique em Baixar.', 'success');

    const dlBtn = document.getElementById('downloadBtn');
    dlBtn.href      = downloadUrl;
    dlBtn.download  = info.title + '.' + format;
    dlBtn.className = currentMode === 'mp3' ? 'download-btn mp3-dl' : 'download-btn mp4-dl';
    dlBtn.innerHTML = `⬇ Baixar ${format.toUpperCase()}`;

    document.getElementById('resultCard').style.display = 'block';

  } catch (err) {
    console.error('[YTDownloader]', err);
    hideProgress();
    setStatus('❌ ' + (err.message || 'Erro desconhecido.'), 'error');
  }

  btn.disabled  = false;
  btn.innerHTML = currentMode === 'mp3' ? '🎵 Converter para MP3' : '🎬 Converter para MP4';
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }