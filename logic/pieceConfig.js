/**
 * 遊戲邏輯分支：純正 9×10 中國象棋規格、四大可選元素地圖主題與各主題專屬角色稱號
 * 暴露於 window.ChronoLogic.Config
 */
(function (global) {
  const BOARD_COLS = 9; // x: 0..8
  const BOARD_ROWS = 10; // y: 0..9

  const FACTIONS = {
    RED: "red",
    BLACK: "black",
  };

  // 四大可選主題地圖（每張地圖同時改變場景、棋盤與全 32 尊棋子的專屬 3D 元素建模！）
  const MAPS = {
    magma: {
      id: "magma",
      icon: "🔥",
      name: "熾焰熔岩煉獄",
      shortName: "熔岩煉獄",
      accentHex: "#f97316",
      redFactionName: "赤炎烈陽軍",
      blackFactionName: "冥火黑曜軍",
      desc: "滾燙火山口與流動岩漿楚河，全體角色化身為熔岩火角、炎翼戰馬與火山巨象！",
    },
    ice: {
      id: "ice",
      icon: "❄️",
      name: "極境寒冰聖域",
      shortName: "寒冰聖域",
      accentHex: "#38bdf8",
      redFactionName: "緋晶霜焰軍",
      blackFactionName: "極夜玄冰軍",
      desc: "極光映照的晶透冰川峽谷與冰裂河界，全體角色化身為冰晶天馬、霜牙猛獁與寒霜冰砲！",
    },
    thunder: {
      id: "thunder",
      icon: "⚡",
      name: "紫雷天宮星穹",
      shortName: "紫雷天宮",
      accentHex: "#c084fc",
      redFactionName: "赤雷金凰軍",
      blackFactionName: "紫霄冥雷軍",
      desc: "電閃雷鳴的浮空天宮與高壓雷河，全體角色配備雷公連鼓環、閃電麒麟與奔雷戰車！",
    },
    forest: {
      id: "forest",
      icon: "🌿",
      name: "翡翠靈森秘境",
      shortName: "翡翠靈森",
      accentHex: "#34d399",
      redFactionName: "緋櫻靈木軍",
      blackFactionName: "幽翠古森軍",
      desc: "螢火漫舞的古樹翡翠秘境與蓮華靈溪，全體角色化身為森靈神鹿、背樹古象與靈花神砲！",
    },
    ocean: {
      id: "ocean",
      icon: "🌊",
      name: "滄溟深海龍宮",
      shortName: "深海龍宮",
      accentHex: "#06b6d4",
      redFactionName: "赤珊瑚海神軍",
      blackFactionName: "深淵玄鯨軍",
      desc: "魔鬼魚游弋的珊瑚海底龍宮與發光水母川流，全體角色化身為三叉海皇、海馬騎士與深海巨龍！",
    },
    cosmos: {
      id: "cosmos",
      icon: "🌌",
      name: "星辰虛空神殿",
      shortName: "星辰虛空",
      accentHex: "#e879f9",
      redFactionName: "曜陽星皇軍",
      blackFactionName: "虛空暗星軍",
      desc: "光環行星與星象巨輪環繞的銀河神殿，全體角色化身為環星神帝、彗星天馬與噬星虛空龍！",
    },
  };

  // 每張地圖對應不同角色建模稱號
  const THEMED_TITLES = {
    magma: {
      K: { red: "熾焰炎帝", black: "冥火魔君" },
      A: { red: "烈焰雙刃衛", black: "黑曜獄劍士" },
      B: { red: "火山熔岩巨象", black: "冥焰黑曜猛象" },
      N: { red: "赤炎夢魘天馬", black: "冥火炎翼龍駒" },
      R: { red: "煉獄火輪戰車", black: "黑曜焚城戰車" },
      C: { red: "爆炎熔核巨砲", black: "冥火岩漿重砲" },
      P: { red: "赤焰火戟先鋒", black: "黑曜獄卒武士" },
    },
    ice: {
      K: { red: "緋晶冰皇", black: "極夜霜王" },
      A: { red: "紅晶霜刃衛", black: "寒月雙劍士" },
      B: { red: "緋霜冰牙猛獁", black: "極地玄冰猛獁" },
      N: { red: "霜晶飛翼天馬", black: "冰川星翼駿馬" },
      R: { red: "破冰晶輪戰車", black: "極寒霜鋒戰車" },
      C: { red: "緋霜寒晶重砲", black: "冰川暴雪巨砲" },
      P: { red: "霜晶冰矛先鋒", black: "寒鋒冰盾武士" },
    },
    thunder: {
      K: { red: "赤雷天帝", black: "紫霄雷尊" },
      A: { red: "熾雷雙戟衛", black: "幽雷劍護法" },
      B: { red: "金雷天塔神象", black: "紫電狂雷巨象" },
      N: { red: "奔雷金角麒麟", black: "紫霄電翼天馬" },
      R: { red: "轟雷疾風戰車", black: "雷霆破軍戰車" },
      C: { red: "天雷聚能星砲", black: "紫電雷球巨砲" },
      P: { red: "赤電雷矛先鋒", black: "紫雷玄甲鐵衛" },
    },
    forest: {
      K: { red: "緋櫻花神帝", black: "古森翡翠君" },
      A: { red: "櫻刃靈護衛", black: "翠葉雙刀士" },
      B: { red: "神櫻古樹巨象", black: "青苔森靈巨象" },
      N: { red: "緋花九色靈鹿", black: "幽翠枝角神鹿" },
      R: { red: "繁花藤木戰車", black: "古木荊棘戰車" },
      C: { red: "櫻焰靈花神龍", black: "古根螢晶巨龍" },
      P: { red: "緋葉長槍精衛", black: "翠甲木盾先鋒" },
    },
    ocean: {
      K: { red: "赤珊海神皇", black: "深淵滄溟龍王" },
      A: { red: "潮汐雙鰭刺客", black: "幽海暗流劍客" },
      B: { red: "珊瑚礁巨鯨象", black: "深淵玄殼海象" },
      N: { red: "赤浪海馬騎士", black: "玄濤飛鰭龍騎" },
      R: { red: "破浪巨鯊戰車", black: "深海鯨骨戰車" },
      C: { red: "赤潮滄海蛟龍", black: "深淵水瀑冥龍" },
      P: { red: "珊瑚三叉戟衛", black: "深海貝盾先鋒" },
    },
    cosmos: {
      K: { red: "曜陽星穹神帝", black: "虛空黑洞魔皇" },
      A: { red: "星刃幻影刺客", black: "暗物質雙刀使" },
      B: { red: "渾天星儀巨象", black: "虛空星核巨獸" },
      N: { red: "赤彗星翼騎士", black: "暗星天馬龍騎" },
      R: { red: "太陽星環戰車", black: "引力曲速戰車" },
      C: { red: "恆星耀斑巨龍", black: "噬星虛空冥龍" },
      P: { red: "星芒光槍先鋒", black: "虛空星盾衛士" },
    },
  };

  // 戰場動態元素神符（踏入即可搶奪增益！）
  const RELIC_TYPES = {
    fury:   { id: "fury",   icon: "🔥", name: "狂暴戰印", colorHex: "#f97316", desc: "立即獲得 +45 元素戰意，加速釋放大招！" },
    shield: { id: "shield", icon: "🛡️", name: "聖盾靈珠", colorHex: "#38bdf8", desc: "立即為該角色套上元素聖盾，抵擋一次致命擊殺！" },
    swift:  { id: "swift",  icon: "⚡", name: "疾風神靴", colorHex: "#fde047", desc: "立刻觸發【免費再動一回合】，展開連續突擊！" },
    ascend: { id: "ascend", icon: "👑", name: "覺醒神印", colorHex: "#c084fc", desc: "角色覺醒升階！解鎖額外四方斜步與閃耀皇冠氣場！" },
  };

  // 主動元素奧義技能（消耗元素戰意值施放）
  const SKILLS = {
    overdrive: {
      id: "overdrive",
      hotkey: "Q",
      icon: "⚡",
      name: "疾風再動",
      cost: 35,
      desc: "強化本回合：走完這一步後立刻免費再行動一次（可連續雙殺或打完撤退）！",
    },
    shield: {
      id: "shield",
      hotkey: "W",
      icon: "🛡️",
      name: "元素聖盾",
      cost: 40,
      desc: "點選己方任一角色套上 3D 元素護盾，可完全抵擋敵方一次致命擊殺並彈回敵軍！",
    },
    map_ult: {
      magma: {
        id: "magma_meteor",
        hotkey: "E",
        icon: "☄️",
        name: "天降隕石",
        cost: 60,
        desc: "【熔岩專屬大招】鎖定場上任一敵方非主帥角色，召喚巨型火隕石從天而降直接轟殺（若對方有護盾則擊破護盾）！",
      },
      ice: {
        id: "ice_freeze",
        hotkey: "E",
        icon: "❄️",
        name: "極冰封凍",
        cost: 55,
        desc: "【寒冰專屬大招】鎖定場上任一敵方非主帥角色，將其冰封於巨型冰塊中 2 回合完全無法行動！",
      },
      thunder: {
        id: "thunder_swap",
        hotkey: "E",
        icon: "⚡",
        name: "雷霆換位",
        cost: 50,
        desc: "【紫雷專屬大招】任選兩名己方非主帥角色，以紫電瞬間互換位置發動奇襲絕殺！",
      },
      forest: {
        id: "forest_revive",
        hotkey: "E",
        icon: "🌿",
        name: "萬木復甦",
        cost: 60,
        sub: "復活最強陣亡大將",
        desc: "【靈森專屬大招】從陣亡名單中復活我方最強戰損大將，直接召喚降臨於己方半場任一空位！",
      },
      ocean: {
        id: "ocean_tsunami",
        hotkey: "E",
        icon: "🌊",
        name: "怒海狂濤",
        cost: 55,
        sub: "整列敵軍擊退並冰封",
        desc: "【深海專屬大招】鎖定任一敵方縱列召喚巨型海嘯狂濤，將整列敵方非主帥大將強行擊退一格、破盾並冰凍領頭敵軍！",
      },
      cosmos: {
        id: "cosmos_singularity",
        hotkey: "E",
        icon: "🌌",
        name: "黑洞坍縮",
        cost: 60,
        sub: "黑洞破盾並凍結周圍敵軍",
        desc: "【星辰專屬大招】在敵軍陣地召喚旋轉 3D 黑洞奇點，擊碎護盾並凍結目標及相鄰敵軍 1 回合，同時虹吸敵方 20 點戰意！",
      },
    },
    // [Q] 動態輪換「突襲／機動」技能池（施放後自動換上新招，亦可按 [R] 立即變換！）
    q_pool: {
      overdrive: {
        id: "overdrive",
        slot: "q",
        icon: "⚡",
        name: "疾風再動",
        cost: 35,
        sub: "落子後連續再動一回合",
        desc: "強化本回合：走完這一步後立刻免費再行動一次，展開連殺或打完撤退！",
      },
      blink_step: {
        id: "blink_step",
        slot: "q",
        icon: "💨",
        name: "影步閃現",
        cost: 35,
        sub: "友軍瞬移至 2 格內空位",
        desc: "任選己方非主帥英雄，無視一切障礙與楚河直接瞬移至周圍 2 格內任一空位！",
      },
      battle_cry: {
        id: "battle_cry",
        slot: "q",
        icon: "👑",
        name: "戰吼覺醒",
        cost: 40,
        sub: "友軍直接進化 Lv.2/Lv.3",
        desc: "指定己方一名非主帥英雄當場升階進化（解鎖四向斜步，升至 Lv.3 再贈霸主聖盾）！",
      },
      shock_push: {
        id: "shock_push",
        slot: "q",
        icon: "💥",
        name: "震盪擊退",
        cost: 30,
        sub: "擊退敵將一格並破除聖盾",
        desc: "轟擊任一敵方非主帥單位將其向後擊退一格並震碎護盾（若背後受阻則額外暈眩 1 回合）！",
      },
    },
    // [W] 動態輪換「防禦／控場」技能池（施放後自動換上新招，亦可按 [R] 立即變換！）
    w_pool: {
      shield: {
        id: "shield",
        slot: "w",
        icon: "🛡️",
        name: "元素聖盾",
        cost: 35,
        sub: "擋下致命擊殺並反彈敵軍",
        desc: "為己方任一英雄套上 3D 六角護盾球，完全擋下敵方一次致命擊殺並彈回攻擊者！",
      },
      gravity_bind: {
        id: "gravity_bind",
        slot: "w",
        icon: "⛓️",
        name: "禁錮鎖鏈",
        cost: 35,
        sub: "鎖住敵將 1 回合無法移動",
        desc: "召喚金色元素鎖鏈困住任一敵方非主帥主力，使其下 1 回合完全無法行動！",
      },
      summon_portal: {
        id: "summon_portal",
        slot: "w",
        icon: "🌀",
        name: "裂隙重開",
        cost: 25,
        sub: "重整雙向傳送門並回戰意",
        desc: "於戰場中路立刻重新開啟一對 3D 雙向空間傳送門，並返還 +10 點戰意值！",
      },
      relic_rain: {
        id: "relic_rain",
        slot: "w",
        icon: "💎",
        name: "神符天降",
        cost: 30,
        sub: "戰場立刻降下 2 枚神符",
        desc: "召喚 2 枚全新發光元素神符墜落戰場中路，搶奪戰意、聖盾、再動或覺醒！",
      },
    },
  };

  // 🃏 Roguelite 三選一「元素天賦祝福卡牌」（永久改變軍團走法與戰術流派！）
  const BLESSING_CARDS = [
    {
      id: "phantom_horse",
      icon: "🐎",
      name: "神馬破陣",
      rarity: "legendary",
      tag: "騎兵流派",
      desc: "己方所有【飛翼騎士馬】完全無視「蹩馬腿」，可自由騰空躍過任何障礙突襲！",
    },
    {
      id: "vanguard_dash",
      icon: "⚔️",
      name: "先鋒疾行",
      rarity: "epic",
      tag: "步兵突擊",
      desc: "己方所有【先鋒戰士】解鎖「前衝兩格」與「斜前突刺」，小兵瞬間化身破陣尖刀！",
    },
    {
      id: "bloodlust_ascend",
      icon: "👑",
      name: "嗜血狂戰",
      rarity: "legendary",
      tag: "霸主養成",
      desc: "己方英雄首殺即立刻進化並獲贈【3D 元素聖盾】，且每次擊殺額外獲得 +15 戰意！",
    },
    {
      id: "splash_frost",
      icon: "❄️",
      name: "震盪冰裂",
      rarity: "epic",
      tag: "控場冰封",
      desc: "每次擊殺敵軍時，衝擊波會額外將 1 名鄰近的敵方非主帥大將【冰封 1 回合】！",
    },
    {
      id: "fortress_aegis",
      icon: "🛡️",
      name: "神域庇護",
      rarity: "rare",
      tag: "防禦反打",
      repeatable: true,
      desc: "立即為場上 2 名未持盾的己方主力英雄套上【3D 元素聖盾】，擋殺反彈敵軍！",
    },
    {
      id: "fury_surge",
      icon: "🔥",
      name: "戰意狂湧",
      rarity: "epic",
      tag: "奧義連發",
      desc: "立刻獲得 +55 元素戰意值，且本局所有 [Q/W/E] 奧義消耗永久減少 15 點！",
    },
    {
      id: "portal_master",
      icon: "🌀",
      name: "空間主宰",
      rarity: "legendary",
      tag: "傳送奇襲",
      repeatable: true,
      desc: "立刻重整開啟【3D 雙向空間傳送門】；己方英雄踩門瞬移時額外獲得 +25 戰意與元素聖盾！",
    },
    {
      id: "dragon_overdrive",
      icon: "🐉",
      name: "龍息狂潮",
      rarity: "epic",
      tag: "巨龍砲陣",
      desc: "己方【活體元素巨龍（炮/砲）】解鎖四向斜步機動，且每次龍息吃子額外 +25 戰意！",
    },
  ];

  const PIECE_TYPES = {
    K: {
      code: "K",
      redName: "帥",
      blackName: "將",
      value: 10000,
      role: "統帥核心",
      rule: "於己方九宮格內直橫走一格；紅帥與黑將不可在同一縱線無阻擋直視（王不見王）。",
    },
    A: {
      code: "A",
      redName: "仕",
      blackName: "士",
      value: 220,
      role: "雙刃護衛",
      rule: "於己方九宮格內沿斜線走一格，貼身護衛主帥。",
    },
    B: {
      code: "B",
      redName: "相",
      blackName: "象",
      value: 240,
      role: "重甲巨象",
      rule: "走「田」字對角（兩格斜線），不可渡過楚河漢界；田字中心（象眼）有子時受阻。",
    },
    N: {
      code: "N",
      redName: "傌",
      blackName: "馬",
      value: 460,
      role: "神翼天馬",
      rule: "走「日」字（先直一格再斜一格）；前進方向緊鄰格有子則「蹩馬腿」無法跳躍。",
    },
    R: {
      code: "R",
      redName: "俥",
      blackName: "車",
      value: 960,
      role: "重裝戰車",
      rule: "橫豎直線任意格數高速衝鋒，無阻擋即可正面撞碎敵人。",
    },
    C: {
      code: "C",
      redName: "炮",
      blackName: "砲",
      value: 520,
      role: "元素重砲",
      rule: "不吃子時橫豎直線滑行；吃子時必須與目標之間隔恰好一顆棋子（翻山轟擊）。",
    },
    P: {
      code: "P",
      redName: "兵",
      blackName: "卒",
      value: 130,
      role: "先鋒戰士",
      rule: "過河前每次只能向前一步；渡過楚河漢界後可向前、向左或向右移動，永不後退。",
    },
  };

  const BOARD_MODES = {
    standard: {
      id: "standard",
      name: "標準象棋對決",
      shortName: "標準象棋",
      desc: "經典 32 子完整開局，原汁原味中國象棋結合炫酷元素角色與第一人稱出擊！",
    },
    rapid_clash: {
      id: "rapid_clash",
      name: "急戰中盤開局",
      shortName: "急戰中盤",
      desc: "雙方中炮與馬兵已搶佔要道，開局即刻展開激烈對殺與第一人稱處決！",
    },
    classic_endgame: {
      id: "classic_endgame",
      name: "精銳攻殺殘局",
      shortName: "精銳殘局",
      desc: "雙車馬炮短兵相接，步步殺機，享受一擊破陣絕殺的爽感！",
    },
  };

  const AI_DIFFICULTIES = {
    novice: { id: "novice", name: "見習棋士", depth: 1, randomness: 70, desc: "輕鬆體驗各地圖建模與第一人稱出擊" },
    master: { id: "master", name: "戰場宗師", depth: 2, randomness: 16, desc: "攻守均衡，善於奇襲與翻山打砲" },
    grandmaster: { id: "grandmaster", name: "神域棋聖", depth: 3, randomness: 4, desc: "三層深度算路與凌厲殺著，極富挑戰" },
  };

  function getPieceTitle(type, faction, mapId = "magma") {
    const mapTitles = THEMED_TITLES[mapId] || THEMED_TITLES.magma;
    const entry = mapTitles[type] || mapTitles.P;
    return faction === FACTIONS.RED ? entry.red : entry.black;
  }

  function buildInitialPieces(boardMode = "standard", mapId = "magma") {
    const pieces = [];
    let seq = 1;
    function add(faction, type, x, y) {
      const def = PIECE_TYPES[type];
      pieces.push({
        id: `${faction}_${type}_${seq++}`,
        type,
        faction,
        name: faction === FACTIONS.RED ? def.redName : def.blackName,
        title: getPieceTitle(type, faction, mapId),
        x,
        y,
        alive: true,
        level: 1,
        shielded: false,
        frozenTurns: 0,
        awakened: false,
        moveCount: 0,
        captures: 0,
      });
    }

    if (boardMode === "classic_endgame") {
      add(FACTIONS.BLACK, "K", 4, 0);
      add(FACTIONS.BLACK, "A", 3, 0);
      add(FACTIONS.BLACK, "A", 5, 0);
      add(FACTIONS.BLACK, "B", 2, 0);
      add(FACTIONS.BLACK, "R", 0, 1);
      add(FACTIONS.BLACK, "R", 8, 2);
      add(FACTIONS.BLACK, "N", 6, 2);
      add(FACTIONS.BLACK, "C", 2, 2);
      add(FACTIONS.BLACK, "P", 2, 4);
      add(FACTIONS.BLACK, "P", 4, 4);
      add(FACTIONS.BLACK, "P", 6, 4);

      add(FACTIONS.RED, "K", 4, 9);
      add(FACTIONS.RED, "A", 3, 9);
      add(FACTIONS.RED, "A", 5, 9);
      add(FACTIONS.RED, "B", 6, 9);
      add(FACTIONS.RED, "R", 1, 7);
      add(FACTIONS.RED, "R", 8, 8);
      add(FACTIONS.RED, "N", 2, 7);
      add(FACTIONS.RED, "C", 4, 7);
      add(FACTIONS.RED, "P", 2, 5);
      add(FACTIONS.RED, "P", 4, 5);
      add(FACTIONS.RED, "P", 6, 5);
      return pieces;
    }

    if (boardMode === "rapid_clash") {
      add(FACTIONS.BLACK, "K", 4, 0);
      add(FACTIONS.BLACK, "A", 3, 0);
      add(FACTIONS.BLACK, "A", 5, 0);
      add(FACTIONS.BLACK, "B", 2, 0);
      add(FACTIONS.BLACK, "B", 6, 0);
      add(FACTIONS.BLACK, "R", 0, 0);
      add(FACTIONS.BLACK, "R", 8, 1);
      add(FACTIONS.BLACK, "N", 2, 2);
      add(FACTIONS.BLACK, "N", 6, 2);
      add(FACTIONS.BLACK, "C", 1, 2);
      add(FACTIONS.BLACK, "C", 7, 2);
      add(FACTIONS.BLACK, "P", 0, 3);
      add(FACTIONS.BLACK, "P", 2, 4);
      add(FACTIONS.BLACK, "P", 4, 3);
      add(FACTIONS.BLACK, "P", 6, 4);
      add(FACTIONS.BLACK, "P", 8, 3);

      add(FACTIONS.RED, "K", 4, 9);
      add(FACTIONS.RED, "A", 3, 9);
      add(FACTIONS.RED, "A", 5, 9);
      add(FACTIONS.RED, "B", 2, 9);
      add(FACTIONS.RED, "B", 6, 9);
      add(FACTIONS.RED, "R", 0, 9);
      add(FACTIONS.RED, "R", 7, 8);
      add(FACTIONS.RED, "N", 2, 7);
      add(FACTIONS.RED, "N", 6, 7);
      add(FACTIONS.RED, "C", 4, 7);
      add(FACTIONS.RED, "C", 1, 7);
      add(FACTIONS.RED, "P", 0, 6);
      add(FACTIONS.RED, "P", 2, 5);
      add(FACTIONS.RED, "P", 4, 6);
      add(FACTIONS.RED, "P", 6, 5);
      add(FACTIONS.RED, "P", 8, 6);
      return pieces;
    }

    const backRow = ["R", "N", "B", "A", "K", "A", "B", "N", "R"];
    for (let x = 0; x < 9; x++) {
      add(FACTIONS.BLACK, backRow[x], x, 0);
      add(FACTIONS.RED, backRow[x], x, 9);
    }
    add(FACTIONS.BLACK, "C", 1, 2);
    add(FACTIONS.BLACK, "C", 7, 2);
    add(FACTIONS.RED, "C", 1, 7);
    add(FACTIONS.RED, "C", 7, 7);

    for (let x = 0; x <= 8; x += 2) {
      add(FACTIONS.BLACK, "P", x, 3);
      add(FACTIONS.RED, "P", x, 6);
    }
    return pieces;
  }

  global.ChronoLogic = global.ChronoLogic || {};
  global.ChronoLogic.Config = {
    BOARD_COLS,
    BOARD_ROWS,
    FACTIONS,
    MAPS,
    THEMED_TITLES,
    RELIC_TYPES,
    SKILLS,
    BLESSING_CARDS,
    PIECE_TYPES,
    BOARD_MODES,
    AI_DIFFICULTIES,
    getPieceTitle,
    buildInitialPieces,
  };
})(window);
