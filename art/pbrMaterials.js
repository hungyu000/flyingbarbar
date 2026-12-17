/**
 * 遊戲美術分支：四大元素地圖專屬 PBR 材質庫與元素棋盤貼圖工廠
 * 支援：magma（熾焰熔岩）/ ice（極境寒冰）/ thunder（紫雷天宮）/ forest（翡翠靈森）
 * 暴露於 window.ChronoArt.Materials
 */
(function (global) {
  function createCanvas(w, h = w) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }

  function heightToNormal(heightCanvas, strength = 2.4) {
    const w = heightCanvas.width;
    const h = heightCanvas.height;
    const src = heightCanvas.getContext("2d").getImageData(0, 0, w, h).data;
    const out = createCanvas(w, h);
    const ctx = out.getContext("2d");
    const dst = ctx.createImageData(w, h);
    const d = dst.data;

    const sample = (x, y) => {
      const wx = ((x % w) + w) % w;
      const wy = ((y % h) + h) % h;
      return src[(wy * w + wx) * 4] / 255;
    };

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const tl = sample(x - 1, y - 1), t = sample(x, y - 1), tr = sample(x + 1, y - 1);
        const l = sample(x - 1, y), r = sample(x + 1, y);
        const bl = sample(x - 1, y + 1), b = sample(x, y + 1), br = sample(x + 1, y + 1);
        const dX = (tr + 2 * r + br) - (tl + 2 * l + bl);
        const dY = (bl + 2 * b + br) - (tl + 2 * t + tr);
        let nx = -dX * strength, ny = -dY * strength, nz = 1.0;
        const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        const idx = (y * w + x) * 4;
        d[idx] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
        d[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
        d[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(dst, 0, 0);
    const tex = new THREE.CanvasTexture(out);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  /**
   * 產生元素表面紋理（熔岩裂縫 / 冰晶稜面 / 雷紋礦石 / 古木翡翠）
   */
  function createElementalSurface(baseHex, crackHex, highlightHex, seed = 7, crackCount = 24) {
    const size = 256;
    const c = createCanvas(size);
    const ctx = c.getContext("2d");
    const hc = createCanvas(size);
    const hCtx = hc.getContext("2d");

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    hCtx.fillStyle = "#808080";
    hCtx.fillRect(0, 0, size, size);

    let s = seed * 3571;
    const rand = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };

    for (let i = 0; i < 720; i++) {
      const x = rand() * size, y = rand() * size, r = 0.8 + rand() * 3.5;
      ctx.fillStyle = rand() > 0.5 ? crackHex : highlightHex;
      ctx.globalAlpha = 0.08 + rand() * 0.14;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      hCtx.fillStyle = rand() > 0.5 ? "#a0a0a0" : "#5e5e5e";
      hCtx.globalAlpha = 0.25;
      hCtx.beginPath();
      hCtx.arc(x, y, r, 0, Math.PI * 2);
      hCtx.fill();
    }

    // 元素裂紋／結晶紋理
    ctx.globalAlpha = 0.55;
    hCtx.globalAlpha = 0.65;
    for (let i = 0; i < crackCount; i++) {
      let x = rand() * size, y = rand() * size;
      ctx.strokeStyle = i % 2 === 0 ? crackHex : highlightHex;
      ctx.lineWidth = 1.0 + rand() * 2.1;
      hCtx.strokeStyle = "#d8d8d8";
      hCtx.lineWidth = 1.6;
      ctx.beginPath();
      hCtx.beginPath();
      ctx.moveTo(x, y);
      hCtx.moveTo(x, y);
      for (let k = 0; k < 6; k++) {
        x += (rand() - 0.5) * 52;
        y += (rand() - 0.5) * 52;
        ctx.lineTo(x, y);
        hCtx.lineTo(x, y);
      }
      ctx.stroke();
      hCtx.stroke();
    }
    ctx.globalAlpha = 1;
    hCtx.globalAlpha = 1;

    const map = new THREE.CanvasTexture(c);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    if (THREE.sRGBEncoding) map.encoding = THREE.sRGBEncoding;

    return { map, normalMap: heightToNormal(hc, 2.5) };
  }

  /**
   * 依地圖主題建立專屬 PMREM 環境光反射貼圖
   */
  function createThemeEnvMap(renderer, mapId = "magma") {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    const c = createCanvas(512, 256);
    const ctx = c.getContext("2d");

    const envPal = {
      magma:   { stops: ["#180605", "#4a1109", "#9a2a0b", "#2a0806"], h1: "rgba(255,155,40,0.9)", h2: "rgba(255,70,25,0.8)" },
      ice:     { stops: ["#07172b", "#133a5e", "#2b7496", "#0b2238"], h1: "rgba(186,245,255,0.92)", h2: "rgba(120,220,255,0.75)" },
      thunder: { stops: ["#0b061d", "#24124d", "#3c1d73", "#090418"], h1: "rgba(250,210,85,0.85)", h2: "rgba(192,132,252,0.85)" },
      forest:  { stops: ["#061914", "#103b2c", "#1d5c40", "#05140f"], h1: "rgba(180,255,200,0.82)", h2: "rgba(255,210,130,0.72)" },
      ocean:   { stops: ["#031324", "#083358", "#0e6b7c", "#020c18"], h1: "rgba(56,238,255,0.92)", h2: "rgba(251,146,160,0.76)" },
      cosmos:  { stops: ["#050214", "#180b3b", "#381261", "#04010d"], h1: "rgba(232,121,249,0.9)", h2: "rgba(253,224,71,0.85)" },
    }[mapId] || {};

    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, envPal.stops[0]);
    grad.addColorStop(0.4, envPal.stops[1]);
    grad.addColorStop(0.65, envPal.stops[2]);
    grad.addColorStop(1, envPal.stops[3]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    [
      { x: 130, y: 78, r: 82, col: envPal.h1 },
      { x: 380, y: 90, r: 78, col: envPal.h2 },
      { x: 256, y: 40, r: 65, col: envPal.h1 },
    ].forEach((h) => {
      const rg = ctx.createRadialGradient(h.x, h.y, 4, h.x, h.y, h.r);
      rg.addColorStop(0, h.col);
      rg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = rg;
      ctx.fillRect(h.x - h.r, h.y - h.r, h.r * 2, h.r * 2);
    });

    const tex = new THREE.CanvasTexture(c);
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(40, 24, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide })));

    const rt = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
    return rt.texture;
  }

  /**
   * 打造四大元素地圖專屬棋盤表面貼圖（熔岩裂谷 / 寒冰冰原 / 紫雷神陣 / 翡翠靈溪）
   */
  function createThemedBoardTexture(mapId = "magma") {
    const w = 1024;
    const h = 1152;
    const c = createCanvas(w, h);
    const ctx = c.getContext("2d");

    const palettes = {
      magma: {
        bgTop: "#1f0e0c", bgMid: "#140908", bgBot: "#24100c",
        grid: "rgba(251, 146, 60, 0.85)",
        palace: "rgba(253, 224, 71, 0.9)",
        riverA: "rgba(234, 88, 12, 0.72)", riverB: "rgba(251, 191, 36, 0.82)",
        wave: "rgba(254, 240, 138, 0.65)",
        labelL: "熔 岩", labelR: "裂 谷",
        textCol: "#fef08a", glowCol: "#f97316",
      },
      ice: {
        bgTop: "#0e2942", bgMid: "#0a1d31", bgBot: "#12324f",
        grid: "rgba(125, 211, 252, 0.86)",
        palace: "rgba(224, 242, 254, 0.95)",
        riverA: "rgba(14, 165, 233, 0.48)", riverB: "rgba(186, 230, 253, 0.65)",
        wave: "rgba(255, 255, 255, 0.72)",
        labelL: "極 冰", labelR: "寒 淵",
        textCol: "#f0f9ff", glowCol: "#38bdf8",
      },
      thunder: {
        bgTop: "#170c2e", bgMid: "#0d061c", bgBot: "#1c0e38",
        grid: "rgba(192, 132, 252, 0.82)",
        palace: "rgba(250, 204, 21, 0.92)",
        riverA: "rgba(126, 34, 206, 0.56)", riverB: "rgba(56, 189, 248, 0.62)",
        wave: "rgba(253, 224, 71, 0.75)",
        labelL: "紫 雷", labelR: "天 河",
        textCol: "#fef08a", glowCol: "#a855f7",
      },
      forest: {
        bgTop: "#0d261d", bgMid: "#081a14", bgBot: "#102e23",
        grid: "rgba(110, 231, 183, 0.8)",
        palace: "rgba(253, 230, 138, 0.9)",
        riverA: "rgba(16, 185, 129, 0.52)", riverB: "rgba(52, 211, 153, 0.64)",
        wave: "rgba(209, 250, 229, 0.7)",
        labelL: "翡 翠", labelR: "靈 溪",
        textCol: "#ecfdf5", glowCol: "#34d399",
      },
      ocean: {
        bgTop: "#07283d", bgMid: "#041c2c", bgBot: "#083047",
        grid: "rgba(34, 211, 238, 0.84)",
        palace: "rgba(253, 186, 116, 0.92)",
        riverA: "rgba(6, 182, 212, 0.58)", riverB: "rgba(103, 232, 249, 0.76)",
        wave: "rgba(224, 251, 255, 0.85)",
        labelL: "滄 溟", labelR: "龍 淵",
        textCol: "#ecfeff", glowCol: "#06b6d4",
      },
      cosmos: {
        bgTop: "#13072c", bgMid: "#080317", bgBot: "#190938",
        grid: "rgba(232, 121, 249, 0.82)",
        palace: "rgba(253, 224, 71, 0.94)",
        riverA: "rgba(147, 51, 234, 0.58)", riverB: "rgba(236, 72, 153, 0.68)",
        wave: "rgba(254, 240, 138, 0.82)",
        labelL: "銀 河", labelR: "星 界",
        textCol: "#fdf4ff", glowCol: "#e879f9",
      },
    };
    const p = palettes[mapId] || palettes.magma;

    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, p.bgTop);
    bg.addColorStop(0.5, p.bgMid);
    bg.addColorStop(1, p.bgBot);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 地面天然元素紋理（裂岩／冰晶／雷紋／苔石）
    let seed = mapId.charCodeAt(0) * 193;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    ctx.save();
    ctx.strokeStyle = p.grid;
    ctx.globalAlpha = 0.16;
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 42; i++) {
      let x = rand() * w, y = rand() * h;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let s = 0; s < 5; s++) {
        x += (rand() - 0.5) * 90;
        y += (rand() - 0.5) * 90;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();

    const padX = w * 0.085, padY = h * 0.075;
    const cellX = (w - padX * 2) / 8;
    const cellY = (h - padY * 2) / 9;
    const gx = (ix) => padX + ix * cellX;
    const gy = (iy) => padY + iy * cellY;

    // 元素楚河光帶
    const rGrad = ctx.createLinearGradient(0, gy(4), 0, gy(5));
    rGrad.addColorStop(0, p.riverA);
    rGrad.addColorStop(0.5, p.riverB);
    rGrad.addColorStop(1, p.riverA);
    ctx.fillStyle = rGrad;
    ctx.fillRect(gx(0), gy(4), cellX * 8, cellY);

    // 河面動態波紋／電弧紋
    ctx.save();
    ctx.strokeStyle = p.wave;
    ctx.lineWidth = 2.4;
    for (let row = 0; row < 4; row++) {
      ctx.beginPath();
      const by = gy(4) + cellY * (0.18 + row * 0.21);
      for (let px = gx(0); px <= gx(8); px += 18) {
        const wy = by + (mapId === "thunder" ? (px % 36 === 0 ? -7 : 7) : Math.sin(px * 0.035 + row * 1.4) * 5.5);
        if (px === gx(0)) ctx.moveTo(px, wy);
        else ctx.lineTo(px, wy);
      }
      ctx.stroke();
    }
    ctx.restore();

    // 九宮元素法陣光圈
    [1, 8].forEach((cyIdx) => {
      const cx = gx(4), cy = gy(cyIdx);
      const rg = ctx.createRadialGradient(cx, cy, 8, cx, cy, cellX * 1.4);
      rg.addColorStop(0, p.palace.replace(/0\.\d+\)/, "0.28)"));
      rg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(cx, cy, cellX * 1.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = p.palace;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, cy, cellX * 0.9, 0, Math.PI * 2);
      ctx.stroke();
    });

    // 發光元素格線
    ctx.shadowColor = p.glowCol;
    ctx.shadowBlur = 10;
    ctx.strokeStyle = p.grid;
    ctx.lineWidth = 3.8;
    for (let y = 0; y < 10; y++) {
      ctx.beginPath();
      ctx.moveTo(gx(0), gy(y));
      ctx.lineTo(gx(8), gy(y));
      ctx.stroke();
    }
    for (let x = 0; x < 9; x++) {
      if (x === 0 || x === 8) {
        ctx.beginPath();
        ctx.moveTo(gx(x), gy(0));
        ctx.lineTo(gx(x), gy(9));
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(gx(x), gy(0));
        ctx.lineTo(gx(x), gy(4));
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(gx(x), gy(5));
        ctx.lineTo(gx(x), gy(9));
        ctx.stroke();
      }
    }

    // 九宮斜線
    ctx.strokeStyle = p.palace;
    ctx.lineWidth = 3.2;
    const drawX = (x1, y1, x2, y2) => {
      ctx.beginPath();
      ctx.moveTo(gx(x1), gy(y1));
      ctx.lineTo(gx(x2), gy(y2));
      ctx.stroke();
    };
    drawX(3, 0, 5, 2); drawX(5, 0, 3, 2);
    drawX(3, 7, 5, 9); drawX(5, 7, 3, 9);

    // 河界題字
    ctx.fillStyle = p.textCol;
    ctx.shadowBlur = 18;
    ctx.font = "900 48px 'Noto Serif TC', serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const midY = (gy(4) + gy(5)) / 2 + 2;
    ctx.fillText(p.labelL, gx(2), midY);
    ctx.fillText(p.labelR, gx(6), midY);
    ctx.shadowBlur = 0;

    // 外框雙線
    ctx.strokeStyle = p.palace;
    ctx.lineWidth = 5;
    ctx.strokeRect(gx(0) - 20, gy(0) - 20, cellX * 8 + 40, cellY * 9 + 40);

    const tex = new THREE.CanvasTexture(c);
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 8;
    return tex;
  }

  function createOptionalEmblemTexture(charText, faction) {
    const size = 256;
    const c = createCanvas(size);
    const ctx = c.getContext("2d");
    const isRed = faction === "red";
    ctx.beginPath();
    ctx.arc(128, 128, 108, 0, Math.PI * 2);
    ctx.fillStyle = isRed ? "rgba(127, 29, 29, 0.9)" : "rgba(15, 23, 42, 0.92)";
    ctx.fill();
    ctx.strokeStyle = isRed ? "#fbbf24" : "#38bdf8";
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.fillStyle = isRed ? "#fef08a" : "#e0f2fe";
    ctx.font = "900 132px 'Noto Serif TC', serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(charText, 128, 136);
    const tex = new THREE.CanvasTexture(c);
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  /**
   * 依四大元素地圖建立專屬高質感 PBR 材質套件（每張地圖的紅／黑軍都有獨立專屬元素材質！）
   */
  function createThemeMaterialSet(mapId = "magma") {
    const emblemCache = new Map();

    const makeSet = (cfg) => {
      const redTex = createElementalSurface(cfg.rBase, cfg.rCrack, cfg.rHi, cfg.seed, 22);
      const blkTex = createElementalSurface(cfg.bBase, cfg.bCrack, cfg.bHi, cfg.seed + 19, 22);

      return {
        mapId,
        redBody: new THREE.MeshPhysicalMaterial({
          map: redTex.map,
          normalMap: redTex.normalMap,
          normalScale: new THREE.Vector2(0.9, 0.9),
          color: cfg.rColor,
          roughness: cfg.roughness,
          metalness: cfg.metalness,
          clearcoat: cfg.clearcoat,
          clearcoatRoughness: 0.14,
          emissive: new THREE.Color(cfg.rEmissive),
          emissiveIntensity: cfg.rEmInt,
          transparent: !!cfg.translucent,
          opacity: cfg.translucent ? 0.92 : 1.0,
        }),
        redArmor: new THREE.MeshPhysicalMaterial({
          color: cfg.rArmor,
          roughness: 0.24,
          metalness: 0.85,
          clearcoat: 0.65,
          emissive: new THREE.Color(cfg.rArmorEm),
          emissiveIntensity: 0.28,
        }),
        redEnergy: new THREE.MeshStandardMaterial({
          color: cfg.rEnergy,
          emissive: new THREE.Color(cfg.rEnergyEm),
          emissiveIntensity: 1.85,
          roughness: 0.14,
          metalness: 0.15,
          transparent: !!cfg.energyAlpha,
          opacity: cfg.energyAlpha || 1.0,
        }),

        blackBody: new THREE.MeshPhysicalMaterial({
          map: blkTex.map,
          normalMap: blkTex.normalMap,
          normalScale: new THREE.Vector2(0.95, 0.95),
          color: cfg.bColor,
          roughness: cfg.roughness,
          metalness: cfg.metalness + 0.1,
          clearcoat: cfg.clearcoat,
          clearcoatRoughness: 0.12,
          emissive: new THREE.Color(cfg.bEmissive),
          emissiveIntensity: cfg.bEmInt,
          transparent: !!cfg.translucent,
          opacity: cfg.translucent ? 0.92 : 1.0,
        }),
        blackArmor: new THREE.MeshPhysicalMaterial({
          color: cfg.bArmor,
          roughness: 0.22,
          metalness: 0.88,
          clearcoat: 0.65,
          emissive: new THREE.Color(cfg.bArmorEm),
          emissiveIntensity: 0.3,
        }),
        blackEnergy: new THREE.MeshStandardMaterial({
          color: cfg.bEnergy,
          emissive: new THREE.Color(cfg.bEnergyEm),
          emissiveIntensity: 1.9,
          roughness: 0.14,
          metalness: 0.15,
          transparent: !!cfg.energyAlpha,
          opacity: cfg.energyAlpha || 1.0,
        }),

        redAuraHex: cfg.rEnergyEm,
        blackAuraHex: cfg.bEnergyEm,
        shatterRed: [cfg.rColor, cfg.rEnergyEm],
        shatterBlack: [cfg.bColor, cfg.bEnergyEm],

        // 多材質寫實英雄與巨獸配件材質（告別單色象棋塑像感！）
        steelBlade: new THREE.MeshPhysicalMaterial({
          color: 0xe2e8f0,
          roughness: 0.15,
          metalness: 0.94,
          clearcoat: 0.75,
        }),
        goldTrim: new THREE.MeshPhysicalMaterial({
          color: 0xfbbf24,
          emissive: new THREE.Color(0x78350f),
          emissiveIntensity: 0.2,
          roughness: 0.2,
          metalness: 0.9,
          clearcoat: 0.6,
        }),
        darkIron: new THREE.MeshStandardMaterial({
          color: 0x222630,
          roughness: 0.42,
          metalness: 0.76,
        }),
        woodOak: new THREE.MeshStandardMaterial({
          color: mapId === "ice" ? 0x3b5875 : mapId === "thunder" ? 0x34244a : 0x6b4226,
          roughness: 0.74,
          metalness: 0.08,
        }),
        boneIvory: new THREE.MeshStandardMaterial({
          color: mapId === "ice" ? 0xe0f2fe : 0xf5ebd6,
          emissive: new THREE.Color(mapId === "ice" ? 0x38bdf8 : 0x3a2e1a),
          emissiveIntensity: mapId === "ice" ? 0.35 : 0.05,
          roughness: 0.35,
          metalness: 0.06,
        }),
        skinHero: new THREE.MeshStandardMaterial({
          color: 0xe7bc98,
          roughness: 0.58,
          metalness: 0.02,
        }),
        clothRed: new THREE.MeshStandardMaterial({
          color: 0xdc2626,
          emissive: new THREE.Color(0x7f1d1d),
          emissiveIntensity: 0.25,
          roughness: 0.65,
          metalness: 0.08,
          side: THREE.DoubleSide,
        }),
        clothBlack: new THREE.MeshStandardMaterial({
          color: 0x1d4ed8,
          emissive: new THREE.Color(0x1e3a8a),
          emissiveIntensity: 0.3,
          roughness: 0.65,
          metalness: 0.1,
          side: THREE.DoubleSide,
        }),
        beastRed: new THREE.MeshPhysicalMaterial({
          map: redTex.map,
          normalMap: redTex.normalMap,
          normalScale: new THREE.Vector2(1.0, 1.0),
          color: mapId === "magma" ? 0x5c2418 : mapId === "ice" ? 0xdbeafe : mapId === "forest" ? 0x8a5a44 : 0x7c2d12,
          emissive: new THREE.Color(cfg.rEmissive),
          emissiveIntensity: 0.26,
          roughness: mapId === "ice" ? 0.18 : 0.62,
          metalness: mapId === "thunder" ? 0.35 : 0.12,
          clearcoat: mapId === "ice" ? 0.9 : 0.2,
        }),
        beastBlack: new THREE.MeshPhysicalMaterial({
          map: blkTex.map,
          normalMap: blkTex.normalMap,
          normalScale: new THREE.Vector2(1.0, 1.0),
          color: mapId === "magma" ? 0x262230 : mapId === "ice" ? 0x1e4e6e : mapId === "forest" ? 0x1e3a2f : 0x23173d,
          emissive: new THREE.Color(cfg.bEmissive),
          emissiveIntensity: 0.3,
          roughness: mapId === "ice" ? 0.18 : 0.58,
          metalness: mapId === "thunder" ? 0.42 : 0.16,
          clearcoat: mapId === "ice" ? 0.9 : 0.25,
        }),

        getEmblemMaterial(charText, faction) {
          const k = `${faction}_${charText}`;
          if (!emblemCache.has(k)) {
            emblemCache.set(
              k,
              new THREE.SpriteMaterial({ map: createOptionalEmblemTexture(charText, faction), transparent: true, depthWrite: false })
            );
          }
          return emblemCache.get(k);
        },
      };
    };

    const configs = {
      // 🔥 岩漿主題：紅方赤炎熔岩黑曜 vs 黑方冥藍鬼火玄石
      magma: {
        seed: 11, roughness: 0.36, metalness: 0.38, clearcoat: 0.55, translucent: false,
        rBase: "#3a140d", rCrack: "#f97316", rHi: "#fde047",
        rColor: 0x9a2a15, rEmissive: 0xb91c1c, rEmInt: 0.45,
        rArmor: 0xf59e0b, rArmorEm: 0x9a3412,
        rEnergy: 0xfef08a, rEnergyEm: 0xf97316,
        bBase: "#14121d", bCrack: "#38bdf8", bHi: "#a855f7",
        bColor: 0x1e1b2e, bEmissive: 0x1e3a8a, bEmInt: 0.42,
        bArmor: 0x64748b, bArmorEm: 0x1e293b,
        bEnergy: 0x93c5fd, bEnergyEm: 0x3b82f6,
      },
      // ❄️ 寒冰主題：紅方緋晶紅寶霜冰 vs 黑方極夜冰川藍晶（高光晶透！）
      ice: {
        seed: 37, roughness: 0.12, metalness: 0.18, clearcoat: 1.0, translucent: true, energyAlpha: 0.9,
        rBase: "#9f2a3e", rCrack: "#fda4af", rHi: "#fff1f2",
        rColor: 0xe1485e, rEmissive: 0x881337, rEmInt: 0.38,
        rArmor: 0xfde68a, rArmorEm: 0x92400e,
        rEnergy: 0xffedd5, rEnergyEm: 0xfb7185,
        bBase: "#0c4a6e", bCrack: "#7dd3fc", bHi: "#f0f9ff",
        bColor: 0x228be6, bEmissive: 0x075985, bEmInt: 0.44,
        bArmor: 0xe2e8f0, bArmorEm: 0x0c4a6e,
        bEnergy: 0xe0f2fe, bEnergyEm: 0x38bdf8,
      },
      // ⚡ 紫雷主題：紅方熾雷金凰赤甲 vs 黑方紫霄天雷黑晶
      thunder: {
        seed: 59, roughness: 0.22, metalness: 0.65, clearcoat: 0.85, translucent: false,
        rBase: "#5c1717", rCrack: "#facc15", rHi: "#fef08a",
        rColor: 0xb91c1c, rEmissive: 0x7c2d12, rEmInt: 0.4,
        rArmor: 0xfbbf24, rArmorEm: 0x854d0e,
        rEnergy: 0xfef9c3, rEnergyEm: 0xfacc15,
        bBase: "#1d103b", bCrack: "#c084fc", bHi: "#38bdf8",
        bColor: 0x2e1065, bEmissive: 0x4c1d95, bEmInt: 0.45,
        bArmor: 0x94a3b8, bArmorEm: 0x3b0764,
        bEnergy: 0xe9d5ff, bEnergyEm: 0xa855f7,
      },
      // 🌿 靈森主題：紅方緋櫻神木紅玉 vs 黑方幽翠古森翡翠
      forest: {
        seed: 83, roughness: 0.28, metalness: 0.25, clearcoat: 0.72, translucent: false,
        rBase: "#5e2129", rCrack: "#fda4af", rHi: "#fde68a",
        rColor: 0xc23846, rEmissive: 0x7f1d1d, rEmInt: 0.34,
        rArmor: 0xeab308, rArmorEm: 0x713f12,
        rEnergy: 0xfce7f3, rEnergyEm: 0xf472b6,
        bBase: "#0a3326", bCrack: "#34d399", bHi: "#a7f3d0",
        bColor: 0x0f5132, bEmissive: 0x064e3b, bEmInt: 0.42,
        bArmor: 0x99f6e4, bArmorEm: 0x0f766e,
        bEnergy: 0xa7f3d0, bEnergyEm: 0x10b981,
      },
      // 🌊 滄溟深海主題：紅方赤珊瑚珍珠紅金 vs 黑方深淵碧濤海晶
      ocean: {
        seed: 109, roughness: 0.16, metalness: 0.32, clearcoat: 0.95, translucent: false,
        rBase: "#7a1d2e", rCrack: "#fb7185", rHi: "#fde68a",
        rColor: 0xe14b60, rEmissive: 0x881337, rEmInt: 0.36,
        rArmor: 0xfbbf24, rArmorEm: 0x78350f,
        rEnergy: 0xffedd5, rEnergyEm: 0xfb7185,
        bBase: "#052d42", bCrack: "#22d3ee", bHi: "#a5f3fc",
        bColor: 0x0e7490, bEmissive: 0x155e75, bEmInt: 0.45,
        bArmor: 0x67e8f9, bArmorEm: 0x0e7490,
        bEnergy: 0xcffafe, bEnergyEm: 0x06b6d4,
      },
      // 🌌 星辰虛空主題：紅方曜陽金星神甲 vs 黑方虛空紫晶暗星
      cosmos: {
        seed: 137, roughness: 0.18, metalness: 0.72, clearcoat: 0.92, translucent: false,
        rBase: "#4c1d3d", rCrack: "#f472b6", rHi: "#fde047",
        rColor: 0xbe185d, rEmissive: 0x831843, rEmInt: 0.42,
        rArmor: 0xfacc15, rArmorEm: 0x854d0e,
        rEnergy: 0xfef08a, rEnergyEm: 0xf59e0b,
        bBase: "#14082b", bCrack: "#e879f9", bHi: "#38bdf8",
        bColor: 0x3b0764, bEmissive: 0x581c87, bEmInt: 0.48,
        bArmor: 0xd8b4fe, bArmorEm: 0x4c1d95,
        bEnergy: 0xf5d0fe, bEnergyEm: 0xe879f9,
      },
    };

    return makeSet(configs[mapId] || configs.magma);
  }

  global.ChronoArt = global.ChronoArt || {};
  global.ChronoArt.Materials = {
    createThemeEnvMap,
    createThemedBoardTexture,
    createThemeMaterialSet,
  };
})(window);
