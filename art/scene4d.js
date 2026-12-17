/**
 * 遊戲美術分支：四大可選元素地圖場景引擎 (magma / ice / thunder / forest)
 * 每張地圖皆動態重建專屬 3D 場景、元素棋盤、粒子氣象，並同步重構全場 32 尊角色的元素版專屬 3D 建模！
 * 保留直覺單一 9×10 象棋棋盤（無 W0/W1/W2 跳層）與「第一人稱角色移動 → 跳回第三人稱下棋視角」
 * 暴露於 window.ChronoArt.Scene4D
 */
(function (global) {
  const CELL_SIZE = 2.08;
  const GRID_W = 8 * CELL_SIZE;
  const GRID_H = 9 * CELL_SIZE;
  const DECK_W = GRID_W / 0.83;
  const DECK_H = GRID_H / 0.85;

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }
  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }
  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  class ChronoScene4D {
    constructor(canvas, callbacks = {}) {
      this.canvas = canvas;
      this.onTileOrPieceClick = callbacks.onTileOrPieceClick || (() => {});
      this.onCameraPhase = callbacks.onCameraPhase || (() => {});

      this.mapId = "magma";
      this.mats = null;
      this.showLabels = false; // 預設關閉字牌，純粹展示酷炫生動 3D 角色建模！
      this.showEnvFX = true;
      this.isTitleMode = true;

      this.envGroup = new THREE.Group();
      this.boardGroup = new THREE.Group();
      this.deckMesh = null;
      this.riverOverlay = null;
      this.pieceMeshes = new Map();
      this.moveMarkers = [];
      this.moveMarkerGroup = new THREE.Group();
      this.skillTargetMarkers = [];
      this.skillTargetGroup = new THREE.Group();
      this.relicGroup = new THREE.Group();
      this.relicMeshes = [];
      this.portalGroup = new THREE.Group();
      this.portalMeshes = [];
      this.hintGroup = new THREE.Group();
      this.lastMoveGroup = new THREE.Group();

      // 動態場景特效集合（隨地圖重建）
      this.envParticles = [];
      this.envSpinners = [];
      this.envFloaters = [];
      this.auroraRibbons = [];
      this.lightningBolts = [];
      this.lightningTimer = 1.5;
      this.riverFlowItems = [];
      this.swimCreatures = [];
      this.kelpTowers = [];
      this.shootingStars = [];
      this.fxParticles = [];
      this.shockwaves = [];
      this.strikePillars = [];
      this.execProps = [];
      this.skillAnims = [];
      this.projectileMesh = null;

      this.selectedPieceId = null;

      this.orbit = {
        yaw: 0,
        pitch: 0.74,
        distance: 25.5,
        targetYaw: 0,
        targetPitch: 0.74,
        targetDistance: 25.5,
      };

      this.moveAnim = null;
      this.shakeTime = 0;
      this.shakeMag = 0;

      this.raycaster = new THREE.Raycaster();
      this.pointer = new THREE.Vector2();
      this.drag = { down: false, startX: 0, startY: 0, lastX: 0, lastY: 0, moved: 0 };

      this._initRendererAndScene();
      this._initLighting();
      this._bindEvents();

      this.setMapTheme("magma", []);
      this.clock = new THREE.Clock();
      this._animate = this._animate.bind(this);
      this._rafId = requestAnimationFrame(this._animate);
    }

    _initRendererAndScene() {
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x160705);
      this.scene.fog = new THREE.FogExp2(0x1e0906, 0.009);

      const w = this.canvas.clientWidth || window.innerWidth;
      const h = this.canvas.clientHeight || window.innerHeight;
      this.camera = new THREE.PerspectiveCamera(50, w / h, 0.14, 300);

      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        powerPreference: "high-performance",
      });
      this.renderer.setSize(w, h, false);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.22;
      if (THREE.sRGBEncoding) this.renderer.outputEncoding = THREE.sRGBEncoding;

      this.scene.add(this.envGroup);
      this.scene.add(this.boardGroup);
      this.scene.add(this.relicGroup);
      this.scene.add(this.portalGroup);
      this.scene.add(this.moveMarkerGroup);
      this.scene.add(this.skillTargetGroup);
      this.scene.add(this.hintGroup);
      this.scene.add(this.lastMoveGroup);

      // 炮翻山專用元素發光砲彈球
      this.projectileMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 12, 10),
        new THREE.MeshBasicMaterial({ color: 0xf97316 })
      );
      this.projectileMesh.visible = false;
      this.scene.add(this.projectileMesh);
    }

    _initLighting() {
      this.hemiLight = new THREE.HemisphereLight(0xffd0a0, 0x2a0a06, 0.88);
      this.scene.add(this.hemiLight);

      this.keyLight = new THREE.DirectionalLight(0xffeedd, 1.5);
      this.keyLight.position.set(16, 36, 22);
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
      const d = 22;
      this.keyLight.shadow.camera.left = -d;
      this.keyLight.shadow.camera.right = d;
      this.keyLight.shadow.camera.top = d;
      this.keyLight.shadow.camera.bottom = -d;
      this.scene.add(this.keyLight);

      this.rimLightA = new THREE.DirectionalLight(0xf97316, 0.85);
      this.rimLightA.position.set(-22, 16, -22);
      this.scene.add(this.rimLightA);

      this.rimLightB = new THREE.PointLight(0xf97316, 1.6, 55);
      this.rimLightB.position.set(0, -3, 0);
      this.scene.add(this.rimLightB);

      this.flashLight = new THREE.DirectionalLight(0xe9d5ff, 0);
      this.flashLight.position.set(0, 40, -15);
      this.scene.add(this.flashLight);
    }

    _clearGroup(grp) {
      while (grp.children.length > 0) {
        const obj = grp.children[0];
        grp.remove(obj);
      }
    }

    /**
     * 一鍵切換完整元素地圖主題（背景場景 ＋ 棋盤造型 ＋ 32 尊角色專屬元素建模！）
     */
    setMapTheme(mapId = "magma", piecesToRebuild = null) {
      this.mapId = mapId;
      this.mats = global.ChronoArt.Materials.createThemeMaterialSet(mapId);
      this.scene.environment = global.ChronoArt.Materials.createThemeEnvMap(this.renderer, mapId);

      // 重置並重建場景與棋盤
      this._clearGroup(this.envGroup);
      this._clearGroup(this.boardGroup);
      this.envParticles = [];
      this.envSpinners = [];
      this.envFloaters = [];
      this.auroraRibbons = [];
      this.lightningBolts = [];
      this.riverFlowItems = [];
      this.swimCreatures = [];
      this.kelpTowers = [];
      this.shootingStars = [];

      const lightPresets = {
        magma: {
          bg: 0x160705, fog: 0x240b06, fogDens: 0.0095,
          hemiSky: 0xffb380, hemiGnd: 0x451208,
          keyCol: 0xffe0c2, keyInt: 1.45,
          rimA: 0xf97316, rimB: 0xea580c, rimBInt: 2.2,
          projCol: 0xf97316,
        },
        ice: {
          bg: 0x07172a, fog: 0x0d2842, fogDens: 0.008,
          hemiSky: 0xdff6ff, hemiGnd: 0x0c3454,
          keyCol: 0xf0f9ff, keyInt: 1.6,
          rimA: 0x38bdf8, rimB: 0x7dd3fc, rimBInt: 1.8,
          projCol: 0x7dd3fc,
        },
        thunder: {
          bg: 0x0a051a, fog: 0x160b33, fogDens: 0.0092,
          hemiSky: 0xd8b4fe, hemiGnd: 0x1e0d3d,
          keyCol: 0xfef3c7, keyInt: 1.38,
          rimA: 0xc084fc, rimB: 0x38bdf8, rimBInt: 2.0,
          projCol: 0xfde047,
        },
        forest: {
          bg: 0x061711, fog: 0x0b291e, fogDens: 0.0085,
          hemiSky: 0xcffae4, hemiGnd: 0x08261a,
          keyCol: 0xecfdf5, keyInt: 1.45,
          rimA: 0x34d399, rimB: 0xf472b6, rimBInt: 1.6,
          projCol: 0x34d399,
        },
        ocean: {
          bg: 0x031829, fog: 0x05283d, fogDens: 0.0082,
          hemiSky: 0xa5f3fc, hemiGnd: 0x042436,
          keyCol: 0xe0faff, keyInt: 1.55,
          rimA: 0x06b6d4, rimB: 0xfb7185, rimBInt: 1.9,
          projCol: 0x22d3ee,
        },
        cosmos: {
          bg: 0x060214, fog: 0x12062e, fogDens: 0.0072,
          hemiSky: 0xf5d0fe, hemiGnd: 0x1b0838,
          keyCol: 0xfef9c3, keyInt: 1.5,
          rimA: 0xe879f9, rimB: 0xfacc15, rimBInt: 2.1,
          projCol: 0xe879f9,
        },
      };
      const lp = lightPresets[mapId] || lightPresets.magma;
      this.scene.background.setHex(lp.bg);
      this.scene.fog.color.setHex(lp.fog);
      this.scene.fog.density = lp.fogDens;
      this.hemiLight.color.setHex(lp.hemiSky);
      this.hemiLight.groundColor.setHex(lp.hemiGnd);
      this.keyLight.color.setHex(lp.keyCol);
      this.keyLight.intensity = lp.keyInt;
      this.rimLightA.color.setHex(lp.rimA);
      this.rimLightB.color.setHex(lp.rimB);
      this.rimLightB.intensity = lp.rimBInt;
      this.projectileMesh.material.color.setHex(lp.projCol);

      this._buildThemedBoard(mapId);
      if (mapId === "magma") this._buildMagmaWorld();
      else if (mapId === "ice") this._buildIceWorld();
      else if (mapId === "thunder") this._buildThunderWorld();
      else if (mapId === "ocean") this._buildOceanWorld();
      else if (mapId === "cosmos") this._buildCosmosWorld();
      else this._buildForestWorld();

      if (piecesToRebuild) {
        this.syncPieces(piecesToRebuild);
      }
    }

    /**
     * 建立專屬主題棋盤與四角元素地標
     */
    _buildThemedBoard(mapId) {
      const frameColor = { magma: 0x1c0d0a, ice: 0x0e3354, thunder: 0x1b0f33, forest: 0x143322, ocean: 0x072c40, cosmos: 0x160930 }[mapId] || 0x1c0d0a;
      const trimColor = { magma: 0xf97316, ice: 0x7dd3fc, thunder: 0xfacc15, forest: 0x34d399, ocean: 0x22d3ee, cosmos: 0xe879f9 }[mapId] || 0xf97316;

      const frameMat = new THREE.MeshPhysicalMaterial({
        color: frameColor,
        roughness: mapId === "ice" ? 0.14 : 0.38,
        metalness: mapId === "ice" ? 0.2 : 0.65,
        clearcoat: mapId === "ice" ? 1.0 : 0.5,
      });
      const trimMat = new THREE.MeshStandardMaterial({
        color: trimColor,
        emissive: new THREE.Color(trimColor),
        emissiveIntensity: 0.9,
        roughness: 0.2,
        metalness: 0.6,
      });

      // 棋盤厚實浮島基座
      const slab = new THREE.Mesh(new THREE.BoxGeometry(DECK_W + 1.8, 0.9, DECK_H + 1.8), frameMat);
      slab.position.y = -0.5;
      slab.receiveShadow = true;
      slab.castShadow = true;
      this.boardGroup.add(slab);

      const underBase = new THREE.Mesh(new THREE.CylinderGeometry(16, 9, 4.2, 8), frameMat);
      underBase.position.y = -3.0;
      this.boardGroup.add(underBase);

      // 發光元素外框邊條
      const h = 0.16;
      const topR = new THREE.Mesh(new THREE.BoxGeometry(DECK_W + 2.0, h, 0.24), trimMat);
      topR.position.set(0, -0.02, -(DECK_H / 2 + 0.92));
      const botR = topR.clone();
      botR.position.z = DECK_H / 2 + 0.92;
      const leftR = new THREE.Mesh(new THREE.BoxGeometry(0.24, h, DECK_H + 2.0), trimMat);
      leftR.position.set(-(DECK_W / 2 + 0.92), -0.02, 0);
      const rightR = leftR.clone();
      rightR.position.x = DECK_W / 2 + 0.92;
      this.boardGroup.add(topR, botR, leftR, rightR);

      // 四角專屬元素結晶柱 / 火山岩塔 / 冰晶尖峰 / 雷電柱 / 靈花柱
      const corners = [
        [-DECK_W / 2 - 1.0, -DECK_H / 2 - 1.0],
        [DECK_W / 2 + 1.0, -DECK_H / 2 - 1.0],
        [-DECK_W / 2 - 1.0, DECK_H / 2 + 1.0],
        [DECK_W / 2 + 1.0, DECK_H / 2 + 1.0],
      ];
      corners.forEach(([cx, cz], idx) => {
        const g = new THREE.Group();
        if (mapId === "magma") {
          const rock = new THREE.Mesh(new THREE.ConeGeometry(0.75, 2.2, 6), frameMat);
          rock.position.y = 0.8;
          const lavaOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), trimMat);
          lavaOrb.position.y = 2.15;
          g.add(rock, lavaOrb);
          this.envSpinners.push(lavaOrb);
        } else if (mapId === "ice") {
          const sp1 = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.9, 5), trimMat);
          sp1.position.y = 1.25;
          const sp2 = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.8, 5), frameMat);
          sp2.position.set(0.35, 0.7, 0.25);
          sp2.rotation.z = -0.3;
          g.add(sp1, sp2);
        } else if (mapId === "thunder") {
          const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 2.4, 6), frameMat);
          pillar.position.y = 1.0;
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 6, 18), trimMat);
          ring.position.y = 2.1;
          const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), trimMat);
          core.position.y = 2.1;
          g.add(pillar, ring, core);
          this.envSpinners.push(ring, core);
        } else if (mapId === "ocean") {
          const coral = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.3, 6), frameMat);
          coral.position.y = 0.9;
          const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.44, 12, 10), trimMat);
          pearl.position.y = 2.25;
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.045, 6, 18), trimMat);
          ring.position.y = 2.25;
          ring.rotation.x = 0.7;
          g.add(coral, pearl, ring);
          this.envSpinners.push(ring);
        } else if (mapId === "cosmos") {
          const obelisk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.44, 2.3, 6), frameMat);
          obelisk.position.y = 0.95;
          const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.045, 6, 20), trimMat);
          ring1.position.y = 2.25;
          const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.04, 6, 18), trimMat);
          ring2.position.y = 2.25;
          ring2.rotation.x = Math.PI / 2;
          const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), trimMat);
          star.position.y = 2.25;
          g.add(obelisk, ring1, ring2, star);
          this.envSpinners.push(ring1, ring2, star);
        } else {
          const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 2.0, 7), frameMat);
          stem.position.y = 0.85;
          const lotus = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5, 0), trimMat);
          lotus.position.y = 2.1;
          g.add(stem, lotus);
          this.envSpinners.push(lotus);
        }
        g.position.set(cx, 0, cz);
        this.boardGroup.add(g);
      });

      // 主棋盤表面
      const deckTex = global.ChronoArt.Materials.createThemedBoardTexture(mapId);
      const deckMat = new THREE.MeshPhysicalMaterial({
        map: deckTex,
        roughness: mapId === "ice" ? 0.16 : 0.36,
        metalness: mapId === "ice" ? 0.15 : 0.25,
        clearcoat: mapId === "ice" ? 1.0 : 0.55,
      });
      this.deckMesh = new THREE.Mesh(new THREE.PlaneGeometry(DECK_W, DECK_H), deckMat);
      this.deckMesh.rotation.x = -Math.PI / 2;
      this.deckMesh.position.y = 0.01;
      this.deckMesh.receiveShadow = true;
      this.boardGroup.add(this.deckMesh);

      // 動態元素楚河光帶
      this.riverOverlay = new THREE.Mesh(
        new THREE.PlaneGeometry(GRID_W + 0.1, CELL_SIZE * 0.94),
        new THREE.MeshBasicMaterial({
          color: trimColor,
          transparent: true,
          opacity: 0.2,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      this.riverOverlay.rotation.x = -Math.PI / 2;
      this.riverOverlay.position.y = 0.03;
      this.boardGroup.add(this.riverOverlay);

      // 立體 3D 戰場建築細節：三座橫跨楚河的元素拱橋 ＋ 紅黑兩端九宮聖火柱（告別平淡平面棋盤！）
      const bridgeCols = [1, 4, 7];
      for (const bx of bridgeCols) {
        const wx = (bx - 4) * CELL_SIZE;
        const bGrp = new THREE.Group();
        const plank = new THREE.Mesh(
          new THREE.BoxGeometry(CELL_SIZE * 0.72, 0.08, CELL_SIZE * 1.05),
          frameMat
        );
        plank.position.y = 0.04;
        bGrp.add(plank);
        for (const s of [-1, 1]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, CELL_SIZE * 0.96), trimMat);
          rail.position.set(s * CELL_SIZE * 0.34, 0.14, 0);
          bGrp.add(rail);
        }
        bGrp.position.set(wx, 0, 0);
        this.boardGroup.add(bGrp);
      }

      // 紅黑雙側九宮營地外緣「陣營聖火柱」
      const brazierSpots = [
        [-3.2, -(DECK_H / 2 + 0.75), 0x38bdf8],
        [3.2, -(DECK_H / 2 + 0.75), 0x38bdf8],
        [-3.2, DECK_H / 2 + 0.75, 0xf97316],
        [3.2, DECK_H / 2 + 0.75, 0xf97316],
      ];
      for (const [fx, fz, fCol] of brazierSpots) {
        const bPost = new THREE.Group();
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 1.3, 6), frameMat);
        col.position.y = 0.5;
        const flame = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.28, 0),
          new THREE.MeshBasicMaterial({ color: fCol })
        );
        flame.position.y = 1.4;
        bPost.add(col, flame);
        bPost.position.set(fx, 0, fz);
        this.boardGroup.add(bPost);
        this.envSpinners.push(flame);
      }

      // 兩座九宮地下旋轉發光「王座神紋環」！
      for (const py of [1, 8]) {
        const wp = this.gridToWorld(4, py);
        const rune = new THREE.Mesh(
          new THREE.RingGeometry(1.45, 1.68, 6),
          new THREE.MeshBasicMaterial({
            color: trimColor,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.36,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        rune.rotation.x = -Math.PI / 2;
        rune.position.set(wp.x, 0.035, wp.z);
        this.boardGroup.add(rune);
        this.envSpinners.push(rune);
      }

      // 🌊 活生生的動態 3D 楚河元素川流（冒泡岩漿 / 漂浮冰塊 / 游動錦鯉蓮花 / 發光水母 / 銀河星團！）
      this._buildLivingRiverFlow(mapId, trimColor);
    }

    _buildLivingRiverFlow(mapId, trimColor) {
      const count = 14;
      for (let i = 0; i < count; i++) {
        const item = new THREE.Group();
        const rx = -GRID_W / 2 + (i / count) * GRID_W;
        const rz = (Math.random() - 0.5) * (CELL_SIZE * 0.65);

        if (mapId === "magma") {
          const bub = new THREE.Mesh(
            new THREE.SphereGeometry(0.14 + (i % 3) * 0.06, 8, 6),
            new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfde047 : 0xf97316, transparent: true, opacity: 0.85 })
          );
          item.add(bub);
        } else if (mapId === "ice") {
          const floe = new THREE.Mesh(
            new THREE.CylinderGeometry(0.24, 0.28, 0.07, 5),
            new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xe0f2fe : 0x7dd3fc, transparent: true, opacity: 0.72 })
          );
          item.add(floe);
        } else if (mapId === "forest" || mapId === "ocean") {
          // 游動發光錦鯉／水母／蓮華！
          if (i % 2 === 0) {
            const fish = new THREE.Mesh(
              new THREE.ConeGeometry(0.11, 0.42, 5),
              new THREE.MeshBasicMaterial({ color: mapId === "ocean" ? 0x67e8f9 : 0xfde047 })
            );
            fish.rotation.z = -Math.PI / 2;
            item.add(fish);
          } else {
            const bloom = new THREE.Mesh(
              new THREE.OctahedronGeometry(0.16, 0),
              new THREE.MeshBasicMaterial({ color: mapId === "ocean" ? 0xfb7185 : 0xf472b6, transparent: true, opacity: 0.85 })
            );
            bloom.scale.set(1.2, 0.45, 1.2);
            item.add(bloom);
          }
        } else if (mapId === "cosmos") {
          const star = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.12 + (i % 3) * 0.04, 0),
            new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfef08a : 0xe879f9 })
          );
          const miniRing = new THREE.Mesh(
            new THREE.TorusGeometry(0.24, 0.02, 5, 12),
            new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.7 })
          );
          miniRing.rotation.x = Math.PI / 2 - 0.3;
          item.add(star, miniRing);
        } else {
          // thunder: 竄流電漿光珠
          const orb = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.14, 0),
            new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfde047 : 0xc084fc })
          );
          item.add(orb);
        }

        item.position.set(rx, 0.09, rz);
        item.userData = { speed: 1.1 + (i % 4) * 0.45, baseZ: rz, phase: i * 0.9 };
        this.boardGroup.add(item);
        this.riverFlowItems.push(item);
      }
    }

    /**
     * 🔥 地圖 1：熾焰熔岩煉獄（岩漿海＋火山群峰＋懸浮熔岩浮石＋飛升熾熱火星）
     */
    _buildMagmaWorld() {
      // 下方炙熱滾燙岩漿海
      const lavaLake = new THREE.Mesh(
        new THREE.CircleGeometry(140, 32),
        new THREE.MeshBasicMaterial({ color: 0x9a2208 })
      );
      lavaLake.rotation.x = -Math.PI / 2;
      lavaLake.position.y = -6.8;
      this.envGroup.add(lavaLake);

      // 環繞火山鋸齒山脈與噴發岩漿紋
      const rockMat = new THREE.MeshStandardMaterial({ color: 0x1a0c0a, roughness: 0.85, metalness: 0.2 });
      const glowMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const r = 46 + (i % 3) * 16;
        const h = 24 + (i % 4) * 12;
        const peak = new THREE.Mesh(new THREE.ConeGeometry(12 + (i % 3) * 5, h, 6), rockMat);
        peak.position.set(Math.cos(a) * r, -7 + h * 0.4, Math.sin(a) * r);
        this.envGroup.add(peak);

        if (i % 2 === 0) {
          const caldera = new THREE.Mesh(new THREE.SphereGeometry(2.6, 8, 8), glowMat);
          caldera.position.set(Math.cos(a) * r, -7 + h * 0.82, Math.sin(a) * r);
          this.envGroup.add(caldera);
        }
      }

      // 懸浮於空中的熔岩裂縫巨石
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + 0.2;
        const r = 24 + (i % 3) * 5;
        const grp = new THREE.Group();
        const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(2.0 + (i % 2) * 0.9, 0), rockMat);
        const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), glowMat);
        core.position.y = 0.6;
        grp.add(boulder, core);
        grp.position.set(Math.cos(a) * r, 3 + (i % 4) * 2.5, Math.sin(a) * r);
        grp.userData = { baseY: grp.position.y, phase: i * 1.1 };
        this.envGroup.add(grp);
        this.envFloaters.push(grp);
      }

      // 160 顆緩緩上升的炙熱火星餘燼
      const emberGeo = new THREE.OctahedronGeometry(0.14, 0);
      for (let i = 0; i < 160; i++) {
        const mat = new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfde047 : 0xf97316 });
        const pt = new THREE.Mesh(emberGeo, mat);
        pt.position.set((Math.random() - 0.5) * 44, -4 + Math.random() * 24, (Math.random() - 0.5) * 44);
        pt.userData = { vy: 1.6 + Math.random() * 2.4, vx: (Math.random() - 0.5) * 0.8, mode: "rise", phase: Math.random() * 6 };
        this.envGroup.add(pt);
        this.envParticles.push(pt);
      }
    }

    /**
     * ❄️ 地圖 2：極境寒冰聖域（極光星空帷幕＋巨型晶透冰川尖峰＋冰晶雪花飄舞）
     */
    _buildIceWorld() {
      // 下方鏡面冰原冰湖
      const iceFloor = new THREE.Mesh(
        new THREE.CircleGeometry(140, 32),
        new THREE.MeshPhysicalMaterial({ color: 0x0b2a46, roughness: 0.12, metalness: 0.3, clearcoat: 1.0 })
      );
      iceFloor.rotation.x = -Math.PI / 2;
      iceFloor.position.y = -6.5;
      this.envGroup.add(iceFloor);

      // 環繞巨型晶透寒冰尖峰與冰川群
      const crystalMat = new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        emissive: new THREE.Color(0x0369a1),
        emissiveIntensity: 0.35,
        roughness: 0.1,
        metalness: 0.15,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.85,
      });
      const glacierMat = new THREE.MeshStandardMaterial({ color: 0x164e63, roughness: 0.25, metalness: 0.2 });

      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        const r = 34 + (i % 3) * 14;
        const h = 18 + (i % 5) * 9;
        const spire = new THREE.Mesh(new THREE.ConeGeometry(4.5 + (i % 3) * 2.5, h, 5), i % 2 === 0 ? crystalMat : glacierMat);
        spire.position.set(Math.cos(a) * r, -6 + h * 0.45, Math.sin(a) * r);
        spire.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.12;
        this.envGroup.add(spire);
      }

      // 極光幻彩天際帷幕 (Aurora Borealis Ribbons!)
      const auroraColors = [0x38bdf8, 0x34d399, 0xa855f7];
      auroraColors.forEach((col, idx) => {
        const ribbon = new THREE.Mesh(
          new THREE.PlaneGeometry(110, 18, 24, 1),
          new THREE.MeshBasicMaterial({
            color: col,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.24,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        ribbon.position.set((idx - 1) * 18, 26 + idx * 4, -55 - idx * 8);
        ribbon.rotation.y = (idx - 1) * 0.28;
        ribbon.userData = { baseY: ribbon.position.y, phase: idx * 2.1 };
        this.envGroup.add(ribbon);
        this.auroraRibbons.push(ribbon);
      });

      // 200 片飄舞晶瑩雪花
      const snowGeo = new THREE.OctahedronGeometry(0.14, 0);
      const snowMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
      for (let i = 0; i < 200; i++) {
        const sf = new THREE.Mesh(snowGeo, snowMat);
        sf.position.set((Math.random() - 0.5) * 44, Math.random() * 26, (Math.random() - 0.5) * 44);
        sf.userData = { vy: -1.4 - Math.random() * 1.8, vx: -0.9 - Math.random() * 1.0, mode: "snow", phase: Math.random() * 6 };
        this.envGroup.add(sf);
        this.envParticles.push(sf);
      }
    }

    /**
     * ⚡ 地圖 3：紫雷天宮星穹（浮空雷紋巨石柱＋動態即時 3D 閃電裂弧＋旋轉雷環）
     */
    _buildThunderWorld() {
      const darkObsidian = new THREE.MeshStandardMaterial({ color: 0x150c29, roughness: 0.35, metalness: 0.72 });
      const goldBolt = new THREE.MeshBasicMaterial({ color: 0xfde047 });
      const violetGlow = new THREE.MeshBasicMaterial({ color: 0xc084fc });

      // 8 根高聳浮空雷紋巨石柱（彼此之間將定時劈出 3D 鋸齒閃電！）
      const pillarTips = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const r = 30;
        const grp = new THREE.Group();
        const col = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.9, 18, 6), darkObsidian);
        const cap = new THREE.Mesh(new THREE.OctahedronGeometry(1.6, 0), i % 2 === 0 ? goldBolt : violetGlow);
        cap.position.y = 11.2;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.14, 6, 20), violetGlow);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 9.5;
        grp.add(col, cap, ring);
        grp.position.set(Math.cos(a) * r, 1 + (i % 2) * 3, Math.sin(a) * r);
        grp.userData = { baseY: grp.position.y, phase: i * 0.9 };
        this.envGroup.add(grp);
        this.envFloaters.push(grp);
        this.envSpinners.push(cap, ring);
        pillarTips.push(new THREE.Vector3(grp.position.x, grp.position.y + 11.2, grp.position.z));
      }

      // 建立 4 道高壓 3D 鋸齒閃電弧（於柱頂間跳躍閃爍！）
      for (let b = 0; b < 4; b++) {
        const start = pillarTips[b * 2];
        const end = pillarTips[(b * 2 + 1) % 8];
        const pts = [];
        for (let s = 0; s <= 12; s++) {
          const p = start.clone().lerp(end, s / 12);
          if (s > 0 && s < 12) {
            p.x += (Math.random() - 0.5) * 3.5;
            p.y += (Math.random() - 0.5) * 3.5;
            p.z += (Math.random() - 0.5) * 3.5;
          }
          pts.push(p);
        }
        const bolt = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({ color: b % 2 === 0 ? 0xfef08a : 0xc084fc, transparent: true, opacity: 0.9 })
        );
        bolt.userData = { start, end };
        this.envGroup.add(bolt);
        this.lightningBolts.push(bolt);
      }

      // 巨型雷霆星環
      const stormRing = new THREE.Mesh(
        new THREE.TorusGeometry(38, 0.3, 8, 72),
        new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.45 })
      );
      stormRing.rotation.x = Math.PI / 2 - 0.15;
      stormRing.position.y = 14;
      this.envGroup.add(stormRing);
      this.envSpinners.push(stormRing);

      // 140 顆飄浮電漿光粒
      const sparkGeo = new THREE.OctahedronGeometry(0.15, 0);
      for (let i = 0; i < 140; i++) {
        const sp = new THREE.Mesh(sparkGeo, i % 2 === 0 ? goldBolt : violetGlow);
        sp.position.set((Math.random() - 0.5) * 46, -2 + Math.random() * 24, (Math.random() - 0.5) * 46);
        sp.userData = { vy: 0.7 + Math.random() * 1.4, vx: (Math.random() - 0.5) * 1.2, mode: "rise", phase: Math.random() * 6 };
        this.envGroup.add(sp);
        this.envParticles.push(sp);
      }
    }

    /**
     * 🌿 地圖 4：翡翠靈森秘境（月夜參天發光神樹＋碧波靈池浮蓮＋漫舞金螢火蟲與櫻瓣）
     */
    _buildForestWorld() {
      // 下方發光月影靈泉池
      const pond = new THREE.Mesh(
        new THREE.CircleGeometry(140, 32),
        new THREE.MeshPhysicalMaterial({ color: 0x063022, roughness: 0.18, metalness: 0.25, clearcoat: 0.9 })
      );
      pond.rotation.x = -Math.PI / 2;
      pond.position.y = -6.2;
      this.envGroup.add(pond);

      const barkMat = new THREE.MeshStandardMaterial({ color: 0x2d1f16, roughness: 0.82 });
      const emeraldLeaf = new THREE.MeshStandardMaterial({
        color: 0x10b981, emissive: new THREE.Color(0x065f46), emissiveIntensity: 0.45, roughness: 0.6,
      });
      const blossomLeaf = new THREE.MeshStandardMaterial({
        color: 0xf472b6, emissive: new THREE.Color(0x9d174d), emissiveIntensity: 0.45, roughness: 0.55,
      });

      // 8 棵環繞聖域的參天發光古神樹
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.3;
        const r = 32 + (i % 2) * 8;
        const tree = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.2, 18, 8), barkMat);
        trunk.position.y = 3;
        tree.add(trunk);

        const cMat = i % 2 === 0 ? emeraldLeaf : blossomLeaf;
        const crowns = [[0, 13, 0, 6.2], [3.8, 10.5, 2.0, 4.2], [-3.6, 11.0, -2.2, 4.4]];
        for (const [cx, cy, cz, cr] of crowns) {
          const fol = new THREE.Mesh(new THREE.DodecahedronGeometry(cr, 1), cMat);
          fol.scale.set(1.2, 0.65, 1.2);
          fol.position.set(cx, cy, cz);
          tree.add(fol);
        }
        tree.position.set(Math.cos(a) * r, -6, Math.sin(a) * r);
        this.envGroup.add(tree);
      }

      // 180 隻漫舞金螢火蟲與靈櫻花瓣
      const ffGeo = new THREE.SphereGeometry(0.14, 6, 6);
      const goldMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
      const pinkMat = new THREE.MeshBasicMaterial({ color: 0xf9a8d4 });
      const jadeMat = new THREE.MeshBasicMaterial({ color: 0x6ee7b7 });
      for (let i = 0; i < 180; i++) {
        const m = i % 3 === 0 ? goldMat : i % 3 === 1 ? pinkMat : jadeMat;
        const p = new THREE.Mesh(ffGeo, m);
        p.position.set((Math.random() - 0.5) * 42, 0.5 + Math.random() * 18, (Math.random() - 0.5) * 42);
        p.userData = {
          vy: (Math.random() - 0.5) * 0.7,
          vx: (Math.random() - 0.5) * 0.9,
          mode: "float",
          phase: Math.random() * 6.28,
        };
        this.envGroup.add(p);
        this.envParticles.push(p);
      }
    }

    /**
     * 🌊 地圖 5：滄溟深海龍宮（珊瑚拱門＋搖曳發光海藻巨柱＋6 隻環繞游動的 3D 發光魔鬼魚＋漫天海泡！）
     */
    _buildOceanWorld() {
      const seaFloor = new THREE.Mesh(
        new THREE.CircleGeometry(145, 32),
        new THREE.MeshPhysicalMaterial({ color: 0x032236, roughness: 0.25, metalness: 0.2, clearcoat: 0.8 })
      );
      seaFloor.rotation.x = -Math.PI / 2;
      seaFloor.position.y = -7.0;
      this.envGroup.add(seaFloor);

      // 環繞巨型珊瑚岩峰與搖曳發光海藻柱
      const coralA = new THREE.MeshStandardMaterial({ color: 0xe11d48, emissive: new THREE.Color(0x881337), emissiveIntensity: 0.45, roughness: 0.5 });
      const coralB = new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: new THREE.Color(0x155e75), emissiveIntensity: 0.5, roughness: 0.4 });
      const kelpMat = new THREE.MeshStandardMaterial({ color: 0x14b8a6, emissive: new THREE.Color(0x0f766e), emissiveIntensity: 0.45, roughness: 0.6 });

      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const r = 30 + (i % 3) * 10;
        const h = 15 + (i % 4) * 6;
        const kelp = new THREE.Group();
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.4, h, 7), i % 2 === 0 ? kelpMat : coralB);
        stalk.position.y = h * 0.45;
        const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.2, 0), i % 3 === 0 ? coralA : coralB);
        crown.position.y = h * 0.9;
        kelp.add(stalk, crown);
        kelp.position.set(Math.cos(a) * r, -7, Math.sin(a) * r);
        kelp.userData = { phase: i * 0.8 };
        this.envGroup.add(kelp);
        this.kelpTowers.push(kelp);
      }

      // 6 隻環繞龍宮優雅游動的 3D 發光魔鬼魚／靈海魚群！
      const rayMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
      const rayGold = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
      for (let i = 0; i < 6; i++) {
        const fish = new THREE.Group();
        const body = new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.4, 4), i % 2 === 0 ? rayMat : rayGold);
        body.rotation.x = Math.PI / 2;
        body.scale.set(1.6, 1.0, 0.28);
        const wingL = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.2, 3), i % 2 === 0 ? rayMat : rayGold);
        wingL.rotation.z = Math.PI / 2;
        wingL.position.set(-1.3, 0, -0.1);
        wingL.scale.set(0.22, 1.0, 1.1);
        const wingR = wingL.clone();
        wingR.rotation.z = -Math.PI / 2;
        wingR.position.x = 1.3;
        const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.14, 2.2, 5), rayMat);
        tail.rotation.x = Math.PI / 2;
        tail.position.z = -2.0;
        fish.add(body, wingL, wingR, tail);
        fish.userData = {
          radius: 22 + (i % 3) * 7,
          angle: (i / 6) * Math.PI * 2,
          speed: 0.22 + (i % 3) * 0.09,
          baseY: 2.5 + (i % 3) * 4.5,
          wingL,
          wingR,
          phase: i * 1.4,
        };
        this.envGroup.add(fish);
        this.swimCreatures.push(fish);
      }

      // 180 顆閃耀緩緩上升的海底珍珠氣泡
      const bubGeo = new THREE.SphereGeometry(0.16, 8, 8);
      const bubMat = new THREE.MeshBasicMaterial({ color: 0xcffafe, transparent: true, opacity: 0.72 });
      for (let i = 0; i < 180; i++) {
        const b = new THREE.Mesh(bubGeo, bubMat);
        b.position.set((Math.random() - 0.5) * 48, -5 + Math.random() * 26, (Math.random() - 0.5) * 48);
        b.userData = { vy: 1.2 + Math.random() * 2.0, vx: (Math.random() - 0.5) * 0.5, mode: "rise", phase: Math.random() * 6 };
        this.envGroup.add(b);
        this.envParticles.push(b);
      }
    }

    /**
     * 🌌 地圖 6：星辰虛空神殿（巨型傾斜光環土星行星＋3 層旋轉黃金星象儀巨環＋劃空流星＋璀璨星塵！）
     */
    _buildCosmosWorld() {
      // 巨型傾斜 3D 光環土星行星懸浮於戰場後方天際！
      const planetGrp = new THREE.Group();
      planetGrp.position.set(-22, 18, -52);
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(11.5, 24, 18),
        new THREE.MeshStandardMaterial({
          color: 0x581c87,
          emissive: new THREE.Color(0x9333ea),
          emissiveIntensity: 0.5,
          roughness: 0.35,
          metalness: 0.45,
        })
      );
      const satRing1 = new THREE.Mesh(
        new THREE.TorusGeometry(19.5, 1.35, 6, 48),
        new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.65 })
      );
      satRing1.rotation.x = Math.PI / 2 - 0.35;
      const satRing2 = new THREE.Mesh(
        new THREE.TorusGeometry(23.5, 0.55, 6, 48),
        new THREE.MeshBasicMaterial({ color: 0xe879f9, transparent: true, opacity: 0.55 })
      );
      satRing2.rotation.x = Math.PI / 2 - 0.35;
      planetGrp.add(sphere, satRing1, satRing2);
      this.envGroup.add(planetGrp);
      this.envSpinners.push(planetGrp);

      // 3 層圍繞整個戰場緩慢旋轉的巨型黃金星象儀環！
      const astColors = [0xfacc15, 0xe879f9, 0x38bdf8];
      astColors.forEach((col, idx) => {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(32 + idx * 8, 0.24, 8, 72),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.45 })
        );
        ring.rotation.set(Math.PI / 2 + (idx - 1) * 0.22, idx * 0.4, 0);
        ring.position.y = 4 + idx * 2;
        this.envGroup.add(ring);
        this.envSpinners.push(ring);
      });

      // 6 道定時劃破夜空的 3D 流星雨！
      const meteorMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.9 });
      for (let i = 0; i < 6; i++) {
        const m = new THREE.Mesh(new THREE.ConeGeometry(0.18, 4.6, 5), meteorMat);
        m.rotation.z = Math.PI / 2.5;
        m.position.set(-40 + Math.random() * 80, 18 + Math.random() * 14, -35 + Math.random() * 30);
        m.userData = { speed: 24 + Math.random() * 16, phase: i * 1.3 };
        this.envGroup.add(m);
        this.shootingStars.push(m);
      }

      // 220 顆璀璨漂浮星塵粒子
      const starGeo = new THREE.OctahedronGeometry(0.14, 0);
      const cols = [0xfef08a, 0xe879f9, 0x38bdf8, 0xffffff];
      for (let i = 0; i < 220; i++) {
        const sp = new THREE.Mesh(starGeo, new THREE.MeshBasicMaterial({ color: cols[i % cols.length] }));
        sp.position.set((Math.random() - 0.5) * 62, -6 + Math.random() * 34, (Math.random() - 0.5) * 62);
        sp.userData = { vy: (Math.random() - 0.5) * 0.5, vx: (Math.random() - 0.5) * 0.6, mode: "float", phase: Math.random() * 6.28 };
        this.envGroup.add(sp);
        this.envParticles.push(sp);
      }
    }

    gridToWorld(x, y) {
      return new THREE.Vector3((x - 4) * CELL_SIZE, 0.02, (y - 4.5) * CELL_SIZE);
    }

    /**
     * 依當前地圖主題重建全場 32 尊專屬元素版 3D 角色模型！
     */
    syncPieces(pieces) {
      for (const mesh of this.pieceMeshes.values()) this.scene.remove(mesh);
      this.pieceMeshes.clear();

      for (const p of pieces) {
        if (!p.alive) continue;
        const mesh = global.ChronoArt.PieceModels.createPieceMesh(p, this.mats, this.mapId);
        mesh.userData.gridX = p.x;
        mesh.userData.gridY = p.y;
        mesh.userData.labelSprite.visible = this.showLabels;
        mesh.position.copy(this.gridToWorld(p.x, p.y));
        this.scene.add(mesh);
        this.pieceMeshes.set(p.id, mesh);
      }
    }

    /**
     * 同步場上各角色 3D 狀態光罩（聖盾 / 極冰封凍 / 覺醒王冠）與位置
     */
    syncPieceStatuses(pieces) {
      for (const p of pieces) {
        const mesh = this.pieceMeshes.get(p.id);
        if (!p.alive) {
          if (mesh && (!this.moveAnim || this.moveAnim.move.capturedId !== p.id)) {
            this.scene.remove(mesh);
            this.pieceMeshes.delete(p.id);
          }
          continue;
        }
        if (mesh) {
          global.ChronoArt.PieceModels.applyPieceStatus(mesh, p);
        }
      }
    }

    /**
     * 同步戰場中路懸浮旋轉「元素神符」(狂暴戰印 / 聖盾靈珠 / 疾風神靴 / 覺醒神印)
     */
    syncRelics(relics = []) {
      this._clearGroup(this.relicGroup);
      this.relicMeshes = [];
      const palette = {
        fury: { main: 0xf97316, sub: 0xfde047 },
        shield: { main: 0x38bdf8, sub: 0xe0f2fe },
        swift: { main: 0xfacc15, sub: 0xfef08a },
        ascend: { main: 0xc084fc, sub: 0xfde047 },
      };

      for (const r of relics) {
        const pal = palette[r.type] || palette.fury;
        const grp = new THREE.Group();
        grp.position.copy(this.gridToWorld(r.x, r.y));

        // 地面發光召喚環
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.45, 0.72, 24),
          new THREE.MeshBasicMaterial({
            color: pal.main,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.85,
          })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.05;
        grp.add(ring);

        // 柔和垂直光柱提示（遠遠就能看到神符刷新點！）
        const beam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.36, 4.6, 12, 1, true),
          new THREE.MeshBasicMaterial({
            color: pal.main,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.24,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        beam.position.y = 2.3;
        grp.add(beam);

        // 懸浮 3D 神符本體（四種神符形狀各異！）
        const coreGrp = new THREE.Group();
        coreGrp.position.y = 1.15;
        const coreMat = new THREE.MeshStandardMaterial({
          color: pal.main,
          emissive: new THREE.Color(pal.main),
          emissiveIntensity: 1.4,
          roughness: 0.15,
          metalness: 0.65,
        });
        const subMat = new THREE.MeshBasicMaterial({ color: pal.sub });

        if (r.type === "fury") {
          const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), coreMat);
          const orbit = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.04, 6, 18), subMat);
          orbit.rotation.x = 0.7;
          coreGrp.add(gem, orbit);
        } else if (r.type === "shield") {
          const hex = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 0), coreMat);
          const halo1 = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.04, 6, 6), subMat);
          const halo2 = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.04, 6, 6), subMat);
          halo2.rotation.y = Math.PI / 2;
          coreGrp.add(hex, halo1, halo2);
        } else if (r.type === "swift") {
          const torus = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.09, 8, 18), coreMat);
          const wingL = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.56, 4), subMat);
          wingL.position.set(-0.42, 0.08, 0);
          wingL.rotation.z = 1.15;
          const wingR = wingL.clone();
          wingR.position.x = 0.42;
          wingR.rotation.z = -1.15;
          coreGrp.add(torus, wingL, wingR);
        } else {
          // ascend 覺醒王冠神印
          const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.28, 0.24, 6), coreMat);
          const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), subMat);
          star.position.y = 0.28;
          coreGrp.add(crown, star);
        }

        grp.add(coreGrp);
        grp.userData = { coreGrp, ring, phase: Math.random() * Math.PI * 2, relic: r };
        this.relicGroup.add(grp);
        this.relicMeshes.push(grp);
      }
    }

    /**
     * 🌀 同步戰場「3D 雙向空間傳送門」(A ⇄ B 懸浮旋轉異次元傳送法門！)
     */
    syncPortals(portals = []) {
      this._clearGroup(this.portalGroup);
      this.portalMeshes = [];
      for (const pt of portals) {
        const isA = pt.id === "A";
        const colMain = isA ? 0x38bdf8 : 0xc084fc;
        const colSub = isA ? 0xe0f2fe : 0xf472b6;
        const grp = new THREE.Group();
        grp.position.copy(this.gridToWorld(pt.x, pt.y));

        // 地面發光召喚環
        const baseRing = new THREE.Mesh(
          new THREE.RingGeometry(0.55, 0.86, 28),
          new THREE.MeshBasicMaterial({ color: colMain, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
        );
        baseRing.rotation.x = -Math.PI / 2;
        baseRing.position.y = 0.048;
        grp.add(baseRing);

        // 垂直懸浮旋轉的奇異博士風「異次元空間傳送環」！
        const gateGrp = new THREE.Group();
        gateGrp.position.y = 1.12;
        const outerRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.72, 0.075, 8, 28),
          new THREE.MeshBasicMaterial({ color: colMain })
        );
        const innerRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.54, 0.04, 6, 20),
          new THREE.MeshBasicMaterial({ color: colSub })
        );
        const vortexDisc = new THREE.Mesh(
          new THREE.CircleGeometry(0.64, 24),
          new THREE.MeshBasicMaterial({
            color: colMain,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.34,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        gateGrp.add(outerRing, innerRing, vortexDisc);
        grp.add(gateGrp);

        grp.userData = { gateGrp, outerRing, innerRing, baseRing, phase: isA ? 0 : Math.PI };
        this.portalGroup.add(grp);
        this.portalMeshes.push(grp);
      }
    }

    /**
     * 🌀 觸發 3D 傳送門瞬間躍遷與 Telefrag 傳送擊殺特效！
     */
    playPortalWarpVFX(warpInfo, pieceId) {
      if (!warpInfo) return;
      const fromPos = this.gridToWorld(warpInfo.from.x, warpInfo.from.y);
      const toPos = this.gridToWorld(warpInfo.to.x, warpInfo.to.y);
      this.spawnElementalExecutionStrike(fromPos, false);
      this.spawnElementalExecutionStrike(toPos, false);
      this.spawnShockwave(fromPos, 0x38bdf8, 4.6);
      this.spawnShockwave(toPos, 0xc084fc, 5.2);

      const mesh = this.pieceMeshes.get(pieceId);
      if (mesh) {
        mesh.userData.gridX = warpInfo.to.x;
        mesh.userData.gridY = warpInfo.to.y;
        mesh.position.copy(toPos);
      }
      if (warpInfo.telefragId) {
        const vic = this.pieceMeshes.get(warpInfo.telefragId);
        if (vic) {
          this.spawnElementalShatter(toPos, vic.userData.faction, 48);
          this.scene.remove(vic);
          this.pieceMeshes.delete(warpInfo.telefragId);
        }
      }
      this.triggerScreenShake(0.46, 0.28);
    }

    /**
     * 技能釋放目標高亮（支援點擊目標英雄或己方空地格！）
     */
    setSkillTargetHighlights(targets = [], colorHex = 0x38bdf8) {
      this.clearSkillTargetHighlights();
      this.clearMoveMarkers();
      for (const t of targets) {
        const pos = this.gridToWorld(t.x, t.y);
        const grp = new THREE.Group();
        grp.position.copy(pos);

        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.48, 0.92, 28),
          new THREE.MeshBasicMaterial({
            color: colorHex,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.95,
          })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.07;
        grp.add(ring);

        const beacon = new THREE.Mesh(
          new THREE.CylinderGeometry(0.38, 0.52, 2.2, 12, 1, true),
          new THREE.MeshBasicMaterial({
            color: colorHex,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.28,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        beacon.position.y = 1.1;
        grp.add(beacon);

        const hitCyl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.92, 0.92, 2.3, 14),
          new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.01, depthWrite: false })
        );
        hitCyl.position.y = 1.15;
        hitCyl.userData = { isSkillTarget: true, target: t };
        grp.add(hitCyl);

        grp.userData.ring = ring;
        this.skillTargetGroup.add(grp);
        this.skillTargetMarkers.push(hitCyl);
      }
    }

    clearSkillTargetHighlights() {
      this._clearGroup(this.skillTargetGroup);
      this.skillTargetMarkers = [];
    }

    setShowLabels(show) {
      this.showLabels = show;
      for (const mesh of this.pieceMeshes.values()) {
        if (mesh.userData.labelSprite) mesh.userData.labelSprite.visible = show;
      }
    }

    setShowEnvFX(show) {
      this.showEnvFX = show;
      this.envParticles.forEach((p) => (p.visible = show));
    }

    setTitleMode(active) {
      this.isTitleMode = active;
      if (!active) this.resetCameraForFaction("red");
    }

    resetCameraForFaction(faction = "red") {
      this.orbit.targetYaw = faction === "black" ? Math.PI : 0;
      this.orbit.targetPitch = 0.74;
      this.orbit.targetDistance = 25.5;
    }

    setCameraPreset(preset, faction = "red") {
      const baseYaw = faction === "black" ? Math.PI : 0;
      if (preset === "commander") {
        this.orbit.targetYaw = baseYaw;
        this.orbit.targetPitch = 0.74;
        this.orbit.targetDistance = 25.5;
      } else if (preset === "top") {
        this.orbit.targetYaw = baseYaw;
        this.orbit.targetPitch = 1.42;
        this.orbit.targetDistance = 26.5;
      } else if (preset === "close") {
        this.orbit.targetYaw = baseYaw + 0.55;
        this.orbit.targetPitch = 0.34;
        this.orbit.targetDistance = 19.5;
      }
    }

    setSelectionAndMoves(selectedPieceId, legalMoves = []) {
      this.selectedPieceId = selectedPieceId;
      this.clearMoveMarkers();
      if (!selectedPieceId || legalMoves.length === 0) return;

      for (const m of legalMoves) {
        const pos = this.gridToWorld(m.to.x, m.to.y);
        const markerGrp = new THREE.Group();
        markerGrp.position.copy(pos);

        const isCap = !!m.capturedId;
        const col = isCap ? 0xef4444 : 0xfde047;

        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.42, 0.78, 28),
          new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.06;
        markerGrp.add(ring);

        const hitCyl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.84, 0.84, 0.85, 14),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: isCap ? 0.22 : 0.14, depthWrite: false })
        );
        hitCyl.position.y = 0.42;
        hitCyl.userData = { isMoveMarker: true, move: m };
        markerGrp.add(hitCyl);

        if (isCap) {
          const lockRing = new THREE.Mesh(
            new THREE.TorusGeometry(0.86, 0.055, 8, 24),
            new THREE.MeshBasicMaterial({ color: 0xf43f5e })
          );
          lockRing.rotation.x = Math.PI / 2;
          lockRing.position.y = 1.45;
          markerGrp.add(lockRing);
          markerGrp.userData.lockRing = lockRing;
        }

        this.moveMarkerGroup.add(markerGrp);
        this.moveMarkers.push(hitCyl);
      }
    }

    clearMoveMarkers() {
      this._clearGroup(this.moveMarkerGroup);
      this.moveMarkers = [];
    }

    showHintMove(move) {
      this.clearHint();
      if (!move) return;
      const fromP = this.gridToWorld(move.from.x, move.from.y).add(new THREE.Vector3(0, 0.9, 0));
      const toP = this.gridToWorld(move.to.x, move.to.y).add(new THREE.Vector3(0, 0.9, 0));
      const mid = fromP.clone().lerp(toP, 0.5);
      mid.y += 2.6;
      const curve = new THREE.QuadraticBezierCurve3(fromP, mid, toP);
      this.hintGroup.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(curve, 24, 0.095, 8, false),
          new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.92 })
        )
      );
    }

    clearHint() {
      this._clearGroup(this.hintGroup);
    }

    setLastMoveHighlight(move) {
      this._clearGroup(this.lastMoveGroup);
      if (!move) return;
      [move.from, move.to].forEach((pt, idx) => {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.72, 0.88, 24),
          new THREE.MeshBasicMaterial({
            color: idx === 1 ? 0xfbbf24 : 0x94a3b8,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: idx === 1 ? 0.72 : 0.35,
          })
        );
        ring.rotation.x = -Math.PI / 2;
        const p = this.gridToWorld(pt.x, pt.y);
        ring.position.set(p.x, p.y + 0.035, p.z);
        this.lastMoveGroup.add(ring);
      });
    }

    /**
     * 主題專屬元素碎裂爆發（熔岩碎塊 / 鑽石冰晶 / 雷電結晶 / 翡翠櫻瓣！）
     */
    spawnElementalShatter(worldPos, faction = "black", count = 36) {
      const cols = faction === "red" ? this.mats.shatterRed : this.mats.shatterBlack;
      const geo = new THREE.OctahedronGeometry(0.18, 0);

      for (let i = 0; i < count; i++) {
        const col = cols[i % cols.length];
        const mat = new THREE.MeshStandardMaterial({
          color: col,
          emissive: new THREE.Color(cols[1]),
          emissiveIntensity: 1.35,
          roughness: 0.2,
          metalness: 0.55,
          transparent: true,
          opacity: 1,
        });
        const shard = new THREE.Mesh(geo, mat);
        shard.position.copy(worldPos).add(
          new THREE.Vector3((Math.random() - 0.5) * 0.7, 0.5 + Math.random() * 1.15, (Math.random() - 0.5) * 0.7)
        );
        const speed = 3.5 + Math.random() * 6.5;
        const ang = Math.random() * Math.PI * 2;
        shard.userData = {
          vel: new THREE.Vector3(Math.cos(ang) * speed, 3.2 + Math.random() * 5.4, Math.sin(ang) * speed),
          rotVel: new THREE.Vector3(Math.random() * 10, Math.random() * 10, Math.random() * 10),
          life: 0,
          maxLife: 0.9 + Math.random() * 0.45,
        };
        this.scene.add(shard);
        this.fxParticles.push(shard);
      }

      this.spawnShockwave(worldPos, cols[1], 3.8);
    }

    /**
     * 🛡️ 元素聖盾擋殺爆裂特效（青金六角護盾碎裂＋力場震盪反彈波！）
     */
    spawnShieldShatter(worldPos) {
      const geo = new THREE.OctahedronGeometry(0.2, 0);
      const cols = [0x38bdf8, 0x7dd3fc, 0xfde047, 0xffffff];
      for (let i = 0; i < 36; i++) {
        const col = cols[i % cols.length];
        const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 1 });
        const shard = new THREE.Mesh(geo, mat);
        shard.position.copy(worldPos).add(
          new THREE.Vector3((Math.random() - 0.5) * 0.9, 0.5 + Math.random() * 1.2, (Math.random() - 0.5) * 0.9)
        );
        const speed = 4.2 + Math.random() * 5.8;
        const ang = Math.random() * Math.PI * 2;
        shard.userData = {
          vel: new THREE.Vector3(Math.cos(ang) * speed, 2.8 + Math.random() * 4.5, Math.sin(ang) * speed),
          rotVel: new THREE.Vector3(Math.random() * 12, Math.random() * 12, Math.random() * 12),
          life: 0,
          maxLife: 0.78 + Math.random() * 0.35,
        };
        this.scene.add(shard);
        this.fxParticles.push(shard);
      }
      this.spawnShockwave(worldPos, 0x38bdf8, 5.0);
      this.spawnShockwave(worldPos, 0xfde047, 3.6);
    }

    /**
     * ⚡ 播放主動元素奧義與四大神域終極大招的專屬 3D 視覺動畫！
     */
    playSkillVFX(result, onComplete = () => {}) {
      if (!result || !result.ok) {
        onComplete();
        return;
      }

      if (result.skill === "overdrive") {
        this.spawnShockwave(new THREE.Vector3(0, 0.2, 0), 0xfacc15, 11.0);
        this.spawnShockwave(new THREE.Vector3(0, 0.3, 0), 0xfef08a, 7.5);
        this.triggerScreenShake(0.28, 0.22);
        setTimeout(onComplete, 260);
        return;
      }

      if (result.skill === "blink_step" && result.piece && result.from && result.to) {
        const fromP = this.gridToWorld(result.from.x, result.from.y);
        const toP = this.gridToWorld(result.to.x, result.to.y);
        this.spawnElementalExecutionStrike(fromP, false);
        this.spawnElementalExecutionStrike(toP, false);
        this.spawnShockwave(toP, 0x38bdf8, 4.6);
        const mesh = this.pieceMeshes.get(result.piece.id);
        if (mesh) {
          mesh.userData.gridX = result.to.x;
          mesh.userData.gridY = result.to.y;
          mesh.position.copy(toP);
        }
        this.triggerScreenShake(0.32, 0.22);
        setTimeout(onComplete, 360);
        return;
      }

      if (result.skill === "battle_cry" && result.target) {
        const pos = this.gridToWorld(result.target.x, result.target.y);
        const mesh = this.pieceMeshes.get(result.target.id);
        if (mesh) global.ChronoArt.PieceModels.applyPieceStatus(mesh, result.target);
        this.spawnElementalExecutionStrike(pos, false);
        this.spawnShockwave(pos, 0xfde047, 5.2);
        this.spawnShockwave(pos, 0xf97316, 3.8);
        this.triggerScreenShake(0.36, 0.25);
        setTimeout(onComplete, 420);
        return;
      }

      if (result.skill === "shock_push" && result.target) {
        const fromP = this.gridToWorld(result.from.x, result.from.y);
        const toP = this.gridToWorld(result.to.x, result.to.y);
        const mesh = this.pieceMeshes.get(result.target.id);
        if (result.brokeShield) this.spawnShieldShatter(fromP);
        this.spawnShockwave(fromP, 0xf97316, 4.6);
        if (mesh) {
          mesh.userData.gridX = result.to.x;
          mesh.userData.gridY = result.to.y;
          mesh.position.copy(toP);
          global.ChronoArt.PieceModels.applyPieceStatus(mesh, result.target);
        }
        this.triggerScreenShake(0.42, 0.26);
        setTimeout(onComplete, 380);
        return;
      }

      if (result.skill === "gravity_bind" && result.target) {
        const pos = this.gridToWorld(result.target.x, result.target.y);
        const mesh = this.pieceMeshes.get(result.target.id);
        if (mesh) global.ChronoArt.PieceModels.applyPieceStatus(mesh, result.target);
        this.spawnShockwave(pos, 0xfacc15, 4.4);
        this.spawnShockwave(pos, 0xc084fc, 3.2);
        this.triggerScreenShake(0.3, 0.22);
        setTimeout(onComplete, 360);
        return;
      }

      if (result.skill === "summon_portal" || result.skill === "relic_rain") {
        const items = result.portals || result.spawned || [];
        for (const it of items) {
          const pos = this.gridToWorld(it.x, it.y);
          this.spawnShockwave(pos, result.skill === "summon_portal" ? 0xc084fc : 0xfde047, 4.2);
        }
        this.triggerScreenShake(0.26, 0.2);
        setTimeout(onComplete, 340);
        return;
      }

      if (result.skill === "ocean_tsunami") {
        // 🌊 怒海狂濤：巨大 3D 半透浪牆沿縱列席捲全場，將敵軍整排衝退！
        const colWorldX = (result.colX - 4) * CELL_SIZE;
        const startZ = result.faction === "red" ? 9.5 : -9.5;
        const endZ = result.faction === "red" ? -9.5 : 9.5;
        const waveGrp = new THREE.Group();
        const wall = new THREE.Mesh(
          new THREE.BoxGeometry(CELL_SIZE * 1.45, 3.6, 1.4),
          new THREE.MeshPhysicalMaterial({
            color: 0x06b6d4,
            emissive: new THREE.Color(0x0284c7),
            emissiveIntensity: 0.65,
            transparent: true,
            opacity: 0.72,
            roughness: 0.1,
            clearcoat: 1.0,
          })
        );
        wall.position.y = 1.8;
        const crest = new THREE.Mesh(
          new THREE.CylinderGeometry(0.65, 0.65, CELL_SIZE * 1.5, 10),
          new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.85 })
        );
        crest.rotation.z = Math.PI / 2;
        crest.position.y = 3.5;
        waveGrp.add(wall, crest);
        waveGrp.position.set(colWorldX, 0, startZ);
        this.scene.add(waveGrp);

        this.skillAnims.push({
          kind: "ocean_tsunami",
          grp: waveGrp,
          startZ,
          endZ,
          result,
          life: 0,
          duration: 0.72,
          onComplete,
        });
        this.triggerScreenShake(0.62, 0.45);
        return;
      }

      if (result.skill === "cosmos_singularity" && result.target) {
        // 🌌 黑洞坍縮：旋轉 3D 漆黑事件視界球＋紫金吸積盤爆發凍結周圍敵軍！
        const pos = this.gridToWorld(result.target.x, result.target.y);
        const bhGrp = new THREE.Group();
        const voidCore = new THREE.Mesh(
          new THREE.SphereGeometry(0.9, 18, 14),
          new THREE.MeshBasicMaterial({ color: 0x04010c })
        );
        const rimA = new THREE.Mesh(
          new THREE.TorusGeometry(2.1, 0.16, 8, 32),
          new THREE.MeshBasicMaterial({ color: 0xe879f9, transparent: true, opacity: 0.92 })
        );
        rimA.rotation.x = Math.PI / 2 - 0.35;
        const rimB = new THREE.Mesh(
          new THREE.TorusGeometry(1.55, 0.1, 8, 28),
          new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.95 })
        );
        rimB.rotation.x = Math.PI / 2 + 0.35;
        bhGrp.add(voidCore, rimA, rimB);
        bhGrp.position.set(pos.x, 2.2, pos.z);
        this.scene.add(bhGrp);

        this.skillAnims.push({
          kind: "cosmos_singularity",
          grp: bhGrp,
          pos,
          result,
          life: 0,
          duration: 0.88,
          onComplete,
        });
        this.triggerScreenShake(0.65, 0.45);
        return;
      }

      if (result.skill === "shield" && result.target) {
        const pos = this.gridToWorld(result.target.x, result.target.y);
        const mesh = this.pieceMeshes.get(result.target.id);
        if (mesh) global.ChronoArt.PieceModels.applyPieceStatus(mesh, result.target);
        this.spawnShockwave(pos, 0x38bdf8, 4.2);
        this.spawnShockwave(pos, 0xfde047, 2.8);
        this.triggerScreenShake(0.22, 0.2);
        setTimeout(onComplete, 320);
        return;
      }

      if (result.skill === "magma_meteor" && result.target) {
        // 🔥 天降隕石：巨型燃燒熔岩隕石自高空 y=26 垂直猛砸轟滅敵將！
        const targetPos = this.gridToWorld(result.target.x, result.target.y);
        const grp = new THREE.Group();
        const rock = new THREE.Mesh(
          new THREE.DodecahedronGeometry(1.15, 0),
          new THREE.MeshStandardMaterial({
            color: 0x3b0d06,
            emissive: new THREE.Color(0xf97316),
            emissiveIntensity: 1.8,
            roughness: 0.4,
          })
        );
        const tail = new THREE.Mesh(
          new THREE.ConeGeometry(1.35, 5.4, 12, 1, true),
          new THREE.MeshBasicMaterial({
            color: 0xfde047,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.82,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        tail.position.y = 2.8;
        grp.add(rock, tail);
        grp.position.set(targetPos.x, 26, targetPos.z);
        this.scene.add(grp);

        this.skillAnims.push({
          kind: "magma_meteor",
          grp,
          targetPos,
          result,
          life: 0,
          duration: 0.62,
          onComplete,
        });
        return;
      }

      if (result.skill === "ice_freeze" && result.target) {
        // ❄️ 極冰封凍：六道晶透寒冰冰刺自地底竄起並將敵軍瞬間冰封！
        const pos = this.gridToWorld(result.target.x, result.target.y);
        const mesh = this.pieceMeshes.get(result.target.id);
        if (mesh) global.ChronoArt.PieceModels.applyPieceStatus(mesh, result.target);

        const spikes = new THREE.Group();
        spikes.position.copy(pos);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const sp = new THREE.Mesh(
            new THREE.ConeGeometry(0.32, 3.6, 5),
            new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xe0f2fe : 0x38bdf8, transparent: true, opacity: 0.9 })
          );
          sp.position.set(Math.cos(a) * 1.15, 1.35, Math.sin(a) * 1.15);
          sp.rotation.set(Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45);
          spikes.add(sp);
        }
        spikes.userData = { life: 0, maxLife: 0.9 };
        this.scene.add(spikes);
        this.strikePillars.push(spikes);
        this.spawnShockwave(pos, 0x38bdf8, 4.8);
        this.spawnShieldShatter(pos);
        this.triggerScreenShake(0.45, 0.28);
        setTimeout(onComplete, 520);
        return;
      }

      if (result.skill === "thunder_swap" && result.pieceA && result.pieceB) {
        // ⚡ 雷霆換位：雙道紫金天雷光柱轟落，瞬間互換兩名英雄座標！
        const posA = this.gridToWorld(result.pieceA.x, result.pieceA.y);
        const posB = this.gridToWorld(result.pieceB.x, result.pieceB.y);
        const meshA = this.pieceMeshes.get(result.pieceA.id);
        const meshB = this.pieceMeshes.get(result.pieceB.id);
        this.spawnElementalExecutionStrike(posA, false);
        this.spawnElementalExecutionStrike(posB, false);
        if (meshA) {
          meshA.userData.gridX = result.pieceA.x;
          meshA.userData.gridY = result.pieceA.y;
          meshA.position.copy(posA);
        }
        if (meshB) {
          meshB.userData.gridX = result.pieceB.x;
          meshB.userData.gridY = result.pieceB.y;
          meshB.position.copy(posB);
        }
        this.triggerScreenShake(0.45, 0.28);
        setTimeout(onComplete, 480);
        return;
      }

      if (result.skill === "forest_revive" && result.revived) {
        // 🌿 萬木復甦：翡翠櫻花漩渦光柱升起，最強陣亡英雄披著聖盾破土重生！
        const p = result.revived;
        const pos = this.gridToWorld(p.x, p.y);
        const old = this.pieceMeshes.get(p.id);
        if (old) this.scene.remove(old);
        const mesh = global.ChronoArt.PieceModels.createPieceMesh(p, this.mats, this.mapId);
        mesh.userData.gridX = p.x;
        mesh.userData.gridY = p.y;
        mesh.userData.labelSprite.visible = this.showLabels;
        mesh.position.set(pos.x, -1.6, pos.z);
        mesh.scale.setScalar(0.15);
        this.scene.add(mesh);
        this.pieceMeshes.set(p.id, mesh);

        this.spawnElementalExecutionStrike(pos, false);
        this.spawnShockwave(pos, 0x34d399, 5.0);
        this.spawnShockwave(pos, 0xf472b6, 3.6);
        this.triggerScreenShake(0.35, 0.25);

        this.skillAnims.push({
          kind: "forest_revive",
          mesh,
          targetPos: pos,
          life: 0,
          duration: 0.65,
          onComplete,
        });
        return;
      }

      onComplete();
    }

    /**
     * 擊殺瞬間在敵人頭頂降下／破土而出的 3D 元素處決光柱＆特效（火柱 / 冰刺 / 天雷柱 / 翡翠光柱！）
     */
    spawnElementalExecutionStrike(worldPos, isFinalKill = false) {
      const colMain = { magma: 0xf97316, ice: 0x38bdf8, thunder: 0xfde047, forest: 0x34d399, ocean: 0x06b6d4, cosmos: 0xe879f9 }[this.mapId] || 0xf97316;
      const colSub = { magma: 0xfde047, ice: 0xe0f2fe, thunder: 0xc084fc, forest: 0xf472b6, ocean: 0xfde047, cosmos: 0xfef08a }[this.mapId] || 0xfde047;
      const grp = new THREE.Group();
      grp.position.copy(worldPos);

      // 1. 貫穿天際的 3D 元素光柱
      const pillarRad = isFinalKill ? 1.35 : 0.82;
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(pillarRad * 0.45, pillarRad, 34, 16, 1, true),
        new THREE.MeshBasicMaterial({
          color: colMain,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      pillar.position.y = 17;
      grp.add(pillar);

      const coreBeam = new THREE.Mesh(
        new THREE.CylinderGeometry(pillarRad * 0.2, pillarRad * 0.36, 34, 12),
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      coreBeam.position.y = 17;
      grp.add(coreBeam);

      // 2. 四大元素專屬處決 3D 造型（冰刺破土 / 烈焰螺旋 / 天雷裂弧 / 靈森花刃環）
      if (this.mapId === "ice") {
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const spike = new THREE.Mesh(
            new THREE.ConeGeometry(0.32, isFinalKill ? 4.4 : 3.2, 5),
            new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xe0f2fe : 0x38bdf8, transparent: true, opacity: 0.9 })
          );
          spike.position.set(Math.cos(a) * 1.15, 1.2, Math.sin(a) * 1.15);
          spike.rotation.set(Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45);
          grp.add(spike);
        }
      } else {
        for (let r = 0; r < 3; r++) {
          const slashRing = new THREE.Mesh(
            new THREE.TorusGeometry(1.4 + r * 0.65, 0.08, 8, 28),
            new THREE.MeshBasicMaterial({
              color: r % 2 === 0 ? colSub : colMain,
              transparent: true,
              opacity: 0.9,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          slashRing.position.y = 0.8 + r * 1.1;
          slashRing.rotation.set(0.35 + r * 0.3, r * 0.8, 0.25);
          grp.add(slashRing);
        }
      }

      grp.userData = { life: 0, maxLife: isFinalKill ? 1.35 : 0.95 };
      this.scene.add(grp);
      this.strikePillars.push(grp);

      this.spawnShockwave(worldPos, colMain, isFinalKill ? 6.2 : 4.2);
      this.spawnShockwave(worldPos, colSub, isFinalKill ? 4.5 : 3.0);
    }

    /**
     * 七大兵種各自獨立的 3D 處決道具與特效（天斬巨劍 / 瞬閃三連斬弧 / 巨象震地環 / 天馬流星錐 / 戰車氣浪衝擊 / 砲擊核爆球 / 長槍貫穿光束！）
     */
    spawnPieceExecutionProp(pieceType, targetPos, flatDir, isFinalKill = false) {
      const colMain = { magma: 0xf97316, ice: 0x38bdf8, thunder: 0xfde047, forest: 0x34d399, ocean: 0x06b6d4, cosmos: 0xe879f9 }[this.mapId] || 0xf97316;
      const colSub = { magma: 0xfde047, ice: 0xe0f2fe, thunder: 0xc084fc, forest: 0xf472b6, ocean: 0xfde047, cosmos: 0xfef08a }[this.mapId] || 0xfde047;
      const yaw = Math.atan2(flatDir.x, flatDir.z);
      const grp = new THREE.Group();
      grp.position.copy(targetPos);

      const addMat = (col, op = 0.9) =>
        new THREE.MeshBasicMaterial({
          color: col,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: op,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });

      if (pieceType === "K") {
        // 👑 帥/將：從九天劈落的 11 公尺巨型元素天斬巨劍！
        const sword = new THREE.Group();
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.85, 11.5, 0.22), addMat(colSub, 0.95));
        blade.position.y = 6.2;
        const core = new THREE.Mesh(new THREE.BoxGeometry(0.35, 11.8, 0.28), addMat(0xffffff, 0.98));
        core.position.y = 6.2;
        const guard = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.48, 0.55), addMat(colMain, 0.95));
        guard.position.y = 11.8;
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 2.2, 8), addMat(colMain, 0.9));
        handle.position.y = 13.0;
        sword.add(blade, core, guard, handle);
        sword.position.y = 14; // 從高空垂直猛砸落地！
        grp.add(sword);
        grp.userData = { kind: "sky_sword", sword, life: 0, maxLife: 1.15 };
      } else if (pieceType === "A") {
        // ⚔️ 仕/士：三道交錯圍繞目標的巨型新月雙刃光弧！
        const arcs = [];
        [
          [0.4, 0.3, 0.6],
          [-0.5, 1.4, -0.5],
          [0.1, 2.5, 1.1],
        ].forEach(([rx, ry, rz], idx) => {
          const arc = new THREE.Mesh(
            new THREE.RingGeometry(1.15, 2.25, 28, 1, 0, Math.PI * 1.15),
            addMat(idx === 1 ? 0xffffff : colMain, 0.95)
          );
          arc.position.y = 1.2 + idx * 0.22;
          arc.rotation.set(rx, ry, rz);
          grp.add(arc);
          arcs.push(arc);
        });
        grp.userData = { kind: "x_slashes", arcs, life: 0, maxLife: 0.95 };
      } else if (pieceType === "B") {
        // 🐘 相/象：泰山壓頂！地面裂出三層擴散震盪巨環＋四周噴湧石刺！
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const rock = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.8 + (i % 2) * 1.0, 5), addMat(i % 2 ? colSub : colMain, 0.9));
          rock.position.set(Math.cos(a) * 1.75, 0.9, Math.sin(a) * 1.75);
          rock.rotation.set(Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55);
          grp.add(rock);
        }
        grp.userData = { kind: "quake", life: 0, maxLife: 1.05 };
      } else if (pieceType === "N") {
        // 🐴 傌/馬：流星墜擊高速螺旋光錐！
        const cone = new THREE.Mesh(new THREE.ConeGeometry(2.3, 6.2, 16, 1, true), addMat(colMain, 0.8));
        cone.position.y = 3.1;
        cone.rotation.x = Math.PI;
        const inner = new THREE.Mesh(new THREE.ConeGeometry(1.2, 6.8, 12, 1, true), addMat(0xffffff, 0.85));
        inner.position.y = 3.4;
        inner.rotation.x = Math.PI;
        grp.add(cone, inner);
        grp.userData = { kind: "meteor", life: 0, maxLife: 0.95 };
      } else if (pieceType === "R") {
        // 🛞 俥/車：正面音爆衝擊錐橫貫敵陣！
        const cone = new THREE.Mesh(new THREE.ConeGeometry(2.4, 5.2, 20, 1, true), addMat(colMain, 0.85));
        cone.rotation.x = -Math.PI / 2;
        cone.rotation.z = 0;
        const holder = new THREE.Group();
        holder.rotation.y = yaw;
        cone.position.set(0, 1.15, 0.8);
        holder.add(cone);
        grp.add(holder);
        grp.userData = { kind: "ram_cone", life: 0, maxLife: 0.85 };
      } else if (pieceType === "C") {
        // 💥 炮/砲：巨型元素核爆衝擊穹頂球！
        const dome = new THREE.Mesh(new THREE.SphereGeometry(1.1, 20, 16), addMat(colMain, 0.82));
        dome.position.y = 1.0;
        const inner = new THREE.Mesh(new THREE.SphereGeometry(0.65, 16, 12), addMat(0xffffff, 0.95));
        inner.position.y = 1.0;
        grp.add(dome, inner);
        grp.userData = { kind: "nuke_dome", dome, inner, life: 0, maxLife: isFinalKill ? 1.3 : 1.05 };
      } else {
        // 🛡️ 兵/卒：長槍直刺延伸出 7 公尺耀眼元素槍芒貫穿光束！
        const holder = new THREE.Group();
        holder.rotation.y = yaw;
        const lance = new THREE.Mesh(new THREE.ConeGeometry(0.55, 7.6, 8), addMat(colSub, 0.92));
        lance.rotation.x = Math.PI / 2;
        lance.position.set(0, 1.1, 0.4);
        const core = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 7.8, 8), addMat(0xffffff, 0.95));
        core.rotation.x = Math.PI / 2;
        core.position.set(0, 1.1, 0.4);
        holder.add(lance, core);
        grp.add(holder);
        grp.userData = { kind: "spear_lance", life: 0, maxLife: 0.85 };
      }

      this.scene.add(grp);
      this.execProps.push(grp);
      this.spawnElementalExecutionStrike(targetPos, isFinalKill);
    }

    spawnShockwave(worldPos, colorHex = 0xfbbf24, maxScale = 3.0) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.3, 0.58, 32),
        new THREE.MeshBasicMaterial({
          color: colorHex,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(worldPos.x, worldPos.y + 0.12, worldPos.z);
      ring.userData = { life: 0, maxLife: 0.62, maxScale };
      this.scene.add(ring);
      this.shockwaves.push(ring);
    }

    triggerScreenShake(mag = 0.38, duration = 0.25) {
      this.shakeMag = Math.max(this.shakeMag, mag);
      this.shakeTime = Math.max(this.shakeTime, duration);
    }

    /**
     * 招牌鏡頭：第一人稱角色出擊移動 → 吃子慢動作元素炸裂 → 跳回第三人稱下棋視角
     */
    playMoveAnimation(move, options = {}, callbacks = {}) {
      const pieceMesh = this.pieceMeshes.get(move.pieceId);
      if (!pieceMesh) {
        if (callbacks.onComplete) callbacks.onComplete();
        return;
      }

      const camSetting = options.fpMode || "full";
      const useFirstPerson =
        camSetting === "full" ||
        camSetting === "fast" ||
        (camSetting === "capture_only" && !!move.capturedId);
      const speedMul = camSetting === "fast" ? 0.62 : 1.0;

      const fromWorld = this.gridToWorld(move.from.x, move.from.y);
      const toWorld = this.gridToWorld(move.to.x, move.to.y);
      const capturedMesh = move.capturedId ? this.pieceMeshes.get(move.capturedId) : null;

      const savedCamPos = this.camera.position.clone();
      const savedLookAt = new THREE.Vector3(0, 0, 0);

      const flatDir = toWorld.clone().sub(fromWorld);
      flatDir.y = 0;
      if (flatDir.lengthSq() < 0.01) flatDir.set(0, 0, move.faction === "red" ? -1 : 1);
      else flatDir.normalize();

      if (pieceMesh.userData.bodyGroup) {
        pieceMesh.userData.bodyGroup.rotation.y = Math.atan2(flatDir.x, flatDir.z);
      }

      const isShieldBlock = !!move.blockedByShield;
      const isCapture = !!capturedMesh && !isShieldBlock;
      const isFinalKill = !!options.isFinalKill && !isShieldBlock;
      const isMajorKill = isCapture && ["R", "C", "N", "K"].includes(move.capturedType);
      const enableKillFX = options.enableKillFX !== false && isCapture;

      // 依兵種安排各自獨立的電影多鏡位處決總時長！
      const execDurationBase =
        move.pieceType === "C" ? 2.25 : move.pieceType === "K" ? 2.2 : move.pieceType === "A" ? 2.15 : 2.05;

      this.moveAnim = {
        move,
        pieceMesh,
        capturedMesh,
        shieldTargetMesh: isShieldBlock ? this.pieceMeshes.get(move.shieldBrokenTargetId) : null,
        isShieldBlock,
        useFirstPerson,
        isCapture,
        isMajorKill,
        isFinalKill,
        enableKillFX,
        fromWorld,
        toWorld,
        flatDir,
        rightDir: new THREE.Vector3(-flatDir.z, 0, flatDir.x).normalize(),
        eyeHeight: pieceMesh.userData.eyeHeight || 1.38,
        savedCamPos,
        savedLookAt,
        // 吃子＋開啟擊殺動畫時：先短暫第一人稱鎖定衝出 → 無縫切入【該兵種專屬三鏡位電影處決動畫＋黑框收束】！
        stage: isShieldBlock ? "shield_clash" : useFirstPerson ? "dive_in" : enableKillFX ? "exec_seq" : "tp_glide",
        stageTime: 0,
        lastExecCut: 0,
        durations: {
          dive_in: (enableKillFX ? 0.24 : 0.34) * speedMul,
          fp_travel: (enableKillFX ? 0.36 : move.isCannonLeap ? 1.04 : 0.9) * speedMul,
          exec_seq: (execDurationBase + (isFinalKill ? 0.45 : 0)) * speedMul,
          shield_clash: 0.95 * speedMul,
          land_hold: 0.24 * speedMul,
          return_tp: 0.56 * speedMul,
          tp_glide: 0.42,
        },
        cutInFired: false,
        propFired: false,
        impactFired: false,
        hitStopTimer: 0,
        onKillCutIn: callbacks.onKillCutIn || (() => {}),
        onCameraCut: callbacks.onCameraCut || (() => {}),
        onImpact: callbacks.onImpact || (() => {}),
        onShieldBlocked: callbacks.onShieldBlocked || (() => {}),
        onComplete: callbacks.onComplete || (() => {}),
      };

      if (useFirstPerson || enableKillFX) {
        this.onCameraPhase({ active: true, stage: this.moveAnim.stage, move, isCapture, isFinalKill });
      }
    }

    skipCameraAnimation() {
      if (!this.moveAnim) return;
      this._finishMoveAnimImmediately();
    }

    _finishMoveAnimImmediately() {
      const a = this.moveAnim;
      if (!a) return;
      const { move, pieceMesh, capturedMesh, toWorld } = a;
      this.projectileMesh.visible = false;

      if (a.isShieldBlock) {
        if (!a.impactFired) {
          a.impactFired = true;
          this.spawnShieldShatter(toWorld);
          if (a.shieldTargetMesh && a.shieldTargetMesh.userData.shieldBubble) {
            a.shieldTargetMesh.userData.shieldBubble.visible = false;
          }
          a.onShieldBlocked();
        }
        pieceMesh.userData.gridX = move.from.x;
        pieceMesh.userData.gridY = move.from.y;
        pieceMesh.position.copy(a.fromWorld);
      } else {
        if (capturedMesh && !a.impactFired) {
          a.impactFired = true;
          this.spawnElementalShatter(toWorld, capturedMesh.userData.faction, 28);
          this.scene.remove(capturedMesh);
          this.pieceMeshes.delete(move.capturedId);
          a.onImpact();
        }
        pieceMesh.userData.gridX = move.to.x;
        pieceMesh.userData.gridY = move.to.y;
        pieceMesh.position.copy(toWorld);
      }
      pieceMesh.rotation.set(0, 0, 0);
      if (pieceMesh.userData.bodyGroup) {
        pieceMesh.userData.bodyGroup.visible = true;
        pieceMesh.userData.bodyGroup.position.set(0, 0, 0);
        pieceMesh.userData.bodyGroup.rotation.set(0, move.faction === "red" ? Math.PI : 0, 0);
      }
      if (pieceMesh.userData.labelSprite) pieceMesh.userData.labelSprite.visible = this.showLabels;
      this.camera.fov = 50;
      this.camera.updateProjectionMatrix();
      this.moveAnim = null;
      this.onCameraPhase({ active: false, stage: "third_person", move });
      a.onComplete();
    }

    /**
     * 七大兵種各自獨立的「電影三鏡位處決動畫」核心分鏡導演 (K / A / B / N / R / C / P)
     */
    _stepPieceExecutionCinematic(a, dt) {
      const { move, pieceMesh, capturedMesh, fromWorld, toWorld, flatDir, rightDir } = a;
      const type = move.pieceType;

      // 撞擊前夕自動微調子彈時間節奏
      const rawT = a.stageTime / a.durations.exec_seq;
      const impactAt = type === "A" ? 0.72 : type === "C" ? 0.66 : 0.58;
      let effDt = dt;
      if (rawT > impactAt - 0.14 && rawT < impactAt) effDt = dt * 0.48;
      a.stageTime += effDt;

      const t = clamp(a.stageTime / a.durations.exec_seq, 0, 1);

      // 確保處決主角與被擊殺者於電影鏡頭中皆完整現身！
      if (pieceMesh.userData.bodyGroup) {
        pieceMesh.userData.bodyGroup.visible = true;
        pieceMesh.userData.bodyGroup.rotation.y = Math.atan2(flatDir.x, flatDir.z);
      }

      // 進入處決 Cut 1 時收束黑框並呼叫擊殺 Cut-In 標題
      if (!a.cutInFired) {
        a.cutInFired = true;
        a.lastExecCut = 1;
        a.onKillCutIn({ move, pieceType: type, isMajorKill: a.isMajorKill, isFinalKill: a.isFinalKill, mapId: this.mapId });
        a.onCameraCut(1, type);
      }

      // 計算三鏡位切換點並觸發俐落電影切鏡閃白 (Cut 1 -> Cut 2 -> Cut 3)
      const cut2At = type === "C" ? 0.3 : 0.34;
      const cut3At = impactAt + 0.08;
      const curCut = t < cut2At ? 1 : t < cut3At ? 2 : 3;
      if (curCut !== a.lastExecCut) {
        a.lastExecCut = curCut;
        a.onCameraCut(curCut, type);
      }

      // 距離目標點前方一段起跳／攻擊預備位
      const approachPos = toWorld.clone().addScaledVector(flatDir, -Math.min(3.2, fromWorld.distanceTo(toWorld)));
      const bodyG = pieceMesh.userData.bodyGroup;

      // ====== 依 7 大兵種執行完全獨立的分鏡與角色動作！ ======
      if (type === "K") {
        // 👑 【帥 / 將】：天威降臨・帝王巨劍天斬（浮空蓄力仰拍 → 九天巨劍垂直劈落 → 落座環繞）
        if (t < cut2At) {
          const p = t / cut2At;
          pieceMesh.position.lerpVectors(approachPos, toWorld.clone().addScaledVector(flatDir, -1.8), p);
          pieceMesh.position.y = easeOutCubic(p) * 2.8;
          // 鏡位 1：低角度仰拍凌空蓄力帝王
          const camP = pieceMesh.position.clone().addScaledVector(flatDir, 3.8).addScaledVector(rightDir, 2.0);
          camP.y = 0.85;
          this.camera.position.copy(camP);
          this.camera.lookAt(pieceMesh.position.x, pieceMesh.position.y + 1.1, pieceMesh.position.z);
          this.camera.fov = 44;
        } else if (t < cut3At) {
          const p = (t - cut2At) / (cut3At - cut2At);
          pieceMesh.position.lerpVectors(toWorld.clone().addScaledVector(flatDir, -1.8), toWorld, easeInOutCubic(p));
          pieceMesh.position.y = (1 - easeInOutCubic(p)) * 2.8;
          // 鏡位 2：高位斜俯視拍下九天巨劍劈碎目標
          const camP = toWorld.clone().addScaledVector(rightDir, 5.8).addScaledVector(flatDir, -3.2);
          camP.y = 6.2 - p * 2.4;
          this.camera.position.copy(camP);
          this.camera.lookAt(toWorld.x, 1.3, toWorld.z);
          this.camera.fov = 52;
        } else {
          const p = (t - cut3At) / (1 - cut3At);
          pieceMesh.position.copy(toWorld);
          // 鏡位 3：低角度帝王霸氣 120° 繞拍
          const ang = Math.atan2(flatDir.x, flatDir.z) + 0.3 + p * 1.8;
          this.camera.position.set(toWorld.x + Math.sin(ang) * 4.8, 1.7 + p * 0.6, toWorld.z + Math.cos(ang) * 4.8);
          this.camera.lookAt(toWorld.x, 1.25, toWorld.z);
          this.camera.fov = 46;
        }
      } else if (type === "A") {
        // ⚔️ 【仕 / 士】：瞬影十方・雙刃交錯亂舞（貼身疾衝 → 三連極速多鏡位切鏡瞬斬 → 背身收刀延遲爆裂！）
        if (t < cut2At) {
          const p = t / cut2At;
          pieceMesh.position.lerpVectors(approachPos, toWorld.clone().addScaledVector(flatDir, -1.6), easeOutCubic(p));
          if (bodyG) bodyG.rotation.x = 0.28;
          const camP = pieceMesh.position.clone().addScaledVector(rightDir, 2.8).addScaledVector(flatDir, 1.6);
          camP.y = 1.1;
          this.camera.position.copy(camP);
          this.camera.lookAt(toWorld.x, 1.0, toWorld.z);
          this.camera.fov = 56;
        } else if (t < impactAt) {
          // 鏡位 2：動漫 3 連閃切鏡位，刺客繞著敵人三角度極速閃斬！
          const p = (t - cut2At) / (impactAt - cut2At);
          const subCut = Math.min(2, Math.floor(p * 3));
          const angles = [0.6, -1.4, 2.6];
          const aPos = angles[subCut];
          pieceMesh.position.set(toWorld.x + Math.sin(aPos) * 1.65, 0.35, toWorld.z + Math.cos(aPos) * 1.65);
          if (bodyG) {
            bodyG.rotation.y = Math.atan2(toWorld.x - pieceMesh.position.x, toWorld.z - pieceMesh.position.z);
            bodyG.rotation.x = 0.35;
          }
          const camAng = aPos + 1.25;
          this.camera.position.set(toWorld.x + Math.sin(camAng) * 4.2, 1.6 + subCut * 0.9, toWorld.z + Math.cos(camAng) * 4.2);
          this.camera.lookAt(toWorld.x, 1.0, toWorld.z);
          this.camera.fov = 62;
        } else {
          // 鏡位 3：武俠經典「穿過敵身背對收刀 → 敵人於身後瞬間炸裂」！
          const p = (t - impactAt) / (1 - impactAt);
          pieceMesh.position.copy(toWorld);
          if (bodyG) {
            bodyG.rotation.x = 0;
            bodyG.rotation.y = Math.atan2(flatDir.x, flatDir.z);
          }
          const camP = toWorld.clone().addScaledVector(flatDir, 3.6 + p * 1.2).addScaledVector(rightDir, -1.6 + p * 2.2);
          camP.y = 1.45;
          this.camera.position.copy(camP);
          this.camera.lookAt(toWorld.x, 1.15, toWorld.z);
          this.camera.fov = 44;
        }
      } else if (type === "B") {
        // 🐘 【相 / 象】：泰山壓頂・巨象怒踏震地（螞蟻視角仰拍巨象昂首抬蹄 → 重踏地震砸碎目標 → 煙塵回望）
        if (t < cut2At) {
          const p = t / cut2At;
          pieceMesh.position.lerpVectors(approachPos, toWorld.clone().addScaledVector(flatDir, -1.35), easeOutCubic(p));
          pieceMesh.position.y = easeOutCubic(p) * 0.9;
          if (bodyG) bodyG.rotation.x = -easeOutCubic(p) * 0.52; // 巨象雙前足高高昂起！
          // 鏡位 1：貼地螞蟻低角度仰拍龐然巨獸壓迫感
          const camP = toWorld.clone().addScaledVector(flatDir, 2.2).addScaledVector(rightDir, 1.8);
          camP.y = 0.55;
          this.camera.position.copy(camP);
          this.camera.lookAt(pieceMesh.position.x, pieceMesh.position.y + 1.35, pieceMesh.position.z);
          this.camera.fov = 58;
        } else if (t < cut3At) {
          const p = (t - cut2At) / (cut3At - cut2At);
          const slam = Math.min(1, p * 1.55);
          pieceMesh.position.lerpVectors(toWorld.clone().addScaledVector(flatDir, -1.35), toWorld, slam);
          pieceMesh.position.y = (1 - slam) * 0.9;
          if (bodyG) bodyG.rotation.x = -(1 - slam) * 0.52;
          // 鏡位 2：正側低角度震撼砸地衝擊
          const camP = toWorld.clone().addScaledVector(rightDir, 5.2).addScaledVector(flatDir, 0.8);
          camP.y = 1.05;
          this.camera.position.copy(camP);
          this.camera.lookAt(toWorld.x, 0.95, toWorld.z);
          this.camera.fov = 50;
        } else {
          const p = (t - cut3At) / (1 - cut3At);
          pieceMesh.position.copy(toWorld);
          if (bodyG) bodyG.rotation.x = 0;
          const ang = Math.atan2(flatDir.x, flatDir.z) - 0.8 + p * 1.2;
          this.camera.position.set(toWorld.x + Math.sin(ang) * 5.6, 2.2 + p * 0.8, toWorld.z + Math.cos(ang) * 5.6);
          this.camera.lookAt(toWorld.x, 1.0, toWorld.z);
          this.camera.fov = 46;
        }
      } else if (type === "N") {
        // 🐴 【傌 / 馬】：騰空破雲・天馬流星墜擊（高空展翼側面跟拍 → 45° 流星俯衝鏡頭 → 低角駿馬昂蹄環視）
        const skyApex = fromWorld.clone().lerp(toWorld, 0.45);
        skyApex.y = 6.4;
        if (t < cut2At) {
          const p = t / cut2At;
          pieceMesh.position.lerpVectors(approachPos, skyApex, easeOutCubic(p));
          if (bodyG) bodyG.rotation.x = -0.35;
          // 鏡位 1：高空側面跟拍天馬飛翼剪影
          const camP = pieceMesh.position.clone().addScaledVector(rightDir, 4.4).addScaledVector(flatDir, 1.2);
          camP.y = pieceMesh.position.y - 0.6;
          this.camera.position.copy(camP);
          this.camera.lookAt(pieceMesh.position.x, pieceMesh.position.y + 0.8, pieceMesh.position.z);
          this.camera.fov = 54;
        } else if (t < cut3At) {
          const p = (t - cut2At) / (cut3At - cut2At);
          const dive = easeInOutCubic(Math.min(1, p * 1.2));
          pieceMesh.position.lerpVectors(skyApex, toWorld, dive);
          if (bodyG) bodyG.rotation.x = 0.65 * (1 - dive);
          // 鏡位 2：俯衝流星視角由上往下疾速壓向敵人
          const camP = pieceMesh.position.clone().addScaledVector(flatDir, -3.4).addScaledVector(rightDir, -1.8);
          camP.y = pieceMesh.position.y + 2.4;
          this.camera.position.copy(camP);
          this.camera.lookAt(toWorld.x, 0.9, toWorld.z);
          this.camera.fov = 66;
        } else {
          const p = (t - cut3At) / (1 - cut3At);
          pieceMesh.position.copy(toWorld);
          if (bodyG) bodyG.rotation.x = -Math.sin(p * Math.PI) * 0.35; // 駿馬揚蹄慶功！
          const ang = Math.atan2(flatDir.x, flatDir.z) + 0.5 + p * 1.4;
          this.camera.position.set(toWorld.x + Math.sin(ang) * 4.6, 1.65, toWorld.z + Math.cos(ang) * 4.6);
          this.camera.lookAt(toWorld.x, 1.15, toWorld.z);
          this.camera.fov = 46;
        }
      } else if (type === "R") {
        // 🛞 【俥 / 車】：破陣無雙・戰車極速貫穿（車輪貼地超廣角飆速 → 敵方正面被衝角撞碎 → 甩尾急停英雄橫搖）
        const startRush = toWorld.clone().addScaledVector(flatDir, -Math.min(6.5, Math.max(3.5, fromWorld.distanceTo(toWorld))));
        if (t < cut2At) {
          const p = t / cut2At;
          pieceMesh.position.lerpVectors(startRush, toWorld.clone().addScaledVector(flatDir, -2.0), p);
          // 鏡位 1：貼地車輪旁超廣角高速跟拍
          const camP = pieceMesh.position.clone().addScaledVector(rightDir, 2.3).addScaledVector(flatDir, 2.4);
          camP.y = 0.72 + (Math.random() - 0.5) * 0.08;
          this.camera.position.copy(camP);
          this.camera.lookAt(pieceMesh.position.x, 0.85, pieceMesh.position.z);
          this.camera.fov = 72;
        } else if (t < cut3At) {
          const p = (t - cut2At) / (cut3At - cut2At);
          pieceMesh.position.lerpVectors(toWorld.clone().addScaledVector(flatDir, -2.0), toWorld, easeOutCubic(p));
          // 鏡位 2：敵人正後方迎面直視戰車衝角狂飆撞碎目標！
          const camP = toWorld.clone().addScaledVector(flatDir, 4.4);
          camP.y = 1.25;
          this.camera.position.copy(camP);
          this.camera.lookAt(toWorld.x, 0.9, toWorld.z);
          this.camera.fov = 60;
        } else {
          const p = (t - cut3At) / (1 - cut3At);
          pieceMesh.position.copy(toWorld);
          // 戰車帥氣 16° 甩尾急停！
          if (bodyG) bodyG.rotation.y = Math.atan2(flatDir.x, flatDir.z) + Math.sin(p * Math.PI * 0.6) * 0.28;
          const camP = toWorld.clone().addScaledVector(rightDir, -4.4 + p * 2.2).addScaledVector(flatDir, 2.6);
          camP.y = 1.4;
          this.camera.position.copy(camP);
          this.camera.lookAt(toWorld.x, 0.95, toWorld.z);
          this.camera.fov = 46;
        }
      } else if (type === "C") {
        // 💥 【炮 / 砲】：神砲翻山・軌跡轟炸爆滅（砲口特寫蓄力開火 → 砲彈第一人稱翻山貼飛 → 核爆穹頂廣角轟滅！）
        if (t < cut2At) {
          const p = t / cut2At;
          pieceMesh.position.copy(fromWorld);
          // 砲身後座力微微蓄力
          const recoil = p > 0.78 ? -0.35 * ((p - 0.78) / 0.22) : 0;
          if (bodyG) bodyG.position.z = recoil;
          this.projectileMesh.visible = true;
          this.projectileMesh.position.copy(fromWorld).add(new THREE.Vector3(0, 1.15, 0)).addScaledVector(flatDir, 0.85);
          this.projectileMesh.scale.setScalar(0.8 + p * 1.4);
          // 鏡位 1：砲口前側特寫蓄力點火！
          const camP = fromWorld.clone().addScaledVector(flatDir, 3.4).addScaledVector(rightDir, 2.2);
          camP.y = 1.65;
          this.camera.position.copy(camP);
          this.camera.lookAt(fromWorld.x, 1.05, fromWorld.z);
          this.camera.fov = 44;
        } else if (t < impactAt) {
          const p = (t - cut2At) / (impactAt - cut2At);
          if (bodyG) bodyG.position.z = 0;
          // 砲彈高拋物線翻山直轟目標！
          const shellPos = fromWorld.clone().lerp(toWorld, p);
          shellPos.y = 1.1 + Math.sin(p * Math.PI) * 6.0;
          this.projectileMesh.visible = true;
          this.projectileMesh.position.copy(shellPos);
          this.projectileMesh.scale.setScalar(1.65);
          // 鏡位 2：緊貼發光砲彈後方的極速彈道視角！
          const camP = shellPos.clone().addScaledVector(flatDir, -2.8).addScaledVector(rightDir, 1.1);
          camP.y = shellPos.y + 1.0;
          this.camera.position.copy(camP);
          this.camera.lookAt(toWorld.x, 0.8, toWorld.z);
          this.camera.fov = 68;
        } else {
          const p = (t - impactAt) / (1 - impactAt);
          this.projectileMesh.visible = false;
          pieceMesh.position.lerpVectors(fromWorld, toWorld, easeOutCubic(Math.min(1, p * 1.8)));
          // 鏡位 3：中遠廣角仰拍巨大元素核爆穹頂與砲車進駐！
          const ang = Math.atan2(flatDir.x, flatDir.z) + 0.7 + p * 0.7;
          this.camera.position.set(toWorld.x + Math.sin(ang) * 7.2, 3.2 + p * 0.8, toWorld.z + Math.cos(ang) * 7.2);
          this.camera.lookAt(toWorld.x, 1.3, toWorld.z);
          this.camera.fov = 52;
        }
      } else {
        // 🛡️ 【兵 / 卒】：一往無前・盾擊長槍貫穿（過肩衝鋒 → 武俠正側面橫拍盾撞＋長槍突刺 → 駐槍仰視特寫）
        if (t < cut2At) {
          const p = t / cut2At;
          pieceMesh.position.lerpVectors(approachPos, toWorld.clone().addScaledVector(flatDir, -1.4), easeOutCubic(p));
          if (bodyG) bodyG.rotation.x = 0.25;
          // 鏡位 1：低角度背後過肩衝鋒
          const camP = pieceMesh.position.clone().addScaledVector(flatDir, -2.5).addScaledVector(rightDir, 1.1);
          camP.y = 1.35;
          this.camera.position.copy(camP);
          this.camera.lookAt(toWorld.x, 1.0, toWorld.z);
          this.camera.fov = 56;
        } else if (t < cut3At) {
          const p = (t - cut2At) / (cut3At - cut2At);
          pieceMesh.position.lerpVectors(toWorld.clone().addScaledVector(flatDir, -1.4), toWorld, easeOutCubic(p));
          if (bodyG) bodyG.rotation.x = 0.42 * (1 - p * 0.5); // 全身前傾挺槍突刺！
          // 鏡位 2：90° 正側面橫拍武俠長槍貫穿瞬間！
          const camP = toWorld.clone().addScaledVector(rightDir, 4.6);
          camP.y = 1.25;
          this.camera.position.copy(camP);
          this.camera.lookAt(toWorld.x, 1.05, toWorld.z);
          this.camera.fov = 48;
        } else {
          const p = (t - cut3At) / (1 - cut3At);
          pieceMesh.position.copy(toWorld);
          if (bodyG) bodyG.rotation.x = 0;
          const ang = Math.atan2(flatDir.x, flatDir.z) - 0.6 + p * 1.4;
          this.camera.position.set(toWorld.x + Math.sin(ang) * 4.2, 1.4 + p * 0.7, toWorld.z + Math.cos(ang) * 4.2);
          this.camera.lookAt(toWorld.x, 1.15, toWorld.z);
          this.camera.fov = 44;
        }
      }

      this.camera.updateProjectionMatrix();

      // 在準確的招式命中幀觸發 3D 專屬道具＋元素碎裂＋頓幀＋Canvas 斬擊大字！
      if (t >= impactAt && capturedMesh && !a.impactFired) {
        a.impactFired = true;
        this.projectileMesh.visible = false;
        const shardCount = a.isFinalKill ? 78 : a.isMajorKill ? 56 : 42;
        this.spawnElementalShatter(toWorld, capturedMesh.userData.faction, shardCount);
        this.spawnPieceExecutionProp(type, toWorld, flatDir, a.isFinalKill);
        this.scene.remove(capturedMesh);
        this.pieceMeshes.delete(move.capturedId);
        this.triggerScreenShake(a.isFinalKill ? 0.8 : type === "B" || type === "C" ? 0.65 : 0.48, 0.35);
        a.hitStopTimer = a.isFinalKill ? 0.16 : 0.11;
        a.onImpact({ pieceType: type, isMajorKill: a.isMajorKill, isFinalKill: a.isFinalKill });
      }

      if (t >= 1) {
        this.projectileMesh.visible = false;
        pieceMesh.userData.gridX = move.to.x;
        pieceMesh.userData.gridY = move.to.y;
        pieceMesh.position.copy(toWorld);
        if (bodyG) {
          bodyG.position.set(0, 0, 0);
          bodyG.rotation.set(0, move.faction === "red" ? Math.PI : 0, 0);
        }
        if (pieceMesh.userData.labelSprite) pieceMesh.userData.labelSprite.visible = this.showLabels;
        a.returnStartPos = this.camera.position.clone();
        a.returnStartLook = new THREE.Vector3(toWorld.x, 1.1, toWorld.z);
        a.stage = "return_tp";
        a.stageTime = 0;
        this.onCameraPhase({ active: true, stage: "return_tp", move, isCapture: true });
      }
    }

    _stepMoveAnimation(dt) {
      const a = this.moveAnim;
      if (!a) return;
      if (a.hitStopTimer > 0) {
        a.hitStopTimer -= dt;
        return;
      }

      const { move, pieceMesh, capturedMesh, fromWorld, toWorld, flatDir, eyeHeight } = a;
      const startEye = fromWorld.clone().add(new THREE.Vector3(0, eyeHeight, 0));
      const endEye = toWorld.clone().add(new THREE.Vector3(0, eyeHeight, 0));

      if (a.stage === "shield_clash") {
        // 🛡️ 聖盾擋殺反彈演出：突進撞擊敵方聖盾 → 護盾碎裂青金爆閃 → 攻擊者震退彈回原格！
        a.stageTime += dt;
        const t = clamp(a.stageTime / a.durations.shield_clash, 0, 1);
        const bodyG = pieceMesh.userData.bodyGroup;
        const clashPt = toWorld.clone().addScaledVector(flatDir, -1.05);

        if (t < 0.45) {
          const p = easeOutCubic(t / 0.45);
          pieceMesh.position.lerpVectors(fromWorld, clashPt, p);
          if (bodyG) bodyG.rotation.x = 0.25 * p;
        } else {
          if (!a.impactFired) {
            a.impactFired = true;
            this.spawnShieldShatter(toWorld);
            if (a.shieldTargetMesh && a.shieldTargetMesh.userData.shieldBubble) {
              a.shieldTargetMesh.userData.shieldBubble.visible = false;
            }
            this.triggerScreenShake(0.55, 0.3);
            a.hitStopTimer = 0.08;
            a.onShieldBlocked();
          }
          const p = easeInOutCubic((t - 0.45) / 0.55);
          pieceMesh.position.lerpVectors(clashPt, fromWorld, p);
          pieceMesh.position.y = Math.sin(p * Math.PI) * 1.1;
          if (bodyG) bodyG.rotation.x = -0.35 * (1 - p);
        }

        const camP = toWorld.clone().addScaledVector(a.rightDir, 5.2).addScaledVector(flatDir, -2.5);
        camP.y = 3.2;
        this.camera.position.lerp(camP, 0.14);
        this.camera.lookAt(toWorld.x, 1.0, toWorld.z);

        if (t >= 1) {
          pieceMesh.position.copy(fromWorld);
          if (bodyG) {
            bodyG.rotation.set(0, move.faction === "red" ? Math.PI : 0, 0);
          }
          a.returnStartPos = this.camera.position.clone();
          a.returnStartLook = new THREE.Vector3(toWorld.x, 1.0, toWorld.z);
          a.stage = "return_tp";
          a.stageTime = 0;
        }
        return;
      }

      if (a.stage === "tp_glide") {
        a.stageTime += dt;
        const t = clamp(a.stageTime / a.durations.tp_glide, 0, 1);
        const pos = fromWorld.clone().lerp(toWorld, easeInOutCubic(t));
        if (move.pieceType === "N" || move.isCannonLeap) pos.y += Math.sin(t * Math.PI) * 3.4;
        pieceMesh.position.copy(pos);
        if (t >= 0.85 && capturedMesh && !a.impactFired) {
          a.impactFired = true;
          this.spawnElementalShatter(toWorld, capturedMesh.userData.faction, 30);
          this.scene.remove(capturedMesh);
          this.pieceMeshes.delete(move.capturedId);
          this.triggerScreenShake(0.3, 0.22);
          a.onImpact();
        }
        if (t >= 1) this._finishMoveAnimImmediately();
        return;
      }

      if (a.stage === "exec_seq") {
        this._stepPieceExecutionCinematic(a, dt);
        return;
      }

      a.stageTime += dt;

      if (a.stage === "dive_in") {
        const t = clamp(a.stageTime / a.durations.dive_in, 0, 1);
        const e = easeInOutCubic(t);
        this.camera.position.lerpVectors(a.savedCamPos, startEye, e);
        this.camera.lookAt(a.savedLookAt.clone().lerp(endEye, easeOutCubic(t)));
        if (t > 0.68) {
          if (pieceMesh.userData.bodyGroup) pieceMesh.userData.bodyGroup.visible = false;
          if (pieceMesh.userData.labelSprite) pieceMesh.userData.labelSprite.visible = false;
        }
        if (t >= 1) {
          a.stage = "fp_travel";
          a.stageTime = 0;
          this.onCameraPhase({ active: true, stage: "fp_travel", move });
        }
      } else if (a.stage === "fp_travel") {
        const t = clamp(a.stageTime / a.durations.fp_travel, 0, 1);
        const e = easeInOutCubic(t);
        // 若為吃子擊殺：前半段以第一人稱高速衝出鎖定敵人，隨即黑框收束無縫切入該兵種專屬 3 鏡位處決電影！
        const travelEnd = a.enableKillFX ? fromWorld.clone().lerp(toWorld, 0.45) : toWorld;
        const curPos = fromWorld.clone().lerp(travelEnd, e);

        let extraY = 0;
        let pitchOffset = 0;
        let targetFov = 55;

        if (move.isCannonLeap && !a.enableKillFX) {
          extraY = Math.sin(t * Math.PI) * 5.2;
          pitchOffset = Math.cos(t * Math.PI) * 2.1 - 1.1;
          targetFov = 55 + Math.sin(t * Math.PI) * 20;
          this.projectileMesh.visible = true;
          this.projectileMesh.position.set(curPos.x, curPos.y + extraY + 0.9, curPos.z).addScaledVector(flatDir, 0.8);
        } else if (move.pieceType === "N") {
          extraY = Math.sin(t * Math.PI) * (a.enableKillFX ? 2.4 : 4.5);
          pitchOffset = Math.cos(t * Math.PI) * 1.4 - 0.6;
          targetFov = 55 + Math.sin(t * Math.PI) * 16;
        } else if (move.pieceType === "R") {
          extraY = Math.abs(Math.sin(t * Math.PI * 10)) * 0.08;
          targetFov = 55 + Math.sin(t * Math.PI) * 22;
        } else if (move.pieceType === "B") {
          extraY = Math.abs(Math.sin(t * Math.PI * 2)) * 0.68;
        } else if (move.pieceType === "P") {
          extraY = Math.abs(Math.sin(t * Math.PI * 3)) * 0.24;
        } else {
          extraY = Math.sin(t * Math.PI) * 0.4;
        }

        pieceMesh.position.set(curPos.x, curPos.y + extraY, curPos.z);
        const camPos = new THREE.Vector3(curPos.x, curPos.y + eyeHeight + extraY, curPos.z);
        if (move.pieceType === "R") {
          camPos.x += (Math.random() - 0.5) * 0.06;
          camPos.y += (Math.random() - 0.5) * 0.05;
        }
        this.camera.position.copy(camPos);
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 0.25);
        this.camera.updateProjectionMatrix();

        const lookAhead = endEye.clone().addScaledVector(flatDir, 2.0);
        lookAhead.y += pitchOffset;
        this.camera.lookAt(lookAhead);

        if (!a.enableKillFX && t >= 0.86 && capturedMesh && !a.impactFired) {
          a.impactFired = true;
          this.projectileMesh.visible = false;
          this.spawnElementalShatter(toWorld, capturedMesh.userData.faction, 38);
          this.scene.remove(capturedMesh);
          this.pieceMeshes.delete(move.capturedId);
          this.triggerScreenShake(0.45, 0.25);
          a.hitStopTimer = 0.09;
          a.onImpact({ pieceType: move.pieceType, isMajorKill: a.isMajorKill, isFinalKill: a.isFinalKill });
        }

        if (t >= 1) {
          if (a.enableKillFX && capturedMesh) {
            // 🎬 無縫進入該兵種專屬 3 鏡位電影處決演出＋黑框收束！
            a.stage = "exec_seq";
            a.stageTime = 0;
            this.onCameraPhase({ active: true, stage: "exec_seq", move, isCapture: true, isFinalKill: a.isFinalKill });
          } else {
            this.projectileMesh.visible = false;
            pieceMesh.userData.gridX = move.to.x;
            pieceMesh.userData.gridY = move.to.y;
            pieceMesh.position.copy(toWorld);
            this.spawnShockwave(toWorld, move.faction === "red" ? this.mats.redAuraHex : this.mats.blackAuraHex, 2.6);
            a.stage = "land_hold";
            a.stageTime = 0;
            this.onCameraPhase({ active: true, stage: "land_hold", move, isCapture: false });
          }
        }
      } else if (a.stage === "land_hold") {
        const t = clamp(a.stageTime / a.durations.land_hold, 0, 1);
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 50, 0.2);
        this.camera.updateProjectionMatrix();

        const settlePos = endEye.clone();
        this.camera.position.copy(settlePos);
        const enemyDir = new THREE.Vector3(0, 0, move.faction === "red" ? -1 : 1);
        const panDir = flatDir.clone().lerp(enemyDir, easeOutCubic(t)).normalize();
        this.camera.lookAt(settlePos.clone().addScaledVector(panDir, 8).add(new THREE.Vector3(0, -0.32, 0)));

        if (t >= 1) {
          if (pieceMesh.userData.bodyGroup) {
            pieceMesh.userData.bodyGroup.visible = true;
            pieceMesh.userData.bodyGroup.rotation.y = move.faction === "red" ? Math.PI : 0;
          }
          if (pieceMesh.userData.labelSprite) pieceMesh.userData.labelSprite.visible = this.showLabels;
          a.returnStartPos = this.camera.position.clone();
          a.returnStartLook = settlePos.clone().addScaledVector(enemyDir, 8);
          a.stage = "return_tp";
          a.stageTime = 0;
          this.onCameraPhase({ active: true, stage: "return_tp", move });
        }
      } else if (a.stage === "return_tp") {
        const t = clamp(a.stageTime / a.durations.return_tp, 0, 1);
        const e = easeInOutCubic(t);
        const tpPos = this._computeThirdPersonCamPos();
        const curCam = a.returnStartPos.clone().lerp(tpPos, e);
        curCam.y += Math.sin(t * Math.PI) * 3.0;
        this.camera.position.copy(curCam);
        this.camera.lookAt(a.returnStartLook.clone().lerp(new THREE.Vector3(0, 0, 0), e));
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 50, 0.25);
        this.camera.updateProjectionMatrix();

        if (t >= 1) {
          this.moveAnim = null;
          this.onCameraPhase({ active: false, stage: "third_person", move });
          a.onComplete();
        }
      }
    }

    _computeThirdPersonCamPos() {
      const r = this.orbit.distance;
      const cosP = Math.cos(this.orbit.pitch);
      const sinP = Math.sin(this.orbit.pitch);
      return new THREE.Vector3(Math.sin(this.orbit.yaw) * cosP * r, sinP * r, Math.cos(this.orbit.yaw) * cosP * r);
    }

    _updateThirdPersonCamera(dt, elapsed) {
      if (this.isTitleMode) {
        const ang = elapsed * 0.16;
        const rad = 26.5;
        this.camera.position.set(Math.sin(ang) * rad, 11.4 + Math.sin(elapsed * 0.35) * 2.2, Math.cos(ang) * rad);
        this.camera.lookAt(0, 0.9, 0);
        return;
      }

      const damp = 1 - Math.exp(-dt * 8.5);
      this.orbit.yaw += (this.orbit.targetYaw - this.orbit.yaw) * damp;
      this.orbit.pitch += (this.orbit.targetPitch - this.orbit.pitch) * damp;
      this.orbit.distance += (this.orbit.targetDistance - this.orbit.distance) * damp;

      const camPos = this._computeThirdPersonCamPos();
      if (this.shakeTime > 0) {
        this.shakeTime -= dt;
        const s = this.shakeMag * (this.shakeTime / 0.25);
        camPos.x += (Math.random() - 0.5) * s;
        camPos.y += (Math.random() - 0.5) * s;
      }
      this.camera.position.copy(camPos);
      this.camera.lookAt(0, 0, 0);
    }

    _updateWorldAnimations(dt, elapsed) {
      // 碎裂粒子與震盪波
      for (let i = this.fxParticles.length - 1; i >= 0; i--) {
        const p = this.fxParticles[i];
        p.userData.life += dt;
        const ratio = p.userData.life / p.userData.maxLife;
        if (ratio >= 1) {
          this.scene.remove(p);
          p.material.dispose();
          this.fxParticles.splice(i, 1);
          continue;
        }
        p.userData.vel.y -= 14.0 * dt;
        p.position.addScaledVector(p.userData.vel, dt);
        p.rotation.x += p.userData.rotVel.x * dt;
        p.rotation.y += p.userData.rotVel.y * dt;
        p.material.opacity = 1 - ratio;
      }

      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const sw = this.shockwaves[i];
        sw.userData.life += dt;
        const ratio = sw.userData.life / sw.userData.maxLife;
        if (ratio >= 1) {
          this.scene.remove(sw);
          sw.material.dispose();
          this.shockwaves.splice(i, 1);
          continue;
        }
        sw.scale.setScalar(0.5 + easeOutCubic(ratio) * sw.userData.maxScale);
        sw.material.opacity = (1 - ratio) * 0.9;
      }

      // 擊殺處決 3D 元素光柱與冰刺更新
      for (let i = this.strikePillars.length - 1; i >= 0; i--) {
        const sp = this.strikePillars[i];
        sp.userData.life += dt;
        const ratio = sp.userData.life / sp.userData.maxLife;
        if (ratio >= 1) {
          this.scene.remove(sp);
          this.strikePillars.splice(i, 1);
          continue;
        }
        sp.rotation.y += dt * 4.5;
        const sx = 1 - ratio * 0.65;
        sp.scale.set(sx, 1 + ratio * 0.2, sx);
        sp.traverse((m) => {
          if (m.isMesh && m.material && m.material.transparent) {
            m.material.opacity = (1 - ratio) * 0.85;
          }
        });
      }

      // 七大兵種專屬 3D 處決道具動畫更新（天斬巨劍下劈 / 三連斬弧旋轉 / 核爆穹頂膨脹 / 長槍貫穿！）
      for (let i = this.execProps.length - 1; i >= 0; i--) {
        const ep = this.execProps[i];
        ep.userData.life += dt;
        const r = ep.userData.life / ep.userData.maxLife;
        if (r >= 1) {
          this.scene.remove(ep);
          this.execProps.splice(i, 1);
          continue;
        }
        const k = ep.userData.kind;
        if (k === "sky_sword" && ep.userData.sword) {
          const drop = easeOutCubic(Math.min(1, r * 4.5));
          ep.userData.sword.position.y = (1 - drop) * 14 - 0.6;
        } else if (k === "x_slashes" && ep.userData.arcs) {
          ep.userData.arcs.forEach((arc, idx) => {
            arc.rotation.z += dt * (idx % 2 === 0 ? 11 : -11);
            arc.scale.setScalar(0.85 + r * 0.85);
          });
        } else if (k === "nuke_dome" && ep.userData.dome) {
          const s = 0.6 + easeOutCubic(r) * 5.4;
          ep.userData.dome.scale.setScalar(s);
          ep.userData.inner.scale.setScalar(s * 0.72);
        } else if (k === "meteor") {
          ep.rotation.y += dt * 10;
          ep.scale.set(1 + r * 0.8, 1 - r * 0.4, 1 + r * 0.8);
        } else if (k === "ram_cone" || k === "spear_lance") {
          ep.scale.set(1 + r * 0.5, 1 + r * 0.5, 1 + r * 0.85);
        } else if (k === "quake") {
          ep.scale.set(1 + r * 0.7, Math.min(1.2, r * 3.5), 1 + r * 0.7);
        }

        const op = r < 0.5 ? 0.92 : (1 - (r - 0.5) / 0.5) * 0.92;
        ep.traverse((m) => {
          if (m.isMesh && m.material && m.material.transparent) m.material.opacity = Math.max(0, op);
        });
      }

      // 地圖環境動畫（浮石、極光、3D 閃電裂弧、火星、雪花、螢火蟲）
      for (const sp of this.envSpinners) sp.rotation.y += dt * 1.1;
      for (const fl of this.envFloaters) {
        fl.position.y = fl.userData.baseY + Math.sin(elapsed * 0.9 + fl.userData.phase) * 0.85;
      }
      for (const au of this.auroraRibbons) {
        au.position.y = au.userData.baseY + Math.sin(elapsed * 0.7 + au.userData.phase) * 1.8;
        au.material.opacity = 0.16 + Math.sin(elapsed * 1.2 + au.userData.phase) * 0.1;
      }

      if (this.mapId === "thunder" && this.lightningBolts.length > 0) {
        this.lightningTimer -= dt;
        if (this.lightningTimer <= 0) {
          this.lightningTimer = 0.25 + Math.random() * 1.4;
          this.flashLight.intensity = 2.4;
          for (const bolt of this.lightningBolts) {
            const { start, end } = bolt.userData;
            const pos = bolt.geometry.attributes.position;
            for (let s = 0; s <= 12; s++) {
              const p = start.clone().lerp(end, s / 12);
              if (s > 0 && s < 12) {
                p.x += (Math.random() - 0.5) * 4.2;
                p.y += (Math.random() - 0.5) * 4.2;
                p.z += (Math.random() - 0.5) * 4.2;
              }
              pos.setXYZ(s, p.x, p.y, p.z);
            }
            pos.needsUpdate = true;
            bolt.material.opacity = 0.95;
          }
        }
        this.flashLight.intensity *= Math.exp(-dt * 11);
        for (const bolt of this.lightningBolts) bolt.material.opacity *= Math.exp(-dt * 3.5);
      } else {
        this.flashLight.intensity = 0;
      }

      if (this.showEnvFX) {
        for (const pt of this.envParticles) {
          const ud = pt.userData;
          if (ud.mode === "rise") {
            pt.position.y += ud.vy * dt;
            pt.position.x += Math.sin(elapsed * 2 + ud.phase) * 0.4 * dt;
            if (pt.position.y > 22) pt.position.y = -4;
          } else if (ud.mode === "snow") {
            pt.position.y += ud.vy * dt;
            pt.position.x += (ud.vx + Math.sin(elapsed * 1.6 + ud.phase) * 0.6) * dt;
            if (pt.position.y < -2) {
              pt.position.y = 22;
              pt.position.x = (Math.random() - 0.5) * 44;
            }
          } else {
            pt.position.y += Math.sin(elapsed * 1.4 + ud.phase) * 0.6 * dt;
            pt.position.x += Math.cos(elapsed * 1.1 + ud.phase) * 0.7 * dt;
          }
        }
      }

      if (this.riverOverlay) {
        this.riverOverlay.material.opacity = 0.16 + Math.sin(elapsed * 2.5) * 0.06;
      }

      // 更新動態 3D 楚河川流物件（冒泡岩漿 / 冰塊 / 游魚水母 / 迷你星團！）
      for (const rf of this.riverFlowItems) {
        const d = rf.userData;
        rf.position.x += d.speed * dt;
        if (rf.position.x > GRID_W / 2) rf.position.x = -GRID_W / 2;
        rf.position.z = d.baseZ + Math.sin(elapsed * 2.2 + d.phase) * 0.14;
        rf.position.y = 0.09 + Math.sin(elapsed * 3.4 + d.phase) * 0.04;
        rf.rotation.y += dt * 1.4;
      }

      // 更新深海環繞游動的 3D 魔鬼魚與搖曳海藻
      for (const sc of this.swimCreatures) {
        const d = sc.userData;
        d.angle += d.speed * dt;
        sc.position.set(
          Math.cos(d.angle) * d.radius,
          d.baseY + Math.sin(elapsed * 1.2 + d.phase) * 1.4,
          Math.sin(d.angle) * d.radius
        );
        sc.rotation.y = -d.angle;
        const fl = Math.sin(elapsed * 4.2 + d.phase) * 0.35;
        if (d.wingL) d.wingL.rotation.x = fl;
        if (d.wingR) d.wingR.rotation.x = fl;
      }
      for (const k of this.kelpTowers) {
        k.rotation.z = Math.sin(elapsed * 1.1 + k.userData.phase) * 0.08;
      }

      // 更新星辰虛空劃空流星雨
      for (const st of this.shootingStars) {
        st.position.x += st.userData.speed * dt;
        st.position.y -= st.userData.speed * 0.32 * dt;
        if (st.position.x > 55 || st.position.y < -4) {
          st.position.set(-55 - Math.random() * 20, 22 + Math.random() * 14, -40 + Math.random() * 35);
        }
      }

      for (const [id, mesh] of this.pieceMeshes.entries()) {
        const isMoving = !!(this.moveAnim && this.moveAnim.move.pieceId === id);
        global.ChronoArt.PieceModels.updatePieceAnimation(mesh, elapsed, dt, id === this.selectedPieceId, isMoving);
      }
      for (const child of this.moveMarkerGroup.children) {
        if (child.userData.lockRing) {
          child.userData.lockRing.scale.setScalar(1 + Math.sin(elapsed * 6) * 0.09);
        }
      }

      // 更新戰場懸浮元素神符動畫
      for (const rm of this.relicMeshes) {
        const ud = rm.userData;
        if (ud.coreGrp) {
          ud.coreGrp.rotation.y += dt * 2.2;
          ud.coreGrp.position.y = 1.15 + Math.sin(elapsed * 3.2 + ud.phase) * 0.18;
        }
        if (ud.ring) {
          const s = 1 + Math.sin(elapsed * 4.5 + ud.phase) * 0.1;
          ud.ring.scale.set(s, s, 1);
        }
      }

      // 更新 3D 雙向空間傳送門旋轉漩渦動畫
      for (const pm of this.portalMeshes) {
        const ud = pm.userData;
        if (ud.gateGrp) {
          ud.gateGrp.rotation.y += dt * 1.4;
          ud.gateGrp.position.y = 1.12 + Math.sin(elapsed * 2.8 + ud.phase) * 0.14;
        }
        if (ud.innerRing) ud.innerRing.rotation.z -= dt * 3.8;
        if (ud.baseRing) {
          const s = 1 + Math.sin(elapsed * 4.0 + ud.phase) * 0.08;
          ud.baseRing.scale.set(s, s, 1);
        }
      }

      // 技能目標選擇光環脈動
      for (const child of this.skillTargetGroup.children) {
        if (child.userData.ring) {
          const s = 1 + Math.sin(elapsed * 7) * 0.1;
          child.userData.ring.scale.set(s, s, 1);
        }
      }

      // 更新進行中的 3D 終極大招動畫（天降隕石墜落 / 萬木復甦破土重生）
      for (let i = this.skillAnims.length - 1; i >= 0; i--) {
        const sa = this.skillAnims[i];
        sa.life += dt;
        const r = clamp(sa.life / sa.duration, 0, 1);
        if (sa.kind === "magma_meteor") {
          const drop = r * r;
          sa.grp.position.y = 26 * (1 - drop) + 0.6;
          sa.grp.rotation.y += dt * 7;
          if (r >= 1) {
            this.scene.remove(sa.grp);
            const res = sa.result;
            if (res.brokeShield) {
              this.spawnShieldShatter(sa.targetPos);
              const tMesh = this.pieceMeshes.get(res.target.id);
              if (tMesh) global.ChronoArt.PieceModels.applyPieceStatus(tMesh, res.target);
            } else {
              this.spawnElementalShatter(sa.targetPos, res.target.faction, 58);
              this.spawnElementalExecutionStrike(sa.targetPos, true);
              const tMesh = this.pieceMeshes.get(res.target.id);
              if (tMesh) {
                this.scene.remove(tMesh);
                this.pieceMeshes.delete(res.target.id);
              }
            }
            this.triggerScreenShake(0.85, 0.38);
            this.skillAnims.splice(i, 1);
            if (sa.onComplete) sa.onComplete();
          }
        } else if (sa.kind === "forest_revive") {
          const e = easeOutCubic(r);
          sa.mesh.position.y = -1.6 * (1 - e) + sa.targetPos.y;
          sa.mesh.scale.setScalar(0.15 + 0.85 * e);
          if (r >= 1) {
            sa.mesh.position.copy(sa.targetPos);
            sa.mesh.scale.setScalar(1);
            this.skillAnims.splice(i, 1);
            if (sa.onComplete) sa.onComplete();
          }
        } else if (sa.kind === "ocean_tsunami") {
          const e = easeInOutCubic(r);
          sa.grp.position.z = THREE.MathUtils.lerp(sa.startZ, sa.endZ, e);
          if (r >= 1) {
            this.scene.remove(sa.grp);
            for (const item of sa.result.affected || []) {
              const m = this.pieceMeshes.get(item.piece.id);
              const np = this.gridToWorld(item.to.x, item.to.y);
              if (m) {
                m.userData.gridX = item.to.x;
                m.userData.gridY = item.to.y;
                m.position.copy(np);
                global.ChronoArt.PieceModels.applyPieceStatus(m, item.piece);
              }
              this.spawnShockwave(np, 0x22d3ee, 3.8);
            }
            this.skillAnims.splice(i, 1);
            if (sa.onComplete) sa.onComplete();
          }
        } else if (sa.kind === "cosmos_singularity") {
          sa.grp.rotation.y += dt * 7.5;
          const sc = r < 0.7 ? 0.3 + easeOutCubic(r / 0.7) * 1.3 : 1.6 * (1 - (r - 0.7) / 0.3);
          sa.grp.scale.setScalar(Math.max(0.05, sc));
          if (r >= 1) {
            this.scene.remove(sa.grp);
            this.spawnShockwave(sa.pos, 0xe879f9, 6.4);
            this.spawnShockwave(sa.pos, 0xfde047, 4.4);
            this.spawnShieldShatter(sa.pos);
            this.skillAnims.splice(i, 1);
            if (sa.onComplete) sa.onComplete();
          }
        }
      }
    }

    _animate() {
      this._rafId = requestAnimationFrame(this._animate);
      const dt = Math.min(this.clock.getDelta(), 0.05);
      const elapsed = this.clock.elapsedTime;

      this._updateWorldAnimations(dt, elapsed);
      if (this.moveAnim) this._stepMoveAnimation(dt);
      else this._updateThirdPersonCamera(dt, elapsed);

      this.renderer.render(this.scene, this.camera);
    }

    _getPointerNDC(evt) {
      const rect = this.canvas.getBoundingClientRect();
      this.pointer.x = ((evt.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((evt.clientY - rect.top) / rect.height) * 2 + 1;
    }

    _performRaycastClick(evt) {
      if (this.isTitleMode || this.moveAnim) return;
      this._getPointerNDC(evt);
      this.raycaster.setFromCamera(this.pointer, this.camera);

      if (this.skillTargetMarkers.length > 0) {
        const hitS = this.raycaster.intersectObjects(this.skillTargetMarkers, false);
        if (hitS.length > 0) {
          this.onTileOrPieceClick({ kind: "skill_target", target: hitS[0].object.userData.target });
          return;
        }
      }

      if (this.moveMarkers.length > 0) {
        const hitM = this.raycaster.intersectObjects(this.moveMarkers, false);
        if (hitM.length > 0) {
          this.onTileOrPieceClick({ kind: "move", move: hitM[0].object.userData.move });
          return;
        }
      }

      const pHits = this.raycaster.intersectObjects(Array.from(this.pieceMeshes.values()), true);
      if (pHits.length > 0) {
        for (const h of pHits) {
          if (h.object.userData.pieceId) {
            this.onTileOrPieceClick({ kind: "piece", pieceId: h.object.userData.pieceId });
            return;
          }
        }
      }

      const dHits = this.raycaster.intersectObject(this.deckMesh, false);
      if (dHits.length > 0) {
        const pt = dHits[0].point;
        const gx = Math.round(pt.x / CELL_SIZE + 4);
        const gy = Math.round(pt.z / CELL_SIZE + 4.5);
        if (gx >= 0 && gx < 9 && gy >= 0 && gy < 10) {
          this.onTileOrPieceClick({ kind: "tile", x: gx, y: gy });
          return;
        }
      }

      this.onTileOrPieceClick({ kind: "empty" });
    }

    _bindEvents() {
      window.addEventListener("resize", () => {
        const w = this.canvas.clientWidth || window.innerWidth;
        const h = this.canvas.clientHeight || window.innerHeight;
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(w, h, false);
      });

      this.canvas.addEventListener("pointerdown", (e) => {
        this.drag.down = true;
        this.drag.startX = this.drag.lastX = e.clientX;
        this.drag.startY = this.drag.lastY = e.clientY;
        this.drag.moved = 0;
      });

      window.addEventListener("pointermove", (e) => {
        if (!this.drag.down) {
          if (!this.isTitleMode && !this.moveAnim && e.target === this.canvas) {
            this._getPointerNDC(e);
            this.raycaster.setFromCamera(this.pointer, this.camera);
            const overSkill =
              this.skillTargetMarkers.length > 0 &&
              this.raycaster.intersectObjects(this.skillTargetMarkers, false).length > 0;
            const overMarker =
              !overSkill &&
              this.moveMarkers.length > 0 &&
              this.raycaster.intersectObjects(this.moveMarkers, false).length > 0;
            const overPiece =
              !overSkill &&
              !overMarker &&
              this.raycaster.intersectObjects(Array.from(this.pieceMeshes.values()), true).length > 0;
            this.canvas.style.cursor = overSkill || overMarker || overPiece ? "pointer" : "grab";
          }
          return;
        }
        const dx = e.clientX - this.drag.lastX;
        const dy = e.clientY - this.drag.lastY;
        this.drag.lastX = e.clientX;
        this.drag.lastY = e.clientY;
        this.drag.moved += Math.hypot(dx, dy);

        if (!this.isTitleMode && !this.moveAnim && this.drag.moved > 4) {
          this.orbit.targetYaw -= dx * 0.0075;
          this.orbit.targetPitch = clamp(this.orbit.targetPitch + dy * 0.006, 0.24, 1.44);
        }
      });

      window.addEventListener("pointerup", (e) => {
        if (!this.drag.down) return;
        const wasClick = this.drag.moved <= 7;
        this.drag.down = false;
        if (wasClick && e.target === this.canvas) this._performRaycastClick(e);
      });

      this.canvas.addEventListener(
        "wheel",
        (e) => {
          if (this.isTitleMode || this.moveAnim) return;
          e.preventDefault();
          this.orbit.targetDistance = clamp(this.orbit.targetDistance + e.deltaY * 0.018, 12, 44);
        },
        { passive: false }
      );

      this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    }
  }

  global.ChronoArt = global.ChronoArt || {};
  global.ChronoArt.Scene4D = ChronoScene4D;
})(window);
