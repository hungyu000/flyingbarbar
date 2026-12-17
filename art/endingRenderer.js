/**
 * 遊戲美術分支：四大元素地圖對應終局畫布 CG 渲染器
 * 依玩家對戰的元素地圖 (magma / ice / thunder / forest) 呈現專屬元素風暴與榮耀印記
 * 暴露於 window.ChronoArt.EndingRenderer
 */
(function (global) {
  let activeRaf = null;

  function stopEndingCG() {
    if (activeRaf) {
      cancelAnimationFrame(activeRaf);
      activeRaf = null;
    }
  }

  function renderEndingCG(canvas, endingKey = "red_victory", report = {}) {
    stopEndingCG();
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    const W = (canvas.width = 960);
    const H = (canvas.height = 400);

    const mapId = (report && report.mapId) || "magma";
    const mapPalettes = {
      magma:   { sky: ["#180605", "#5a1409", "#b9380d"], primary: "#fbbf24", secondary: "#f97316", badge: "🔥 熾焰熔岩煉獄・戰記終章" },
      ice:     { sky: ["#061526", "#0e3759", "#1e6a8c"], primary: "#e0f2fe", secondary: "#38bdf8", badge: "❄️ 極境寒冰聖域・戰記終章" },
      thunder: { sky: ["#0c061d", "#291254", "#4c1d95"], primary: "#fde047", secondary: "#c084fc", badge: "⚡ 紫雷天宮星穹・戰記終章" },
      forest:  { sky: ["#051711", "#0e3d2b", "#156343"], primary: "#a7f3d0", secondary: "#f472b6", badge: "🌿 翡翠靈森秘境・戰記終章" },
    };
    const mp = mapPalettes[mapId] || mapPalettes.magma;

    const sealMap = {
      true_sovereign: "尊",
      red_victory: "勝",
      black_victory: "霸",
      draw_balance: "和",
      temporal_defeat: "敗",
    };
    const sealChar = sealMap[endingKey] || "勝";

    const particles = Array.from({ length: 75 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      vx: mapId === "ice" ? -16 - Math.random() * 18 : (Math.random() - 0.5) * 24,
      vy: mapId === "magma" ? -24 - Math.random() * 32 : mapId === "ice" ? 20 + Math.random() * 28 : -8 - Math.random() * 14,
      r: 1.5 + Math.random() * 3.5,
      phase: Math.random() * Math.PI * 2,
    }));

    const startTime = performance.now();

    function drawFrame(now) {
      const t = (now - startTime) * 0.001;

      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, mp.sky[0]);
      grad.addColorStop(0.58, mp.sky[1]);
      grad.addColorStop(1, mp.sky[2]);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      const cx = W * 0.5;
      const cy = H * 0.48;
      const aura = ctx.createRadialGradient(cx, cy, 14, cx, cy, 280);
      aura.addColorStop(0, mp.primary + "66");
      aura.addColorStop(0.5, mp.secondary + "2a");
      aura.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, W, H);

      // 遠山／冰川／石峰剪影
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 24) {
        const y = H * 0.78 - Math.abs(Math.sin(x * 0.011 + 0.5)) * 78 - Math.sin(x * 0.025) * 24;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fillStyle = "rgba(6, 8, 16, 0.72)";
      ctx.fill();

      // 元素能量粒子（火星上升 / 雪花飄落 / 雷點閃爍 / 螢火飄飛）
      for (const p of particles) {
        const px = ((p.x + p.vx * t) % W + W) % W;
        const py = ((p.y + p.vy * t) % H + H) % H;
        const a = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.4 + p.phase));
        ctx.fillStyle = p.r > 3 ? mp.primary : mp.secondary;
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.arc(px, py, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 旋轉雙元素法環
      ctx.save();
      ctx.translate(cx, cy);
      [136, 98].forEach((rad, i) => {
        ctx.save();
        ctx.rotate(t * (i === 0 ? 0.3 : -0.45));
        ctx.strokeStyle = i === 0 ? mp.primary : mp.secondary;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([22, 10]);
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });

      // 中央徽印
      ctx.fillStyle = "rgba(10, 12, 22, 0.82)";
      ctx.beginPath();
      ctx.arc(0, 0, 58, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = mp.primary;
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.fillStyle = mp.primary;
      ctx.font = "900 62px 'Noto Serif TC', serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(sealChar, 0, 4);
      ctx.restore();

      ctx.fillStyle = mp.primary;
      ctx.font = "900 22px 'Noto Serif TC', serif";
      ctx.textAlign = "center";
      ctx.fillText(mp.badge, cx, 38);

      if (report && report.rank) {
        ctx.fillStyle = "rgba(241, 245, 249, 0.94)";
        ctx.font = "700 16px 'Noto Sans TC', sans-serif";
        ctx.fillText(
          `星階評定 ${report.rank} 級  ·  總分 ${report.score || 0}  ·  ${report.turnNumber || 1} 回合  ·  ${report.winReason || ""}`,
          cx,
          H - 22
        );
      }

      activeRaf = requestAnimationFrame(drawFrame);
    }

    activeRaf = requestAnimationFrame(drawFrame);
  }

  global.ChronoArt = global.ChronoArt || {};
  global.ChronoArt.EndingRenderer = {
    renderEndingCG,
    stopEndingCG,
  };
})(window);
