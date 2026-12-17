/**
 * 遊戲美術分支：多材質寫實「生動活靈 3D 奇幻英雄 / 重甲騎士 / 活體巨龍 / 馴獸巨象」建模工廠
 * 徹底移除圓盤棋子底座與單色塑像感！
 * 採用多材質寫實對比（鍛鋼兵器 / 帝王金飾 / 象牙 / 戰車古木 / 紅藍絲綢披風 / 自然巨獸膚色），
 * 並搭配英雄擊殺進化 (Lv.1 → Lv.2 覺醒 → Lv.3 無雙霸主) 體型與光環特效、移動奔跑拍翼動態！
 * 暴露於 window.ChronoArt.PieceModels
 */
(function (global) {
  function v3(x, y, z) {
    return new THREE.Vector3(x, y, z);
  }

  function tagPieceId(root, pieceId) {
    root.traverse((obj) => {
      obj.userData.pieceId = pieceId;
    });
  }

  /**
   * 徹底去除任何圓盤／圓環底座！
   * 僅在角色正前方貼地放置一枚極小「陣營方向光箭」與肩側浮空微光菱晶，一眼辨識紅黑陣營且零棋子感！
   */
  function buildFactionIndicator(mats, isRed, height = 1.65) {
    const col = isRed ? 0xff4d4d : 0x38bdf8;
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });

    // 正前方小小方向光箭（貼地不擋視線、絕非棋子底座）
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 3), mat);
    arrow.rotation.x = Math.PI / 2;
    if (isRed) arrow.rotation.z = Math.PI;
    arrow.position.set(0, 0.04, isRed ? -0.82 : 0.82);
    g.add(arrow);

    // 柔和接地橢圓陰影光暈（極淡，讓角色自然融入戰場地面）
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 1.15),
      new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.09,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    glow.rotation.x = -Math.PI / 2;
    glow.rotation.z = Math.PI / 4;
    glow.position.y = 0.028;
    g.add(glow);

    // 肩側微微浮動的陣營小水晶（RPG 單位標記感）
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), mat);
    crystal.position.set(isRed ? -0.58 : 0.58, height, -0.18);
    g.add(crystal);

    return { group: g, crystal };
  }

  function buildAntlerPair(mat, scale = 1.0, spread = 0.25) {
    const grp = new THREE.Group();
    for (const side of [-1, 1]) {
      const mainCurve = new THREE.CatmullRomCurve3([
        v3(side * 0.08 * scale, 0, 0),
        v3(side * spread * scale, 0.28 * scale, -0.04 * scale),
        v3(side * (spread + 0.16) * scale, 0.58 * scale, 0.06 * scale),
      ]);
      grp.add(new THREE.Mesh(new THREE.TubeGeometry(mainCurve, 8, 0.03 * scale, 6, false), mat));
      const tine1 = new THREE.Mesh(new THREE.ConeGeometry(0.024 * scale, 0.24 * scale, 5), mat);
      tine1.position.set(side * (spread * 0.92) * scale, 0.36 * scale, 0.09 * scale);
      tine1.rotation.set(0.45, 0, -side * 0.35);
      grp.add(tine1);
      const tine2 = new THREE.Mesh(new THREE.ConeGeometry(0.022 * scale, 0.2 * scale, 5), mat);
      tine2.position.set(side * (spread + 0.05) * scale, 0.52 * scale, -0.06 * scale);
      tine2.rotation.set(-0.3, 0, -side * 0.55);
      grp.add(tine2);
    }
    return grp;
  }

  function buildFlutterRibbon(mat, width = 0.56, segLen = 0.34, segCount = 3) {
    const root = new THREE.Group();
    const segments = [];
    let parent = root;
    for (let i = 0; i < segCount; i++) {
      const piv = new THREE.Group();
      if (i > 0) piv.position.y = -segLen;
      const w = width * (1 + i * 0.13);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, segLen * 1.05, 0.042), mat);
      mesh.position.y = -segLen * 0.5;
      piv.add(mesh);
      parent.add(piv);
      segments.push(piv);
      parent = piv;
    }
    return { root, segments };
  }

  /**
   * 雙關節多材質腿部（鐵甲護膝＋皮革長靴＋護腿）
   */
  function buildArticulatedLeg(legMat, bootMat, trimMat, thighAngleX = 0, shinAngleX = 0, splayZ = 0) {
    const hip = new THREE.Group();
    hip.rotation.set(thighAngleX, 0, splayZ);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.078, 0.32, 8), legMat);
    thigh.position.y = -0.15;
    hip.add(thigh);

    const kneePivot = new THREE.Group();
    kneePivot.position.y = -0.3;
    kneePivot.rotation.x = shinAngleX;
    const kneeCap = new THREE.Mesh(new THREE.OctahedronGeometry(0.088, 0), trimMat);
    kneeCap.position.set(0, 0, 0.058);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.072, 0.32, 8), bootMat);
    shin.position.y = -0.16;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.085, 0.25), bootMat);
    foot.position.set(0, -0.32, 0.06);
    kneePivot.add(kneeCap, shin, foot);
    hip.add(kneePivot);
    return { hip, kneePivot };
  }

  /**
   * 輔助：打造寬大 4 羽動態奇幻飛翼（依 4 大地圖自動切換烈焰羽翼 / 冰晶翼 / 雷電翼 / 翡翠靈羽！）
   */
  function buildElementalWing(armorMat, energyMat, side, mapId, scale = 1.0) {
    const wPivot = new THREE.Group();
    const spar = new THREE.Mesh(new THREE.CylinderGeometry(0.032 * scale, 0.045 * scale, 0.65 * scale, 6), armorMat);
    spar.position.set(side * 0.28 * scale, 0.22 * scale, -0.05 * scale);
    spar.rotation.z = -side * 1.15;
    wPivot.add(spar);

    for (let f = 0; f < 4; f++) {
      let mesh;
      if (mapId === "ice") {
        mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.18 * scale, 0), f === 0 ? armorMat : energyMat);
        mesh.scale.set(0.22, 2.7 - f * 0.38, 0.85);
      } else if (mapId === "thunder") {
        mesh = new THREE.Mesh(new THREE.BoxGeometry(0.065 * scale, (0.85 - f * 0.13) * scale, 0.22 * scale), f % 2 === 0 ? energyMat : armorMat);
      } else if (mapId === "forest") {
        mesh = new THREE.Mesh(new THREE.SphereGeometry(0.22 * scale, 8, 6), f % 2 === 0 ? energyMat : armorMat);
        mesh.scale.set(0.18, 2.0 - f * 0.26, 0.72);
      } else if (mapId === "ocean") {
        // 🌊 深海半透波紋鰭翼＋發光珍珠尾端
        mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.04 * scale, 0.14 * scale, (0.95 - f * 0.14) * scale, 6), f === 0 ? armorMat : energyMat);
        mesh.scale.set(0.28, 1.0, 1.35);
      } else if (mapId === "cosmos") {
        // 🌌 星辰晶鑽光翼（稜鏡星羽）
        mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.21 * scale, 0), f % 2 === 0 ? energyMat : armorMat);
        mesh.scale.set(0.18, 2.85 - f * 0.36, 0.78);
      } else {
        mesh = new THREE.Mesh(new THREE.ConeGeometry(0.1 * scale, (0.92 - f * 0.14) * scale, 4), f === 0 ? armorMat : energyMat);
      }
      mesh.position.set(side * (0.36 + f * 0.11) * scale, (0.34 - f * 0.16) * scale, (-0.08 - f * 0.15) * scale);
      mesh.rotation.set(-0.48 - f * 0.18, 0, -side * (0.98 - f * 0.08));
      wPivot.add(mesh);
    }
    return wPivot;
  }

  /* ============================================================================
     1. 帥 / 將：【展翼御龍神皇】
        凌空懸浮＋身旁盤繞 3D 元素靈龍＋展開 2.2 公尺動態元素巨翼＋紅藍帝王絲綢三段披風＋鍛鋼大劍！
     ============================================================================ */
  function buildKingCharacter(mats, isRed, mapId) {
    const g = new THREE.Group();
    const armor = isRed ? mats.redArmor : mats.blackArmor;
    const energy = isRed ? mats.redEnergy : mats.blackEnergy;
    const cloth = isRed ? mats.clothRed : mats.clothBlack;

    // 腳下盤繞升騰的 3D 元素靈龍尾環（旋轉守護帝王！）
    const dragonOrbit = new THREE.Group();
    const coilPts = [];
    for (let i = 0; i <= 18; i++) {
      const a = (i / 18) * Math.PI * 2.15;
      const r = 0.68 - i * 0.012;
      coilPts.push(v3(Math.cos(a) * r, 0.18 + i * 0.08, Math.sin(a) * r));
    }
    const serpent = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coilPts), 26, 0.068, 7, false),
      energy
    );
    // 靈龍龍首在盤繞頂端張望！
    const sHead = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.34, 5), mats.goldTrim);
    sHead.position.copy(coilPts[coilPts.length - 1]);
    sHead.rotation.x = Math.PI / 2;
    dragonOrbit.add(serpent, sHead);
    g.add(dragonOrbit);

    // 凌空懸浮神皇本體
    const floatRoot = new THREE.Group();
    floatRoot.position.y = 0.3;

    const leftLeg = buildArticulatedLeg(mats.darkIron, mats.darkIron, mats.goldTrim, -0.48, 0.78, 0.12);
    leftLeg.hip.position.set(-0.16, 0.6, 0.04);
    const rightLeg = buildArticulatedLeg(mats.darkIron, mats.darkIron, mats.goldTrim, 0.14, 0.22, -0.1);
    rightLeg.hip.position.set(0.16, 0.6, -0.02);
    floatRoot.add(leftLeg.hip, rightLeg.hip);

    const torsoGrp = new THREE.Group();
    torsoGrp.position.y = 0.64;
    torsoGrp.rotation.y = -0.14;

    const tunic = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.3, 0.38, 8), cloth);
    tunic.position.y = 0.14;
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.05, 6, 12), mats.goldTrim);
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.06;
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.22, 0.52, 8), armor);
    chest.position.y = 0.52;
    const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), energy);
    coreGem.position.set(0, 0.56, 0.31);
    torsoGrp.add(tunic, belt, chest, coreGem);

    for (const side of [-1, 1]) {
      const pauldron = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 5), mats.goldTrim);
      pauldron.position.set(side * 0.44, 0.76, 0);
      pauldron.rotation.z = -side * 0.72;
      torsoGrp.add(pauldron);
    }

    // 寬大展開、持續拍動的 2.2 公尺神皇巨翼！
    const wings = [];
    for (const side of [-1, 1]) {
      const w = buildElementalWing(mats.goldTrim, energy, side, mapId, 1.32);
      w.position.set(side * 0.24, 0.72, -0.2);
      torsoGrp.add(w);
      wings.push(w);
    }

    // 鮮明紅／藍帝王絲綢三段披風
    const capeObj = buildFlutterRibbon(cloth, 0.68, 0.38, 3);
    capeObj.root.position.set(0, 0.74, -0.26);
    capeObj.root.rotation.x = 0.26;
    torsoGrp.add(capeObj.root);

    // 寫實臉龐＋戰盔王冠＋發光雙眸（可轉頭巡視！）
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.94, 0.02);
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), mats.skinHero);
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.195, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), armor);
    helm.position.y = 0.02;
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), energy);
      eye.position.set(s * 0.075, 0.01, 0.16);
      headPivot.add(eye);
    }
    headPivot.add(face, helm);

    // 四大地圖專屬帝王冠冕
    if (mapId === "magma") {
      for (const side of [-1, 1]) {
        const hc = new THREE.CatmullRomCurve3([v3(side * 0.14, 0.1, 0.04), v3(side * 0.36, 0.34, -0.02), v3(side * 0.26, 0.64, 0.12)]);
        headPivot.add(new THREE.Mesh(new THREE.TubeGeometry(hc, 8, 0.052, 6, false), energy));
      }
    } else if (mapId === "ice") {
      for (let i = -2; i <= 2; i++) {
        const h = 0.46 - Math.abs(i) * 0.09;
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.054, h, 4), energy);
        spire.position.set(i * 0.095, 0.22 + h * 0.3, 0.04);
        spire.rotation.z = -i * 0.14;
        headPivot.add(spire);
      }
    } else if (mapId === "thunder") {
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.24, 6), mats.goldTrim);
      crown.position.y = 0.22;
      const bolt = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.44, 4), energy);
      bolt.position.set(0, 0.46, 0.08);
      headPivot.add(crown, bolt);
    } else if (mapId === "ocean") {
      // 🌊 深海海神皇：三叉戟金冠 ＋ 背後發光珍珠環
      for (const ox of [-0.14, 0, 0.14]) {
        const prong = new THREE.Mesh(new THREE.ConeGeometry(0.045, ox === 0 ? 0.48 : 0.34, 4), mats.goldTrim);
        prong.position.set(ox, ox === 0 ? 0.36 : 0.29, 0.05);
        headPivot.add(prong);
      }
      const pearlHalo = new THREE.Group();
      pearlHalo.position.set(0, 0.82, -0.34);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), energy);
        p.position.set(Math.cos(a) * 0.68, Math.sin(a) * 0.68, 0);
        pearlHalo.add(p);
      }
      torsoGrp.add(pearlHalo);
    } else if (mapId === "cosmos") {
      // 🌌 星辰神帝：頭頂迷你星冕 ＋ 背後傾斜雙層土星行星環！
      const starCrown = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), energy);
      starCrown.position.set(0, 0.36, 0.02);
      headPivot.add(starCrown);
      const saturnRing = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.036, 6, 28), mats.goldTrim);
      saturnRing.position.set(0, 0.82, -0.32);
      saturnRing.rotation.set(0.35, 0.25, 0);
      torsoGrp.add(saturnRing);
    } else {
      const antlers = buildAntlerPair(mats.goldTrim, 1.18, 0.28);
      antlers.position.set(0, 0.14, 0);
      headPivot.add(antlers);
    }
    torsoGrp.add(headPivot);

    // 左手托舉旋轉元素神珠
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.42, 0.68, 0.06);
    leftArm.rotation.set(-0.85, 0.25, 0.32);
    const lUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.068, 0.34, 7), armor);
    lUpper.position.y = -0.16;
    const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.072, 7, 7), mats.goldTrim);
    lHand.position.set(0, -0.36, 0.18);
    const handOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), energy);
    handOrb.position.set(0, -0.38, 0.42);
    leftArm.add(lUpper, lHand, handOrb);
    torsoGrp.add(leftArm);

    // 右手握持鍛鋼與元素雙層巨劍！
    const rightArm = new THREE.Group();
    rightArm.position.set(0.42, 0.68, 0.06);
    rightArm.rotation.set(-0.35, -0.22, -0.26);
    const rUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.07, 0.36, 7), armor);
    rUpper.position.y = -0.17;
    const sword = new THREE.Group();
    sword.position.set(0, -0.42, 0.22);
    sword.rotation.set(0.95, 0, -0.22);
    if (mapId === "ocean") {
      // 🌊 海神黃金三叉戟！
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 1.55, 7), mats.goldTrim);
      shaft.position.y = 0.72;
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.08), mats.goldTrim);
      cross.position.y = 1.38;
      sword.add(shaft, cross);
      for (const tx of [-0.18, 0, 0.18]) {
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.055, tx === 0 ? 0.56 : 0.4, 4), energy);
        sp.position.set(tx, tx === 0 ? 1.68 : 1.58, 0);
        sword.add(sp);
      }
    } else {
      // 鍛鋼＋弧光神紋巨劍（含飛翼護手與寶石劍柄）
      const steelCore = new THREE.Mesh(new THREE.BoxGeometry(0.095, 1.52, 0.052), mats.steelBlade);
      steelCore.position.y = 0.9;
      const tipCone = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.34, 4), mats.steelBlade);
      tipCone.position.y = 1.78;
      const energyEdge = new THREE.Mesh(new THREE.BoxGeometry(0.165, 1.44, 0.024), energy);
      energyEdge.position.y = 0.9;
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.095, 0.13), mats.goldTrim);
      guard.position.y = 0.18;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), energy);
      gem.position.set(0, 0.18, 0.08);
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.34, 6), mats.darkIron);
      grip.position.y = 0.0;
      sword.add(steelCore, tipCone, energyEdge, guard, gem, grip);
    }
    rightArm.add(rUpper, sword);
    torsoGrp.add(rightArm);

    floatRoot.add(torsoGrp);
    g.add(floatRoot);

    return {
      group: g,
      eyeHeight: 1.92,
      labelHeight: 2.86,
      animParts: {
        hover: [{ obj: floatRoot, baseY: 0.3, amp: 0.13, speed: 2.4 }],
        flapWings: wings,
        lookHead: [headPivot],
        flutter: [capeObj.segments],
        swayArms: [
          { obj: rightArm, baseX: -0.35, amp: 0.15, phase: 0 },
          { obj: leftArm, baseX: -0.85, amp: 0.13, phase: 1.6 },
        ],
        spinY: [dragonOrbit, handOrb],
        pulse: [coreGem, handOrb],
      },
    };
  }

  /* ============================================================================
     2. 仕 / 士：【凌空雙刀影舞者 / 元素劍靈】
        非對稱凌空躍斬姿勢＋腳下旋轉疾風漩渦＋鮮明飄逸雙絲帶＋鍛鋼弧光雙太刀！
     ============================================================================ */
  function buildAdvisorCharacter(mats, isRed, mapId) {
    const g = new THREE.Group();
    const armor = isRed ? mats.redArmor : mats.blackArmor;
    const energy = isRed ? mats.redEnergy : mats.blackEnergy;
    const cloth = isRed ? mats.clothRed : mats.clothBlack;

    // 腳下旋轉元素疾風氣流環（凸顯輕功躍空！）
    const vortex = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.03, 6, 20), energy);
    vortex.rotation.x = Math.PI / 2 - 0.18;
    vortex.position.y = 0.16;
    g.add(vortex);

    const leapRoot = new THREE.Group();
    leapRoot.position.y = 0.22;

    // 凌空屈膝突襲姿態（左膝高抬、右腳後伸踢風！）
    const frontLeg = buildArticulatedLeg(mats.darkIron, mats.darkIron, mats.goldTrim, -0.95, 1.35, 0.14);
    frontLeg.hip.position.set(-0.18, 0.56, 0.14);
    const backLeg = buildArticulatedLeg(mats.darkIron, mats.darkIron, mats.goldTrim, 0.68, 0.45, -0.16);
    backLeg.hip.position.set(0.2, 0.56, -0.18);
    leapRoot.add(frontLeg.hip, backLeg.hip);

    const upper = new THREE.Group();
    upper.position.set(0, 0.58, 0.02);
    upper.rotation.set(0.36, 0.32, 0);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.18, 0.5, 6), mats.darkIron);
    torso.position.y = 0.25;
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.3), cloth);
    vest.position.y = 0.34;
    const sash = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.048, 6, 12), mats.goldTrim);
    sash.rotation.x = Math.PI / 2;
    sash.position.y = 0.08;
    upper.add(torso, vest, sash);

    // 背後迎風飄揚的鮮明雙絲帶！
    const scarfA = buildFlutterRibbon(cloth, 0.16, 0.3, 3);
    scarfA.root.position.set(-0.1, 0.56, -0.18);
    scarfA.root.rotation.set(0.92, -0.18, 0);
    const scarfB = buildFlutterRibbon(energy, 0.12, 0.28, 3);
    scarfB.root.position.set(0.1, 0.56, -0.18);
    scarfB.root.rotation.set(0.96, 0.2, 0);
    upper.add(scarfA.root, scarfB.root);

    // 兜帽面甲＋發光利眸
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.68, 0.04);
    headPivot.rotation.set(-0.26, -0.28, 0);
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.185, 10, 8), mats.darkIron);
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.18), cloth);
    mask.position.set(0, -0.05, 0.09);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.052, 0.19), energy);
    visor.position.set(0, 0.03, 0.1);
    headPivot.add(hood, mask, visor);

    if (mapId === "magma") {
      for (const s of [-1, 1]) {
        const h = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.26, 4), energy);
        h.position.set(s * 0.14, 0.18, 0.04);
        h.rotation.z = -s * 0.42;
        headPivot.add(h);
      }
    } else if (mapId === "ice") {
      const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), energy);
      crest.scale.set(0.45, 1.9, 0.85);
      crest.position.set(0, 0.24, 0);
      headPivot.add(crest);
    } else if (mapId === "thunder") {
      for (const s of [-1, 1]) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.3, 0.18), energy);
        fin.position.set(s * 0.18, 0.16, -0.02);
        fin.rotation.z = -s * 0.52;
        headPivot.add(fin);
      }
    } else {
      const ant = buildAntlerPair(mats.goldTrim, 0.66, 0.24);
      ant.position.set(0, 0.14, 0);
      headPivot.add(ant);
    }
    upper.add(headPivot);

    // 鍛鋼＋元素雙刃太刀非對稱格鬥架勢！
    const armConfigs = [
      { side: -1, pos: [-0.32, 0.46, 0.14], rot: [-0.62, 0.45, 0.55], bladeRot: [1.15, 0, 0.35] },
      { side: 1, pos: [0.34, 0.44, -0.04], rot: [0.45, -0.35, -0.7], bladeRot: [-1.25, 0, -0.25] },
    ];
    const swayArms = [];
    for (const cfg of armConfigs) {
      const armGrp = new THREE.Group();
      armGrp.position.set(...cfg.pos);
      armGrp.rotation.set(...cfg.rot);
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.34, 7), armor);
      sleeve.position.y = -0.16;
      armGrp.add(sleeve);

      const weapon = new THREE.Group();
      weapon.position.set(0, -0.34, 0.06);
      weapon.rotation.set(...cfg.bladeRot);
      const bladeSteel = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.04, 0.032), mats.steelBlade);
      bladeSteel.position.y = 0.48;
      const bladeGlow = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.96, 0.018), energy);
      bladeGlow.position.set(0.015, 0.48, 0);
      const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.055, 0.075), mats.goldTrim);
      weapon.add(bladeSteel, bladeGlow, hilt);
      armGrp.add(weapon);

      upper.add(armGrp);
      swayArms.push({ obj: armGrp, baseX: cfg.rot[0], amp: 0.22, phase: cfg.side > 0 ? Math.PI : 0 });
    }

    leapRoot.add(upper);
    g.add(leapRoot);
    return {
      group: g,
      eyeHeight: 1.38,
      labelHeight: 2.2,
      animParts: {
        hover: [{ obj: leapRoot, baseY: 0.22, amp: 0.1, speed: 3.4 }],
        lookHead: [headPivot],
        flutter: [scarfA.segments, scarfB.segments],
        swayArms,
        spinY: [vortex],
      },
    };
  }

  /* ============================================================================
     3. 相 / 象：【遠古巨獸戰象＋馴獸象騎手】
        自然巨獸膚色＋暖白象牙＋鮮明紅藍繡金戰鞍＋頸部騎乘馴獸武士＋揚鼻拍耳＋四主題背甲奇觀！
     ============================================================================ */
  function buildElephantCreature(mats, isRed, mapId) {
    const g = new THREE.Group();
    const beast = isRed ? mats.beastRed : mats.beastBlack;
    const armor = isRed ? mats.redArmor : mats.blackArmor;
    const energy = isRed ? mats.redEnergy : mats.blackEnergy;
    const cloth = isRed ? mats.clothRed : mats.clothBlack;

    // 四條粗壯巨獸腿（踏步姿態＋黃金鐵護環）
    const legSpecs = [
      [-0.3, 0.28, 0.34, -0.14],
      [0.3, 0.28, 0.22, 0.12],
      [-0.29, 0.28, -0.34, 0.1],
      [0.29, 0.28, -0.44, -0.1],
    ];
    for (const [lx, ly, lz, tilt] of legSpecs) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.175, 0.56, 8), beast);
      leg.position.set(lx, ly, lz);
      leg.rotation.x = tilt;
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.036, 6, 12), mats.goldTrim);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.set(lx, 0.14, lz);
      g.add(leg, cuff);
    }

    const bodyRoot = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.52, 14, 12), beast);
    torso.scale.set(1.0, 0.88, 1.4);
    torso.position.set(0, 0.78, -0.04);
    // 華麗紅／藍繡金戰象披布
    const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.42, 0.84), cloth);
    blanket.position.set(0, 0.94, -0.06);
    const goldEdge = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.08, 0.88), mats.goldTrim);
    goldEdge.position.set(0, 0.74, -0.06);
    bodyRoot.add(torso, blanket, goldEdge);

    // 頸上活靈活現的「馴獸象騎手」！
    const mahout = new THREE.Group();
    mahout.position.set(0, 1.18, 0.36);
    const mBody = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.3, 7), cloth);
    const mHead = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), mats.skinHero);
    mHead.position.y = 0.22;
    const mHelm = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.18, 5), mats.goldTrim);
    mHelm.position.y = 0.32;
    const staffArm = new THREE.Group();
    staffArm.position.set(0.16, 0.08, 0.04);
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.78, 6), mats.woodOak);
    staff.position.y = 0.32;
    const sTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), energy);
    sTip.position.y = 0.72;
    staffArm.add(staff, sTip);
    staffArm.rotation.x = 0.35;
    mahout.add(mBody, mHead, mHelm, staffArm);
    bodyRoot.add(mahout);

    // 巨象頭顱、戰額護甲與發光猛獸眼
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.98, 0.58);
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 1), beast);
    const browPlate = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.38, 5), mats.goldTrim);
    browPlate.position.set(0, 0.14, 0.24);
    browPlate.rotation.x = 0.55;
    headPivot.add(head, browPlate);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.052, 6, 6), energy);
      eye.position.set(side * 0.19, 0.06, 0.26);
      headPivot.add(eye);
    }

    // 拍動大象耳
    const ears = [];
    for (const side of [-1, 1]) {
      const earPivot = new THREE.Group();
      earPivot.position.set(side * 0.31, 0.04, -0.08);
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.5, 0.4), beast);
      ear.position.set(side * 0.17, 0, -0.05);
      const earRim = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.42), mats.goldTrim);
      earRim.position.set(side * 0.18, 0.16, -0.05);
      earPivot.add(ear, earRim);
      earPivot.rotation.y = side * 0.42;
      headPivot.add(earPivot);
      ears.push(earPivot);
    }

    // 高舉捲曲擺動的活靈象鼻
    const trunkPivot = new THREE.Group();
    trunkPivot.position.set(0, -0.04, 0.28);
    const trunkCurve = new THREE.CatmullRomCurve3([v3(0, 0, 0), v3(0, -0.2, 0.24), v3(0, -0.14, 0.48), v3(0, 0.2, 0.58)]);
    trunkPivot.add(new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 14, 0.09, 8, false), beast));
    headPivot.add(trunkPivot);

    // 寫實暖白象牙（寒冰猛獁象為超長冰晶巨牙！）
    const tuskLenMul = mapId === "ice" ? 1.6 : 1.15;
    const tuskMat = mapId === "ice" ? energy : mats.boneIvory;
    for (const side of [-1, 1]) {
      const tuskCurve = new THREE.CatmullRomCurve3([
        v3(side * 0.16, -0.14, 0.18),
        v3(side * 0.27, -0.22, 0.44 * tuskLenMul),
        v3(side * 0.31, 0.15 * tuskLenMul, 0.64 * tuskLenMul),
      ]);
      headPivot.add(new THREE.Mesh(new THREE.TubeGeometry(tuskCurve, 10, 0.048, 7, false), tuskMat));
    }
    bodyRoot.add(headPivot);

    // 搖擺象尾
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.72, -0.74);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.05, 0.48, 6), beast);
    tail.position.set(0, -0.22, -0.08);
    tail.rotation.x = 0.35;
    const tuft = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), energy);
    tuft.position.set(0, -0.45, -0.16);
    tailPivot.add(tail, tuft);
    bodyRoot.add(tailPivot);

    // 四大地圖專屬背甲奇觀！
    const pulse = [];
    const spinY = [];
    if (mapId === "magma") {
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.42, 0.48, 8), mats.darkIron);
      cone.position.set(0, 1.36, -0.18);
      const lavaPool = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), energy);
      lavaPool.position.set(0, 1.62, -0.18);
      const plume = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.46, 6), energy);
      plume.position.set(0, 1.88, -0.18);
      bodyRoot.add(cone, lavaPool, plume);
      pulse.push(lavaPool, plume);
    } else if (mapId === "ice") {
      for (const [sx, sy, sz, sh] of [[0, 1.52, -0.18, 0.8], [-0.22, 1.36, -0.28, 0.56], [0.22, 1.36, -0.28, 0.56], [0, 1.32, -0.44, 0.48]]) {
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.12, sh, 5), energy);
        sp.position.set(sx, sy, sz);
        sp.rotation.z = -sx * 0.9;
        bodyRoot.add(sp);
      }
    } else if (mapId === "thunder") {
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.26, 0.78, 6), mats.goldTrim);
      spire.position.set(0, 1.52, -0.18);
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 0), energy);
      orb.position.set(0, 2.0, -0.18);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.032, 6, 18), energy);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 1.72, -0.18);
      bodyRoot.add(spire, orb, ring);
      spinY.push(orb, ring);
      pulse.push(orb);
    } else if (mapId === "ocean") {
      // 🌊 珊瑚礁尖塔＋懸浮巨型發光深海珍珠
      for (const [cx, cy, cz, ch] of [[0, 1.45, -0.2, 0.65], [-0.22, 1.34, -0.14, 0.48], [0.22, 1.34, -0.14, 0.48]]) {
        const coral = new THREE.Mesh(new THREE.ConeGeometry(0.11, ch, 6), armor);
        coral.position.set(cx, cy, cz);
        coral.rotation.z = -cx * 1.1;
        bodyRoot.add(coral);
      }
      const giantPearl = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), energy);
      giantPearl.position.set(0, 1.88, -0.18);
      bodyRoot.add(giantPearl);
      pulse.push(giantPearl);
    } else if (mapId === "cosmos") {
      // 🌌 旋轉黃金渾天星象儀＋懸浮迷你行星！
      const planet = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), energy);
      planet.position.set(0, 1.72, -0.18);
      const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.032, 6, 22), mats.goldTrim);
      ringA.position.set(0, 1.72, -0.18);
      ringA.rotation.x = 0.8;
      const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.026, 6, 20), armor);
      ringB.position.set(0, 1.72, -0.18);
      ringB.rotation.y = 0.9;
      bodyRoot.add(planet, ringA, ringB);
      spinY.push(planet, ringA, ringB);
      pulse.push(planet);
    } else {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.54, 7), mats.woodOak);
      trunk.position.set(0, 1.38, -0.18);
      trunk.rotation.z = 0.14;
      const canopy1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 1), energy);
      canopy1.scale.set(1.3, 0.65, 1.18);
      canopy1.position.set(-0.06, 1.74, -0.18);
      const canopy2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 1), armor);
      canopy2.scale.set(1.18, 0.65, 1.12);
      canopy2.position.set(0.24, 1.58, -0.04);
      bodyRoot.add(trunk, canopy1, canopy2);
      pulse.push(canopy1);
    }

    g.add(bodyRoot);
    return {
      group: g,
      eyeHeight: 1.48,
      labelHeight: 2.52,
      animParts: {
        breathe: [{ obj: bodyRoot, baseY: 0, amp: 0.04, speed: 2.2 }],
        swayBody: [bodyRoot],
        swayTrunk: [trunkPivot],
        flapEars: ears,
        swayTail: [tailPivot],
        lookHead: [headPivot],
        swayArms: [{ obj: staffArm, baseX: 0.35, amp: 0.2, phase: 0 }],
        pulse,
        spinY,
      },
    };
  }

  /* ============================================================================
     4. 傌 / 馬：【重甲長槍騎士 × 飛翼神駒 / 獨角獸 / 麒麟 / 靈鹿】
        重大突破：真正騎乘在神駿背上的「重甲長槍騎士」＋飄揚紅藍披風＋奔騰飛翼神馬！徹底告別空馬象棋！
     ============================================================================ */
  function buildHorseCreature(mats, isRed, mapId) {
    const g = new THREE.Group();
    const beast = isRed ? mats.beastRed : mats.beastBlack;
    const armor = isRed ? mats.redArmor : mats.blackArmor;
    const energy = isRed ? mats.redEnergy : mats.blackEnergy;
    const cloth = isRed ? mats.clothRed : mats.clothBlack;

    // 雙後腿強勁踏地支撐
    for (const side of [-1, 1]) {
      const hLeg = buildArticulatedLeg(beast, mats.darkIron, mats.goldTrim, 0.22, -0.26, side * 0.06);
      hLeg.hip.position.set(side * 0.17, 0.66, -0.34);
      g.add(hLeg.hip);
    }

    const bodyRoot = new THREE.Group();
    bodyRoot.position.y = 0.06;

    // 肌肉流線馬軀＋黃金鑲邊馬鎧＋紅藍馬鞍
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), beast);
    chest.position.set(0, 0.86, 0.24);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.74, 10), beast);
    barrel.rotation.x = Math.PI / 2 - 0.2;
    barrel.position.set(0, 0.78, -0.04);
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.44), cloth);
    saddle.position.set(0, 0.94, 0.0);
    const barding = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.12, 0.48), mats.goldTrim);
    barding.position.set(0, 0.85, 0.02);
    bodyRoot.add(chest, barrel, saddle, barding);

    // 凌空交替踏蹄的雙前腿（奔跑時大幅加速！）
    const pawLegs = [];
    for (const side of [-1, 1]) {
      const fLeg = buildArticulatedLeg(beast, mats.darkIron, energy, side > 0 ? -1.15 : -0.62, side > 0 ? 1.25 : 0.72, 0);
      fLeg.hip.position.set(side * 0.17, 0.84, 0.34);
      bodyRoot.add(fLeg.hip);
      pawLegs.push({ obj: fLeg.hip, baseX: side > 0 ? -1.15 : -0.62, amp: 0.32, phase: side > 0 ? 0 : Math.PI });
    }

    // ===== 馬背上的重甲衝鋒騎士 (MOUNTED KNIGHT HERO!) =====
    const rider = new THREE.Group();
    rider.position.set(0, 1.02, -0.02);
    rider.rotation.x = 0.16; // 前傾衝鋒姿勢！

    const rTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.44, 7), armor);
    rTorso.position.y = 0.22;
    const rChest = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.24), mats.goldTrim);
    rChest.position.y = 0.28;
    const rHead = new THREE.Group();
    rHead.position.y = 0.56;
    const rHelm = new THREE.Mesh(new THREE.SphereGeometry(0.145, 9, 8), mats.steelBlade);
    const rVisor = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.045, 0.16), energy);
    rVisor.position.set(0, 0, 0.09);
    const rPlume = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.26, 5), cloth);
    rPlume.position.set(0, 0.18, -0.06);
    rPlume.rotation.x = -0.45;
    rHead.add(rHelm, rVisor, rPlume);

    // 騎士身後飄揚的紅／藍絲綢大披風！
    const riderCape = buildFlutterRibbon(cloth, 0.38, 0.26, 3);
    riderCape.root.position.set(0, 0.44, -0.16);
    riderCape.root.rotation.x = 0.75;

    // 騎士右手緊握 1.75 公尺亮銀鍛鋼衝鋒騎槍（平端前指！）
    const lanceArm = new THREE.Group();
    lanceArm.position.set(0.25, 0.34, 0.06);
    lanceArm.rotation.set(1.18, 0, -0.08);
    const lanceShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.038, 1.65, 6), mats.woodOak);
    lanceShaft.position.y = 0.45;
    const lanceGuard = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 8), mats.goldTrim);
    lanceGuard.position.y = 0.05;
    const lanceTip = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.48, 4), mats.steelBlade);
    lanceTip.position.y = 1.44;
    const lanceGlow = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.35, 4), energy);
    lanceGlow.position.y = 1.48;
    // 騎士長槍下方綁著飄揚小戰旗流蘇，衝鋒更帥！
    const pennant = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.36, 0.22), cloth);
    pennant.position.set(0, 1.08, -0.12);
    lanceArm.add(lanceShaft, lanceGuard, lanceTip, lanceGlow, pennant);

    rider.add(rTorso, rChest, rHead, riderCape.root, lanceArm);
    bodyRoot.add(rider);

    // 昂揚駿馬脖頸與立體馬首
    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, 0.96, 0.32);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.21, 0.62, 8), beast);
    neck.position.set(0, 0.26, 0.08);
    neck.rotation.x = 0.32;

    const headGrp = new THREE.Group();
    headGrp.position.set(0, 0.56, 0.22);
    headGrp.rotation.x = 0.36;
    const cranium = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.3), mats.goldTrim);
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 0.32, 6), beast);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, -0.03, 0.26);
    headGrp.add(cranium, snout);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), energy);
      eye.position.set(side * 0.12, 0.04, 0.08);
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.18, 4), beast);
      ear.position.set(side * 0.09, 0.18, -0.08);
      ear.rotation.z = -side * 0.2;
      headGrp.add(eye, ear);
    }

    if (mapId === "ice" || mapId === "cosmos") {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.56, 6), energy);
      horn.position.set(0, 0.24, 0.24);
      horn.rotation.x = 0.65;
      headGrp.add(horn);
      if (mapId === "cosmos") {
        const starHalo = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.024, 6, 16), mats.goldTrim);
        starHalo.position.set(0, 0.32, 0.12);
        starHalo.rotation.x = Math.PI / 2;
        headGrp.add(starHalo);
      }
    } else if (mapId === "thunder" || mapId === "forest") {
      const ant = buildAntlerPair(energy, mapId === "forest" ? 1.05 : 0.84, 0.26);
      ant.position.set(0, 0.16, -0.04);
      headGrp.add(ant);
    } else if (mapId === "ocean") {
      // 🌊 海馬／水麒麟背鰭冠！
      for (let i = 0; i < 4; i++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.3, 0.18), energy);
        fin.position.set(0, 0.46 - i * 0.15, 0.02 - i * 0.08);
        fin.rotation.x = -0.65;
        neckPivot.add(fin);
      }
    } else {
      for (let i = 0; i < 4; i++) {
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.32, 4), energy);
        flame.position.set(0, 0.48 - i * 0.15, 0.02 - i * 0.08);
        flame.rotation.x = -0.8;
        neckPivot.add(flame);
      }
    }
    neckPivot.add(neck, headGrp);
    bodyRoot.add(neckPivot);

    // 寬大元素飛翼
    const wings = [];
    for (const side of [-1, 1]) {
      const w = buildElementalWing(armor, energy, side, mapId, 1.08);
      w.position.set(side * 0.24, 0.96, 0.08);
      bodyRoot.add(w);
      wings.push(w);
    }

    // 擺動長馬尾
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.78, -0.44);
    const tailCurve = new THREE.CatmullRomCurve3([v3(0, 0, 0), v3(0, -0.18, -0.26), v3(0, -0.48, -0.22)]);
    tailPivot.add(new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 8, 0.068, 6, false), energy));
    bodyRoot.add(tailPivot);

    g.add(bodyRoot);
    return {
      group: g,
      eyeHeight: 1.72,
      labelHeight: 2.58,
      animParts: {
        breathe: [{ obj: bodyRoot, baseY: 0.06, amp: 0.06, speed: 3.3 }],
        flapWings: wings,
        gallopLegs: pawLegs,
        swayArms: [{ obj: lanceArm, baseX: 1.18, amp: 0.12, phase: 0 }],
        lookHead: [rHead],
        nodHead: [neckPivot],
        flutter: [riderCape.segments],
        swayTail: [tailPivot],
      },
    };
  }

  /* ============================================================================
     5. 俥 / 車：【重裝木鐵元素戰車＋揮舞關刀武將＋獵獵戰旗】
        古木戰車身＋鍛鐵帶刺巨輪＋雙噴射尾焰＋車內寫實揮戟武將＋高聳紅藍大旗！
     ============================================================================ */
  function buildChariotMachine(mats, isRed, mapId) {
    const g = new THREE.Group();
    const armor = isRed ? mats.redArmor : mats.blackArmor;
    const energy = isRed ? mats.redEnergy : mats.blackEnergy;
    const cloth = isRed ? mats.clothRed : mats.clothBlack;

    const wheels = [];
    for (const side of [-1, 1]) {
      const wGrp = new THREE.Group();
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.072, 8, mapId === "ice" ? 6 : 20), mats.darkIron);
      rim.rotation.y = Math.PI / 2;
      const goldBand = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.032, 6, 16), mats.goldTrim);
      goldBand.rotation.y = Math.PI / 2;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.26, 6), energy);
      hub.rotation.z = Math.PI / 2;
      wGrp.add(rim, goldBand, hub);

      const spokeCount = mapId === "ice" ? 6 : 4;
      for (let s = 0; s < spokeCount; s++) {
        const sp = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.88, 0.065), mats.woodOak);
        sp.rotation.x = (s / spokeCount) * Math.PI;
        wGrp.add(sp);
        if (mapId === "magma") {
          const spike = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.24, 4), mats.steelBlade);
          const ang = (s / spokeCount) * Math.PI * 2;
          spike.position.set(0, Math.cos(ang) * 0.54, Math.sin(ang) * 0.54);
          spike.rotation.x = ang;
          wGrp.add(spike);
        }
      }
      wGrp.position.set(side * 0.54, 0.48, 0);
      g.add(wGrp);
      wheels.push(wGrp);
    }

    const chassisRoot = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.42, 1.14), mats.woodOak);
    hull.position.set(0, 0.5, 0);
    const ironTrim = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.12, 1.18), mats.darkIron);
    ironTrim.position.set(0, 0.68, 0);
    const frontShield = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.46, 0.14), armor);
    frontShield.position.set(0, 0.86, 0.48);
    frontShield.rotation.x = 0.22;
    chassisRoot.add(hull, ironTrim, frontShield);

    // 尾部雙噴射尾焰
    const pulse = [];
    for (const side of [-1, 1]) {
      const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.26, 8), mats.darkIron);
      exhaust.rotation.x = Math.PI / 2;
      exhaust.position.set(side * 0.24, 0.46, -0.62);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.54, 6), energy);
      flame.rotation.x = -Math.PI / 2;
      flame.position.set(side * 0.24, 0.46, -0.94);
      chassisRoot.add(exhaust, flame);
      pulse.push(flame);
    }

    // 主題兇猛車首衝角
    if (mapId === "magma") {
      for (const s of [-1, 1]) {
        const ram = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.72, 5), energy);
        ram.rotation.x = Math.PI / 2 - 0.14;
        ram.position.set(s * 0.25, 0.48, 0.8);
        chassisRoot.add(ram);
      }
    } else if (mapId === "ice") {
      const wedge = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.86, 4), energy);
      wedge.rotation.x = Math.PI / 2;
      wedge.rotation.y = Math.PI / 4;
      wedge.position.set(0, 0.5, 0.86);
      chassisRoot.add(wedge);
    } else if (mapId === "thunder") {
      const prow = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.76, 4), mats.goldTrim);
      prow.rotation.x = Math.PI / 2;
      prow.position.set(0, 0.5, 0.82);
      chassisRoot.add(prow);
      for (const s of [-1, 1]) {
        const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.72, 8), mats.darkIron);
        pylon.position.set(s * 0.34, 1.05, -0.28);
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), energy);
        orb.position.set(s * 0.34, 1.44, -0.28);
        chassisRoot.add(pylon, orb);
        pulse.push(orb);
      }
    } else {
      const prow = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.7, 6), mats.goldTrim);
      prow.rotation.x = Math.PI / 2;
      prow.position.set(0, 0.5, 0.8);
      chassisRoot.add(prow);
    }

    // 戰車內站立的「揮舞關刀大將」
    const riderBody = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.46, 8), cloth);
    riderBody.position.set(0, 0.96, 0.04);
    const riderArmor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.24), armor);
    riderArmor.position.set(0, 1.02, 0.04);
    const riderHead = new THREE.Group();
    riderHead.position.set(0, 1.32, 0.04);
    riderHead.add(
      new THREE.Mesh(new THREE.SphereGeometry(0.135, 8, 8), mats.skinHero),
      new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.24, 5), mats.goldTrim)
    );
    riderHead.children[1].position.y = 0.16;

    const spearArm = new THREE.Group();
    spearArm.position.set(0.26, 1.08, 0.12);
    spearArm.rotation.set(-0.55, 0, -0.22);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 1.44, 6), mats.woodOak);
    pole.position.y = 0.58;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 0.03), mats.steelBlade);
    blade.position.set(0.04, 1.38, 0);
    const bladeGlow = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.46, 0.04), energy);
    bladeGlow.position.set(0.1, 1.38, 0);
    spearArm.add(pole, blade, bladeGlow);
    chassisRoot.add(riderBody, riderArmor, riderHead, spearArm);

    // 車尾高聳飄揚紅／藍大戰旗！
    const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.6, 6), mats.goldTrim);
    flagPole.position.set(-0.34, 1.42, -0.44);
    const flagCloth = buildFlutterRibbon(cloth, 0.42, 0.26, 3);
    flagCloth.root.position.set(-0.34, 2.16, -0.46);
    flagCloth.root.rotation.x = 1.15;
    chassisRoot.add(flagPole, flagCloth.root);

    g.add(chassisRoot);
    return {
      group: g,
      eyeHeight: 1.42,
      labelHeight: 2.58,
      animParts: {
        breathe: [{ obj: chassisRoot, baseY: 0, amp: 0.035, speed: 6.8 }],
        spinX: wheels,
        lookHead: [riderHead],
        swayArms: [{ obj: spearArm, baseX: -0.55, amp: 0.28, phase: 0 }],
        flutter: [flagCloth.segments],
        pulse,
      },
    };
  }

  /* ============================================================================
     6. 炮 / 砲：【活體展翼元素巨龍 (LIVING ELEMENTAL DRAGON!)】
        重大突破：徹底放棄靜態砲管！改為盤踞在元素岩座上、展開雙翼拍動、張合龍顎吐息火球/冰彈的「活體元素巨龍」！
     ============================================================================ */
  function buildCannonMachine(mats, isRed, mapId) {
    const g = new THREE.Group();
    const beast = isRed ? mats.beastRed : mats.beastBlack;
    const armor = isRed ? mats.redArmor : mats.blackArmor;
    const energy = isRed ? mats.redEnergy : mats.blackEnergy;
    const cloth = isRed ? mats.clothRed : mats.clothBlack;

    // 底部天然鋸齒元素岩盤（巨龍爪緊緊扣住岩塊，零輪子／零棋子盤！）
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46, 0), mats.darkIron);
    rock.scale.set(1.25, 0.48, 1.35);
    rock.position.set(0, 0.18, -0.06);
    g.add(rock);

    const dragonRoot = new THREE.Group();
    dragonRoot.position.y = 0.22;

    // 強壯龍軀與紅藍龍背戰旗徽甲
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), beast);
    body.scale.set(0.95, 0.85, 1.45);
    body.position.set(0, 0.44, -0.06);
    const chestScale = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.45, 7), mats.goldTrim);
    chestScale.position.set(0, 0.42, 0.22);
    chestScale.rotation.x = 0.4;
    dragonRoot.add(body, chestScale);

    // 四隻銳利龍爪緊扣岩座
    for (const [cx, cz] of [[-0.32, 0.26], [0.32, 0.26], [-0.34, -0.34], [0.34, -0.34]]) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.28, 4), mats.boneIvory);
      claw.position.set(cx, 0.14, cz);
      claw.rotation.x = Math.PI / 2.6;
      dragonRoot.add(claw);
    }

    // 擺動帶刺長龍尾
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.44, -0.52);
    const tailCurve = new THREE.CatmullRomCurve3([v3(0, 0, 0), v3(0.08, -0.06, -0.36), v3(-0.08, 0.2, -0.68)]);
    tailPivot.add(new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 12, 0.085, 7, false), beast));
    const tailSpade = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), energy);
    tailSpade.position.set(-0.08, 0.24, -0.72);
    tailPivot.add(tailSpade);
    dragonRoot.add(tailPivot);

    // 寬大有力拍動的雙側巨龍翼！
    const wings = [];
    for (const side of [-1, 1]) {
      const w = buildElementalWing(cloth, energy, side, mapId, 1.18);
      w.position.set(side * 0.26, 0.66, -0.02);
      dragonRoot.add(w);
      wings.push(w);
    }

    // 昂揚 S 形龍頸 ＋ 兇猛立體龍首 ＋ 可開合吐息下顎！
    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, 0.66, 0.22);
    const neckCurve = new THREE.CatmullRomCurve3([v3(0, 0, 0), v3(0, 0.28, 0.12), v3(0, 0.56, 0.28)]);
    neckPivot.add(new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 10, 0.15, 8, false), beast));

    // 背脊元素龍棘
    for (let s = 0; s < 3; s++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.24, 4), energy);
      sp.position.set(0, 0.18 + s * 0.18, 0.02 + s * 0.06);
      sp.rotation.x = -0.6;
      neckPivot.add(sp);
    }

    const headGrp = new THREE.Group();
    headGrp.position.set(0, 0.58, 0.34);

    // 上顎龍顱＋發光龍眼＋暖白龍角＋鋒利獠牙
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.48), beast);
    skull.position.set(0, 0.1, 0.12);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.36, 4), armor);
    snout.rotation.x = Math.PI / 2;
    snout.rotation.y = Math.PI / 4;
    snout.position.set(0, 0.1, 0.48);
    headGrp.add(skull, snout);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), energy);
      eye.position.set(side * 0.19, 0.16, 0.18);
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.54, 5), mapId === "ice" || mapId === "thunder" ? energy : mats.boneIvory);
      horn.position.set(side * 0.18, 0.32, -0.14);
      horn.rotation.set(-0.98, 0, -side * 0.32);
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.16, 4), mats.boneIvory);
      fang.rotation.x = Math.PI;
      fang.position.set(side * 0.13, -0.02, 0.38);
      headGrp.add(eye, horn, fang);
    }

    // 持續隨充能呼吸張合的「可動龍下顎」！
    const lowerJaw = new THREE.Group();
    lowerJaw.position.set(0, -0.02, 0.04);
    const jawMesh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.11, 0.48), beast);
    jawMesh.position.set(0, -0.07, 0.24);
    lowerJaw.add(jawMesh);
    for (const side of [-1, 1]) {
      const lf = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.13, 4), mats.boneIvory);
      lf.position.set(side * 0.11, 0.03, 0.4);
      lowerJaw.add(lf);
    }
    headGrp.add(lowerJaw);

    // 龍口正中央懸浮蓄力的元素吐息砲彈球（星辰版加裝黑洞吸積環！）
    const breathOrb = new THREE.Mesh(
      mapId === "ice" ? new THREE.OctahedronGeometry(0.22, 0) : new THREE.SphereGeometry(0.22, 12, 10),
      energy
    );
    breathOrb.position.set(0, -0.02, 0.52);
    headGrp.add(breathOrb);
    if (mapId === "cosmos") {
      const bhRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.03, 6, 18), mats.goldTrim);
      bhRing.position.set(0, -0.02, 0.52);
      bhRing.rotation.x = Math.PI / 2 - 0.3;
      headGrp.add(bhRing);
    }

    neckPivot.add(headGrp);
    dragonRoot.add(neckPivot);
    g.add(dragonRoot);

    return {
      group: g,
      eyeHeight: 1.52,
      labelHeight: 2.48,
      animParts: {
        breathe: [{ obj: dragonRoot, baseY: 0.22, amp: 0.055, speed: 2.6 }],
        flapWings: wings,
        nodHead: [neckPivot],
        jawBite: [lowerJaw],
        swayTail: [tailPivot],
        spinY: [breathOrb],
        pulse: [breathOrb, tailSpade],
      },
    };
  }

  /* ============================================================================
     7. 兵 / 卒：【多材質突擊先鋒戰士】
        前弓後箭步＋紅藍戰袍＋亮銀長槍斜指前方 42°＋鍛鋼戰盾＋暖膚臉龐＋飄揚戰盔翎羽！
     ============================================================================ */
  function buildSoldierWarrior(mats, isRed, mapId) {
    const g = new THREE.Group();
    const armor = isRed ? mats.redArmor : mats.blackArmor;
    const energy = isRed ? mats.redEnergy : mats.blackEnergy;
    const cloth = isRed ? mats.clothRed : mats.clothBlack;

    const leftLeg = buildArticulatedLeg(mats.darkIron, mats.darkIron, mats.goldTrim, -0.52, 0.6, 0.08);
    leftLeg.hip.position.set(-0.18, 0.54, 0.14);
    const rightLeg = buildArticulatedLeg(mats.darkIron, mats.darkIron, mats.goldTrim, 0.46, 0.18, -0.1);
    rightLeg.hip.position.set(0.18, 0.54, -0.16);
    g.add(leftLeg.hip, rightLeg.hip);

    const upper = new THREE.Group();
    upper.position.set(0, 0.56, 0);
    upper.rotation.set(0.24, -0.26, 0);

    const tunic = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.5, 6), cloth);
    tunic.position.y = 0.25;
    const breastplate = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.3), armor);
    breastplate.position.y = 0.34;
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.042, 6, 12), mats.goldTrim);
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.1;
    upper.add(tunic, breastplate, belt);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.64, 0.02);
    headPivot.rotation.set(-0.18, 0.24, 0);
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 8), mats.skinHero);
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.172, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), mats.steelBlade);
    helm.position.y = 0.02;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.048, 0.16), energy);
    visor.position.set(0, 0.02, 0.09);
    headPivot.add(face, helm, visor);

    const plume = buildFlutterRibbon(cloth, 0.14, 0.22, 2);
    plume.root.position.set(0, 0.2, -0.12);
    plume.root.rotation.x = 1.08;
    headPivot.add(plume.root);

    if (mapId === "magma") {
      for (const s of [-1, 1]) {
        const h = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.24, 4), energy);
        h.position.set(s * 0.13, 0.16, 0.04);
        h.rotation.z = -s * 0.38;
        headPivot.add(h);
      }
    } else if (mapId === "ice") {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.32, 4), energy);
      sp.position.set(0, 0.25, 0);
      headPivot.add(sp);
    } else if (mapId === "thunder") {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.28, 0.26), energy);
      fin.position.set(0, 0.2, -0.02);
      headPivot.add(fin);
    } else {
      const ant = buildAntlerPair(mats.goldTrim, 0.56, 0.22);
      ant.position.set(0, 0.12, 0);
      headPivot.add(ant);
    }
    upper.add(headPivot);

    // 左臂：鮮明紅藍紋章＋亮銀鍛鋼鑲邊戰盾
    const shieldArm = new THREE.Group();
    shieldArm.position.set(-0.34, 0.44, 0.18);
    const shieldSides = mapId === "ice" ? 4 : mapId === "thunder" ? 12 : 6;
    const shieldBody = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.25, 0.075, shieldSides), cloth);
    shieldBody.rotation.x = Math.PI / 2;
    const shieldRim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.042, 6, shieldSides), mats.steelBlade);
    const boss = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), energy);
    boss.position.set(0, 0, 0.06);
    shieldArm.add(shieldBody, shieldRim, boss);
    upper.add(shieldArm);

    // 右臂：斜指前方 42° 蓄勢待刺的古木長桿＋鍛鋼發光槍頭！
    const spearArm = new THREE.Group();
    spearArm.position.set(0.32, 0.42, 0.06);
    spearArm.rotation.set(0.84, 0.12, -0.18);
    const rArmMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.06, 0.3, 6), armor);
    rArmMesh.position.y = -0.12;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, 1.56, 6), mats.woodOak);
    shaft.position.y = 0.24;
    const tipSteel = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.44, 4), mats.steelBlade);
    tipSteel.position.y = 1.16;
    const tipGlow = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), energy);
    tipGlow.position.y = 1.02;
    spearArm.add(rArmMesh, shaft, tipSteel, tipGlow);
    upper.add(spearArm);

    g.add(upper);
    return {
      group: g,
      eyeHeight: 1.32,
      labelHeight: 2.15,
      animParts: {
        breathe: [{ obj: upper, baseY: 0.56, amp: 0.042, speed: 3.1 }],
        lookHead: [headPivot],
        flutter: [plume.segments],
        swayArms: [
          { obj: spearArm, baseX: 0.84, amp: 0.14, phase: 0 },
          { obj: shieldArm, baseX: 0, amp: 0.1, phase: 1.4 },
        ],
        pulse: [tipGlow],
      },
    };
  }

  /**
   * 3D 即場戰鬥狀態特效附件（元素聖盾光罩 / 極冰封凍巨冰塊 / Lv.2 覺醒王冠 / Lv.3 無雙霸主烈焰環！）
   */
  function buildStatusOverlays(labelHeight) {
    const shieldBubble = new THREE.Group();
    const dome = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.16, 1),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.52 })
    );
    dome.position.y = 1.12;
    const innerShell = new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.15, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    innerShell.position.y = 1.12;
    const beltRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.22, 0.045, 6, 24),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.85 })
    );
    beltRing.rotation.x = Math.PI / 2;
    beltRing.position.y = 1.12;
    shieldBubble.add(dome, innerShell, beltRing);
    shieldBubble.visible = false;

    const iceBlock = new THREE.Group();
    const blockMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.56, 2.25, 1.56),
      new THREE.MeshPhysicalMaterial({
        color: 0xbae6fd,
        emissive: new THREE.Color(0x0284c7),
        emissiveIntensity: 0.34,
        roughness: 0.08,
        metalness: 0.1,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.56,
      })
    );
    blockMesh.position.y = 1.12;
    blockMesh.rotation.y = 0.25;
    iceBlock.add(blockMesh);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const sp = new THREE.Mesh(
        new THREE.ConeGeometry(0.24, 1.12, 5),
        new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.78 })
      );
      sp.position.set(Math.cos(a) * 0.76, 0.55, Math.sin(a) * 0.76);
      sp.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4);
      iceBlock.add(sp);
    }
    iceBlock.visible = false;

    const awakenedCrown = new THREE.Group();
    awakenedCrown.position.y = labelHeight + 0.14;
    const crownRing = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.044, 8, 24), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
    crownRing.rotation.x = Math.PI / 2;
    awakenedCrown.add(crownRing);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.115, 0), new THREE.MeshBasicMaterial({ color: 0xc084fc }));
      gem.position.set(Math.cos(a) * 0.58, 0.1, Math.sin(a) * 0.58);
      awakenedCrown.add(gem);
    }
    awakenedCrown.visible = false;

    // Lv.3 無雙霸主專屬烈焰光環（環繞英雄身體旋轉升騰！）
    const overlordAura = new THREE.Group();
    const oRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.05, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.85 })
    );
    oRing.rotation.x = Math.PI / 2 - 0.25;
    oRing.position.y = 0.95;
    const oRing2 = new THREE.Mesh(
      new THREE.TorusGeometry(0.88, 0.04, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.85 })
    );
    oRing2.rotation.x = Math.PI / 2 + 0.25;
    oRing2.position.y = 1.15;
    overlordAura.add(oRing, oRing2);
    overlordAura.visible = false;

    return { shieldBubble, iceBlock, awakenedCrown, overlordAura };
  }

  function createPieceMesh(piece, mats, mapId = "magma") {
    const isRed = piece.faction === "red";
    const root = new THREE.Group();

    let built;
    switch (piece.type) {
      case "K": built = buildKingCharacter(mats, isRed, mapId); break;
      case "A": built = buildAdvisorCharacter(mats, isRed, mapId); break;
      case "B": built = buildElephantCreature(mats, isRed, mapId); break;
      case "N": built = buildHorseCreature(mats, isRed, mapId); break;
      case "R": built = buildChariotMachine(mats, isRed, mapId); break;
      case "C": built = buildCannonMachine(mats, isRed, mapId); break;
      default:  built = buildSoldierWarrior(mats, isRed, mapId); break;
    }

    // 極簡肩側陣營菱晶＋方向箭尖（徹底無圓盤底座！）
    const indicator = buildFactionIndicator(mats, isRed, built.eyeHeight * 0.92);
    root.add(indicator.group);

    const bodyGroup = built.group;
    bodyGroup.scale.setScalar(1.16);
    bodyGroup.rotation.y = isRed ? Math.PI : 0;
    bodyGroup.traverse((m) => {
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
    root.add(bodyGroup);

    const overlays = buildStatusOverlays(built.labelHeight * 1.12);
    root.add(overlays.shieldBubble, overlays.iceBlock, overlays.awakenedCrown, overlays.overlordAura);

    const spriteMat = mats.getEmblemMaterial(piece.name, piece.faction);
    const labelSprite = new THREE.Sprite(spriteMat);
    labelSprite.scale.set(0.76, 0.76, 1);
    labelSprite.position.set(0, built.labelHeight * 1.16, 0);
    labelSprite.visible = false;
    root.add(labelSprite);

    const selectRing = new THREE.Mesh(
      new THREE.RingGeometry(0.86, 1.04, 4), // 菱形戰術選框（非棋子圓環）
      new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
    );
    selectRing.rotation.x = -Math.PI / 2;
    selectRing.position.y = 0.06;
    selectRing.visible = false;
    root.add(selectRing);

    // 每個英雄自帶「環繞升騰的元素靈光微粒」(讓所有角色近看都活靈生動、散發強大氣場！)
    const auraMotes = [];
    const moteCount = piece.type === "K" || piece.type === "C" ? 5 : piece.type === "P" ? 2 : 3;
    const moteMat = new THREE.MeshBasicMaterial({
      color: isRed ? mats.redAuraHex : mats.blackAuraHex,
      transparent: true,
      opacity: 0.88,
    });
    const moteGeo = new THREE.OctahedronGeometry(0.055, 0);
    for (let i = 0; i < moteCount; i++) {
      const m = new THREE.Mesh(moteGeo, moteMat);
      m.userData = {
        ang: (i / moteCount) * Math.PI * 2,
        rad: 0.52 + (i % 2) * 0.24,
        speed: 1.6 + (i % 3) * 0.45,
        hOffset: (i / moteCount) * 1.4,
      };
      root.add(m);
      auraMotes.push(m);
    }

    root.userData = {
      pieceId: piece.id,
      faction: piece.faction,
      type: piece.type,
      name: piece.name,
      eyeHeight: built.eyeHeight * 1.14,
      labelHeight: built.labelHeight * 1.14,
      bodyGroup,
      factionCrystal: indicator.crystal,
      auraMotes,
      labelSprite,
      selectRing,
      shieldBubble: overlays.shieldBubble,
      iceBlock: overlays.iceBlock,
      awakenedCrown: overlays.awakenedCrown,
      overlordAura: overlays.overlordAura,
      isFrozen: !!piece.frozenTurns,
      level: piece.level || 1,
      animParts: built.animParts,
      phaseOffset: Math.random() * Math.PI * 2,
    };
    applyPieceStatus(root, piece);
    tagPieceId(root, piece.id);
    return root;
  }

  /**
   * 同步更新角色的 3D 狀態與英雄等級進化體型 (Lv.1 / Lv.2 覺醒 / Lv.3 無雙霸主!)
   */
  function applyPieceStatus(mesh, piece) {
    if (!mesh || !mesh.userData || !piece) return;
    const ud = mesh.userData;
    const lv = piece.level || 1;
    ud.level = lv;
    if (ud.shieldBubble) ud.shieldBubble.visible = !!piece.shielded;
    if (ud.iceBlock) ud.iceBlock.visible = piece.frozenTurns > 0;
    if (ud.awakenedCrown) ud.awakenedCrown.visible = !!piece.awakened || lv >= 2;
    if (ud.overlordAura) ud.overlordAura.visible = lv >= 3;
    if (ud.bodyGroup) {
      const targetScale = lv >= 3 ? 1.34 : lv === 2 ? 1.24 : 1.16;
      ud.bodyGroup.scale.setScalar(targetScale);
    }
    ud.isFrozen = piece.frozenTurns > 0;
  }

  /**
   * 活靈活現的逐幀英雄動作（移動時自動切換為高速奔跑／踏蹄／狂拍雙翼／大張龍顎衝鋒！）
   */
  function updatePieceAnimation(mesh, elapsed, dt, isSelected = false, isMoving = false) {
    const ud = mesh.userData;
    const p = ud.animParts;
    const ph = ud.phaseOffset || 0;
    const moveBoost = isMoving ? 2.8 : isSelected ? 1.5 : 1.0;

    if (ud.factionCrystal) {
      ud.factionCrystal.rotation.y += dt * 2.2;
      ud.factionCrystal.position.y = ud.eyeHeight * 0.85 + Math.sin(elapsed * 3.0 + ph) * 0.08;
    }
    if (ud.shieldBubble && ud.shieldBubble.visible) {
      ud.shieldBubble.rotation.y += dt * 1.4;
      ud.shieldBubble.scale.setScalar(1 + Math.sin(elapsed * 4 + ph) * 0.035);
    }
    if (ud.awakenedCrown && ud.awakenedCrown.visible) {
      ud.awakenedCrown.rotation.y += dt * 2.4;
      ud.awakenedCrown.position.y = ud.labelHeight + 0.1 + Math.sin(elapsed * 3.5 + ph) * 0.08;
    }
    if (ud.overlordAura && ud.overlordAura.visible) {
      ud.overlordAura.rotation.y -= dt * 3.2;
    }
    if (ud.auraMotes && !ud.isFrozen) {
      for (const m of ud.auraMotes) {
        const md = m.userData;
        md.ang += dt * md.speed * (isMoving ? 2.2 : 1.0);
        const rise = ((elapsed * 0.55 + md.hOffset) % 1.55) + 0.25;
        m.position.set(Math.cos(md.ang) * md.rad, rise, Math.sin(md.ang) * md.rad);
        m.rotation.y += dt * 4.5;
        m.scale.setScalar(0.65 + Math.sin(rise * 2.0) * 0.45);
      }
    }

    if (p && !ud.isFrozen) {
      if (p.hover) {
        p.hover.forEach((h) => {
          h.obj.position.y = h.baseY + Math.sin(elapsed * h.speed * (isMoving ? 1.6 : 1) + ph) * h.amp;
        });
      }
      if (p.breathe) {
        p.breathe.forEach((b) => {
          b.obj.position.y = b.baseY + Math.sin(elapsed * b.speed * moveBoost + ph) * b.amp;
        });
      }
      if (p.lookHead) {
        const yaw = Math.sin(elapsed * 1.4 + ph) * 0.25;
        p.lookHead.forEach((hd) => (hd.rotation.y = yaw));
      }
      if (p.nodHead) {
        const nod = Math.sin(elapsed * 2.2 * moveBoost + ph) * 0.15;
        p.nodHead.forEach((nk) => (nk.rotation.x = nod));
      }
      if (p.swayBody) {
        const roll = Math.sin(elapsed * 1.9 * moveBoost + ph) * (isMoving ? 0.12 : 0.06);
        p.swayBody.forEach((bd) => (bd.rotation.z = roll));
      }
      if (p.flutter) {
        p.flutter.forEach((segs) => {
          segs.forEach((seg, idx) => {
            seg.rotation.x = 0.1 + Math.sin(elapsed * 5.6 * (isMoving ? 1.8 : 1) + ph - idx * 0.85) * (0.15 + idx * 0.07);
          });
        });
      }
      if (p.flapWings) {
        const flap = Math.sin(elapsed * 4.4 * moveBoost + ph) * (isMoving ? 0.55 : 0.34);
        p.flapWings.forEach((w, idx) => (w.rotation.z = (idx === 0 ? 1 : -1) * flap));
      }
      if (p.gallopLegs) {
        p.gallopLegs.forEach((leg) => {
          leg.obj.rotation.x = leg.baseX + Math.sin(elapsed * 4.2 * moveBoost + ph + leg.phase) * (isMoving ? leg.amp * 1.6 : leg.amp);
        });
      }
      if (p.flapEars) {
        const fl = Math.sin(elapsed * 2.6 + ph) * 0.22;
        p.flapEars.forEach((e, idx) => (e.rotation.y = (idx === 0 ? -0.42 : 0.42) + (idx === 0 ? fl : -fl)));
      }
      if (p.swayTrunk) {
        const sway = Math.sin(elapsed * 2.6 * (isMoving ? 1.6 : 1) + ph) * 0.24;
        p.swayTrunk.forEach((tr) => (tr.rotation.x = sway));
      }
      if (p.jawBite) {
        const bite = isMoving ? 0.44 : 0.12 + (Math.sin(elapsed * 3.1 + ph) * 0.5 + 0.5) * 0.26;
        p.jawBite.forEach((jw) => (jw.rotation.x = bite));
      }
      if (p.swayTail) {
        const sw = Math.sin(elapsed * 4.6 * moveBoost + ph) * 0.3;
        p.swayTail.forEach((tl) => (tl.rotation.y = sw));
      }
      if (p.swayArms) {
        p.swayArms.forEach((arm) => {
          arm.obj.rotation.x = arm.baseX + Math.sin(elapsed * 3.4 * moveBoost + ph + arm.phase) * arm.amp;
        });
      }
      if (p.spinZ) p.spinZ.forEach((r) => (r.rotation.z += dt * 1.5));
      if (p.spinY) p.spinY.forEach((r) => (r.rotation.y += dt * 2.1));
      if (p.spinX) p.spinX.forEach((w) => (w.rotation.x += dt * (isMoving ? 11.5 : isSelected ? 4.0 : 0.9)));
      if (p.pulse) {
        const s = 1 + Math.sin(elapsed * 4.8 + ph) * 0.13;
        p.pulse.forEach((o) => o.scale.setScalar(s));
      }
    }

    if (ud.selectRing) {
      ud.selectRing.visible = isSelected;
      if (isSelected) {
        ud.selectRing.rotation.z += dt * 1.6;
        const sc = 1 + Math.sin(elapsed * 6.8) * 0.08;
        ud.selectRing.scale.set(sc, sc, 1);
      }
    }
    if (ud.bodyGroup && !isMoving) {
      const targetLift = isSelected && !ud.isFrozen ? 0.18 : 0;
      ud.bodyGroup.position.y += (targetLift - ud.bodyGroup.position.y) * Math.min(1, dt * 10);
    }
  }

  global.ChronoArt = global.ChronoArt || {};
  global.ChronoArt.PieceModels = {
    createPieceMesh,
    applyPieceStatus,
    updatePieceAnimation,
  };
})(window);
