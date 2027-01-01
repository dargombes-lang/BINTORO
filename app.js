// =========================================================
// BAGIAN 1/3: NATIVE RTA BRIDGE & MASTER-OUT BIN HELPER
// =========================================================
let nativeRtaBins = null;
let nativeChunkCount = 0;
let lastNativeRtaMs = 0;
let smoothedMasterBins = new Float32Array(32);
let peakHoldMasterBins = new Float32Array(32);

function parseNativeRtaPayload(ev) {
  let payload = ev && "detail" in ev ? ev.detail : ev;
  if (typeof payload === "string") {
    try {
      payload = JSON.parse(payload);
    } catch (_) {
      payload = null;
    }
  }
  if (!payload) return null;
  if (Array.isArray(payload.bins)) return payload.bins;
  if (Array.isArray(payload)) return payload;
  return null;
}

function handleNativeRtaEvent(ev) {
  const rawBins = parseNativeRtaPayload(ev);
  if (!Array.isArray(rawBins) || rawBins.length < 32) return;

  const cleaned = rawBins
    .map((v) => Number(v))
    .filter((v) => Number.isFinite(v));
  if (cleaned.length < 32) return;

  nativeRtaBins = cleaned;
  nativeChunkCount += 1;
  lastNativeRtaMs = performance.now();
}

if (!window.__bintoroNativeRtaBound) {
  window.__bintoroNativeRtaBound = true;
  window.addEventListener("bintoro:native-rta", handleNativeRtaEvent);
}

function resampleMasterBins(src, targetLen = 32) {
  if (!src || !src.length) return null;
  const out = new Float32Array(targetLen);
  const n = src.length;
  for (let i = 0; i < targetLen; i++) {
    const start = Math.floor((i * n) / targetLen);
    const end = Math.max(start + 1, Math.floor(((i + 1) * n) / targetLen));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end && j < n; j++) {
      const raw = Number(src[j]);
      if (!Number.isFinite(raw)) continue;
      sum += raw > 1 ? Math.min(1, raw / 255) : Math.max(0, Math.min(1, raw));
      count++;
    }
    out[i] = count ? sum / count : 0;
  }
  return out;
}

function getMasterOutRtaBins(targetLen = 32) {
  const now = performance.now();
  const isMuted =
    typeof finalMasterMuted !== "undefined" ? Boolean(finalMasterMuted) : false;

  if (
    typeof masterOutAnalyser !== "undefined" &&
    masterOutAnalyser &&
    typeof audioCtx !== "undefined" &&
    audioCtx &&
    audioCtx.state === "running"
  ) {
    if (
      typeof masterOutFreqData === "undefined" ||
      !masterOutFreqData ||
      masterOutFreqData.length !== masterOutAnalyser.frequencyBinCount
    ) {
      masterOutFreqData = new Uint8Array(masterOutAnalyser.frequencyBinCount);
    }
    masterOutAnalyser.getByteFrequencyData(masterOutFreqData);
    const bins = resampleMasterBins(masterOutFreqData, targetLen);
    if (bins && isMuted) bins.fill(0);
    return bins;
  }

  if (
    Array.isArray(nativeRtaBins) &&
    nativeRtaBins.length > 0 &&
    now - lastNativeRtaMs < 1500
  ) {
    const bins = resampleMasterBins(nativeRtaBins, targetLen);
    if (bins && isMuted) bins.fill(0);
    return bins;
  }

  return null;
}
// =========================================================
// BAGIAN 2/3: POST-MASTER-OUT WIRING & RTA CANVAS RENDER
// =========================================================
function wireMasterOutAnalyser(ctx, sourceBeforeMute, muteGainNode, destNode) {
  if (!ctx || !sourceBeforeMute) return null;
  if (typeof masterOutAnalyser === "undefined" || !masterOutAnalyser) {
    masterOutAnalyser = ctx.createAnalyser();
    masterOutAnalyser.fftSize = 2048;
    masterOutAnalyser.smoothingTimeConstant = 0.72;
  }
  try {
    sourceBeforeMute.disconnect(masterOutAnalyser);
  } catch (_) {}

  const tapNode = muteGainNode || sourceBeforeMute;
  tapNode.connect(masterOutAnalyser);

  if (destNode && muteGainNode && muteGainNode !== destNode) {
    try {
      muteGainNode.connect(destNode);
    } catch (_) {}
  }
  return masterOutAnalyser;
}

function stepSmoothedMasterBins(rawBins, decay = 0.14) {
  for (let i = 0; i < 32; i++) {
    const target = rawBins ? rawBins[i] : 0;
    if (target >= smoothedMasterBins[i]) {
      smoothedMasterBins[i] = target;
    } else {
      smoothedMasterBins[i] = Math.max(0, smoothedMasterBins[i] - decay);
    }

    if (smoothedMasterBins[i] >= peakHoldMasterBins[i]) {
      peakHoldMasterBins[i] = smoothedMasterBins[i];
    } else {
      peakHoldMasterBins[i] = Math.max(0, peakHoldMasterBins[i] - 0.008);
    }
  }
}

function drawMasterOutRtaFrame() {
  const rtaActive =
    typeof rtaEnabled === "undefined" ? true : Boolean(rtaEnabled);
  const peakActive =
    typeof peakHoldEnabled === "undefined" ? true : Boolean(peakHoldEnabled);
  const freshBins = rtaActive ? getMasterOutRtaBins(32) : null;

  stepSmoothedMasterBins(freshBins);

  const canvas = document.getElementById("eqCanvas");
  if (canvas) {
    const ctx = canvas.getContext("2d");
    const w = canvas.width || canvas.clientWidth || 640;
    const h = canvas.height || canvas.clientHeight || 175;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;

    ctx.clearRect(0, 0, w, h);
    const barW = w / 32;
    for (let i = 0; i < 32; i++) {
      const v = smoothedMasterBins[i];
      const barH = Math.max(2, v * (h - 14));
      const x = i * barW + 1;
      const y = h - barH;

      ctx.fillStyle = v > 0.85 ? "#ef4444" : v > 0.6 ? "#f59e0b" : "#22c55e";
      ctx.fillRect(x, y, Math.max(2, barW - 2), barH);

      if (peakActive && peakHoldMasterBins[i] > 0.04) {
        const py = h - peakHoldMasterBins[i] * (h - 14);
        ctx.fillStyle = "#ff9d00";
        ctx.fillRect(x, py, Math.max(2, barW - 2), 2);
      }
    }
  }

  syncLogoLedFrameFromMaster(smoothedMasterBins);
}
// =========================================================
// BAGIAN 3/3: LED STRIP SYNC, RACK COLLAPSE & RAF LOOP
// =========================================================
function renderMasterLedStrip(containerId, count, values, isVertical = false) {
  const el = document.getElementById(containerId);
  if (!el) return;
  if (el.children.length !== count) {
    el.innerHTML = "";
    for (let i = 0; i < count; i++) {
      const dot = document.createElement("span");
      dot.className = isVertical ? "logo-side-seg" : "logo-led-dot";
      el.appendChild(dot);
    }
  }
  for (let i = 0; i < count; i++) {
    const idx = Math.min(31, Math.floor((i / Math.max(1, count)) * 32));
    const level = values[idx] || 0;
    const child = el.children[i];
    child.className = isVertical ? "logo-side-seg" : "logo-led-dot";
    if (level > 0.85) {
      child.classList.add("lit-red");
    } else if (level > 0.58) {
      child.classList.add(isVertical ? "lit-orange" : "lit-amber");
    } else if (level > 0.05) {
      child.classList.add("lit-green");
    }
  }
}

function syncLogoLedFrameFromMaster(bins) {
  renderMasterLedStrip("logoLedTop", 24, bins, false);
  renderMasterLedStrip("logoLedBottom", 24, bins, false);
  renderMasterLedStrip("logoLedLeft", 12, bins, true);
  renderMasterLedStrip("logoLedRight", 12, bins, true);
}

function bindRackCollapseControls() {
  document.querySelectorAll("[data-collapse-rack]").forEach((btn) => {
    if (btn.dataset.boundCollapse === "1") return;
    btn.dataset.boundCollapse = "1";
    btn.addEventListener("click", () => {
      const targetId = btn.getAttribute("data-collapse-rack");
      const unit = targetId
        ? document.getElementById(targetId)
        : btn.closest(".rack-unit");
      if (!unit) return;
      unit.classList.toggle("is-collapsed");
    });
  });
}

let masterOutRtaRafId = null;
function startMasterOutRtaLoop() {
  if (masterOutRtaRafId) cancelAnimationFrame(masterOutRtaRafId);
  const tick = () => {
    drawMasterOutRtaFrame();
    masterOutRtaRafId = requestAnimationFrame(tick);
  };
  masterOutRtaRafId = requestAnimationFrame(tick);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    bindRackCollapseControls();
    startMasterOutRtaLoop();
  });
} else {
  bindRackCollapseControls();
  startMasterOutRtaLoop();
}
