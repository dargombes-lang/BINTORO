// Rack 02 Controller: 32-Band EQ, RTA Visualizer & Crossover
export function initRack02(ctx = {}) {
  const root = document.getElementById("rack02");
  if (!root) return null;

  // 1. Setup LED Meter Bars (24 Segmen)
  const inBar = root.querySelector("#inLedSegments");
  const outBar = root.querySelector("#outLedSegments");
  const dbReadout = root.querySelector("#dbReadout");
  const routingStatus = root.querySelector("#routingStatus");

  [inBar, outBar].forEach((bar) => {
    if (bar && bar.children.length === 0) {
      for (let i = 0; i < 24; i++) {
        const seg = document.createElement("div");
        seg.className = "led-seg";
        bar.appendChild(seg);
      }
    }
  });

  // 2. Setup Switch Buttons & State
  const rtaBtn = root.querySelector("#rtaBtn");
  const peakHoldBtn = root.querySelector("#peakHoldBtn");
  const fbqBtn = root.querySelector("#fbqBtn");

  const state = {
    rtaOn: rtaBtn ? rtaBtn.classList.contains("active-green") : true,
    peakHoldOn: peakHoldBtn ? peakHoldBtn.classList.contains("active-green") : true,
    fbqOn: fbqBtn ? fbqBtn.classList.contains("active-red") : true,
  };

  if (rtaBtn && !state.rtaOn) { rtaBtn.classList.add("active-green"); state.rtaOn = true; }
  if (peakHoldBtn && !state.peakHoldOn) { peakHoldBtn.classList.add("active-green"); state.peakHoldOn = true; }
  if (fbqBtn && !state.fbqOn) { fbqBtn.classList.add("active-red"); state.fbqOn = true; }

  rtaBtn?.addEventListener("click", () => {
    state.rtaOn = !state.rtaOn;
    rtaBtn.classList.toggle("active-green", state.rtaOn);
  });

  peakHoldBtn?.addEventListener("click", () => {
    state.peakHoldOn = !state.peakHoldOn;
    peakHoldBtn.classList.toggle("active-green", state.peakHoldOn);
  });

  fbqBtn?.addEventListener("click", () => {
    state.fbqOn = !state.fbqOn;
    fbqBtn.classList.toggle("active-red", state.fbqOn);
  });

  // 3. Setup RTA Canvas
  const canvas = root.querySelector("#eqCanvas");
  if (!canvas) return { root, ctx };
  const c = canvas.getContext("2d");

  const BANDS = 32;
  const freqs = [
    "20", "25", "31.5", "40", "50", "63", "80", "100",
    "125", "160", "200", "250", "315", "400", "500", "630",
    "800", "1k", "1.25k", "1.6k", "2k", "2.5k", "3.15k", "4k",
    "5k", "6.3k", "8k", "10k", "12.5k", "16k", "18k", "20k"
  ];

  const peaks = new Float32Array(BANDS);
  const smoothed = new Float32Array(BANDS);
  let analyser = ctx.analyser || null;
  let dataArray = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
  let rafId = null;

  // Allow app.js to inject AnalyserNode later once AudioContext resumes
  function setAnalyser(node) {
    analyser = node;
    if (analyser) {
      dataArray = new Uint8Array(analyser.frequencyBinCount);
      if (routingStatus) routingStatus.textContent = "LIVE — RTA CONNECTED";
    }
  }

  function updateMeters(avgNorm) {
    const level = Math.round(avgNorm * 24);
    const updateBar = (bar) => {
      if (!bar) return;
      for (let i = 0; i < bar.children.length; i++) {
        const seg = bar.children[i];
        seg.style.opacity = i < level ? "1" : "0.18";
        if (i < level) {
          seg.style.background = i >= 21 ? "#ef4444" : i >= 16 ? "#f59e0b" : "#22c55e";
        }
      }
    };
    updateBar(inBar);
    updateBar(outBar);

    if (dbReadout) {
      const db = avgNorm > 0.005 ? (20 * Math.log10(avgNorm)).toFixed(1) : "-inf";
      dbReadout.textContent = `IN: ${db} dB | OUT: ${db} dB`;
    }
  }

  function drawGrid(w, h) {
    c.strokeStyle = "rgba(148, 163, 184, 0.12)";
    c.lineWidth = 1;
    // Garis horizontal dB
    for (let i = 1; i <= 4; i++) {
      const y = (h / 5) * i;
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(w, y);
      c.stroke();
    }
  }

  function render() {
    const w = canvas.width;
    const h = canvas.height;
    const bottomPad = 18;
    const plotH = h - bottomPad;

    c.clearRect(0, 0, w, h);
    c.fillStyle = "#0b0f16";
    c.fillRect(0, 0, w, h);

    drawGrid(w, h);

    if (!state.rtaOn) {
      updateMeters(0);
      rafId = requestAnimationFrame(render);
      return;
    }

    // Ambil data real dari Web Audio AnalyserNode
    let sum = 0;
    const hasLiveAudio = analyser && dataArray;
    if (hasLiveAudio) {
      analyser.getByteFrequencyData(dataArray);
    }

    const barW = w / BANDS;
    const gap = 4;
    let maxVal = 0;
    let maxIdx = -1;

    for (let i = 0; i < BANDS; i++) {
      let val = 0;
      if (hasLiveAudio) {
        // Logarithmic mapping sederhana untuk 32 band
        const start = Math.floor(Math.pow(i / BANDS, 2.2) * (dataArray.length - 1));
        const end = Math.max(start + 1, Math.floor(Math.pow((i + 1) / BANDS, 2.2) * dataArray.length));
        let binSum = 0;
        for (let b = start; b < end && b < dataArray.length; b++) {
          binSum += dataArray[b];
        }
        val = (binSum / (end - start)) / 255;
      } else {
        // Animasi standby halus kalau belum ada node audio yang disambungkan
        val = 0.04 + Math.abs(Math.sin(performance.now() * 0.002 + i * 0.35)) * 0.06;
      }

      smoothed[i] = smoothed[i] * 0.65 + val * 0.35;
      const v = smoothed[i];
      sum += v;

      if (v > maxVal) {
        maxVal = v;
        maxIdx = i;
      }

      if (state.peakHoldOn) {
        peaks[i] = Math.max(v, peaks[i] - 0.006);
      } else {
        peaks[i] = 0;
      }

      const x = i * barW + gap / 2;
      const bw = Math.max(2, barW - gap);
      const bh = v * plotH;
      const y = plotH - bh;

      // Bar gradient
      const isFbqHot = state.fbqOn && hasLiveAudio && i === maxIdx && maxVal > 0.72;
      const grad = c.createLinearGradient(0, plotH, 0, 0);
      if (isFbqHot) {
        grad.addColorStop(0, "#ef4444");
        grad.addColorStop(1, "#fca5a5");
      } else {
        grad.addColorStop(0, "#0284c7");
        grad.addColorStop(0.65, "#22c55e");
        grad.addColorStop(1, "#f59e0b");
      }

      c.fillStyle = grad;
      c.fillRect(x, y, bw, bh);

      // Peak hold line
      if (state.peakHoldOn && peaks[i] > 0.01) {
        const py = plotH - peaks[i] * plotH;
        c.fillStyle = isFbqHot ? "#ef4444" : "#f8fafc";
        c.fillRect(x, py - 2, bw, 2);
      }

      // Label frekuensi di bawah
      c.fillStyle = "#64748b";
      c.font = "9px monospace";
      c.textAlign = "center";
      if (i % 2 === 0) {
        c.fillText(freqs[i], x + bw / 2, h - 5);
      }
    }

    updateMeters(hasLiveAudio ? sum / BANDS : 0);
    rafId = requestAnimationFrame(render);
  }

  render();

  return {
    root,
    ctx,
    setAnalyser,
    destroy: () => {
      if (rafId) cancelAnimationFrame(rafId);
    },
  };
}
