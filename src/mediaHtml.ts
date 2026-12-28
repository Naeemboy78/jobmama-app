export function youtubeEmbedHtml(
  videoId: string,
  opts: { autoplay?: boolean; mute?: boolean; loop?: boolean } = {}
): string {
  const safeId = String(videoId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const autoplay = opts.autoplay === false ? 0 : 1;
  const mute = opts.mute ? 1 : 0;
  const loopPart = opts.loop ? `loop: 1, playlist: '${safeId}',` : '';
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<meta name="referrer" content="strict-origin-when-cross-origin" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 100%; height: 100%; background: #000; overflow: hidden; }
  #player, iframe { width: 100%; height: 100%; border: 0; display: block; }
</style>
</head>
<body>
  <div id="player"></div>
  <script>
    var player = null;
    var ready = false;
    var pendingRate = 1;
    var tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(tag);

    function onYouTubeIframeAPIReady() {
      player = new YT.Player('player', {
        videoId: '${safeId}',
        playerVars: {
          autoplay: ${autoplay},
          mute: ${mute},
          playsinline: 1,
          rel: 0,
          modestbranding: 1,
          origin: 'https://jobmama.pages.dev',
          ${loopPart}
        },
        events: {
          onReady: function(e) {
            ready = true;
            if (pendingRate !== 1) {
              try { e.target.setPlaybackRate(pendingRate); } catch(err) {}
            }
            if (${autoplay} === 1) {
              try { e.target.playVideo(); } catch(err) {}
            }
          }
        }
      });
    }

    window.__jmSeekBy = function(deltaSec) {
      if (!ready || !player || !player.getCurrentTime) return;
      try {
        var cur = player.getCurrentTime() || 0;
        player.seekTo(Math.max(0, cur + deltaSec), true);
      } catch(e) {}
    };
    window.__jmSetRate = function(rate) {
      pendingRate = rate;
      if (!ready || !player || !player.setPlaybackRate) return;
      try { player.setPlaybackRate(rate); } catch(e) {}
    };
    window.__jmTogglePlay = function() {
      if (!ready || !player || !player.getPlayerState) return;
      try {
        var st = player.getPlayerState();
        if (st === 1) player.pauseVideo(); else player.playVideo();
      } catch(e) {}
    };
    window.__jmToggleMute = function() {
      if (!ready || !player || !player.isMuted) return;
      try {
        if (player.isMuted()) player.unMute(); else player.mute();
      } catch(e) {}
    };
  </script>
</body>
</html>`;
}

export function pdfJsReaderHtml(pdfUrl: string, title = 'Document'): string {
  const safeUrl = JSON.stringify(pdfUrl);
  const safeTitle = String(title).replace(/[<>&"]/g, '');
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=5,user-scalable=yes" />
<title>${safeTitle}</title>
<script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #0f172a; color: #f8fafc; font-family: system-ui, -apple-system, sans-serif; }
  .toolbar {
    position: sticky; top: 0; z-index: 20;
    display: flex; align-items: center; justify-content: space-between; gap: 6px;
    background: rgba(15, 23, 42, 0.95); padding: 10px 12px;
    border-bottom: 1px solid #1e293b;
  }
  .group { display: flex; align-items: center; gap: 6px; }
  button {
    background: #1e293b; color: #f8fafc; border: 1px solid #334155;
    border-radius: 8px; padding: 7px 11px; font-size: 13px; font-weight: 700;
  }
  button:disabled { opacity: 0.4; }
  .info { font-size: 12px; font-weight: 700; color: #cbd5e1; min-width: 68px; text-align: center; }
  #stage {
    width: 100%; overflow-x: auto; padding: 10px 6px 40px;
    display: flex; flex-direction: column; align-items: center;
  }
  canvas {
    background: #fff; border-radius: 4px; box-shadow: 0 6px 24px rgba(0,0,0,0.45);
    max-width: none;
  }
  #status { padding: 28px 16px; text-align: center; color: #94a3b8; font-size: 14px; }
</style>
</head>
<body>
  <div class="toolbar">
    <div class="group">
      <button id="prev">◀ আগের পাতা</button>
      <span class="info" id="pageInfo">লোড হচ্ছে…</span>
      <button id="next">পরের পাতা ▶</button>
    </div>
    <div class="group">
      <button id="zoomOut">−</button>
      <span class="info" id="zoomInfo" style="min-width:44px">100%</span>
      <button id="zoomIn">+</button>
    </div>
  </div>
  <div id="status">পত্রিকার পাতা লোড হচ্ছে, একটু অপেক্ষা করুন…</div>
  <div id="stage"><canvas id="pdfCanvas" style="display:none"></canvas></div>

  <script>
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    const url = ${safeUrl};
    let pdfDoc = null, pageNum = 1, zoom = 1.0, rendering = false, pending = null;
    const canvas = document.getElementById('pdfCanvas');
    const ctx = canvas.getContext('2d');
    const statusEl = document.getElementById('status');
    const pageInfo = document.getElementById('pageInfo');
    const zoomInfo = document.getElementById('zoomInfo');
    const prevBtn = document.getElementById('prev');
    const nextBtn = document.getElementById('next');

    function renderPage(num) {
      rendering = true;
      statusEl.style.display = 'block';
      statusEl.textContent = 'পাতা ' + num + ' প্রস্তুত হচ্ছে…';
      pdfDoc.getPage(num).then(function(page) {
        const baseVp = page.getViewport({ scale: 1 });
        const fitWidth = Math.max(320, window.innerWidth - 16);
        const cssScale = (fitWidth / baseVp.width) * zoom;
        const dpr = Math.min(2.5, Math.max(1.5, window.devicePixelRatio || 2));
        const renderVp = page.getViewport({ scale: cssScale * dpr });

        canvas.width = Math.floor(renderVp.width);
        canvas.height = Math.floor(renderVp.height);
        canvas.style.width = Math.floor(baseVp.width * cssScale) + 'px';
        canvas.style.height = Math.floor(baseVp.height * cssScale) + 'px';
        canvas.style.display = 'block';

        return page.render({ canvasContext: ctx, viewport: renderVp }).promise;
      }).then(function() {
        rendering = false;
        statusEl.style.display = 'none';
        pageInfo.textContent = pageNum + ' / ' + pdfDoc.numPages;
        zoomInfo.textContent = Math.round(zoom * 100) + '%';
        prevBtn.disabled = pageNum <= 1;
        nextBtn.disabled = pageNum >= pdfDoc.numPages;
        if (pending !== null) {
          const next = pending; pending = null; renderPage(next);
        }
      }).catch(function(err) {
        rendering = false;
        statusEl.style.display = 'block';
        statusEl.textContent = 'পাতা লোড করা যায়নি: ' + (err && err.message ? err.message : 'Error');
      });
    }

    function queueRender(num) {
      if (rendering) pending = num; else renderPage(num);
    }

    prevBtn.onclick = function() { if (pageNum > 1) { pageNum--; window.scrollTo(0, 0); queueRender(pageNum); } };
    nextBtn.onclick = function() { if (pdfDoc && pageNum < pdfDoc.numPages) { pageNum++; window.scrollTo(0, 0); queueRender(pageNum); } };
    document.getElementById('zoomIn').onclick = function() { if (zoom < 3.0) { zoom = Math.round((zoom + 0.25) * 100) / 100; queueRender(pageNum); } };
    document.getElementById('zoomOut').onclick = function() { if (zoom > 0.75) { zoom = Math.round((zoom - 0.25) * 100) / 100; queueRender(pageNum); } };

    pdfjsLib.getDocument({
      url: url,
      rangeChunkSize: 524288,
      disableAutoFetch: true,
      disableStream: false
    }).promise.then(function(doc) {
      pdfDoc = doc;
      renderPage(1);
    }).catch(function(err) {
      statusEl.textContent = 'PDF ফাইল খোলা যায়নি (' + (err && err.message ? err.message : 'Network error') + ')। উপরের Direct বাটনে ট্যাপ করুন।';
    });
  </script>
</body>
</html>`;
}
