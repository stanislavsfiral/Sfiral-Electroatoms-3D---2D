export class AudioPythagorasEngine {
  constructor({ onToast, onRequestRender }) {
    this.onToast = onToast;
    this.onRequestRender = onRequestRender;
    this.audioEl = document.getElementById('audioPlayer');
    this.audioCtx = null;
    this.analyserNode = null;
    this.audioDestNode = null;
    this.freqData = null;
    this.isAudioReady = false;
    this.currentObjectUrl = null;

    this.pythCells = new Float32Array(10);
    this.smoothCells = new Float32Array(10);
    this.manualBoost = new Float32Array(10);
    this.dsp = { sub: 0, bass: 0, vocal: 0, high: 0, prevSub: 0, kickFlux: 0, ratioName: '1:1' };
  }

  initWebAudio() {
    if (this.isAudioReady) {
      if (this.audioCtx && this.audioCtx.state === 'suspended') this.audioCtx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.audioCtx = new AC();
    const src = this.audioCtx.createMediaElementSource(this.audioEl);
    this.analyserNode = this.audioCtx.createAnalyser();
    this.analyserNode.fftSize = 2048;
    this.analyserNode.smoothingTimeConstant = 0.78;
    this.audioDestNode = this.audioCtx.createMediaStreamDestination();
    src.connect(this.analyserNode);
    this.analyserNode.connect(this.audioCtx.destination);
    this.analyserNode.connect(this.audioDestNode);
    this.freqData = new Uint8Array(this.analyserNode.frequencyBinCount);
    this.isAudioReady = true;
  }

  loadAudioFile(file) {
    if (!file) return;
    this.initWebAudio();
    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
    }
    this.currentObjectUrl = URL.createObjectURL(file);
    this.audioEl.src = this.currentObjectUrl;
    this.audioEl.load();
    this.audioEl.play().then(() => {
      document.getElementById('trackNameBox').textContent = `▶ ${file.name}`;
      this.onToast(`Трек запущен по матрице Пифагора (${document.getElementById('tune-hz').value} Гц)`);
      this.onRequestRender();
    }).catch(() => {
      document.getElementById('trackNameBox').textContent = `⏸ ${file.name} (нажмите ▶)`;
      this.onToast('Трек загружен — нажмите ▶ / ⏸ для запуска');
    });
  }

  togglePlayPause() {
    if (!this.audioEl.src) {
      this.onToast('Сначала выберите MP3/WAV файл');
      return;
    }
    this.initWebAudio();
    if (this.audioEl.paused) {
      this.audioEl.play().catch(() => {});
      this.onRequestRender();
    } else {
      this.audioEl.pause();
    }
  }

  seekPercent(pct) {
    if (isFinite(this.audioEl.duration) && this.audioEl.duration > 0) {
      this.audioEl.currentTime = (pct / 100) * this.audioEl.duration;
      this.onRequestRender();
    }
  }

  boostCell(num) {
    this.manualBoost[num] = 1.0;
    this.onRequestRender();
    this.onToast(`Импульс в ячейку Пифагора №${num}`);
  }

  getBandEnergy(hzLow, hzHigh) {
    if (!this.isAudioReady || !this.analyserNode || !this.freqData) return 0;
    const nyq = this.audioCtx.sampleRate * 0.5;
    const i0 = Math.max(0, Math.floor((hzLow / nyq) * this.freqData.length));
    const i1 = Math.min(this.freqData.length - 1, Math.ceil((hzHigh / nyq) * this.freqData.length));
    if (i1 <= i0) return 0;
    let sum = 0, cnt = 0;
    for (let i = i0; i <= i1; i++) {
      const n = this.freqData[i] / 255;
      sum += n * n;
      cnt++;
    }
    return Math.sqrt(sum / Math.max(1, cnt));
  }

  getPythEnergy(num, den, oct = 0) {
    const baseHz = parseFloat(document.getElementById('tune-hz').value) || 432;
    const cBase = baseHz === 432 ? 256.0 : 261.6256;
    const f = cBase * (num / den) * Math.pow(2, oct);
    return this.getBandEnergy(Math.max(20, f * 0.935), Math.min(16000, f * 1.065));
  }

  fmtTime(sec) {
    if (!isFinite(sec) || sec < 0) return '00:00';
    return `${Math.floor(sec / 60).toString().padStart(2, '0')}:${Math.floor(sec % 60).toString().padStart(2, '0')}`;
  }

  update(dt) {
    const isPlayingMusic = this.isAudioReady && !this.audioEl.paused && !this.audioEl.ended;
    let hasManualBoost = false;
    for (let c = 1; c <= 9; c++) { if (this.manualBoost[c] > 0.01) hasManualBoost = true; }
    if (!isPlayingMusic && !hasManualBoost && this.dsp.sub < 0.01) return false;

    if (isPlayingMusic) {
      document.getElementById('audioTimeLabel').textContent = `${this.fmtTime(this.audioEl.currentTime)} / ${this.fmtTime(this.audioEl.duration)}`;
      if (isFinite(this.audioEl.duration) && this.audioEl.duration > 0) {
        document.getElementById('audioSeekSlider').value = ((this.audioEl.currentTime / this.audioEl.duration) * 100).toFixed(1);
      }
      this.analyserNode.getByteFrequencyData(this.freqData);
      const rSub = Math.min(1, this.getBandEnergy(24, 115) * 1.3);
      const rBass = Math.min(1, this.getBandEnergy(115, 380) * 1.4);
      const rVoc = Math.min(1, this.getBandEnergy(380, 2800) * 1.6);
      const rHi = Math.min(1, this.getBandEnergy(2800, 11000) * 1.9);

      this.dsp.sub += (rSub - this.dsp.sub) * 0.3;
      this.dsp.bass += (rBass - this.dsp.bass) * 0.3;
      this.dsp.vocal += (rVoc - this.dsp.vocal) * 0.28;
      this.dsp.high += (rHi - this.dsp.high) * 0.32;
      this.dsp.kickFlux = Math.max(Math.max(0, rSub - this.dsp.prevSub) * 2.0, this.dsp.kickFlux * 0.85);
      this.dsp.prevSub = rSub;

      const e1 = Math.min(1, this.getPythEnergy(1, 1, -1));
      const e2 = Math.min(1, this.getPythEnergy(9, 8, -1) * 1.2);
      const e3 = Math.min(1, this.getPythEnergy(2, 1, 0) * 1.1);
      const e4 = Math.min(1, this.getPythEnergy(4, 3, 0));
      const e9 = Math.min(1, this.getPythEnergy(3, 2, 0));
      const e6 = Math.min(1, this.getPythEnergy(27, 16, 0) * 1.3);
      const e7 = Math.min(1, this.getPythEnergy(16, 9, 1) * 1.5);

      const ratios = [['1:1', e1], ['4:3', e4], ['3:2', e9], ['2:1', e3]].sort((a, b) => b[1] - a[1]);
      this.dsp.ratioName = ratios[0][0];

      const targets = [
        0,
        Math.max(this.dsp.sub, e1),
        Math.max(this.dsp.sub * 0.8, e2),
        Math.max(e3, this.dsp.high * 0.8),
        Math.max(e4, this.dsp.bass * 0.8),
        Math.min(1, this.dsp.kickFlux + this.dsp.high * 0.6),
        Math.max(e6, this.dsp.vocal * 0.8),
        Math.max(e7, this.dsp.vocal * 0.9),
        this.dsp.bass,
        e9
      ];
      for (let c = 1; c <= 9; c++) this.pythCells[c] += (targets[c] - this.pythCells[c]) * 0.25;
    } else {
      this.dsp.sub *= 0.9; this.dsp.bass *= 0.9; this.dsp.vocal *= 0.9; this.dsp.high *= 0.9;
      for (let c = 1; c <= 9; c++) this.pythCells[c] *= 0.9;
    }

    document.getElementById('meterSub').style.height = `${Math.max(6, this.dsp.sub * 100)}%`;
    document.getElementById('meterBass').style.height = `${Math.max(6, this.dsp.bass * 100)}%`;
    document.getElementById('meterVocal').style.height = `${Math.max(6, this.dsp.vocal * 100)}%`;
    document.getElementById('meterHigh').style.height = `${Math.max(6, this.dsp.high * 100)}%`;

    const activeList = [];
    for (let c = 1; c <= 9; c++) {
      const val = Math.min(1, this.pythCells[c] + this.manualBoost[c]);
      this.smoothCells[c] += (val - this.smoothCells[c]) * Math.min(1, dt * 4.0);
      document.getElementById(`pbar-${c}`).style.width = `${Math.round(val * 100)}%`;
      document.getElementById(`pcell-${c}`).classList.toggle('lit', val > 0.45);
      if (val > 0.45) activeList.push(c);
      this.manualBoost[c] *= 0.94;
    }
    document.getElementById('statPythCode').textContent =
      `Пифагор: [${activeList.slice(0, 4).join('·') || '—'}] ${this.dsp.ratioName}`;

    return isPlayingMusic || activeList.length > 0;
  }
}
