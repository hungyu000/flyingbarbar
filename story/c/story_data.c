/* ==========================================================================
 * 遊戲劇本分支：純 C 六大神域戰役劇本、角色稱號、七兵種處決與多重結局實作 (story_data.c)
 * ========================================================================== */
#include <stdio.h>
#include <string.h>
#include "story_data.h"

/* 六大神域 × 七大活靈兵種 × 紅黑雙陣營 專屬稱號 */
static const char *PIECE_TITLES[MAP_COUNT][2][PIECE_TYPE_COUNT] = {
    /* MAP_MAGMA */
    {
        { "熾焰炎帝", "烈火影衛", "熔核戰象", "炎翼龍騎", "焚城重戰車", "赤焰飛龍", "熔岩炎兵" },
        { "黑曜魔尊", "灰燼刺客", "黑岩巨象", "焦骨黑騎", "煉獄黑戰車", "焦炎黑龍", "焦土魔卒" }
    },
    /* MAP_ICE */
    {
        { "霜雪皇尊", "冰晶雙刃衛", "極地猛獁象", "寒冰駿騎", "霜鎧戰車", "霜翼冰龍", "雪原冰兵" },
        { "玄冰霜帝", "寒影刺客", "霜牙巨象", "永凍魔騎", "玄冰戰車", "極寒冥龍", "玄冰鬼卒" }
    },
    /* MAP_THUNDER */
    {
        { "九霄雷帝", "瞬雷影衛", "天雷神象", "雷霆飛騎", "紫電戰車", "天雷金龍", "鳴雷天兵" },
        { "紫電妖尊", "雷紋暗衛", "劫雷巨象", "雷煞冥騎", "劫雷戰車", "紫霄煞龍", "劫雷鬼卒" }
    },
    /* MAP_FOREST */
    {
        { "翡翠樹靈王", "青藤影衛", "古木神象", "翠羽靈騎", "靈木戰車", "森翼翠龍", "藤甲靈兵" },
        { "幽林魔君", "荊棘暗衛", "枯藤魔象", "夜影林騎", "朽木戰車", "毒瘴林龍", "荊棘魔卒" }
    },
    /* MAP_OCEAN */
    {
        { "滄溟海皇", "汐浪雙刃衛", "珊瑚聖象", "海馬龍騎", "破浪戰車", "滄海蛟龍", "潮汐水兵" },
        { "深淵龍尊", "漩渦暗衛", "玄礁巨象", "暗流冥騎", "黑潮戰車", "深淵海龍", "深海魔卒" }
    },
    /* MAP_COSMOS */
    {
        { "星辰聖帝", "星隕影衛", "銀河聖象", "天馬星騎", "星穹戰車", "星輝天龍", "星辰衛兵" },
        { "虛空星主", "蝕月刺客", "黑洞巨象", "虛空冥騎", "暗星戰車", "虛空噬龍", "星蝕黑卒" }
    }
};

const char *story_get_piece_title(PieceType type, Faction faction, MapId map_id) {
    int m = (map_id >= 0 && map_id < MAP_COUNT) ? (int)map_id : 0;
    int f = (faction == FACTION_BLACK) ? 1 : 0;
    int t = (type >= 0 && type < PIECE_TYPE_COUNT) ? (int)type : 0;
    return PIECE_TITLES[m][f][t];
}

const char *story_get_battle_cry(PieceType type, Faction faction, bool is_leap) {
    if (type == PIECE_C && is_leap) {
        return (faction == FACTION_RED)
            ? "巨龍展翼凌空，蓄滿元素龍息越陣轟殺！"
            : "深淵飛龍振翅咆哮，破空吐息洞穿敵營！";
    }
    switch (type) {
    case PIECE_K:
        return (faction == FACTION_RED)
            ? "神皇御駕親征，六界萬象盡皆伏首！"
            : "九幽皇威降臨，凡敢犯宮者灰飛煙滅！";
    case PIECE_A:
        return "雙刃出鞘如流風，瞬影斬落敵將首級！";
    case PIECE_B:
        return "神象踏地山嶽震動，馭者號令壓境而來！";
    case PIECE_N:
        return "天馬展翼越陣飛踏，長槍直指敵心！";
    case PIECE_R:
        return "重裝戰車鐵蹄轟鳴，橫掃千軍無人可擋！";
    case PIECE_C:
        return "元素飛龍盤旋蓄勢，熾烈吐息鎖定遠方目標！";
    default:
        return "無畏先鋒揮戈向前，過河破陣誓不回頭！";
    }
}

FinisherInfo story_get_finisher_info(MapId map_id, PieceType attacker_type, bool is_final) {
    static const float map_cols[MAP_COUNT][3] = {
        { 1.00f, 0.48f, 0.16f },
        { 0.42f, 0.88f, 1.00f },
        { 0.78f, 0.56f, 1.00f },
        { 0.35f, 0.94f, 0.58f },
        { 0.18f, 0.86f, 0.96f },
        { 0.82f, 0.62f, 1.00f }
    };
    int m = (map_id >= 0 && map_id < MAP_COUNT) ? (int)map_id : 0;

    FinisherInfo f;
    f.rgb[0] = map_cols[m][0];
    f.rgb[1] = map_cols[m][1];
    f.rgb[2] = map_cols[m][2];

    if (is_final) {
        f.headline   = "終極奧義・天命隕落裁決！";
        f.cut1_label = "CUT 1 / 3  ◆  皇權覺醒・萬象領域展開";
        f.cut2_label = "CUT 2 / 3  ◆  神兵鎖定・主帥王座崩裂";
        f.cut3_label = "CUT 3 / 3  ◆  最終絕殺・一劍定鼎六界！";
        f.quote      = "「棋盤之上無庸主，此戰以吾皇之名，終結紀元！」";
        return f;
    }

    switch (attacker_type) {
    case PIECE_K:
        f.headline   = "神皇裁決・萬龍御天斬";
        f.cut1_label = "CUT 1 / 3  ◆  御天盤龍・神皇臨空俯瞰";
        f.cut2_label = "CUT 2 / 3  ◆  聖劍聚芒・天威鎖定敵軀";
        f.cut3_label = "CUT 3 / 3  ◆  皇權斬落・萬象震碎！";
        f.quote      = "「敢與神皇爭鋒，唯有粉身碎骨一途！」";
        break;
    case PIECE_A:
        f.headline   = "旋風雙刃・瞬影絕命斬";
        f.cut1_label = "CUT 1 / 3  ◆  疾風起勢・雙刀交錯蓄殺意";
        f.cut2_label = "CUT 2 / 3  ◆  殘影繞背・一閃封喉";
        f.cut3_label = "CUT 3 / 3  ◆  十字裂空・血櫻紛飛！";
        f.quote      = "「在你眨眼之間，雙刃早已貫穿死穴。」";
        break;
    case PIECE_B:
        f.headline   = "神象撼嶽・千鈞崩山踏";
        f.cut1_label = "CUT 1 / 3  ◆  巨象昂首・馭者高舉戰矛";
        f.cut2_label = "CUT 2 / 3  ◆  重蹄騰空・神域奇觀共鳴";
        f.cut3_label = "CUT 3 / 3  ◆  山崩地裂・萬鈞碾碎！";
        f.quote      = "「巨象所至，山河皆為齏粉！」";
        break;
    case PIECE_N:
        f.headline   = "天馬飛踏・龍騎破陣槍";
        f.cut1_label = "CUT 1 / 3  ◆  駿馬振翼・騎士壓低長槍";
        f.cut2_label = "CUT 2 / 3  ◆  凌空躍陣・流星貫虹突襲";
        f.cut3_label = "CUT 3 / 3  ◆  槍貫長空・一騎當千！";
        f.quote      = "「跨陣飛躍如驚雷，長槍直取敵將心脈！」";
        break;
    case PIECE_R:
        f.headline   = "鐵騎戰車・無雙破軍衝";
        f.cut1_label = "CUT 1 / 3  ◆  戰鼓雷動・巨輪捲起烈塵";
        f.cut2_label = "CUT 2 / 3  ◆  車將揮戟・直線全速突進";
        f.cut3_label = "CUT 3 / 3  ◆  鐵甲碾陣・所向披靡！";
        f.quote      = "「縱橫九路無人擋，戰車所向皆成焦土！」";
        break;
    case PIECE_C:
        f.headline   = "翼龍吐息・元素滅世砲";
        f.cut1_label = "CUT 1 / 3  ◆  巨龍昂顎・喉間元素狂湧";
        f.cut2_label = "CUT 2 / 3  ◆  飛越砲架・空中鎖定敵陣";
        f.cut3_label = "CUT 3 / 3  ◆  滅世龍息・貫穿蒼穹！";
        f.quote      = "「隔山打牛？不過是本龍振翅一瞬的吐息！」";
        break;
    default:
        f.headline   = "先鋒突刺・破釜沉舟戟";
        f.cut1_label = "CUT 1 / 3  ◆  戰士伏身・盾前戰矛蓄力";
        f.cut2_label = "CUT 2 / 3  ◆  疾步逼近・銳鋒直指要害";
        f.cut3_label = "CUT 3 / 3  ◆  奮勇一擊・以小搏大！";
        f.quote      = "「小卒過河亦能斬將，見識先鋒的覺悟吧！」";
        break;
    }
    return f;
}

static const CampaignChapter CHAPTERS[MAP_COUNT] = {
    {
        0, MAP_MAGMA, DIFF_NOVICE,
        "第一章：熾焰熔岩煉獄・赤炎初試",
        "焦土炎魔・赤焚",
        "火山地裂燃起不滅熔流，熔岩神殿之橋滾燙如鐵。你將率領赤焰軍團迎戰首座神域守衛，熟悉第一人稱突襲與元素戰意奧義。",
        "「火焰終究臣服於真正的棋道宗師……通往極境寒冰之門已為你敞開。」",
        "「你的戰意還不足以在煉獄烈火中燃燒，重整旗鼓再來挑戰！」"
    },
    {
        1, MAP_ICE, DIFF_NOVICE,
        "第二章：極境寒冰聖域・霜封冰原",
        "永凍女皇・霜月",
        "千里冰川與萬年玄冰橋橫跨楚河，漫天雪花令戰場步步殺機。善用【極冰封凍】與 Roguelite 元素天賦，破開永凍防線！",
        "「堅冰裂解的聲音如此清脆……你的奇謀融化了千年寒霜。」",
        "「在絕對零度的棋局裡，任何猶豫都將化為冰雕。」"
    },
    {
        2, MAP_THUNDER, DIFF_MASTER,
        "第三章：紫雷天宮星穹・天劫棋陣",
        "九霄雷君・紫宸",
        "懸浮於雷雲之上的九霄神殿，雷光貫穿石柱。宿敵擅長【天雷換位】與連環突襲，請以精準算路與傳送門奇兵破局！",
        "「快如閃電的殺招！連九霄天雷也追不上你的步法。」",
        "「天劫降臨之時，慢半步便是敗局已定。」"
    },
    {
        3, MAP_FOREST, DIFF_MASTER,
        "第四章：翡翠靈森秘境・古木生機",
        "古樹大賢・翠嵐",
        "靈螢飄舞於翡翠林間，古樹根鬚守護著生機泉眼。翡翠域能以【古樹復生】召回陣亡英靈，切忌輕視殘局反撲！",
        "「生生不息的棋意在你心中萌芽，深海龍宮的潮聲正召喚著你。」",
        "「林深不知歸路，你的進攻已被古木脈絡徹底化解。」"
    },
    {
        4, MAP_OCEAN, DIFF_GRANDMASTER,
        "第五章：滄溟深海龍宮・怒濤滅陣",
        "深淵龍皇・敖滄",
        "成群魔鬼魚在幽藍珊瑚龍宮間悠游，深海巨浪暗藏殺機。迎戰擅長【滄溟海嘯】整列推擊的深淵龍皇！",
        "「好一場驚濤駭浪的對弈！六域之巔的星辰虛空正等待最後王者。」",
        "「怒濤之下，一切虛浮陣型都將瞬間崩潰。」"
    },
    {
        5, MAP_COSMOS, DIFF_GRANDMASTER,
        "終章：星辰虛空神殿・萬象定鼎",
        "虛空星主・太初",
        "傾斜星環土星與三重渾天儀環繞虛空神殿，流星劃破天際。在此施展【黑洞引力】與全神域天賦，登上萬象棋聖之座！",
        "「星辰歸位，六域臣服。從今日起，萬象神域唯你獨尊！」",
        "「萬物皆歸虛無……直到你能看穿星軌交錯的終極殺局。」"
    }
};

const CampaignChapter *story_get_campaign_chapter(int idx) {
    if (idx < 0) idx = 0;
    if (idx >= MAP_COUNT) idx = MAP_COUNT - 1;
    return &CHAPTERS[idx];
}

static const EndingScript ENDINGS[5] = {
    {
        0,
        "真結局：萬象獨尊・六域棋聖",
        "TRUE SOVEREIGN ENDING  ◆  RANK S",
        "六大元素神域同時共鳴，烈焰、堅冰、紫雷、靈森、深海與星辰化作六道光柱匯聚於楚河漢界之上。你的每一尊活靈戰將皆已鑄就無雙傳奇，第一人稱穿梭戰場的身影深深烙印在萬象史冊之中。從此六界停戈，世人尊稱你為「萬象神域之主」。",
        "「棋道不止於勝負，而在於令天地萬象隨指尖落子共舞。」"
    },
    {
        1,
        "紅方凱旋・炎陽定鼎",
        "CRIMSON VICTORY  ◆  神域史詩",
        "赤色戰旗在楚河漢界高高飄揚！紅方大軍憑藉精準算路與神域奧義，成功擊潰黑方主帥防線。伴隨清越古箏與青銅編鐘齊鳴，神域的元素結晶重新歸於光明秩序。",
        "「堂堂正正以奇謀破陣，此乃王者之師！」"
    },
    {
        2,
        "黑方凱旋・玄冥御世",
        "OBSIDIAN VICTORY  ◆  暗域史詩",
        "深邃玄冥之力覆蓋整座棋盤，黑方軍團以冷冽凌厲的連環攻勢反客為主，成功擒獲紅方主帥。九幽與星穹之門大開，新的棋界霸主正式誕生！",
        "「靜若深淵，動若驚雷，勝利屬於洞察全局之人。」"
    },
    {
        3,
        "萬象衡平・雙雄言和",
        "COSMIC EQUILIBRIUM  ◆  和局收官",
        "紅黑雙雄鏖戰數十回合，攻守進退皆臻化境，楚河漢界兩端竟無一絲破綻。天地元素感念雙方棋藝相當，主動收斂鋒芒，成就一段惺惺相惜的棋壇佳話。",
        "「旗鼓相當的對手，比任何一場輕鬆的勝利都更加珍貴。」"
    },
    {
        4,
        "神域隕落・捲土重來",
        "FALLEN REALM  ◆  再戰江湖",
        "主帥陷落，元素光柱緩緩熄滅。然而每一次落敗都是看透棋理的契機——調整你的元素天賦與動態技能搭配，下一次踏上楚河漢界時，必將奪回失落的榮耀！",
        "「勝敗乃兵家常事，記住這盤棋的破綻，下局加倍奉還！」"
    }
};

const EndingScript *story_get_ending(int ending_key) {
    if (ending_key < 0 || ending_key >= 5) ending_key = 1;
    return &ENDINGS[ending_key];
}

void story_get_streak_text(int streak, char *out_title, int tsz, char *out_sub, int ssz) {
    if (streak >= 4) {
        snprintf(out_title, (size_t)tsz, "無雙神殺  %d 連破！(UNSTOPPABLE)", streak);
        snprintf(out_sub, (size_t)ssz, "敵軍陣線全面崩潰，全軍士氣沸騰，額外戰意源源不絕！");
    } else if (streak == 3) {
        snprintf(out_title, (size_t)tsz, "三連破陣  TRIPLE KILL!");
        snprintf(out_sub, (size_t)ssz, "連斬三尊敵將，銳不可當之勢席捲整座神域！");
    } else {
        snprintf(out_title, (size_t)tsz, "雙連擊破  DOUBLE KILL!");
        snprintf(out_sub, (size_t)ssz, "快節奏連環吃子，額外斬獲元素戰意能量！");
    }
}

void story_format_skill_narration(SkillId skill, Faction f, MapId map_id,
                                  char *out_speaker, int ssz, char *out_text, int tsz) {
    (void)map_id;
    const char *side = (f == FACTION_RED) ? "紅方陣營" : "黑方陣營";
    snprintf(out_speaker, (size_t)ssz, "%s・元素奧義", side);

    switch (skill) {
    case SKILL_OVERDRIVE:
        snprintf(out_text, (size_t)tsz, "發動【連擊狂潮】！下一著落子完畢後將立即獲得額外再動機會！");
        break;
    case SKILL_BLINK_STEP:
        snprintf(out_text, (size_t)tsz, "發動【瞬影閃現】！友軍化身流光瞬移至奇襲空位，殺敵措手不及！");
        break;
    case SKILL_BATTLE_CRY:
        snprintf(out_text, (size_t)tsz, "發動【戰鼓覺醒】！戰將氣勢暴漲，立即進化並解鎖四向斜步突襲！");
        break;
    case SKILL_SHOCK_PUSH:
        snprintf(out_text, (size_t)tsz, "發動【烈風震退】！猛烈氣浪震飛敵將並將其震暈一回合！");
        break;
    case SKILL_SHIELD:
        snprintf(out_text, (size_t)tsz, "發動【元素聖盾】！璀璨 3D 護盾結界展開，可抵擋一次致命吃子！");
        break;
    case SKILL_GRAVITY_BIND:
        snprintf(out_text, (size_t)tsz, "發動【鎖鏈禁錮】！鎖定敵軍強子令其動彈不得兩回合！");
        break;
    case SKILL_SUMMON_PORTAL:
        snprintf(out_text, (size_t)tsz, "發動【裂隙召喚】！楚河兩側重塑 3D 聯動空間傳送門，奇襲通道開啟！");
        break;
    case SKILL_RELIC_RAIN:
        snprintf(out_text, (size_t)tsz, "發動【天降聖物】！兩枚神域戰場聖物自天穹墜落棋盤！");
        break;
    case SKILL_MAGMA_METEOR:
        snprintf(out_text, (size_t)tsz, "施放熔岩終極奧義【煉獄隕石】！赤熱巨隕轟然墜地焚毀敵將！");
        break;
    case SKILL_ICE_FREEZE:
        snprintf(out_text, (size_t)tsz, "施放寒冰終極奧義【極冰封凍】！玄冰結晶瞬間封印敵軍兩回合！");
        break;
    case SKILL_THUNDER_SWAP:
        snprintf(out_text, (size_t)tsz, "施放紫雷終極奧義【天雷換位】！紫電貫空，雙友軍瞬間互換奇陣！");
        break;
    case SKILL_FOREST_REVIVE:
        snprintf(out_text, (size_t)tsz, "施放靈森終極奧義【古樹復生】！陣亡英靈伴隨翡翠聖盾重返戰場！");
        break;
    case SKILL_OCEAN_TSUNAMI:
        snprintf(out_text, (size_t)tsz, "施放深海終極奧義【滄溟海嘯】！滔天巨浪席捲整列，沖退所有敵將！");
        break;
    case SKILL_COSMOS_SINGULARITY:
        snprintf(out_text, (size_t)tsz, "施放星辰終極奧義【黑洞引力】！虛空奇點展開，強行牽引周遭敵軍並定身！");
        break;
    case SKILL_REROLL:
        snprintf(out_text, (size_t)tsz, "啟動【奧義重鑄】！已即時輪換全新的 [Q] 與 [W] 戰術技能組合！");
        break;
    default:
        snprintf(out_text, (size_t)tsz, "神域能量湧動，戰局風雲變幻！");
        break;
    }
}
