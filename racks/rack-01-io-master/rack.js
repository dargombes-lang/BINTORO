// Rack 01 Controller: Single Hardwired Loopback I/O, Trim, Master Out & Logo LED
export function initRack01(ctx = {}) {
  const root = document.getElementById("rack01");
  if (!root) return null;

  const lockAutoRouting = () => {
    const inputSelect = root.querySelector("#inputSelect");
    const inputModeSelect = root.querySelector("#inputModeSelect");
    const outputSelect = root.querySelector("#outputSelect");
    const outChannelMode = root.querySelector("#outChannelMode");

    const syncSelect = (el, value) => {
      if (!el) return;
      if (el.value !== value) {
        el.value = value;
        el.dispatchEvent(new Event("change", { bubbles: true }));
      }
      el.setAttribute("tabindex", "-1");
      el.setAttribute("aria-hidden", "true");
    };

    syncSelect(inputSelect, "auto-phone");
    syncSelect(inputModeSelect, "stereo");
    syncSelect(outputSelect, "default");
    syncSelect(outChannelMode, "stereo");

    ["captureTabBtn", "scanIoBtn"].forEach((id) => {
      const btn = root.querySelector(`#${id}`);
      if (btn) {
        btn.setAttribute("tabindex", "-1");
        btn.setAttribute("aria-hidden", "true");
      }
    });
  };

  lockAutoRouting();

  const syncEnginePowerBtn = (isOn) => {
    const engineBtn = root.querySelector("#engineBtn") || document.getElementById("engineBtn");
    if (!engineBtn) return;

    const active = Boolean(isOn);
    engineBtn.dataset.powerState = active ? "on" : "off";
    engineBtn.dataset.active = active ? "1" : "0";
    engineBtn.setAttribute("aria-pressed", String(active));

    engineBtn.classList.toggle("is-on", active);
    engineBtn.classList.toggle("active-green", active);
    engineBtn.classList.toggle("on", active);
    engineBtn.classList.toggle("active-red", !active);
  };

  const onEngineStateUpdated = (ev) => {
    const detail = ev?.detail ?? {};
    const engineBtn = root.querySelector("#engineBtn") || document.getElementById("engineBtn");
    const isOn =
      typeof detail.enabled === "boolean"
        ? detail.enabled
        : typeof detail.active === "boolean"
          ? detail.active
          : engineBtn?.dataset.active === "1";

    syncEnginePowerBtn(isOn);
  };

  window.addEventListener("bintoro:engine-state", onEngineStateUpdated);
  window.addEventListener("bintoro:dsp-state", onEngineStateUpdated);

  const initialEngineBtn = root.querySelector("#engineBtn") || document.getElementById("engineBtn");
  if (initialEngineBtn) {
    const initialOn =
      initialEngineBtn.dataset.powerState === "on" ||
      initialEngineBtn.dataset.active === "1" ||
      initialEngineBtn.getAttribute("aria-pressed") === "true" ||
      initialEngineBtn.classList.contains("is-on") ||
      initialEngineBtn.classList.contains("active-green") ||
      initialEngineBtn.classList.contains("on");
    syncEnginePowerBtn(initialOn);
  }

  const onSampleRateUpdated = (ev) => {
    const srBadge = root.querySelector("#srBadge");
    const sr = ev?.detail?.sampleRate;
    if (srBadge && sr) {
      srBadge.textContent = `AUTO IN · ${(Number(sr) / 1000).toFixed(1)} KHZ`;
    }
  };
  window.addEventListener("bintoro:sr-updated", onSampleRateUpdated);

  const onLedModeUpdated = (ev) => {
    const modeBtn = root.querySelector("#logoLedModeBtn");
    const modeLabel = ev?.detail?.label || modeBtn?.textContent?.trim();
    if (modeLabel) {
      root.dataset.ledMode = modeLabel;
    }
  };
  window.addEventListener("bintoro:led-mode", onLedModeUpdated);

  const rtaCanvas = root.querySelector("#logoRtaCanvas") || document.getElementById("logoRtaCanvas");
  const rtaCtx = rtaCanvas?.getContext("2d") || null;
  let latestBinsDb = null;

  const drawMixRta = (binsDb) => {
    if (!rtaCanvas || !rtaCtx || !binsDb?.length) return;
    const w = rtaCanvas.width;
    const h = rtaCanvas.height;
    rtaCtx.clearRect(0, 0, w, h);

    const bars = 32;
    const step = Math.max(1, Math.floor(binsDb.length / bars));
    const barW = w / bars;

    for (let i = 0; i < bars; i++) {
      const db = binsDb[i * step] ?? -120;
      const ratio = Math.max(0, Math.min(1, (db + 72) / 72));
      const barH = ratio * h;
      rtaCtx.fillStyle = ratio > 0.85 ? "#ef4444" : ratio > 0.6 ? "#f59e0b" : "#22c55e";
      rtaCtx.fillRect(i * barW + 1, h - barH, Math.max(1, barW - 2), barH);
    }
  };

  const onMixRtaFrame = (ev) => {
    const binsDb = ev?.detail?.binsDb;
    if (!binsDb) return;
    latestBinsDb = binsDb;
    drawMixRta(latestBinsDb);
  };
  window.addEventListener("bintoro:mix-rta", onMixRtaFrame);

  return {
    root,
    ctx,
    lockAutoRouting,
    syncEnginePowerBtn,
    drawMixRta,
    destroy: () => {
      window.removeEventListener("bintoro:sr-updated", onSampleRateUpdated);
      window.removeEventListener("bintoro:led-mode", onLedModeUpdated);
      window.removeEventListener("bintoro:engine-state", onEngineStateUpdated);
      window.removeEventListener("bintoro:dsp-state", onEngineStateUpdated);
      window.removeEventListener("bintoro:mix-rta", onMixRtaFrame);
    },
  };
}
