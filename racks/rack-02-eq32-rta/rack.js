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

  return { root, ctx };
}
