// Rack 03 Controller: Subwoofer Crossover, Master Parametric EQ & Dynamics
export function initRack03(ctx = {}) {
  const root = document.getElementById("rack03");
  if (!root) return null;

  const syncBadges = (ev) => {
    const detail = ev?.detail || {};
    if (typeof detail.subBoostOn === "boolean") {
      root.querySelector("#subBoostBypassBtn")?.classList.toggle("active-amber", detail.subBoostOn);
    }
    if (typeof detail.subPhaseInverted === "boolean") {
      root.querySelector("#subPhaseInvBtn")?.classList.toggle("active-red", detail.subPhaseInverted);
    }
    if (typeof detail.masterPeqOn === "boolean") {
      root.querySelector("#masterPeqBypassBtn")?.classList.toggle("active-amber", detail.masterPeqOn);
    }
    if (typeof detail.gateEnabled === "boolean") {
      root.querySelector("#gateBypassBtn")?.classList.toggle("active-green", detail.gateEnabled);
    }
    if (typeof detail.compEnabled === "boolean") {
      root.querySelector("#compBypassBtn")?.classList.toggle("active-amber", detail.compEnabled);
    }
    if (typeof detail.limiterEnabled === "boolean") {
      root.querySelector("#limiterBtn")?.classList.toggle("active-amber", detail.limiterEnabled);
    }
    if (typeof detail.phaseInverted === "boolean") {
      root.querySelector("#phaseBtn")?.classList.toggle("active-amber", detail.phaseInverted);
    }
  };

  window.addEventListener("bintoro:rack03-state", syncBadges);

  return {
    root,
    ctx,
    syncBadges,
    destroy: () => {
      window.removeEventListener("bintoro:rack03-state", syncBadges);
    },
  };
}
