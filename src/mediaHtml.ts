export type ExamPdfQuestion = {
  q: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  subject?: string;
};

export type ExamPdfPaperPayload = {
  id: string;
  titleBn: string;
  orgBn: string;
  examDateBn: string;
  totalMarksBn: string;
  durationBn: string;
  summaryBn: string;
  questions: ExamPdfQuestion[];
};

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

export function pdfJsReaderHtml(
  pdfUrl: string,
  title = 'Document',
  opts: { base64Data?: string; authToken?: string } = {}
): string {
  const safeUrl = JSON.stringify(pdfUrl || '');
  const safeB64 = opts.base64Data ? JSON.stringify(opts.base64Data) : 'null';
  const safeAuth = opts.authToken ? JSON.stringify(opts.authToken) : 'null';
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
  body { background: #0b1120; color: #f8fafc; font-family: system-ui, -apple-system, sans-serif; }
  .toolbar {
    position: sticky; top: 0; z-index: 30;
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px;
    background: rgba(15, 23, 42, 0.96); padding: 9px 10px;
    border-bottom: 1px solid #1e293b;
    backdrop-filter: blur(8px);
  }
  .group { display: flex; align-items: center; gap: 5px; }
  button {
    background: #1e293b; color: #f8fafc; border: 1px solid #334155;
    border-radius: 9px; padding: 6px 10px; font-size: 12.5px; font-weight: 800;
  }
  button.active { background: #2563eb; border-color: #3b82f6; color: #fff; }
  button:disabled { opacity: 0.38; }
  .info { font-size: 12px; font-weight: 800; color: #e2e8f0; min-width: 56px; text-align: center; }
  #stage {
    width: 100%; overflow-x: auto; padding: 10px 6px 48px;
    display: flex; flex-direction: column; align-items: center; gap: 12px;
  }
  canvas {
    background: #ffffff; border-radius: 6px; box-shadow: 0 8px 26px rgba(0,0,0,0.48);
    max-width: none;
  }
  .pageTag {
    font-size: 11px; color: #94a3b8; font-weight: 700; margin-top: -6px; margin-bottom: 4px;
  }
  #status { padding: 26px 16px; text-align: center; color: #cbd5e1; font-size: 13.5px; line-height: 1.5; }
  #fallbackFrame { width: 100%; height: calc(100vh - 54px); border: 0; display: none; background: #fff; }
</style>
</head>
<body>
  <div class="toolbar">
    <div class="group" id="pagerGroup">
      <button id="prev">◀</button>
      <span class="info" id="pageInfo">লোড হচ্ছে…</span>
      <button id="next">▶</button>
    </div>
    <div class="group">
      <button id="modeBtn">সব পাতা</button>
      <button id="zoomOut">−</button>
      <span class="info" id="zoomInfo" style="min-width:42px">100%</span>
      <button id="zoomIn">+</button>
    </div>
  </div>
  <div id="status">পিডিএফ ডকুমেন্ট প্রস্তুত হচ্ছে, একটু অপেক্ষা করুন…</div>
  <div id="stage"></div>
  <iframe id="fallbackFrame" sandbox="allow-scripts allow-same-origin allow-popups"></iframe>

  <script>
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    var url = ${safeUrl};
    var b64 = ${safeB64};
    var authToken = ${safeAuth};
    var pdfDoc = null, pageNum = 1, zoom = 1.0, allPagesMode = false, renderToken = 0;

    var stage = document.getElementById('stage');
    var statusEl = document.getElementById('status');
    var pageInfo = document.getElementById('pageInfo');
    var zoomInfo = document.getElementById('zoomInfo');
    var prevBtn = document.getElementById('prev');
    var nextBtn = document.getElementById('next');
    var modeBtn = document.getElementById('modeBtn');
    var fallbackFrame = document.getElementById('fallbackFrame');

    function decodeBase64ToBytes(base64) {
      var raw = atob(base64);
      var len = raw.length;
      var arr = new Uint8Array(len);
      for (var i = 0; i < len; i++) arr[i] = raw.charCodeAt(i);
      return arr;
    }

    function renderSingleCanvas(num, container, myToken) {
      return pdfDoc.getPage(num).then(function(page) {
        if (myToken !== renderToken) return;
        var baseVp = page.getViewport({ scale: 1 });
        var fitWidth = Math.max(300, window.innerWidth - 14);
        var cssScale = (fitWidth / baseVp.width) * zoom;
        var dpr = Math.min(2.4, Math.max(1.5, window.devicePixelRatio || 2));
        var renderVp = page.getViewport({ scale: cssScale * dpr });

        var canvas = document.createElement('canvas');
        var ctx = canvas.getContext('2d');
        canvas.width = Math.floor(renderVp.width);
        canvas.height = Math.floor(renderVp.height);
        canvas.style.width = Math.floor(baseVp.width * cssScale) + 'px';
        canvas.style.height = Math.floor(baseVp.height * cssScale) + 'px';
        container.appendChild(canvas);

        if (pdfDoc.numPages > 1) {
          var tag = document.createElement('div');
          tag.className = 'pageTag';
          tag.textContent = 'পাতা ' + num + ' / ' + pdfDoc.numPages;
          container.appendChild(tag);
        }
        return page.render({ canvasContext: ctx, viewport: renderVp }).promise;
      });
    }

    function drawCurrentView() {
      if (!pdfDoc) return;
      renderToken++;
      var myToken = renderToken;
      stage.innerHTML = '';
      statusEl.style.display = 'block';
      zoomInfo.textContent = Math.round(zoom * 100) + '%';

      if (allPagesMode) {
        var maxStack = Math.min(pdfDoc.numPages, 20);
        statusEl.textContent = 'সব পাতা রেন্ডার হচ্ছে (১–' + maxStack + ')…';
        pageInfo.textContent = '১–' + maxStack + ' / ' + pdfDoc.numPages;
        prevBtn.disabled = true;
        nextBtn.disabled = true;

        var chain = Promise.resolve();
        for (var p = 1; p <= maxStack; p++) {
          (function(pNum) {
            chain = chain.then(function() {
              if (myToken !== renderToken) return;
              return renderSingleCanvas(pNum, stage, myToken);
            });
          })(p);
        }
        chain.then(function() {
          if (myToken === renderToken) statusEl.style.display = 'none';
        }).catch(function(err) {
          statusEl.textContent = 'পাতা রেন্ডার ত্রুটি: ' + (err && err.message ? err.message : 'Error');
        });
      } else {
        statusEl.textContent = 'পাতা ' + pageNum + ' প্রস্তুত হচ্ছে…';
        pageInfo.textContent = pageNum + ' / ' + pdfDoc.numPages;
        prevBtn.disabled = pageNum <= 1;
        nextBtn.disabled = pageNum >= pdfDoc.numPages;

        renderSingleCanvas(pageNum, stage, myToken).then(function() {
          if (myToken === renderToken) statusEl.style.display = 'none';
        }).catch(function(err) {
          statusEl.style.display = 'block';
          statusEl.textContent = 'পাতা লোড করা যায়নি: ' + (err && err.message ? err.message : 'Error');
        });
      }
    }

    prevBtn.onclick = function() {
      if (!allPagesMode && pageNum > 1) { pageNum--; window.scrollTo(0, 0); drawCurrentView(); }
    };
    nextBtn.onclick = function() {
      if (!allPagesMode && pdfDoc && pageNum < pdfDoc.numPages) { pageNum++; window.scrollTo(0, 0); drawCurrentView(); }
    };
    modeBtn.onclick = function() {
      if (!pdfDoc || pdfDoc.numPages <= 1) return;
      allPagesMode = !allPagesMode;
      modeBtn.className = allPagesMode ? 'active' : '';
      modeBtn.textContent = allPagesMode ? 'এক পাতা' : 'সব পাতা';
      window.scrollTo(0, 0);
      drawCurrentView();
    };
    document.getElementById('zoomIn').onclick = function() {
      if (zoom < 3.25) { zoom = Math.round((zoom + 0.25) * 100) / 100; drawCurrentView(); }
    };
    document.getElementById('zoomOut').onclick = function() {
      if (zoom > 0.75) { zoom = Math.round((zoom - 0.25) * 100) / 100; drawCurrentView(); }
    };

    function activateGoogleDocsFallback() {
      if (!url || !/^https?:\\/\\//i.test(url)) return false;
      stage.style.display = 'none';
      statusEl.style.display = 'none';
      fallbackFrame.style.display = 'block';
      fallbackFrame.src = 'https://docs.google.com/gview?embedded=true&url=' + encodeURIComponent(url);
      pageInfo.textContent = 'ক্লাউড ভিউ';
      return true;
    }

    try {
      var docParams;
      if (b64 && b64.length > 16) {
        docParams = { data: decodeBase64ToBytes(b64) };
      } else {
        docParams = {
          url: url,
          rangeChunkSize: 524288,
          disableAutoFetch: true,
          disableStream: false,
          httpHeaders: authToken ? { Authorization: 'Bearer ' + authToken } : undefined
        };
      }
      pdfjsLib.getDocument(docParams).promise.then(function(doc) {
        pdfDoc = doc;
        if (doc.numPages > 1 && doc.numPages <= 6 && b64) {
          allPagesMode = true;
          modeBtn.className = 'active';
          modeBtn.textContent = 'এক পাতা';
        }
        if (doc.numPages <= 1) {
          modeBtn.style.display = 'none';
        }
        drawCurrentView();
      }).catch(function(err) {
        if (!activateGoogleDocsFallback()) {
          statusEl.textContent = 'PDF ফাইল খোলা যায়নি (' + (err && err.message ? err.message : 'Error') + ')। উপরের বাটনে বাহ্যিক ব্রাউজারে খুলুন।';
        }
      });
    } catch ( outerErr ) {
      if (!activateGoogleDocsFallback()) {
        statusEl.textContent = 'PDF রেন্ডার করা যায়নি।';
      }
    }
  </script>
</body>
</html>`;
}

export function imageZoomViewerHtml(imageUri: string, title = 'Circular Image'): string {
  const safeSrc = JSON.stringify(imageUri);
  const safeTitle = String(title).replace(/[<>&"]/g, '');
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=6,user-scalable=yes" />
<title>${safeTitle}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #0b1120; color: #f8fafc; font-family: system-ui, sans-serif; }
  .toolbar {
    position: sticky; top: 0; z-index: 20;
    display: flex; align-items: center; justify-content: space-between;
    background: rgba(15, 23, 42, 0.95); padding: 9px 12px; border-bottom: 1px solid #1e293b;
  }
  .group { display: flex; align-items: center; gap: 6px; }
  button {
    background: #1e293b; color: #f8fafc; border: 1px solid #334155;
    border-radius: 8px; padding: 6px 11px; font-size: 12.5px; font-weight: 800;
  }
  #wrap { width: 100%; overflow: auto; padding: 10px 6px 40px; text-align: center; }
  img { width: 100%; height: auto; border-radius: 6px; background: #fff; box-shadow: 0 8px 24px rgba(0,0,0,0.45); transform-origin: top left; }
</style>
</head>
<body>
  <div class="toolbar">
    <span style="font-size:12px;font-weight:800;color:#93c5fd">ছবি সার্কুলার ভিউয়ার (পিঞ্চ জুম সচল)</span>
    <div class="group">
      <button id="out">−</button>
      <span id="zl" style="font-size:12px;font-weight:800;min-width:44px;text-align:center">100%</span>
      <button id="in">+</button>
    </div>
  </div>
  <div id="wrap"><img id="pic" alt="Circular" /></div>
  <script>
    var z = 100;
    var img = document.getElementById('pic');
    var zl = document.getElementById('zl');
    img.src = ${safeSrc};
    function apply() {
      img.style.width = z + '%';
      zl.textContent = z + '%';
    }
    document.getElementById('in').onclick = function() { if (z < 350) { z += 25; apply(); } };
    document.getElementById('out').onclick = function() { if (z > 75) { z -= 25; apply(); } };
  </script>
</body>
</html>`;
}

export function examPaperPdfHtml(paper: ExamPdfPaperPayload): string {
  const safeJson = JSON.stringify(paper).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html lang="bn">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=4,user-scalable=yes" />
<title>${paper.titleBn.replace(/[<>&"]/g, '')}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #0f172a; color: #0f172a; font-family: system-ui, -apple-system, 'Noto Sans Bengali', sans-serif; padding: 0 0 36px; }
  .bar {
    position: sticky; top: 0; z-index: 30;
    background: rgba(15, 23, 42, 0.96); color: #fff;
    padding: 9px 11px; border-bottom: 1px solid #1e293b;
    display: flex; align-items: center; justify-content: space-between; gap: 6px;
  }
  .bar button {
    background: #1e293b; color: #f8fafc; border: 1px solid #334155;
    border-radius: 9px; padding: 6px 10px; font-size: 12px; font-weight: 800;
  }
  .bar button.primary { background: #2563eb; border-color: #3b82f6; }
  .sheet {
    max-width: 780px; margin: 12px auto; background: #ffffff;
    border-radius: 10px; padding: 18px 15px 26px;
    box-shadow: 0 12px 34px rgba(0,0,0,0.45);
    width: calc(100% - 16px);
  }
  .head {
    text-align: center; border-bottom: 2px double #1e293b; padding-bottom: 12px; margin-bottom: 14px;
  }
  .badge {
    display: inline-block; background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe;
    border-radius: 20px; padding: 3px 11px; font-size: 11px; font-weight: 800; margin-bottom: 6px;
  }
  .head h1 { font-size: 18px; font-weight: 900; color: #0f172a; line-height: 1.35; }
  .head .org { font-size: 13px; color: #334155; font-weight: 700; margin-top: 3px; }
  .metaRow {
    display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px;
    margin-top: 9px; padding-top: 8px; border-top: 1px dashed #cbd5e1;
    font-size: 11.5px; font-weight: 800; color: #475569;
  }
  .summary {
    background: #f8fafc; border-left: 3.5px solid #2563eb; padding: 9px 11px;
    border-radius: 6px; font-size: 12px; color: #334155; margin-bottom: 14px; line-height: 1.5;
  }
  .qItem {
    padding: 11px 0; border-bottom: 1px solid #e2e8f0; page-break-inside: avoid;
  }
  .qTop { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; margin-bottom: 7px; }
  .qTitle { font-size: 14px; font-weight: 800; color: #0f172a; line-height: 1.45; }
  .qSubj {
    font-size: 10.5px; font-weight: 800; color: #4338ca; background: #eef2ff;
    padding: 2px 7px; border-radius: 6px; white-space: nowrap;
  }
  .opts { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 10px; margin-top: 4px; }
  @media (max-width: 440px) { .opts { grid-template-columns: 1fr; } }
  .opt {
    display: flex; align-items: center; gap: 7px; font-size: 13px; color: #1e293b;
    padding: 5px 8px; border-radius: 7px; border: 1px solid #e2e8f0; background: #fcfcfd;
  }
  .bub {
    width: 21px; height: 21px; border-radius: 50%; border: 1.5px solid #64748b;
    display: inline-flex; align-items: center; justify-content: center;
    font-size: 11px; font-weight: 900; color: #334155; flex-shrink: 0;
  }
  body.show-ans .opt.correct { background: #ecfdf5; border-color: #10b981; color: #065f46; font-weight: 800; }
  body.show-ans .opt.correct .bub { background: #059669; border-color: #059669; color: #ffffff; }
  .ansBox {
    display: none; margin-top: 7px; background: #f0fdf4; border: 1px solid #bbf7d0;
    border-radius: 7px; padding: 7px 10px; font-size: 12px; color: #166534; line-height: 1.5;
  }
  body.show-ans .ansBox { display: block; }
  .foot {
    margin-top: 16px; text-align: center; font-size: 11px; color: #64748b; font-weight: 700;
  }
  @media print {
    body { background: #fff; padding: 0; }
    .bar { display: none; }
    .sheet { box-shadow: none; margin: 0; width: 100%; max-width: none; }
  }
</style>
</head>
<body class="show-ans">
  <div class="bar">
    <div style="display:flex;gap:6px;align-items:center">
      <button id="toggleAns" class="primary">উত্তর লুকান (নিজে প্র্যাকটিস)</button>
    </div>
    <div style="display:flex;gap:5px;align-items:center">
      <button id="zOut">−</button>
      <button id="zIn">+</button>
    </div>
  </div>

  <div class="sheet" id="paperSheet"></div>

  <script>
    var data = ${safeJson};
    var bnDigits = ['০','১','২','৩','৪','৫','৬','৭','৮','৯'];
    var letters = ['ক','খ','গ','ঘ'];
    function bn(n) { return String(n).replace(/\\d/g, function(d){ return bnDigits[Number(d)] || d; }); }
    function esc(s) {
      return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    }

    var sheet = document.getElementById('paperSheet');
    var html = '<div class="head">' +
      '<div class="badge">JobMama অফিশিয়াল প্রশ্নপত্র ও সমাধান PDF</div>' +
      '<h1>' + esc(data.titleBn) + '</h1>' +
      '<div class="org">' + esc(data.orgBn) + '</div>' +
      '<div class="metaRow">' +
        '<span>📅 পরীক্ষার তারিখ: ' + esc(data.examDateBn) + '</span>' +
        '<span>⏱ সময়: ' + esc(data.durationBn) + '</span>' +
        '<span>🎯 পূর্ণমান: ' + esc(data.totalMarksBn) + '</span>' +
      '</div>' +
    '</div>' +
    '<div class="summary">' + esc(data.summaryBn) + '</div>';

    for (var i = 0; i < data.questions.length; i++) {
      var item = data.questions[i];
      html += '<div class="qItem"><div class="qTop">' +
        '<div class="qTitle">' + bn(i + 1) + '. ' + esc(item.q) + '</div>' +
        (item.subject ? '<span class="qSubj">' + esc(item.subject) + '</span>' : '') +
      '</div><div class="opts">';
      for (var j = 0; j < item.options.length; j++) {
        var corr = j === item.correctIndex ? ' correct' : '';
        html += '<div class="opt' + corr + '"><span class="bub">' + letters[j] + '</span><span>' + esc(item.options[j]) + '</span></div>';
      }
      html += '</div><div class="ansBox"><strong>সঠিক উত্তর: (' + letters[item.correctIndex] + ') ' + esc(item.options[item.correctIndex]) + '</strong><br/>ব্যাখ্যা: ' + esc(item.explanation) + '</div></div>';
    }
    html += '<div class="foot">JobMama · আপনার ক্যারিয়ারের বিশ্বস্ত সঙ্গী · https://jobmama.pages.dev</div>';
    sheet.innerHTML = html;

    var showAns = true;
    var toggleBtn = document.getElementById('toggleAns');
    toggleBtn.onclick = function() {
      showAns = !showAns;
      document.body.className = showAns ? 'show-ans' : '';
      toggleBtn.textContent = showAns ? 'উত্তর লুকান (নিজে প্র্যাকটিস)' : 'উত্তর ও ব্যাখ্যা দেখান';
    };

    var fontScale = 100;
    document.getElementById('zIn').onclick = function() {
      if (fontScale < 145) { fontScale += 10; sheet.style.zoom = (fontScale / 100); }
    };
    document.getElementById('zOut').onclick = function() {
      if (fontScale > 80) { fontScale -= 10; sheet.style.zoom = (fontScale / 100); }
    };
  </script>
</body>
</html>`;
}
