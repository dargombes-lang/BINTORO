// Rack 01 Controller: Single Hardwired Loopback I/O, Trim, Master Out & Logo LED
export function initRack01(ctx = {}) {
  const root = document.getElementById("rack01");
  if (!root) return null;

  const lockAutoRouting = () => {
    const inputSelect = root.querySelector("#inputSelect");
    const inputModeSelect = root.querySelector("#inputModeSelect");
    const outputSelect = root.querySelector("#outputSelect");
    const outChannelMode = root.querySelector("#outChannelMode");

    const syncSelect = (node, value) => {
      if (!node) return;
      if (node.value !== value) {
        node.value = value;
        node.dispatchEvent(new Event("change", { bubbles: true }));
      }
      node.setAttribute("tabindex", "-1");
      node.setAttribute("aria-hidden", "true");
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

  return {
    root,
    ctx,
    lockAutoRouting,
    destroy: () => {
      window.removeEventListener("bintoro:sr-updated", onSampleRateUpdated);
      window.removeEventListener("bintoro:led-mode", onLedModeUpdated);
    },
  };
}
