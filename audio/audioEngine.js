/**
 * 遊戲音效分支：純聲學物理建模古風國樂引擎 (ChronoAudio)
 * 核心聲學技術：
 *   1. Karplus-Strong 物理撥弦演算法（真實絲弦古箏、古琴、琵琶音色＋流水刮奏）
 *   2. 氣息擬真洞簫／竹笛（正弦基音＋氣流帶通噪聲＋自然倚音滑音＋延遲揉音）
 *   3. 古殿大廳立體聲卷積殘響 (ConvolverNode Reverb)＋桐木共鳴濾波，徹底消除電子感
 *   4. 寫實古典擬音（檀木清叩、馬蹄得得、木輪滾動、黑火藥古砲、漢白玉碎石、古銅大鑼）
 * 暴露於 window.ChronoAudio
 */
(function (global) {
  const STORAGE_KEY = "cloud_xiangqi_audio_v2";

  // 中國五聲音階頻率表（D 宮調：D, E, F#, A, B；D 羽調：D, F, G, A, C）
  const N = {
    D3: 146.83, E3: 164.81, F3: 174.61, Fs3: 185.0, G3: 196.0, A3: 220.0, B3: 246.94, C4: 261.63,
    D4: 293.66, E4: 329.63, F4: 349.23, Fs4: 369.99, G4: 392.0, A4: 440.0, B4: 493.88, C5: 523.25,
    D5: 587.33, E5: 659.25, F5: 698.46, Fs5: 739.99, G5: 783.99, A5: 880.0, B5: 987.77, D6: 1174.66,
  };

  class ChronoAudioEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.bgmDry = null;
      this.bgmWet = null;
      this.bgmBus = null;
      this.sfxBus = null;
      this.reverbNode = null;
      this.woodBodyFilter = null;

      // Karplus-Strong 撥弦緩衝快取（避免重複計算，保持 60FPS 零卡頓）
      this.pluckCache = new Map();

      this.settings = {
        masterVolume: 0.8,
        bgmVolume: 0.62,
        sfxVolume: 0.85,
        bgmEnabled: true,
        sfxEnabled: true,
        dynamicTension: true,
      };
      this._loadSettings();

      this.currentTrack = null;
      this.bgmTimer = null;
      this.phraseStep = 0;
    }

    _loadSettings() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) Object.assign(this.settings, JSON.parse(raw));
      } catch (e) {}
    }

    _saveSettings() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
      } catch (e) {}
    }

    /**
     * 建立 2.2 秒溫潤古殿空間立體聲殘響脈衝響應 (Impulse Response)
     */
    _createHallImpulse(ctx, seconds = 2.2, decay = 2.8) {
      const len = Math.floor(ctx.sampleRate * seconds);
      const buf = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = buf.getChannelData(ch);
        let prev = 0;
        for (let i = 0; i < len; i++) {
          const t = i / len;
          const env = Math.pow(1 - t, decay);
          // 一階低通平滑殘響噪聲，模擬石壁與木樑溫暖吸音
          const white = Math.random() * 2 - 1;
          prev = prev * 0.72 + white * 0.28;
          data[i] = prev * env * 0.55;
        }
      }
      return buf;
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();

        this.masterGain = this.ctx.createGain();
        this.bgmBus = this.ctx.createGain();
        this.sfxBus = this.ctx.createGain();

        // 桐木琴箱溫潤低通濾波器，濾除任何刺耳高頻電子感
        this.woodBodyFilter = this.ctx.createBiquadFilter();
        this.woodBodyFilter.type = "lowpass";
        this.woodBodyFilter.frequency.value = 3400;
        this.woodBodyFilter.Q.value = 0.7;

        // 古殿立體聲殘響匯流排
        this.reverbNode = this.ctx.createConvolver();
        this.reverbNode.buffer = this._createHallImpulse(this.ctx, 2.2, 2.9);

        this.bgmDry = this.ctx.createGain();
        this.bgmDry.gain.value = 0.72;
        this.bgmWet = this.ctx.createGain();
        this.bgmWet.gain.value = 0.44;

        this.bgmBus.connect(this.woodBodyFilter);
        this.woodBodyFilter.connect(this.bgmDry);
        this.woodBodyFilter.connect(this.reverbNode);
        this.reverbNode.connect(this.bgmWet);
        this.bgmDry.connect(this.masterGain);
        this.bgmWet.connect(this.masterGain);

        // SFX 亦混入少量古殿自然回聲
        const sfxWet = this.ctx.createGain();
        sfxWet.gain.value = 0.2;
        this.sfxBus.connect(this.masterGain);
        this.sfxBus.connect(sfxWet);
        sfxWet.connect(this.reverbNode);

        this.masterGain.connect(this.ctx.destination);
        this._applyVolumes();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    _applyVolumes() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(this.settings.masterVolume, now, 0.04);
      this.bgmBus.gain.setTargetAtTime(this.settings.bgmEnabled ? this.settings.bgmVolume : 0, now, 0.08);
      this.sfxBus.gain.setTargetAtTime(this.settings.sfxEnabled ? this.settings.sfxVolume : 0, now, 0.03);
    }

    getSettings() {
      return { ...this.settings };
    }

    updateSettings(partial) {
      Object.assign(this.settings, partial);
      this._saveSettings();
      this._applyVolumes();
      if (!this.settings.bgmEnabled) {
        this.stopBgm(false);
      } else if (this.currentTrack && !this.bgmTimer) {
        this.startBgm(this.currentTrack);
      }
    }

    /* ================================================================
       一、真實物理建模古風國樂器（古箏 / 琵琶 / 洞簫 / 堂鼓 / 編鐘 / 檀板）
       ================================================================ */

    /**
     * Karplus-Strong 絲弦物理建模緩衝產生器（古箏 / 古琴 / 琵琶）
     */
    _getPluckBuffer(freq, style = "guzheng") {
      const key = `${style}_${Math.round(freq * 10)}`;
      if (this.pluckCache.has(key)) return this.pluckCache.get(key);

      const ctx = this.ctx;
      const sr = ctx.sampleRate;
      const duration = style === "pipa" ? 1.15 : style === "guqin" ? 3.0 : 2.35;
      const totalSamples = Math.floor(sr * duration);
      const buf = ctx.createBuffer(1, totalSamples, sr);
      const out = buf.getChannelData(0);

      const period = Math.max(8, Math.round(sr / freq));
      const ring = new Float32Array(period);

      // 柔和的指腹／玳瑁撥弦初始激勵（非刺耳白噪音）
      let smooth = 0;
      const bright = style === "pipa" ? 0.58 : style === "guqin" ? 0.28 : 0.42;
      for (let i = 0; i < period; i++) {
        const rnd = Math.random() * 2 - 1;
        smooth = smooth * (1 - bright) + rnd * bright;
        // 去除直流偏移並模擬撥弦點位置泛音
        ring[i] = smooth * Math.sin((i / period) * Math.PI);
      }

      const decay = style === "pipa" ? 0.986 : style === "guqin" ? 0.9965 : 0.9945;
      const damp = style === "pipa" ? 0.48 : 0.52;
      let ptr = 0;
      let prevSample = 0;

      for (let i = 0; i < totalSamples; i++) {
        const cur = ring[ptr];
        // 自然起音微淡入避免爆音
        const attackEnv = i < 48 ? i / 48 : 1;
        out[i] = cur * attackEnv;
        const next = ring[(ptr + 1) % period];
        const filtered = (cur * damp + next * (1 - damp)) * decay;
        prevSample = prevSample * 0.14 + filtered * 0.86;
        ring[ptr] = prevSample;
        ptr = (ptr + 1) % period;
      }

      // 輕柔尾音歸零
      const fadeLen = Math.min(2000, Math.floor(totalSamples * 0.12));
      for (let i = 0; i < fadeLen; i++) {
        out[totalSamples - 1 - i] *= i / fadeLen;
      }

      this.pluckCache.set(key, buf);
      return buf;
    }

    /**
     * 彈奏單音古箏 / 古琴 / 琵琶
     */
    playPluck(freq, vol = 0.28, style = "guzheng", delay = 0, dest = null) {
      const ctx = this.ensureContext();
      if (!ctx || !freq) return;
      const now = ctx.currentTime + delay;
      const src = ctx.createBufferSource();
      src.buffer = this._getPluckBuffer(freq, style);

      // 微幅人性化音準飄移（模擬古箏按弦揉韻）
      src.playbackRate.setValueAtTime(1 + (Math.random() - 0.5) * 0.004, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(vol, now);

      src.connect(gain);
      gain.connect(dest || this.bgmBus);
      src.start(now);
    }

    /**
     * 古箏流水五聲刮奏 (Guzheng Pentatonic Glissando)
     */
    playGuzhengGlissando(ascending = true, vol = 0.19, delay = 0, dest = null) {
      const scale = [N.D4, N.E4, N.Fs4, N.A4, N.B4, N.D5, N.E5, N.Fs5, N.A5];
      const seq = ascending ? scale : [...scale].reverse();
      seq.forEach((f, idx) => {
        const stepDelay = delay + idx * 0.044;
        const v = vol * (0.65 + (idx / seq.length) * 0.45);
        this.playPluck(f, v, "guzheng", stepDelay, dest);
      });
    }

    /**
     * 溫潤氣息洞簫 / 竹笛長音（含倚音滑音、氣流呼吸聲與自然慢揉音）
     */
    playXiaoNote(freq, duration = 1.8, vol = 0.16, delay = 0, dest = null) {
      const ctx = this.ensureContext();
      if (!ctx || !freq) return;
      const now = ctx.currentTime + delay;
      const out = dest || this.bgmBus;

      const noteGain = ctx.createGain();
      noteGain.gain.setValueAtTime(0.0001, now);
      noteGain.gain.linearRampToValueAtTime(vol, now + Math.min(0.28, duration * 0.3));
      noteGain.gain.setValueAtTime(vol * 0.92, now + duration * 0.72);
      noteGain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

      // 柔和低通濾波確保笛聲溫潤不刺耳
      const toneFilter = ctx.createBiquadFilter();
      toneFilter.type = "lowpass";
      toneFilter.frequency.value = Math.min(freq * 3.2, 2400);

      // 主基音與微量第二泛音（木管純淨音色）
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      osc1.type = "sine";
      osc2.type = "sine";
      g2.gain.value = 0.13;

      // 傳統洞簫上滑倚音 (grace pitch bend)
      osc1.frequency.setValueAtTime(freq * 0.92, now);
      osc1.frequency.exponentialRampToValueAtTime(freq, now + 0.09);
      osc2.frequency.setValueAtTime(freq * 1.84, now);
      osc2.frequency.exponentialRampToValueAtTime(freq * 2, now + 0.09);

      // 延遲漸入柔和揉音 (Vibrato)
      const vib = ctx.createOscillator();
      const vibGain = ctx.createGain();
      vib.frequency.value = 4.5;
      vibGain.gain.setValueAtTime(0.001, now);
      vibGain.gain.linearRampToValueAtTime(freq * 0.009, now + 0.45);
      vib.connect(vibGain);
      vibGain.connect(osc1.frequency);

      // 吹口自然竹笛氣息氣流噪聲
      const breathLen = Math.max(1, Math.floor(ctx.sampleRate * duration));
      const breathBuf = ctx.createBuffer(1, breathLen, ctx.sampleRate);
      const bData = breathBuf.getChannelData(0);
      for (let i = 0; i < breathLen; i++) bData[i] = Math.random() * 2 - 1;
      const breathSrc = ctx.createBufferSource();
      breathSrc.buffer = breathBuf;
      const breathBP = ctx.createBiquadFilter();
      breathBP.type = "bandpass";
      breathBP.frequency.value = freq * 1.5;
      breathBP.Q.value = 6.5;
      const breathGain = ctx.createGain();
      breathGain.gain.value = 0.055;

      osc1.connect(toneFilter);
      osc2.connect(g2);
      g2.connect(toneFilter);
      breathSrc.connect(breathBP);
      breathBP.connect(breathGain);
      breathGain.connect(toneFilter);

      toneFilter.connect(noteGain);
      noteGain.connect(out);

      osc1.start(now);
      osc2.start(now);
      vib.start(now);
      breathSrc.start(now);

      const endT = now + duration + 0.06;
      osc1.stop(endT);
      osc2.stop(endT);
      vib.stop(endT);
      breathSrc.stop(endT);
    }

    /**
     * 古代堂鼓 / 戰鼓 (Acoustic Leather Tanggu Drum)
     */
    playTanggu(vol = 0.34, pitch = 112, delay = 0, dest = null) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const out = dest || this.bgmBus;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(pitch, now);
      osc.frequency.exponentialRampToValueAtTime(pitch * 0.48, now + 0.24);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

      // 溫潤鼓皮敲擊悶聲
      const thumpBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.09), ctx.sampleRate);
      const td = thumpBuf.getChannelData(0);
      for (let i = 0; i < td.length; i++) td[i] = (Math.random() * 2 - 1) * (1 - i / td.length);
      const thump = ctx.createBufferSource();
      thump.buffer = thumpBuf;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 380;
      const tg = ctx.createGain();
      tg.gain.value = vol * 0.55;

      osc.connect(gain);
      gain.connect(out);
      thump.connect(lp);
      lp.connect(tg);
      tg.connect(out);

      osc.start(now);
      thump.start(now);
      osc.stop(now + 0.46);
    }

    /**
     * 檀木梆子 / 木魚 (Hollow Rosewood Clapper)
     */
    playWoodblock(vol = 0.24, pitch = 780, delay = 0, dest = null) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const out = dest || this.sfxBus;

      [pitch, pitch * 1.62].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 0.94, now + 0.065);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(vol * (idx === 0 ? 1 : 0.45), now + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
        osc.connect(gain);
        gain.connect(out);
        osc.start(now);
        osc.stop(now + 0.085);
      });
    }

    /**
     * 古代青銅編鐘 (Warm Ancient Bronze Bell)
     */
    playBianzhong(freq = 293.66, vol = 0.2, duration = 2.4, delay = 0, dest = null) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const out = dest || this.bgmBus;

      const ratios = [1, 2.0, 2.756, 3.84];
      const amps = [1.0, 0.38, 0.16, 0.08];
      ratios.forEach((r, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq * r, now);
        const d = duration / (1 + idx * 0.65);
        gain.gain.setValueAtTime(0.0005, now);
        gain.gain.linearRampToValueAtTime(vol * amps[idx], now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0006, now + d);
        osc.connect(gain);
        gain.connect(out);
        osc.start(now);
        osc.stop(now + d + 0.05);
      });
    }

    _playFilteredNoise(duration, filterType, freq, q, vol, delay = 0, dest = null) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;

      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(freq, now);
      filter.Q.value = q;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(dest || this.sfxBus);
      src.start(now);
    }

    /* ================================================================
       二、古風樂曲編排器（抒情散板 / 雅弈竹笛 / 十面埋伏戰鼓）
       ================================================================ */

    startBgm(trackName = "title") {
      if (trackName === "tension" && !this.settings.dynamicTension) {
        trackName = "battle";
      }
      if (this.currentTrack === trackName && this.bgmTimer) return;
      this.currentTrack = trackName;
      if (!this.settings.bgmEnabled) return;

      this.ensureContext();
      this.stopBgm(false);
      this.phraseStep = 0;

      // 每小節拍點編曲：0 代表留白呼吸（古風韻味關鍵！）
      const scores = {
        // 《雲巔古韻》：悠遠古箏＋洞簫長音＋偶發流水刮奏
        title: {
          beatMs: 760,
          guzheng: [N.D4, N.A4, 0, N.Fs4, N.E4, N.D4, 0, N.B3, N.A3, N.D4, N.E4, 0, N.A4, N.Fs4, N.E4, 0],
          bass:    [N.D3, 0, 0, 0, N.B3, 0, 0, 0, N.A3, 0, 0, 0, N.D3, 0, 0, 0],
          xiao:    [N.A4, 0, 0, N.B4, N.D5, 0, 0, 0, N.E5, 0, N.D5, 0, N.A4, 0, 0, 0],
          drum:    null,
          glissEvery: 16,
        },
        // 《楚河雅弈》：典雅對局古箏＋竹笛＋輕柔檀板與遠鼓
        battle: {
          beatMs: 560,
          guzheng: [N.D4, N.E4, N.A4, 0, N.Fs4, N.E4, N.D4, N.A3, N.B3, N.D4, N.E4, N.Fs4, N.A4, 0, N.E4, 0],
          bass:    [N.D3, 0, 0, 0, N.A3, 0, 0, 0, N.B3, 0, 0, 0, N.A3, 0, 0, 0],
          xiao:    [0, 0, N.D5, 0, 0, 0, N.B4, 0, N.A4, 0, 0, N.Fs4, N.E4, 0, 0, 0],
          drum:    [0.65, 0, 0, 0, 0, 0, 0.35, 0, 0.55, 0, 0, 0, 0, 0, 0.4, 0],
          wood:    [0, 0, 0.45, 0, 0, 0, 0, 0.35, 0, 0, 0.45, 0, 0, 0, 0, 0],
          glissEvery: 24,
        },
        // 《十面埋伏・古戰鼓》：D 羽調急促琵琶掃弦＋堂鼓陣勢
        tension: {
          beatMs: 320,
          pipa:    [N.D4, N.D4, N.F4, N.G4, N.A4, N.G4, N.F4, N.D4, N.C4, N.D4, N.F4, N.A4, N.C5, N.A4, N.G4, N.F4],
          bass:    [N.D3, 0, 0, 0, N.C4, 0, 0, 0, N.A3, 0, 0, 0, N.G3, 0, N.A3, 0],
          xiao:    [N.A4, 0, 0, 0, N.C5, 0, 0, 0, N.D5, 0, 0, 0, N.A4, 0, 0, 0],
          drum:    [1.0, 0, 0.65, 0.8, 1.0, 0.5, 0.85, 0.4, 1.0, 0, 0.7, 0.85, 1.0, 0.6, 0.9, 0.5],
          glissEvery: 0,
        },
        // 《凱旋編鐘樂》：青銅編鐘＋古箏歡快刮奏
        victory: {
          beatMs: 640,
          guzheng: [N.D4, N.Fs4, N.A4, N.D5, N.E5, N.D5, N.A4, N.Fs4],
          bell:    [N.D4, 0, N.A4, 0, N.D5, 0, N.A4, 0],
          xiao:    [N.D5, 0, 0, N.E5, N.Fs5, 0, N.D5, 0],
          drum:    [0.75, 0, 0, 0, 0.6, 0, 0, 0],
          glissEvery: 8,
        },
        // 《秋江獨酌》：悠緩古琴與低徊洞簫
        defeat: {
          beatMs: 920,
          guqin:   [N.D4, 0, N.C4, N.A3, 0, N.G3, N.F3, 0],
          xiao:    [N.A4, 0, 0, N.G4, 0, N.F4, N.D4, 0],
          glissEvery: 0,
        },
      };

      const sc = scores[trackName] || scores.title;

      const tick = () => {
        if (!this.settings.bgmEnabled) return;
        const step = this.phraseStep++;
        const len = (sc.guzheng || sc.pipa || sc.guqin).length;
        const idx = step % len;
        // 微微人性化彈性節奏（告別機械感）
        const humanJitter = Math.random() * 0.028;

        if (sc.guzheng && sc.guzheng[idx]) {
          this.playPluck(sc.guzheng[idx], 0.28, "guzheng", humanJitter, this.bgmBus);
        }
        if (sc.pipa && sc.pipa[idx]) {
          this.playPluck(sc.pipa[idx], 0.3, "pipa", humanJitter * 0.5, this.bgmBus);
        }
        if (sc.guqin && sc.guqin[idx]) {
          this.playPluck(sc.guqin[idx], 0.32, "guqin", humanJitter, this.bgmBus);
        }
        if (sc.bass && sc.bass[idx]) {
          this.playPluck(sc.bass[idx], 0.34, "guqin", 0, this.bgmBus);
        }
        if (sc.xiao && sc.xiao[idx]) {
          const durSec = (sc.beatMs * 3.1) / 1000;
          this.playXiaoNote(sc.xiao[idx], durSec, 0.145, 0.04, this.bgmBus);
        }
        if (sc.bell && sc.bell[idx]) {
          this.playBianzhong(sc.bell[idx], 0.16, 2.2, 0.02, this.bgmBus);
        }
        if (sc.drum && sc.drum[idx]) {
          this.playTanggu(0.28 * sc.drum[idx], sc.drum[idx] > 0.8 ? 118 : 94, 0, this.bgmBus);
        }
        if (sc.wood && sc.wood[idx]) {
          this.playWoodblock(0.14 * sc.wood[idx], 860, 0.01, this.bgmBus);
        }
        if (sc.glissEvery > 0 && step > 0 && step % sc.glissEvery === 0) {
          this.playGuzhengGlissando(true, 0.16, 0.06, this.bgmBus);
        }
      };

      tick();
      this.bgmTimer = setInterval(tick, sc.beatMs);
    }

    stopBgm(clearTrack = true) {
      if (this.bgmTimer) {
        clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
      if (clearTrack) this.currentTrack = null;
    }

    /* ================================================================
       三、寫實古典戰鬥與介面擬音 (Acoustic Classical Foley SFX)
       ================================================================ */

    playClick() {
      if (!this.settings.sfxEnabled) return;
      this.playWoodblock(0.22, 820, 0, this.sfxBus);
    }

    playSelect() {
      if (!this.settings.sfxEnabled) return;
      // 溫潤玉珮輕鳴＋古箏輕撥
      this.playPluck(N.A4, 0.24, "guzheng", 0, this.sfxBus);
      this.playBianzhong(N.D5, 0.1, 0.7, 0.02, this.sfxBus);
    }

    playDeselect() {
      if (!this.settings.sfxEnabled) return;
      this.playWoodblock(0.16, 540, 0, this.sfxBus);
    }

    playPieceMove(pieceType = "P") {
      if (!this.settings.sfxEnabled) return;
      if (pieceType === "R") {
        // 戰車實木大輪滾動＋石板震動
        this._playFilteredNoise(0.55, "lowpass", 320, 1.0, 0.34, 0);
        this.playTanggu(0.24, 92, 0.05, this.sfxBus);
      } else if (pieceType === "N") {
        // 寫實駿馬馬蹄得得聲（三連馬蹄叩石）
        this.playWoodblock(0.26, 620, 0, this.sfxBus);
        this.playWoodblock(0.22, 740, 0.1, this.sfxBus);
        this.playWoodblock(0.28, 590, 0.22, this.sfxBus);
        this.playWoodblock(0.24, 710, 0.33, this.sfxBus);
      } else if (pieceType === "C") {
        // 重木古砲推車滾動
        this._playFilteredNoise(0.45, "lowpass", 280, 1.2, 0.3, 0);
        this.playWoodblock(0.18, 420, 0.08, this.sfxBus);
      } else if (pieceType === "B") {
        // 巨象石雕雙沉步踏地
        this.playTanggu(0.36, 74, 0, this.sfxBus);
        this.playTanggu(0.32, 68, 0.34, this.sfxBus);
      } else if (pieceType === "K" || pieceType === "A") {
        // 帝王／近臣古銅編鐘清響＋沉步
        this.playBianzhong(N.D4, 0.16, 1.1, 0, this.sfxBus);
        this.playWoodblock(0.16, 480, 0.06, this.sfxBus);
      } else {
        // 兵馬俑踏石腳步
        this.playWoodblock(0.2, 460, 0, this.sfxBus);
        this.playWoodblock(0.18, 440, 0.18, this.sfxBus);
      }
    }

    /**
     * 古式黑火藥青銅大砲轟鳴（零電子感，純重砲低頻爆發）
     */
    playCannonBlast() {
      if (!this.settings.sfxEnabled) return;
      this.playTanggu(0.58, 128, 0, this.sfxBus);
      this._playFilteredNoise(0.65, "lowpass", 520, 0.8, 0.48, 0.01);
      this._playFilteredNoise(0.35, "bandpass", 1100, 1.2, 0.24, 0.03);
    }

    /**
     * 七大兵種各自獨立的電影切鏡蓄勢／招式音效 (cutIndex = 1 | 2 | 3)
     */
    playPieceFinisherCut(pieceType = "R", cutIndex = 1) {
      if (!this.settings.sfxEnabled) return;
      this.ensureContext();
      if (cutIndex === 1) {
        if (pieceType === "K") {
          this.playBianzhong(N.D4, 0.24, 1.8, 0, this.sfxBus);
          this.playGuzhengGlissando(true, 0.2, 0.04, this.sfxBus);
        } else if (pieceType === "A") {
          this._playFilteredNoise(0.18, "bandpass", 3600, 3.2, 0.28, 0);
          this.playPluck(N.A5, 0.28, "pipa", 0.03, this.sfxBus);
        } else if (pieceType === "B") {
          this.playTanggu(0.42, 74, 0, this.sfxBus);
          this.playTanggu(0.36, 68, 0.16, this.sfxBus);
        } else if (pieceType === "N") {
          this._playFilteredNoise(0.35, "bandpass", 1500, 1.8, 0.26, 0);
          this.playPluck(N.D5, 0.26, "guzheng", 0.05, this.sfxBus);
        } else if (pieceType === "R") {
          this._playFilteredNoise(0.45, "lowpass", 420, 1.0, 0.4, 0);
          this.playTanggu(0.36, 95, 0.06, this.sfxBus);
        } else if (pieceType === "C") {
          this.playTanggu(0.55, 130, 0.22, this.sfxBus);
          this._playFilteredNoise(0.38, "lowpass", 620, 0.9, 0.42, 0.22);
        } else {
          this.playWoodblock(0.3, 640, 0, this.sfxBus);
          this._playFilteredNoise(0.22, "bandpass", 2800, 2.4, 0.26, 0.06);
        }
      } else if (cutIndex === 2) {
        // 鏡位 2：招式爆發前高速切鏡聲效！
        if (pieceType === "A") {
          // 刺客三連極速刀光破風聲！
          this._playFilteredNoise(0.12, "bandpass", 3800, 3.0, 0.3, 0);
          this._playFilteredNoise(0.12, "bandpass", 4200, 3.0, 0.3, 0.14);
          this._playFilteredNoise(0.14, "bandpass", 4600, 3.2, 0.32, 0.28);
        } else if (pieceType === "C") {
          // 砲彈高空呼嘯破風
          this._playFilteredNoise(0.52, "bandpass", 1200, 2.2, 0.28, 0);
        } else if (pieceType === "K") {
          // 巨劍天斬破空低鳴
          this._playFilteredNoise(0.38, "lowpass", 920, 1.2, 0.36, 0);
        } else {
          this._playFilteredNoise(0.24, "bandpass", 2200, 2.0, 0.26, 0);
        }
      }
    }

    /**
     * 擊殺特寫橫幅滑入聲效：古風拔劍出鞘破風 ＋ 琵琶急促掃弦蓄勢
     */
    playKillCutIn(mapId = "magma", isFinalKill = false) {
      if (!this.settings.sfxEnabled) return;
      this.ensureContext();
      // 劍刃出鞘清冽破風聲
      this._playFilteredNoise(0.26, "bandpass", 3200, 3.2, 0.28, 0);
      this.playPluck(N.D5, 0.28, "pipa", 0.02, this.sfxBus);
      this.playPluck(N.F5, 0.3, "pipa", 0.08, this.sfxBus);
      this.playPluck(N.A5, 0.34, "pipa", 0.14, this.sfxBus);
      if (isFinalKill) {
        this.playTanggu(0.45, 92, 0.04, this.sfxBus);
        this.playBianzhong(N.D4, 0.22, 1.8, 0.06, this.sfxBus);
      }
    }

    /**
     * 依當前地圖（熔岩/寒冰/紫雷/靈森）演奏對應古風聲學碎裂與吃子擬音
     */
    playCaptureShatter(isMajor = false, mapId = "magma", isFinalKill = false) {
      if (!this.settings.sfxEnabled) return;
      this.playTanggu(isFinalKill ? 0.72 : isMajor ? 0.56 : 0.42, mapId === "magma" ? 84 : 100, 0, this.sfxBus);
      // 斬擊刀氣破空
      this._playFilteredNoise(0.22, "bandpass", 2400, 1.8, 0.32, 0);
      if (mapId === "ice") {
        // 寒冰碎晶：高頻清脆玉磐與碎冰顆粒
        this._playFilteredNoise(0.36, "bandpass", 3600, 2.2, 0.34, 0.01);
        this.playBianzhong(N.D5, 0.18, 1.1, 0.02, this.sfxBus);
        this.playBianzhong(N.A5, 0.14, 0.85, 0.06, this.sfxBus);
      } else if (mapId === "thunder") {
        // 紫雷轟碎：低沉大鑼與雷鳴震響
        this._playFilteredNoise(0.48, "lowpass", 720, 0.9, 0.4, 0.01);
        this.playBianzhong(N.A3, 0.26, 1.6, 0.02, this.sfxBus);
      } else if (mapId === "forest") {
        // 翡翠碎玉：清越雙音玉鳴與木板回響
        this._playFilteredNoise(0.34, "bandpass", 2200, 1.6, 0.3, 0.01);
        this.playPluck(N.E5, 0.24, "guzheng", 0.02, this.sfxBus);
        this.playWoodblock(0.24, 720, 0.05, this.sfxBus);
      } else if (mapId === "ocean") {
        // 滄溟怒濤碎浪：波濤水浪轟鳴＋玉磬清響
        this._playFilteredNoise(0.46, "bandpass", 1450, 1.0, 0.38, 0.01);
        this.playBianzhong(N.E5, 0.18, 1.3, 0.04, this.sfxBus);
      } else if (mapId === "cosmos") {
        // 星辰虛空崩碎：渾厚青銅星鐘＋古箏高音飛星
        this.playBianzhong(N.D3, 0.28, 2.0, 0, this.sfxBus);
        this.playPluck(N.A5, 0.28, "guzheng", 0.05, this.sfxBus);
      } else {
        // 熔岩裂岩：厚重岩石崩碎與低頻鼓鳴
        this._playFilteredNoise(0.45, "bandpass", 1150, 1.1, 0.42, 0.01);
        this._playFilteredNoise(0.3, "bandpass", 2400, 1.8, 0.24, 0.07);
        this.playWoodblock(0.24, 540, 0.08, this.sfxBus);
      }
      if (isMajor) this.playBianzhong(N.D4, 0.22, 1.6, 0.03, this.sfxBus);
      if (isFinalKill) {
        this.playCheckGong();
        this.playTanggu(0.62, 76, 0.16, this.sfxBus);
        this.playGuzhengGlissando(true, 0.22, 0.18, this.sfxBus);
      }
    }

    /**
     * 切換四大元素地圖時的專屬古風迎賓音效
     */
    playMapSwitch(mapId = "magma") {
      if (!this.settings.sfxEnabled) return;
      this.ensureContext();
      if (mapId === "magma") {
        this.playTanggu(0.36, 94, 0, this.sfxBus);
        this.playPluck(N.D4, 0.28, "pipa", 0.04, this.sfxBus);
      } else if (mapId === "ice") {
        this.playBianzhong(N.D5, 0.16, 1.4, 0, this.sfxBus);
        this.playPluck(N.A5, 0.2, "guzheng", 0.08, this.sfxBus);
      } else if (mapId === "thunder") {
        this.playBianzhong(N.A3, 0.22, 1.4, 0, this.sfxBus);
        this.playPluck(N.D5, 0.24, "pipa", 0.06, this.sfxBus);
      } else if (mapId === "ocean") {
        this.playGuzhengGlissando(true, 0.2, 0, this.sfxBus);
        this._playFilteredNoise(0.38, "bandpass", 1300, 1.3, 0.2, 0.02);
        this.playBianzhong(N.E5, 0.14, 1.4, 0.12, this.sfxBus);
      } else if (mapId === "cosmos") {
        this.playBianzhong(N.D4, 0.2, 2.0, 0, this.sfxBus);
        this.playBianzhong(N.A5, 0.15, 2.1, 0.1, this.sfxBus);
        this.playXiaoNote(N.E5, 0.9, 0.14, 0.14, this.sfxBus);
      } else {
        this.playGuzhengGlissando(true, 0.18, 0, this.sfxBus);
      }
    }

    /**
     * 古銅大鑼「將軍！」警報
     */
    playCheckGong() {
      if (!this.settings.sfxEnabled) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const partials = [110, 168, 236, 342, 478];
      partials.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 0.96, now + 1.9);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.24 / (idx + 1), now + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 1.95);
        osc.connect(gain);
        gain.connect(this.sfxBus);
        osc.start(now);
        osc.stop(now + 2.0);
      });
      this._playFilteredNoise(0.3, "bandpass", 920, 0.9, 0.22, 0);
    }

    playUndoRewind() {
      if (!this.settings.sfxEnabled) return;
      this.playGuzhengGlissando(false, 0.22, 0, this.sfxBus);
    }

    playHintBell() {
      if (!this.settings.sfxEnabled) return;
      this.playBianzhong(N.A4, 0.2, 1.6, 0, this.sfxBus);
    }

    /**
     * 搶奪戰場元素神符（古箏五聲飛音＋玉磬清鳴）
     */
    playRelicPickup(relicType = "fury") {
      if (!this.settings.sfxEnabled) return;
      this.ensureContext();
      this.playPluck(N.D5, 0.26, "guzheng", 0, this.sfxBus);
      this.playPluck(N.E5, 0.26, "guzheng", 0.07, this.sfxBus);
      this.playPluck(N.A5, 0.3, "guzheng", 0.14, this.sfxBus);
      if (relicType === "ascend") {
        this.playGuzhengGlissando(true, 0.26, 0.05, this.sfxBus);
        this.playBianzhong(N.D5, 0.22, 1.8, 0.16, this.sfxBus);
      } else {
        this.playBianzhong(N.A4, 0.16, 1.2, 0.12, this.sfxBus);
      }
    }

    /**
     * 施放【元素聖盾】與【聖盾擋殺反彈破盾】古風聲效
     */
    playShieldCast() {
      if (!this.settings.sfxEnabled) return;
      this.ensureContext();
      this.playBianzhong(N.D4, 0.22, 1.9, 0, this.sfxBus);
      this.playBianzhong(N.A4, 0.18, 1.7, 0.08, this.sfxBus);
      this.playPluck(N.D5, 0.24, "guzheng", 0.04, this.sfxBus);
    }

    playShieldBreak() {
      if (!this.settings.sfxEnabled) return;
      this.ensureContext();
      // 青銅巨鐘格擋反彈＋琉璃碎響
      this.playBianzhong(N.A4, 0.26, 1.2, 0, this.sfxBus);
      this.playBianzhong(N.E5, 0.2, 0.9, 0.04, this.sfxBus);
      this._playFilteredNoise(0.32, "bandpass", 3400, 2.2, 0.34, 0.01);
      this.playTanggu(0.38, 112, 0.02, this.sfxBus);
    }

    /**
     * 主動奧義與四大神域終極大招專屬純古風聲學演繹（零電子音！）
     */
    playSkillUltimate(skillId = "overdrive") {
      if (!this.settings.sfxEnabled) return;
      this.ensureContext();
      if (skillId === "overdrive") {
        this.playPluck(N.D4, 0.28, "pipa", 0, this.sfxBus);
        this.playPluck(N.Fs4, 0.28, "pipa", 0.06, this.sfxBus);
        this.playPluck(N.A4, 0.3, "pipa", 0.12, this.sfxBus);
        this.playPluck(N.D5, 0.34, "pipa", 0.18, this.sfxBus);
        this.playTanggu(0.42, 122, 0.14, this.sfxBus);
      } else if (skillId === "magma_meteor") {
        // 隕石破空呼嘯 → 重堂鼓火山震爆！
        this._playFilteredNoise(0.55, "lowpass", 680, 1.1, 0.44, 0);
        this.playTanggu(0.42, 96, 0.08, this.sfxBus);
        this.playTanggu(0.7, 74, 0.56, this.sfxBus);
        this._playFilteredNoise(0.55, "bandpass", 920, 0.9, 0.45, 0.56);
        this.playBianzhong(N.D4, 0.25, 2.0, 0.58, this.sfxBus);
      } else if (skillId === "ice_freeze") {
        // 寒冰結晶清越編鐘連鎖＋霜風凝凍
        this._playFilteredNoise(0.42, "bandpass", 3800, 2.4, 0.32, 0);
        this.playBianzhong(N.D5, 0.2, 1.5, 0.02, this.sfxBus);
        this.playBianzhong(N.Fs5, 0.18, 1.4, 0.1, this.sfxBus);
        this.playBianzhong(N.A5, 0.16, 1.5, 0.18, this.sfxBus);
      } else if (skillId === "thunder_swap") {
        // 雙道天雷大鑼震擊＋琵琶急旋
        this.playCheckGong();
        this.playPluck(N.A4, 0.3, "pipa", 0.04, this.sfxBus);
        this.playPluck(N.D5, 0.32, "pipa", 0.12, this.sfxBus);
        this.playTanggu(0.46, 108, 0.05, this.sfxBus);
      } else if (skillId === "forest_revive") {
        // 靈森復甦：清泉古箏長刮奏＋暖雅洞簫長音
        this.playGuzhengGlissando(true, 0.28, 0, this.sfxBus);
        this.playXiaoNote(N.D5, 1.4, 0.18, 0.16, this.sfxBus);
        this.playBianzhong(N.A4, 0.18, 1.8, 0.12, this.sfxBus);
      } else if (skillId === "ocean_tsunami") {
        // 🌊 怒海狂濤：滔天浪湧呼嘯＋連環堂鼓＋青銅海鐘！
        this._playFilteredNoise(0.75, "bandpass", 1100, 0.9, 0.48, 0);
        this.playTanggu(0.54, 92, 0.04, this.sfxBus);
        this.playTanggu(0.62, 110, 0.34, this.sfxBus);
        this.playGuzhengGlissando(false, 0.24, 0.12, this.sfxBus);
      } else if (skillId === "cosmos_singularity") {
        // 🌌 黑洞坍縮：深沉大鐘引力轟鳴＋倒撥古箏星漩！
        this.playCheckGong();
        this.playGuzhengGlissando(false, 0.28, 0.05, this.sfxBus);
        this.playBianzhong(N.D3, 0.3, 2.4, 0.08, this.sfxBus);
        this.playBianzhong(N.A5, 0.2, 1.8, 0.35, this.sfxBus);
      } else if (skillId === "blink_step" || skillId === "summon_portal") {
        this.playPortalWarp();
      } else if (skillId === "battle_cry") {
        this.playHeroLevelUp(3);
      } else if (skillId === "shock_push") {
        this.playTanggu(0.55, 96, 0, this.sfxBus);
        this._playFilteredNoise(0.32, "lowpass", 650, 1.0, 0.4, 0.02);
      } else if (skillId === "gravity_bind") {
        this.playBianzhong(N.A3, 0.24, 1.6, 0, this.sfxBus);
        this.playBianzhong(N.E4, 0.2, 1.4, 0.09, this.sfxBus);
      } else if (skillId === "relic_rain") {
        this.playRelicPickup("ascend");
      } else if (skillId === "reroll") {
        this.playWoodblock(0.24, 760, 0, this.sfxBus);
        this.playPluck(N.A4, 0.22, "pipa", 0.05, this.sfxBus);
        this.playPluck(N.D5, 0.24, "pipa", 0.11, this.sfxBus);
      }
    }

    /**
     * 連殺無雙 (DOUBLE / TRIPLE / UNSTOPPABLE KILL) 凱旋戰鼓編鐘！
     */
    playStreakBanner(count = 2) {
      if (!this.settings.sfxEnabled) return;
      this.ensureContext();
      this.playTanggu(0.46, 106, 0, this.sfxBus);
      this.playTanggu(0.54, 126, 0.16, this.sfxBus);
      this.playBianzhong(N.A4, 0.2, 1.4, 0.05, this.sfxBus);
      this.playBianzhong(count >= 3 ? N.Fs5 : N.D5, 0.24, 1.8, 0.22, this.sfxBus);
    }

    /**
     * 🌀 空間傳送門瞬移（古箏流水飛音＋玉磬清嘯破風）
     */
    playPortalWarp() {
      if (!this.settings.sfxEnabled) return;
      this.ensureContext();
      this._playFilteredNoise(0.38, "bandpass", 2600, 2.4, 0.3, 0);
      this.playGuzhengGlissando(true, 0.26, 0.02, this.sfxBus);
      this.playBianzhong(N.E5, 0.22, 1.6, 0.06, this.sfxBus);
      this.playBianzhong(N.A5, 0.18, 1.4, 0.16, this.sfxBus);
    }

    /**
     * 🃏 Roguelite 三選一元素天賦卡牌開啟／選取聲效
     */
    playCardDraft(isSelect = false) {
      if (!this.settings.sfxEnabled) return;
      this.ensureContext();
      if (isSelect) {
        this.playGuzhengGlissando(true, 0.28, 0, this.sfxBus);
        this.playTanggu(0.42, 118, 0.06, this.sfxBus);
        this.playBianzhong(N.D5, 0.24, 2.0, 0.1, this.sfxBus);
      } else {
        this.playBianzhong(N.A4, 0.18, 1.5, 0, this.sfxBus);
        this.playPluck(N.D5, 0.24, "guzheng", 0.08, this.sfxBus);
        this.playPluck(N.Fs5, 0.24, "guzheng", 0.16, this.sfxBus);
      }
    }

    /**
     * ⭐ 英雄擊殺升級進化 (Lv.2 覺醒 / Lv.3 無雙霸主) 古風凱歌！
     */
    playHeroLevelUp(level = 2) {
      if (!this.settings.sfxEnabled) return;
      this.ensureContext();
      this.playPluck(N.D4, 0.26, "pipa", 0, this.sfxBus);
      this.playPluck(N.A4, 0.28, "pipa", 0.08, this.sfxBus);
      this.playPluck(N.D5, 0.32, "pipa", 0.16, this.sfxBus);
      this.playTanggu(0.44, 112, 0.05, this.sfxBus);
      this.playBianzhong(level >= 3 ? N.Fs5 : N.D5, 0.24, 2.0, 0.18, this.sfxBus);
      if (level >= 3) {
        this.playGuzhengGlissando(true, 0.24, 0.2, this.sfxBus);
      }
    }

    playVictoryFanfare() {
      if (!this.settings.sfxEnabled) return;
      this.playGuzhengGlissando(true, 0.26, 0, this.sfxBus);
      this.playBianzhong(N.D4, 0.22, 2.2, 0.1, this.sfxBus);
      this.playBianzhong(N.A4, 0.2, 2.2, 0.35, this.sfxBus);
      this.playBianzhong(N.D5, 0.22, 2.5, 0.6, this.sfxBus);
      this.playTanggu(0.42, 112, 0.02, this.sfxBus);
      this.playTanggu(0.46, 128, 0.6, this.sfxBus);
    }

    playDefeatToll() {
      if (!this.settings.sfxEnabled) return;
      this.playBianzhong(N.D3, 0.28, 2.8, 0, this.sfxBus);
      this.playXiaoNote(N.A4, 1.3, 0.18, 0.25, this.sfxBus);
      this.playXiaoNote(N.F4, 1.6, 0.16, 1.25, this.sfxBus);
    }

    playTestSound() {
      this.ensureContext();
      this.playGuzhengGlissando(true, 0.25, 0, this.sfxBus);
      this.playXiaoNote(N.D5, 1.2, 0.16, 0.35, this.sfxBus);
    }
  }

  global.ChronoAudio = new ChronoAudioEngine();
})(window);
