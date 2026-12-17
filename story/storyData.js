/**
 * 遊戲劇本分支：《萬象神域：4D 元素象棋》
 * 包含四大元素地圖背景、四章元素巡迴戰役、活靈角色第一人稱戰吼與五大分岐結局
 * 暴露於 window.ChronoStory
 */
(function (global) {
  const WORLD_INTRO = {
    title: "萬象神域：4D 元素象棋",
    englishTitle: "ELEMENTAL REALMS · 4D XIANGQI",
    tagline: "自由切換熔岩、寒冰、紫雷、靈森、深海、星辰六大神域！三選一天賦、14招動態輪換奧義與活靈3D大軍決戰！",
    synopsis:
      "在元素法則主宰的萬象神域中，象棋化身為活生生的御龍神皇、重甲騎士飛馬、馴獸巨象、重裝戰車與展翼元素巨龍！你可以在「熾焰熔岩」、「極境寒冰」、「紫雷天宮」、「翡翠靈森」、「滄溟深海」與「星辰虛空」六大動態戰場間即時切換，搭配 14 招動態輪換奧義、Roguelite 三選一天賦卡牌、3D 雙向空間傳送門與道地古風國樂，展開永不重複的熱血棋戰！",
  };

  const CAMPAIGN_CHAPTERS = [
    {
      index: 0,
      id: "ch1",
      mapId: "forest",
      title: "第一章：翡翠靈森・初啟試煉",
      subtitle: "🌿 翡翠靈森秘境 × 標準象棋 × 靈木守護者「青嵐」",
      rivalName: "靈木守護者・青嵐",
      boardMode: "standard",
      aiDifficulty: "novice",
      introLine: "「歡迎來到翡翠靈森！點選九色神鹿、古樹巨象與花瓣戰車，體驗純正象棋與第一人稱衝鋒的魅力吧！」",
      victoryLine: "「妙手回春！靈森已認可你的棋藝，下一站將踏入極光籠罩的寒冰聖域！」",
      defeatLine: "「莫急，多善用車馬砲配合與『棋聖指路』，靈森隨時歡迎你再次挑戰！」",
    },
    {
      index: 1,
      id: "ch2",
      mapId: "ice",
      title: "第二章：極境寒冰・霜翼交鋒",
      subtitle: "❄️ 極境寒冰聖域 × 急戰中盤 × 極冰霜王「凜月」",
      rivalName: "極冰霜王・凜月",
      boardMode: "rapid_clash",
      aiDifficulty: "master",
      introLine: "「極光已起，萬物封凍！在我的冰川猛獁與冰晶天馬合圍之前，展現你的破冰殺著吧！」",
      victoryLine: "「竟能以熾烈棋勢融化我的寒冰防線！前方熔岩煉獄的烈焰正在咆哮，去迎戰熾天吧！」",
      defeatLine: "「寒冰中盤攻勢凌厲，搶佔中路要道便能反制霜王！」",
    },
    {
      index: 2,
      id: "ch3",
      mapId: "magma",
      title: "第三章：熾焰熔岩・火山決戰",
      subtitle: "🔥 熾焰熔岩煉獄 × 急戰中盤 × 熔岩炎魔「熾天」",
      rivalName: "熔岩炎魔・熾天",
      boardMode: "rapid_clash",
      aiDifficulty: "master",
      introLine: "「哈哈哈！滾燙岩漿正是強者的舞台！接我火山巨象與爆炎重砲的正面猛轟吧！」",
      victoryLine: "「痛快！！你的戰車竟敢正面踏碎我的熔岩陣！最後的紫雷天宮就在穹頂之上！」",
      defeatLine: "「被熔岩吞噬了嗎？穩住防線、趁虛翻山打砲就能扳回劣勢！」",
    },
    {
      index: 3,
      id: "ch4",
      mapId: "ocean",
      title: "第四章：滄溟深海・龍宮潮汐",
      subtitle: "🌊 滄溟深海龍宮 × 急戰中盤 × 深淵龍王「滄瀾」",
      rivalName: "深淵龍王・滄瀾",
      boardMode: "rapid_clash",
      aiDifficulty: "master",
      introLine: "「魔鬼魚已環繞深海龍宮！接我『怒海狂濤』整列衝擊，看你能否在萬頃波濤下穩住陣腳！」",
      victoryLine: "「竟能踏浪破我深海龍陣！前方紫雷天宮與星辰虛空正等待著真正的棋道宗師！」",
      defeatLine: "「深海潮汐變幻莫測，善用 [R] 換招與空間傳送門就能反敗為勝！」",
    },
    {
      index: 4,
      id: "ch5",
      mapId: "thunder",
      title: "第五章：紫雷天宮・天雷試煉",
      subtitle: "⚡ 紫雷天宮星穹 × 急戰中盤 × 紫霄雷尊「天罡」",
      rivalName: "紫霄雷尊・天罡",
      boardMode: "rapid_clash",
      aiDifficulty: "grandmaster",
      introLine: "「雷公連鼓響徹九霄！我的閃電麒麟與雷霆換位將從你意想不到的角落發動絕殺！」",
      victoryLine: "「雷霆臣服！如今只剩最後一座【星辰虛空神殿】，去迎戰虛空星皇吧！」",
      defeatLine: "「僅差一步先手便能斬雷絕殺！重整旗鼓，雷尊在此候教！」",
    },
    {
      index: 5,
      id: "ch6",
      mapId: "cosmos",
      title: "終章：星辰虛空・萬象神域之主",
      subtitle: "🌌 星辰虛空神殿 × 精銳攻殺殘局 × 虛空星皇「太初」",
      rivalName: "虛空星皇・太初",
      boardMode: "classic_endgame",
      aiDifficulty: "grandmaster",
      introLine: "「銀河為界、行星作證！在我的黑洞奇點吞噬全場之前，展現你稱霸六大神域的終極棋藝吧！」",
      victoryLine: "「星辰俯首，六域歸心！你已征服萬象神域全六大戰場，正式加冕『永恆神域棋聖』！」",
      defeatLine: "「虛空神殿的最終殘局步步殺機，調整流派天賦再度挑戰吧！」",
    },
  ];

  const PIECE_LORE = {
    K: {
      story: "統御全軍的元素領主，身披專屬元素冠冕與神環（火角／雪花冰環／六面雷公鼓／靈鹿枝角），手持發光巨劍。",
      redCries: ["「全軍聽令，隨本帝正面破陣！」", "「以元素之名，主宰楚河戰場！」"],
      blackCries: ["「本尊親征，爾等陣勢已然瓦解！」", "「見識元素領主的絕對威嚴吧！」"],
    },
    A: {
      story: "身手矯健的雙刃護衛戰士，手持雙發光元素利刃鎮守九宮，貼身攔截敵軍奇襲。",
      redCries: ["「雙刃護主，寸步不讓！」", "「斜步迎敵，斬斷殺機！」"],
      blackCries: ["「想逼近主帥？先過我雙劍這關！」", "「幽影雙刃，守護九宮！」"],
    },
    B: {
      story: "撼動大地的元素巨象——熔岩版背負噴發活火山、寒冰版為長牙猛獁、紫雷版扛起引雷天塔、靈森版背生古樹盆景！",
      redCries: ["「元素巨象踏陣，無人能越河界！」", "「重步生威，固若金湯！」"],
      blackCries: ["「巨獸震地，封鎖敵騎去路！」", "「看我元素巨象碾碎來敵！」"],
    },
    N: {
      story: "展翼騰空的神駿坐騎——炎翼夢魘馬、冰晶飛翼獨角獸、奔雷金角麒麟、九色神鹿，日字飛躍勢不可擋！",
      redCries: ["「展翼騰空，日字飛躍直搗敵營！」", "「神駿奔騰，踏破千軍！」"],
      blackCries: ["「飛翼掠空，絕殺自天而降！」", "「迅雷不及掩耳，破爾防線！」"],
    },
    R: {
      story: "橫掃千軍的重裝元素戰車——鋸齒火輪、六芒雪花刃輪、雙電塔雷車或藤木花車，直線衝鋒所向披靡！",
      redCries: ["「戰車全速衝鋒！檔我者灰飛煙滅！」", "「重輪轟鳴，長驅直入！」"],
      blackCries: ["「重裝戰車出擊，正面輾碎敵陣！」", "「直線突襲，無人可擋！」"],
    },
    C: {
      story: "蓄滿元素能量的重型巨砲——發射熾焰火球、暴雪冰晶、天雷光球或靈花種子，隔山翻越一擊炸裂！",
      redCries: ["「元素砲核充能完畢——翻山轟射！」", "「借子為架，跨陣直轟敵首！」"],
      blackCries: ["「元素重砲鎖定目標，開火！」", "「感受隔山炸裂的震撼吧！」"],
    },
    P: {
      story: "無畏向前的元素先鋒戰士，手執專屬元素厚盾與發光長槍，渡過楚河後橫掃敵陣！",
      redCries: ["「先鋒出擊，有進無退！」", "「跨越河界，直逼敵方主帥！」"],
      blackCries: ["「鐵衛挺槍突進，步步緊逼！」", "「誰敢小覷過河先鋒！」"],
    },
  };

  const ENDINGS = {
    true_sovereign: {
      title: "👑 真結局：萬象歸一・神域棋聖",
      subtitle: "S 級至高主宰榮耀加冕",
      paragraphs: [
        "最後一記霸氣絕殺落下，四大元素的力量在戰場上空交織共鳴！敵方主帥在第一人稱衝鋒中化為漫天飛舞的元素晶塵，整座神域隨之奏響悠揚凱旋古樂。",
        "你以無懈可擊的棋藝與膽略征服了萬象神域，不論熾焰熔岩、極境寒冰、紫雷天宮或翡翠靈森，皆將銘記你的不朽傳奇！",
      ],
    },
    red_victory: {
      title: "🔥 紅軍大捷・威震元素戰場",
      subtitle: "紅方大軍贏得光榮勝利",
      paragraphs: [
        "紅方活靈大軍勢如破竹，以凌厲攻勢徹底擊潰黑軍防線！隨著敵方主帥應聲碎裂，勝利的輝光籠罩整座元素棋盤。",
        "古箏與青銅編鐘齊鳴，為你的精彩調度喝采！歡迎切換其他元素地圖，體驗截然不同的 3D 角色造型再戰一局！",
      ],
    },
    black_victory: {
      title: "❄️ 黑軍稱霸・席捲萬象神域",
      subtitle: "黑方大軍主宰全場勝負",
      paragraphs: [
        "黑方元素軍團展現出冷酷而精準的算路，步步收緊包圍網，最終正面粉碎紅方主帥！",
        "整座元素戰場歸於沉靜而宏偉的新秩序，你的名字已刻入神域戰史！",
      ],
    },
    draw_balance: {
      title: "⚖️ 元素平衡・旗鼓相當和局",
      subtitle: "勢均力敵的精采對弈",
      paragraphs: [
        "雙方歷經數十回合激烈交鋒，你來我往毫無破綻，最終達成完美的元素平衡和局。",
        "不妨換張新地圖再約一局，讓熔岩、寒冰或紫雷見證下一次分出高下的時刻！",
      ],
    },
    temporal_defeat: {
      title: "🌑 惜敗收官・重整旗鼓再戰",
      subtitle: "勝敗兵家常事，元素戰魂不滅",
      paragraphs: [
        "本局己方主帥終究不敵對手猛攻而化作漫天元素碎光，然棋道無涯，敗局正是最好的磨礪。",
        "深吸一口氣，調整戰術或切換最順手的開局陣型，下一場必將連本帶利討回勝利！",
      ],
    },
  };

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function getBattleCry(pieceType, faction, move) {
    if (move && move.isCannonLeap) {
      return faction === "red"
        ? "「元素主砲蓄能完畢——翻山轟炸發射！」"
        : "「隔山鎖定敵軍核心——一擊粉碎！」";
    }
    const lore = PIECE_LORE[pieceType] || PIECE_LORE.P;
    return pick(faction === "red" ? lore.redCries : lore.blackCries);
  }

  function getEventNarration(eventType, ctx = {}) {
    const speaker = ctx.faction === "red" ? "紅方主帥" : ctx.faction === "black" ? "黑方主帥" : "神域戰報";
    switch (eventType) {
      case "start":
        return {
          speaker: "神域戰報",
          text: ctx.chapterLine || "戰場已開啟！隨時可在左側切換熔岩、寒冰、紫雷、靈森四大元素地圖與對應角色建模！",
        };
      case "map_switch":
        return {
          speaker: "元素變換",
          text: `✨ 已切換至【${ctx.mapName}】，全部 32 尊角色已重塑為該主題專屬元素 3D 建模！`,
        };
      case "cannon_leap":
        return {
          speaker,
          text: `🔥 翻山砲擊！${ctx.pieceTitle || ctx.pieceName}跨越砲架直接轟碎敵方「${ctx.capturedTitle || ctx.capturedName}」！`,
        };
      case "check":
        return {
          speaker: "戰場警報",
          text: `🥁 將軍！${ctx.targetFaction === "red" ? "紅方主帥" : "黑方主帥"}遭遇致命威脅，務必立刻解危！`,
        };
      case "capture":
        return {
          speaker,
          text: `⚔️ ${ctx.pieceTitle || ctx.pieceName}正面破陣，將敵方「${ctx.capturedTitle || ctx.capturedName}」擊碎！`,
        };
      case "undo":
        return { speaker: "時光回溯", text: "⏳ 古箏倒撥，棋局已退回上一步重新決策。" };
      case "hint":
        return { speaker: "棋聖指路", text: `✨ 建議妙手：【${ctx.notation || "見金色光軌"}】！` };
      case "shield_block":
        return {
          speaker: "聖盾擋殺",
          text: `🛡️ 轟然反彈！【${ctx.targetTitle || "防守單位"}】的元素聖盾硬生生擋下致命襲擊，將【${ctx.attackerTitle || "攻擊方"}】震退回原位！`,
        };
      case "relic_pickup":
        return {
          speaker: "神符爭奪",
          text: `${ctx.relicIcon || "💎"} ${ctx.pieceTitle || ctx.pieceName}搶得戰場神符【${ctx.relicName}】——${ctx.relicDesc}！`,
        };
      case "extra_turn":
        return {
          speaker: "疾風再動",
          text: `⚡ 神速再動！【${ctx.faction === "red" ? "紅方" : "黑方"}】獲得額外連續出手權，乘勝追擊！`,
        };
      case "portal_warp":
        return {
          speaker: "空間傳送",
          text: ctx.telefragTitle
            ? `🌀 傳送絕殺！【${ctx.pieceTitle || ctx.pieceName}】自空間傳送門破空現身，當場將出口處的【${ctx.telefragTitle}】震碎！`
            : `🌀 空間奇襲！【${ctx.pieceTitle || ctx.pieceName}】踏入 3D 異次元傳送門，瞬間躍遷至戰場另一端！`,
        };
      case "hero_evolve":
        return {
          speaker: ctx.level >= 3 ? "無雙霸主" : "英雄覺醒",
          text:
            ctx.level >= 3
              ? `🔥 【${ctx.pieceTitle || ctx.pieceName}】進化為 Lv.3 無雙霸主！體型暴漲、身披烈焰霸主環與元素聖盾！`
              : `👑 【${ctx.pieceTitle || ctx.pieceName}】首殺進化為 Lv.2 覺醒英靈！解鎖四方向斜步突襲！`,
        };
      case "blessing_picked":
        return {
          speaker: "天賦覺醒",
          text: `🃏 裝備元素天賦【${ctx.cardIcon || "✨"} ${ctx.cardName}】——${ctx.cardDesc}`,
        };
      case "skill_cast": {
        const lines = {
          overdrive: `⚡ 【疾風再動】已蓄勢就緒！本步落子後將立刻獲得額外連續回合！`,
          shield: `🛡️ 【元素聖盾】展開！【${ctx.targetTitle || "友軍"}】獲賜護體結界，可抵擋一次致命擊殺！`,
          magma_meteor: ctx.brokeShield
            ? `☄️ 【天降隕石】轟碎了【${ctx.targetTitle}】的護盾，烈焰席捲戰場！`
            : `☄️ 【天降隕石】自九天砸落，直接將【${ctx.targetTitle}】轟成漫天熔岩碎屑！`,
          ice_freeze: `🧊 【極冰封凍】降臨！【${ctx.targetTitle}】已被萬年玄冰封死，2 回合內動彈不得！`,
          thunder_swap: `⚡ 【雷霆換位】天雷雙降！【${ctx.pieceATitle}】與【${ctx.pieceBTitle}】瞬間互換陣位，奇襲改寫局勢！`,
          forest_revive: `🌸 【萬木復甦】生生不息！最強陣亡大將【${ctx.revivedTitle}】披戴聖盾破土重生！`,
          ocean_tsunami: `🌊 【怒海狂濤】巨型海嘯席捲全列！整排敵軍被衝退破盾，領頭【${ctx.leadTitle || "敵將"}】更遭寒潮凍結！`,
          cosmos_singularity: `🌌 【黑洞坍縮】事件視界降臨！瞬間凍結【${ctx.targetTitle}】與周圍共 ${ctx.affectedCount || 1} 尊敵將，並虹吸敵方 20 點戰意！`,
          blink_step: `💨 【影步閃現】無影無蹤！【${ctx.pieceTitle}】無視障礙瞬間突襲至新陣位！`,
          battle_cry: `👑 【戰吼覺醒】氣沖雲霄！【${ctx.targetTitle}】當場進化至 Lv.${ctx.newLevel || 2}！`,
          shock_push: ctx.stunned
            ? `💥 【震盪擊退】強襲【${ctx.targetTitle}】！背後受阻反遭震暈 1 回合！`
            : `💥 【震盪擊退】怒波爆發，將【${ctx.targetTitle}】強行轟退一格！`,
          gravity_bind: `⛓️ 【禁錮鎖鏈】天降金鎖，將【${ctx.targetTitle}】原地禁錮 1 回合！`,
          summon_portal: `🌀 【裂隙重開】全新雙向 3D 空間傳送門已於中路展開，戰場瞬息萬變！`,
          relic_rain: `💎 【神符天降】天降元素神符雨！中路立刻出現全新強力神符待君搶奪！`,
          reroll: `🔄 【變換奧義】招式輪轉！[Q] 與 [W] 已切換為全新戰術奧義！`,
        };
        return { speaker: "元素奧義", text: lines[ctx.skill] || "✨ 元素奧義發動！" };
      }
      default:
        return {
          speaker,
          text: `${ctx.pieceTitle ? ctx.pieceTitle + " · " : ""}${ctx.notation || "戰局推進中"} — 搶奪中路神符並善用下方 [Q/W/E] 奧義翻轉戰局！`,
        };
    }
  }

  /**
   * 取得連殺播報炫酷橫幅文字
   */
  function getStreakBannerText(count) {
    if (count >= 4) return `👑 GODLIKE・${count} 連斬天下無雙！ (+15 戰意)`;
    if (count === 3) return `⚡ TRIPLE KILL・三連斬破敵！ (+15 戰意)`;
    return `🔥 DOUBLE KILL・雙連斬！ (+15 戰意)`;
  }

  /**
   * 取得七大兵種各自獨立的奧義電影處決標題與台詞
   */
  function getKillCutInText(mapId, move, isFinalKill = false) {
    const type = (move && move.pieceType) || "R";
    const finishers = {
      K: {
        name: "天威降臨・帝王巨劍天斬",
        cry: "「九天巨劍降臨——於帝王神威之下化為齏粉吧！」",
      },
      A: {
        name: "瞬影十方・雙刃交錯亂舞",
        cry: "「刀光已過三巡……你甚至沒看清我何時收劍！」",
      },
      B: {
        name: "泰山壓頂・巨象怒踏震地",
        cry: "「昂首撼山嶽——接我千鈞巨象震天一踏！」",
      },
      N: {
        name: "騰空破雲・天馬流星墜擊",
        cry: "「展翼直上九霄，化作流星墜碎爾等陣線！」",
      },
      R: {
        name: "破陣無雙・戰車極速貫穿",
        cry: "「極速衝角全開！擋在戰車面前者唯有粉身碎骨！」",
      },
      C: {
        name: "神砲翻山・軌跡轟炸爆滅",
        cry: "「砲口校準完畢——翻山越嶺，感受元素核爆吧！」",
      },
      P: {
        name: "一往無前・盾擊長槍貫穿",
        cry: "「無畏盾擊破防！一槍貫穿敵陣，絕不後退！」",
      },
    };
    const f = finishers[type] || finishers.R;
    const elemTag =
      { magma: "🔥 熾焰", ice: "❄️ 極冰", thunder: "⚡ 紫雷", forest: "🌿 翡翠", ocean: "🌊 滄溟", cosmos: "🌌 星辰" }[mapId] || "⚔️";

    return {
      kicker: isFinalKill
        ? `FINAL EXECUTION · 終極絕殺奧義`
        : `${elemTag}專屬兵種處決動畫 · CINEMA FINISHER`,
      headline: isFinalKill ? `👑 絕殺奧義・${f.name}` : `${elemTag}奧義・${f.name}`,
      cry: isFinalKill ? `「勝負已定！${f.cry.slice(1)}` : f.cry,
    };
  }

  global.ChronoStory = {
    WORLD_INTRO,
    CAMPAIGN_CHAPTERS,
    PIECE_LORE,
    ENDINGS,
    getBattleCry,
    getEventNarration,
    getKillCutInText,
    getStreakBannerText,
  };
})(window);
