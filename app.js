const toggleBtn = document.getElementById('toggleBtn');
const statusEl = document.getElementById('status');
const gainSlider = document.getElementById('gainSlider');
const gainVal = document.getElementById('gainVal');
const outputSelect = document.getElementById('outputSelect');
const meterBar = document.getElementById('meterBar');

let isRunning = false;

window.updateMeter = (level) => {
  const pct = Math.min(100, Math.round(level * 100));
  meterBar.style.width = pct + '%';
};

gainSlider.addEventListener('input', () => {
  const val = parseFloat(gainSlider.value);
  gainVal.textContent = Math.round(val * 100) + '%';
  if (window.AndroidAudio) {
    window.AndroidAudio.setGain(val);
  }
});

outputSelect.addEventListener('change', () => {
  if (window.AndroidAudio) {
    window.AndroidAudio.setOutput(outputSelect.value);
  }
});

toggleBtn.addEventListener('click', () => {
  if (!window.AndroidAudio) {
    statusEl.textContent = 'Status: Native bridge tidak ditemukan (buka di APK)';
    return;
  }

  if (!isRunning) {
    window.AndroidAudio.startAudio(outputSelect.value, parseFloat(gainSlider.value));
    toggleBtn.textContent = 'STOP ROUTING';
    toggleBtn.className = 'stop';
    statusEl.textContent = 'Status: Audio Routing Aktif (48kHz PCM)';
    isRunning = true;
  } else {
    window.AndroidAudio.stopAudio();
    toggleBtn.textContent = 'START ROUTING';
    toggleBtn.className = 'start';
    statusEl.textContent = 'Status: Standby';
    meterBar.style.width = '0%';
    isRunning = false;
  }
});
