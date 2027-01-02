// Rack 02 Controller: 32-Band EQ, RTA Visualizer & Crossover
export function initRack02(ctx = {}) {
  const root = document.getElementById("rack02");
  if (!root) return null;

  const inBar = root.querySelector("#inLedSegments");
  const outBar = root.querySelector("#outLedSegments");
  [inBar, outBar].forEach((bar) => {
    if (bar && bar.children.length === 0) {
      for (let i = 0; i < 24; i++) {
        const seg = document.createElement("div");
        seg.className = "led-seg";
        bar.appendChild(seg);
      }
    }
  });

  const rtaBtn = root.querySelector("#rtaBtn");
  const peakHoldBtn = root.querySelector("#peakHoldBtn");
  const fbqBtn = root.querySelector("#fbqBtn");
  if (rtaBtn && !rtaBtn.classList.contains("active-green")) rtaBtn.classList.add("active-green");
  if (peakHoldBtn && !peakHoldBtn.classList.contains("active-green")) peakHoldBtn.classList.add("active-green");
  if (fbqBtn && !fbqBtn.classList.contains("active-red")) fbqBtn.classList.add("active-red");

  // LED merah di tengah tiap fader EQ (buat jika belum ada di HTML)
  const strips = Array.from(root.querySelectorAll('[id^="faderStrip_"], .eq-fader-strip'));
  const leds = strips.map((strip, idx) => {
    let led = strip.querySelector(".eq-fader-led, [data-fader-led]");
    if (!led) {
      led = document.createElement("span");
      led.className = "eq-fader-led";
      led.dataset.band = String(idx);
      strip.appendChild(led);
    }
    return led;
  });

  const holdUntil = new Float64Array(leds.length);
  const THRESHOLD_DB = -6;
  const HOLD_MS = 220;

  const clearLeds = () => {
    holdUntil.fill(0);
    leds.forEach((led) => led.classList.remove("is-hot", "is-clip"));
  };

  const onMixRta = (event) => {
    const detail = event?.detail;
    const bins = detail?.binsDb;
    if (!bins || detail?.source === "idle") {
      clearLeds();
      return;
    }

    const now = performance.now();
    const count = Math.min(leds.length, bins.length);

    for (let i = 0; i < leds.length; i++) {
      const db = i < count ? Number(bins[i]) : -120;
      if (Number.isFinite(db) && db >= THRESHOLD_DB) {
        holdUntil[i] = now + HOLD_MS;
      }
      const active = now < holdUntil[i];
      leds[i].classList.toggle("is-hot", active);
      leds[i].classList.toggle("is-clip", active && db >= -2);
    }
  };

  const onEngineState = (event) => {
    const active = Boolean(event?.detail?.enabled ?? event?.detail?.active);
    if (!active) clearLeds();
  };

  window.addEventListener("bintoro:mix-rta", onMixRta);
  window.addEventListener("bintoro:engine-state", onEngineState);

  return {
    root,
    ctx,
    destroy() {
      window.removeEventListener("bintoro:mix-rta", onMixRta);
      window.removeEventListener("bintoro:engine-state", onEngineState);
      clearLeds();
    },
  };
}
