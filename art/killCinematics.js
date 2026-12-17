/**
 * 遊戲美術分支：七大兵種專屬「電影級擊殺特效層」 (KillCinematics)
 * 為 帥(K)、仕(A)、相(B)、傌(N)、俥(R)、炮(C)、兵(P) 各自繪製完全不同的衝擊斬擊、爆破、震裂與毛筆印記！
 * 暴露於 window.ChronoArt.KillCinematics
 */
(function (global) {
  const MAP_FX = {
    magma:   { primary: "#fde047", secondary: "#f97316", dark: "#6b1509" },
    ice:     { primary: "#f0f9ff", secondary: "#38bdf8", dark: "#082f49" },
    thunder: { primary: "#fef08a", secondary: "#c084fc", dark: "#2e1065" },
    forest:  { primary: "#d1fae5", secondary: "#f472b6", dark: "#064e3b" },
    ocean:   { primary: "#cffafe", secondary: "#06b6d4", dark: "#083344" },
    cosmos:  { primary: "#fdf4ff", secondary: "#e879f9", dark: "#2e1065" },
  };

  const PIECE_STAMPS = {
    K: "皇斬",
    A: "瞬閃",
    B: "巨踏",
    N: "天墜",
    R: "輾破",
    C: "轟滅",
    P: "貫殺",
  };

  class KillCinematicsOverlay {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas ? canvas.getContext("2d") : null;
      this.active = null;
      this.cutFlash = 0;
      this.rafId = null;
      this._resize();
      window.addEventListener("resize", () => this._resize());
    }

    _resize() {
      if (!this.canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
      this.canvas.style.width = w + "px";
      this.canvas.style.height = h + "px";
      if (this.ctx) this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.w = w;
      this.h = h;
    }

    /**
     * 鏡頭切換時的俐落電影白閃過場 (Hard Cut Flash)
     */
    triggerCutFlash(intensity = 0.35) {
      this.cutFlash = Math.max(this.cutFlash, intensity);
      this._ensureLoop();
    }

    /**
     * 觸發對應兵種專屬擊殺衝擊特效！
     */
    trigger(options = {}) {
      if (!this.ctx) return;
      const mapId = options.mapId || "magma";
      const pieceType = options.pieceType || "R";
      const theme = MAP_FX[mapId] || MAP_FX.magma;
      const isFinal = !!options.isFinalKill;

      const sparks = Array.from({ length: isFinal ? 72 : 46 }, (_, i) => {
        const ang = (i / (isFinal ? 72 : 46)) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
        return {
          ang,
          speed: 300 + Math.random() * (isFinal ? 950 : 640),
          len: 14 + Math.random() * 44,
          size: 2.5 + Math.random() * 6,
          isAlt: i % 2 === 0,
        };
      });

      const cracks = Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
        const pts = [[0, 0]];
        let r = 0.08;
        for (let s = 0; s < 5; s++) {
          r += 0.09 + Math.random() * 0.06;
          const jitter = (Math.random() - 0.5) * 0.22;
          pts.push([Math.cos(a + jitter) * r, Math.sin(a + jitter) * r]);
        }
        return pts;
      });

      this.active = {
        mapId,
        pieceType,
        theme,
        isFinal,
        stampText: isFinal ? "絕殺" : PIECE_STAMPS[pieceType] || "斬破",
        startTime: performance.now(),
        duration: isFinal ? 1450 : 1020,
        sparks,
        cracks,
      };
      this._ensureLoop();
    }

    _ensureLoop() {
      if (!this.rafId) {
        this._loop = this._loop.bind(this);
        this.rafId = requestAnimationFrame(this._loop);
      }
    }

    clear() {
      this.active = null;
      this.cutFlash = 0;
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      if (this.ctx) this.ctx.clearRect(0, 0, this.w, this.h);
    }

    _drawPieceSignatureFX(ctx, a, t, fadeOut, W, H, cx, cy) {
      const { pieceType, theme } = a;
      ctx.save();
      ctx.globalAlpha = fadeOut * 0.95;
      ctx.shadowColor = theme.secondary;
      ctx.shadowBlur = 28;
      ctx.lineCap = "round";

      if (pieceType === "K") {
        // 👑 帥/將：貫穿天際的垂直帝王巨劍天斬光束！
        const drop = Math.min(1, t / 0.22);
        const beamW = (a.isFinal ? 52 : 34) * (1 - t * 0.55);
        ctx.strokeStyle = theme.secondary;
        ctx.lineWidth = beamW;
        ctx.beginPath();
        ctx.moveTo(cx, 0);
        ctx.lineTo(cx, H * drop);
        ctx.stroke();

        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = beamW * 0.4;
        ctx.beginPath();
        ctx.moveTo(cx, 0);
        ctx.lineTo(cx, H * drop);
        ctx.stroke();
      } else if (pieceType === "A") {
        // ⚔️ 仕/士：三道交錯極速 X 連環瞬閃刃光！
        const slashes = [
          [0.14, 0.78, 0.86, 0.22, 0.0],
          [0.16, 0.22, 0.84, 0.78, 0.06],
          [0.08, 0.52, 0.92, 0.48, 0.12],
        ];
        for (const [x1, y1, x2, y2, delay] of slashes) {
          if (t < delay) continue;
          const p = Math.min(1, (t - delay) / 0.18);
          const lx = W * x1 + (W * x2 - W * x1) * p;
          const ly = H * y1 + (H * y2 - H * y1) * p;
          ctx.strokeStyle = theme.secondary;
          ctx.lineWidth = 18 * (1 - t * 0.6);
          ctx.beginPath();
          ctx.moveTo(W * x1, H * y1);
          ctx.lineTo(lx, ly);
          ctx.stroke();
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 6 * (1 - t * 0.65);
          ctx.stroke();
        }
      } else if (pieceType === "B") {
        // 🐘 相/象：泰山壓頂！由中心炸裂的蜘蛛網震裂地縫與雙震波環！
        const spread = Math.min(1, t / 0.28);
        ctx.strokeStyle = theme.primary;
        ctx.lineWidth = 3.5;
        for (const poly of a.cracks) {
          ctx.beginPath();
          poly.forEach(([nx, ny], idx) => {
            const px = cx + nx * Math.min(W, H) * 1.15 * spread;
            const py = cy + ny * Math.min(W, H) * 1.15 * spread;
            if (idx === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.stroke();
        }
        [0.45, 0.78].forEach((mul) => {
          ctx.strokeStyle = theme.secondary;
          ctx.lineWidth = 10 * (1 - t * 0.7);
          ctx.beginPath();
          ctx.arc(cx, cy, Math.min(W, H) * mul * Math.pow(t, 0.55), 0, Math.PI * 2);
          ctx.stroke();
        });
      } else if (pieceType === "N") {
        // 🐴 傌/馬：流星天墜斜貫長空彗星尾斬！
        const p = Math.min(1, t / 0.22);
        const sx = W * 0.86, sy = H * 0.08;
        const ex = W * 0.22, ey = H * 0.82;
        const cx2 = sx + (ex - sx) * p;
        const cy2 = sy + (ey - sy) * p;
        ctx.strokeStyle = theme.secondary;
        ctx.lineWidth = 32 * (1 - t * 0.55);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(cx + 80, cy - 60, cx2, cy2);
        ctx.stroke();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 11 * (1 - t * 0.6);
        ctx.stroke();
      } else if (pieceType === "R") {
        // 🛞 俥/車：重裝戰車高速正面衝破！雙道平行火輪軌跡＋橫向衝擊氣流！
        const p = Math.min(1, t / 0.2);
        [-68, 68].forEach((yOff) => {
          ctx.strokeStyle = theme.secondary;
          ctx.lineWidth = 16 * (1 - t * 0.55);
          ctx.beginPath();
          ctx.moveTo(0, cy + yOff);
          ctx.lineTo(W * p, cy + yOff);
          ctx.stroke();
          ctx.strokeStyle = theme.primary;
          ctx.lineWidth = 5 * (1 - t * 0.6);
          ctx.stroke();
        });
      } else if (pieceType === "C") {
        // 💥 炮/砲：元素巨砲零距離核爆！三重同心爆轟光環＋光芒星芒！
        [0.35, 0.62, 0.92].forEach((mul, idx) => {
          const r = Math.min(W, H) * mul * Math.pow(Math.min(1, t * 1.35), 0.5);
          ctx.strokeStyle = idx === 1 ? "#ffffff" : idx === 0 ? theme.primary : theme.secondary;
          ctx.lineWidth = (18 - idx * 4) * (1 - t * 0.65);
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.stroke();
        });
      } else {
        // 🛡️ 兵/卒：長槍一字疾刺！正中央極細銳利水平貫穿槍芒！
        const p = Math.min(1, t / 0.18);
        ctx.strokeStyle = theme.secondary;
        ctx.lineWidth = 22 * (1 - t * 0.6);
        ctx.beginPath();
        ctx.moveTo(W * 0.04, cy);
        ctx.lineTo(W * (0.04 + 0.92 * p), cy);
        ctx.stroke();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 8 * (1 - t * 0.65);
        ctx.stroke();
      }
      ctx.restore();
    }

    _loop(now) {
      const ctx = this.ctx;
      const W = this.w;
      const H = this.h;
      ctx.clearRect(0, 0, W, H);

      // 1. 鏡頭硬切閃白
      if (this.cutFlash > 0.01) {
        ctx.fillStyle = `rgba(255, 255, 255, ${this.cutFlash.toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
        this.cutFlash *= 0.78;
      } else {
        this.cutFlash = 0;
      }

      if (!this.active) {
        if (this.cutFlash > 0.01) this.rafId = requestAnimationFrame(this._loop);
        else this.rafId = null;
        return;
      }

      const a = this.active;
      const t = (now - a.startTime) / a.duration;
      if (t >= 1) {
        this.active = null;
        if (this.cutFlash > 0.01) this.rafId = requestAnimationFrame(this._loop);
        else this.rafId = null;
        return;
      }

      const cx = W * 0.5;
      const cy = H * 0.5;
      const fadeOut = t < 0.62 ? 1 : Math.max(0, 1 - (t - 0.62) / 0.38);

      // 2. 初始元素撞擊瞬閃
      if (t < 0.14) {
        ctx.fillStyle = a.theme.primary;
        ctx.globalAlpha = (1 - t / 0.14) * (a.isFinal ? 0.6 : 0.38);
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1;
      }

      // 3. 放射集中速度線
      ctx.save();
      ctx.translate(cx, cy);
      const lineCount = a.isFinal ? 56 : 36;
      for (let i = 0; i < lineCount; i++) {
        const ang = (i / lineCount) * Math.PI * 2 + t * 0.18;
        const rIn = Math.min(W, H) * (0.3 + (i % 3) * 0.07);
        const rOut = Math.max(W, H) * 0.85;
        ctx.strokeStyle = i % 3 === 0 ? a.theme.primary : a.theme.secondary;
        ctx.globalAlpha = (0.2 + (i % 4) * 0.07) * fadeOut;
        ctx.lineWidth = i % 4 === 0 ? 2.8 : 1.3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * rIn, Math.sin(ang) * rIn);
        ctx.lineTo(Math.cos(ang) * rOut, Math.sin(ang) * rOut);
        ctx.stroke();
      }
      ctx.restore();

      // 4. 七大兵種各自獨立的標誌性斬擊／爆轟／震裂特效！
      this._drawPieceSignatureFX(ctx, a, t, fadeOut, W, H, cx, cy);

      // 5. 高速元素火花飛散
      ctx.save();
      for (const sp of a.sparks) {
        const dist = sp.speed * t * 0.62;
        const px = cx + Math.cos(sp.ang) * dist;
        const py = cy + Math.sin(sp.ang) * dist;
        ctx.fillStyle = sp.isAlt ? a.theme.primary : a.theme.secondary;
        ctx.globalAlpha = fadeOut * 0.88;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(sp.ang);
        ctx.beginPath();
        ctx.ellipse(0, 0, sp.len * 0.5, sp.size * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      // 6. 右側偏上水墨毛筆大字印記（不遮擋中央 3D 英雄處決動作！）
      const pop = t < 0.14 ? 2.2 - (t / 0.14) * 1.2 : 1.0 + (t - 0.14) * 0.1;
      ctx.save();
      ctx.translate(W * 0.78, H * 0.34);
      ctx.scale(pop, pop);
      ctx.globalAlpha = fadeOut;
      ctx.strokeStyle = a.theme.secondary;
      ctx.lineWidth = a.isFinal ? 7 : 5;
      ctx.shadowColor = a.theme.secondary;
      ctx.shadowBlur = 24;
      ctx.beginPath();
      ctx.arc(0, 0, a.isFinal ? 84 : 68, 0, Math.PI * 2);
      ctx.stroke();

      ctx.font = `900 ${a.isFinal ? 72 : 58}px 'Noto Serif TC', 'KaiTi', serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.strokeStyle = a.theme.dark;
      ctx.lineWidth = 8;
      ctx.strokeText(a.stampText, 0, 4);
      ctx.fillStyle = a.isFinal ? "#fef08a" : a.theme.primary;
      ctx.fillText(a.stampText, 0, 4);
      ctx.restore();

      this.rafId = requestAnimationFrame(this._loop);
    }
  }

  global.ChronoArt = global.ChronoArt || {};
  global.ChronoArt.KillCinematics = KillCinematicsOverlay;
})(window);
