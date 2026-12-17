/**
 * 遊戲邏輯分支：純正 9×10 中國象棋 ＋ 元素奧義延伸玩法引擎 (ChronoXiangqiEngine)
 * 延伸玩法系統（可於設定中開關，預設開啟「元素奧義熱血模式」）：
 *   1. 元素戰意值 (0~100) 與三大主動技能：【疾風再動】、【元素聖盾】、【四大神域專屬終極大招】
 *   2. 戰場動態元素神符（狂暴戰印 / 聖盾靈珠 / 疾風神靴 / 覺醒神印）搶點博弈
 *   3. 英雄覺醒升階、護盾反彈擋殺、冰封凍結、連殺賞金 (Double / Triple / Unstoppable Kill)
 * 暴露於 window.ChronoLogic.Engine
 */
(function (global) {
  const Cfg = global.ChronoLogic.Config;
  const { BOARD_COLS, BOARD_ROWS, FACTIONS, PIECE_TYPES, RELIC_TYPES, SKILLS, BLESSING_CARDS } = Cfg;

  const CN_NUM_RED = ["九", "八", "七", "六", "五", "四", "三", "二", "一"];
  const CN_NUM_BLK = ["１", "２", "３", "４", "５", "６", "７", "８", "９"];

  class ChronoXiangqiEngine {
    constructor(options = {}) {
      this.boardMode = options.boardMode || "standard";
      this.mapId = options.mapId || "magma";
      this.playerFaction = options.playerFaction || FACTIONS.RED;
      this.vsMode = options.vsMode || "ai";
      this.enableArcadeRules = options.enableArcadeRules !== false;
      this.reset(options);
    }

    reset(options = {}) {
      if (options.boardMode) this.boardMode = options.boardMode;
      if (options.mapId) this.mapId = options.mapId;
      if (options.playerFaction) this.playerFaction = options.playerFaction;
      if (options.vsMode) this.vsMode = options.vsMode;
      if (options.enableArcadeRules !== undefined) this.enableArcadeRules = options.enableArcadeRules;

      this.pieces = Cfg.buildInitialPieces(this.boardMode, this.mapId);
      this.pieceMap = new Map();
      this.grid = this._createEmptyGrid();

      for (const p of this.pieces) {
        this.pieceMap.set(p.id, p);
        this.grid[p.y][p.x] = p;
      }

      this.currentTurn = FACTIONS.RED;
      this.turnNumber = 1;
      this.plyCount = 0;
      this.pliesWithoutCapture = 0;
      this.history = [];
      this.snapshots = [];
      this.capturedByRed = [];
      this.capturedByBlack = [];
      this.status = "playing";
      this.winner = null;
      this.winReason = "";
      this.startedAt = Date.now();
      this.endedAt = null;
      this.lastMove = null;
      this.inCheckFaction = null;

      // 延伸熱血玩法狀態
      this.fury = { red: 35, black: 35 };
      this.overdriveArmed = false;
      this.extraTurnJustGranted = false;
      this.relicSeq = 1;
      this.relics = [];
      this.portals = [];
      this.blessings = { red: [], black: [] };
      this.draftedTurns = [];
      this.activeLoadout = {
        red: { q: "overdrive", w: "shield" },
        black: { q: "overdrive", w: "shield" },
      };
      this.rerollUsedTurn = { red: -1, black: -1 };
      this.killStreak = {
        red: { count: 0, lastPly: -99 },
        black: { count: 0, lastPly: -99 },
      };

      this.stats = {
        red: { moves: 0, captures: 0, cannonLeaps: 0, checks: 0, majorCaptures: 0, skillsUsed: 0, relicsPicked: 0, maxStreak: 0, portalsUsed: 0 },
        black: { moves: 0, captures: 0, cannonLeaps: 0, checks: 0, majorCaptures: 0, skillsUsed: 0, relicsPicked: 0, maxStreak: 0, portalsUsed: 0 },
      };

      if (this.enableArcadeRules) {
        this._spawnRelics(2);
        this._spawnPortals();
      }

      this._updateCheckState();
    }

    _createEmptyGrid() {
      const g = [];
      for (let y = 0; y < BOARD_ROWS; y++) g.push(new Array(BOARD_COLS).fill(null));
      return g;
    }

    setMapTheme(mapId) {
      if (!Cfg.MAPS[mapId]) return;
      this.mapId = mapId;
      for (const p of this.pieces) p.title = Cfg.getPieceTitle(p.type, p.faction, mapId);
    }

    setArcadeRules(enabled) {
      this.enableArcadeRules = enabled;
      if (!enabled) {
        this.relics = [];
        this.portals = [];
        this.blessings = { red: [], black: [] };
        this.overdriveArmed = false;
        for (const p of this.pieces) {
          p.level = 1;
          p.shielded = false;
          p.frozenTurns = 0;
          p.awakened = false;
        }
      } else {
        if (this.relics.length === 0) this._spawnRelics(2);
        if (this.portals.length === 0) this._spawnPortals();
      }
    }

    hasBlessing(faction, cardId) {
      return this.enableArcadeRules && (this.blessings[faction] || []).includes(cardId);
    }

    getSkillCost(faction, baseCost) {
      return Math.max(15, baseCost - (this.hasBlessing(faction, "fury_surge") ? 15 : 0));
    }

    getPortalAt(x, y) {
      return this.portals.find((p) => p.x === x && p.y === y) || null;
    }

    getLinkedPortal(portal) {
      if (!portal || this.portals.length < 2) return null;
      return this.portals.find((p) => p.id !== portal.id) || null;
    }

    _spawnPortals() {
      if (!this.enableArcadeRules) {
        this.portals = [];
        return [];
      }
      const leftSlots = [];
      const rightSlots = [];
      for (let y = 3; y <= 6; y++) {
        for (let x = 0; x <= 3; x++) {
          if (!this.grid[y][x] && !this.getRelicAt(x, y)) leftSlots.push({ x, y });
        }
        for (let x = 5; x <= 8; x++) {
          if (!this.grid[y][x] && !this.getRelicAt(x, y)) rightSlots.push({ x, y });
        }
      }
      if (leftSlots.length === 0 || rightSlots.length === 0) return [];
      const pA = leftSlots[Math.floor(Math.random() * leftSlots.length)];
      const pB = rightSlots[Math.floor(Math.random() * rightSlots.length)];
      this.portals = [
        { id: "A", x: pA.x, y: pA.y },
        { id: "B", x: pB.x, y: pB.y },
      ];
      return this.portals;
    }

    /**
     * 🃏 Roguelite 三選一元素天賦卡牌：檢查是否到達抽卡回合並產出 3 張隨機不重複天賦卡
     */
    shouldOfferDraft(faction) {
      if (!this.enableArcadeRules || this.status !== "playing") return false;
      const triggerTurns = this.boardMode === "standard" ? [2, 6, 10] : [1, 5, 9];
      const key = `${faction}_${this.turnNumber}`;
      return triggerTurns.includes(this.turnNumber) && !this.draftedTurns.includes(key);
    }

    generateBlessingDraft(faction) {
      const owned = this.blessings[faction] || [];
      const pool = BLESSING_CARDS.filter((c) => c.repeatable || !owned.includes(c.id));
      const shuffled = [...pool].sort(() => Math.random() - 0.5);
      return shuffled.slice(0, 3);
    }

    applyBlessingCard(faction, cardId, markTurnKey = true) {
      const card = BLESSING_CARDS.find((c) => c.id === cardId);
      if (!card || !this.enableArcadeRules) return null;
      if (markTurnKey) {
        const key = `${faction}_${this.turnNumber}`;
        if (!this.draftedTurns.includes(key)) this.draftedTurns.push(key);
      }
      if (!this.blessings[faction].includes(cardId)) {
        this.blessings[faction].push(cardId);
      }

      const affected = [];
      if (cardId === "fortress_aegis") {
        const cands = this.pieces
          .filter((p) => p.alive && p.faction === faction && !p.shielded)
          .sort((a, b) => PIECE_TYPES[b.type].value - PIECE_TYPES[a.type].value);
        for (const p of cands.slice(0, 2)) {
          p.shielded = true;
          affected.push(p);
        }
      } else if (cardId === "fury_surge") {
        this.addFury(faction, 55);
      } else if (cardId === "portal_master") {
        this._spawnPortals();
        this.addFury(faction, 15);
      }
      this._updateCheckState();
      return { ok: true, faction, card, affected };
    }

    inBounds(x, y) {
      return x >= 0 && x < BOARD_COLS && y >= 0 && y < BOARD_ROWS;
    }

    inPalace(x, y, faction) {
      if (x < 3 || x > 5) return false;
      return faction === FACTIONS.RED ? y >= 7 && y <= 9 : y >= 0 && y <= 2;
    }

    isHomeSide(y, faction) {
      return faction === FACTIONS.RED ? y >= 5 : y <= 4;
    }

    hasCrossedRiver(y, faction) {
      return !this.isHomeSide(y, faction);
    }

    getPieceAt(x, y) {
      if (!this.inBounds(x, y)) return null;
      return this.grid[y][x];
    }

    getPieceById(id) {
      return this.pieceMap.get(id) || null;
    }

    getRelicAt(x, y) {
      return this.relics.find((r) => r.x === x && r.y === y) || null;
    }

    getKing(faction) {
      for (let i = 0; i < this.pieces.length; i++) {
        const p = this.pieces[i];
        if (p.alive && p.faction === faction && p.type === "K") return p;
      }
      return null;
    }

    opponentOf(faction) {
      return faction === FACTIONS.RED ? FACTIONS.BLACK : FACTIONS.RED;
    }

    addFury(faction, delta) {
      if (!this.enableArcadeRules) return;
      this.fury[faction] = Math.max(0, Math.min(100, (this.fury[faction] || 0) + delta));
    }

    _spawnRelics(targetCount = 2) {
      if (!this.enableArcadeRules) return [];
      const spawned = [];
      const types = ["fury", "shield", "swift", "ascend"];
      const candidates = [];
      for (let y = 3; y <= 6; y++) {
        for (let x = 0; x < 9; x++) {
          if (!this.grid[y][x] && !this.getRelicAt(x, y) && !this.getPortalAt(x, y)) candidates.push({ x, y });
        }
      }
      while (this.relics.length < targetCount && candidates.length > 0) {
        const idx = Math.floor(Math.random() * candidates.length);
        const pos = candidates.splice(idx, 1)[0];
        const typeKey = types[Math.floor(Math.random() * types.length)];
        const relic = { id: `relic_${this.relicSeq++}`, type: typeKey, x: pos.x, y: pos.y };
        this.relics.push(relic);
        spawned.push(relic);
      }
      return spawned;
    }

    areKingsFacing() {
      const rk = this.getKing(FACTIONS.RED);
      const bk = this.getKing(FACTIONS.BLACK);
      if (!rk || !bk || rk.x !== bk.x) return false;
      const minY = Math.min(rk.y, bk.y) + 1;
      const maxY = Math.max(rk.y, bk.y);
      for (let y = minY; y < maxY; y++) {
        if (this.grid[y][rk.x]) return false;
      }
      return true;
    }

    getPseudoLegalMoves(piece) {
      if (!piece || !piece.alive) return [];
      // 被寒冰封凍的單位暫時無法移動！
      if (this.enableArcadeRules && piece.frozenTurns > 0) return [];

      const moves = [];
      const seen = new Set();
      const { x, y, faction, type } = piece;

      const pushMove = (tx, ty, extra = {}) => {
        if (!this.inBounds(tx, ty)) return;
        const target = this.grid[ty][tx];
        if (target && target.faction === faction) return;
        const key = `${tx}_${ty}`;
        if (seen.has(key)) return;
        seen.add(key);
        moves.push({
          pieceId: piece.id,
          pieceType: type,
          faction,
          from: { x, y },
          to: { x: tx, y: ty },
          capturedId: target ? target.id : null,
          capturedType: target ? target.type : null,
          isCannonLeap: !!extra.isCannonLeap,
          screenPos: extra.screenPos || null,
          relicAtTarget: this.enableArcadeRules ? this.getRelicAt(tx, ty) : null,
        });
      };

      if (type === "K") {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (this.inPalace(x + dx, y + dy, faction)) pushMove(x + dx, y + dy);
        }
      } else if (type === "A") {
        for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          if (this.inPalace(x + dx, y + dy, faction)) pushMove(x + dx, y + dy);
        }
      } else if (type === "B") {
        for (const [dx, dy, ex, ey] of [[2, 2, 1, 1], [2, -2, 1, -1], [-2, 2, -1, 1], [-2, -2, -1, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (!this.inBounds(nx, ny) || !this.isHomeSide(ny, faction)) continue;
          if (!this.grid[y + ey][x + ex]) pushMove(nx, ny);
        }
      } else if (type === "N") {
        const noLegBlock = this.hasBlessing(faction, "phantom_horse");
        const km = [
          [1, 2, 0, 1], [-1, 2, 0, 1], [1, -2, 0, -1], [-1, -2, 0, -1],
          [2, 1, 1, 0], [2, -1, 1, 0], [-2, 1, -1, 0], [-2, -1, -1, 0],
        ];
        for (const [dx, dy, lx, ly] of km) {
          const nx = x + dx, ny = y + dy;
          if (this.inBounds(nx, ny) && (noLegBlock || !this.grid[y + ly][x + lx])) pushMove(nx, ny);
        }
      } else if (type === "R") {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          let nx = x + dx, ny = y + dy;
          while (this.inBounds(nx, ny)) {
            const occ = this.grid[ny][nx];
            if (!occ) pushMove(nx, ny);
            else {
              if (occ.faction !== faction) pushMove(nx, ny);
              break;
            }
            nx += dx;
            ny += dy;
          }
        }
      } else if (type === "C") {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          let nx = x + dx, ny = y + dy, screen = null;
          while (this.inBounds(nx, ny)) {
            const occ = this.grid[ny][nx];
            if (!screen) {
              if (!occ) pushMove(nx, ny);
              else screen = { x: nx, y: ny };
            } else if (occ) {
              if (occ.faction !== faction) pushMove(nx, ny, { isCannonLeap: true, screenPos: screen });
              break;
            }
            nx += dx;
            ny += dy;
          }
        }
        // 🐉 龍息狂潮天賦：巨龍解鎖四方向斜步機動！
        if (this.hasBlessing(faction, "dragon_overdrive")) {
          for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) pushMove(x + dx, y + dy);
        }
      } else if (type === "P") {
        const forward = faction === FACTIONS.RED ? -1 : 1;
        pushMove(x, y + forward);
        if (this.hasCrossedRiver(y, faction)) {
          pushMove(x - 1, y);
          pushMove(x + 1, y);
        }
        // ⚔️ 先鋒疾行天賦：兵卒解鎖前衝兩格與斜前突擊！
        if (this.hasBlessing(faction, "vanguard_dash")) {
          if (this.inBounds(x, y + forward) && !this.grid[y + forward][x] && this.inBounds(x, y + forward * 2) && !this.grid[y + forward * 2][x]) {
            pushMove(x, y + forward * 2);
          }
          pushMove(x - 1, y + forward);
          pushMove(x + 1, y + forward);
        }
      }

      // 👑 覺醒升階角色特權：解鎖四方向額外斜步突襲（帥除外，帥留九宮）！
      if (this.enableArcadeRules && piece.awakened && type !== "K") {
        for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          pushMove(x + dx, y + dy);
        }
      }

      return moves;
    }

    isKingInCheck(faction) {
      const king = this.getKing(faction);
      if (!king) return true;
      if (this.areKingsFacing()) return true;

      const enemy = this.opponentOf(faction);
      for (let i = 0; i < this.pieces.length; i++) {
        const p = this.pieces[i];
        if (!p.alive || p.faction !== enemy) continue;
        if (this.enableArcadeRules && p.frozenTurns > 0) continue;
        if (this._canPieceAttackTarget(p, king.x, king.y)) return true;
      }
      return false;
    }

    _canPieceAttackTarget(p, tx, ty) {
      const { x, y, type, faction } = p;
      const dx = tx - x, dy = ty - y;

      if (this.enableArcadeRules && p.awakened && type !== "K") {
        if (Math.abs(dx) === 1 && Math.abs(dy) === 1) return true;
      }
      if (type === "R") return (dx === 0 || dy === 0) && this._countBetween(x, y, tx, ty) === 0;
      if (type === "C") {
        if ((dx === 0 || dy === 0) && this._countBetween(x, y, tx, ty) === 1) return true;
        if (this.hasBlessing(faction, "dragon_overdrive") && Math.abs(dx) === 1 && Math.abs(dy) === 1) return true;
        return false;
      }
      if (type === "N") {
        const adx = Math.abs(dx), ady = Math.abs(dy);
        if ((adx === 1 && ady === 2) || (adx === 2 && ady === 1)) {
          if (this.hasBlessing(faction, "phantom_horse")) return true;
          const lx = adx === 2 ? x + Math.sign(dx) : x;
          const ly = ady === 2 ? y + Math.sign(dy) : y;
          return !this.grid[ly][lx];
        }
        return false;
      }
      if (type === "P") {
        const forward = faction === FACTIONS.RED ? -1 : 1;
        if (dx === 0 && dy === forward) return true;
        if (this.hasCrossedRiver(y, faction) && dy === 0 && Math.abs(dx) === 1) return true;
        if (this.hasBlessing(faction, "vanguard_dash") && dy === forward && Math.abs(dx) === 1) return true;
        return false;
      }
      if (type === "K") return this.inPalace(tx, ty, faction) && Math.abs(dx) + Math.abs(dy) === 1;
      if (type === "A") return this.inPalace(tx, ty, faction) && Math.abs(dx) === 1 && Math.abs(dy) === 1;
      if (type === "B") {
        if (!this.isHomeSide(ty, faction)) return false;
        return Math.abs(dx) === 2 && Math.abs(dy) === 2 && !this.grid[y + dy / 2][x + dx / 2];
      }
      return false;
    }

    _countBetween(x1, y1, x2, y2) {
      let count = 0;
      const sx = Math.sign(x2 - x1), sy = Math.sign(y2 - y1);
      let cx = x1 + sx, cy = y1 + sy;
      while (cx !== x2 || cy !== y2) {
        if (this.grid[cy][cx]) count++;
        cx += sx;
        cy += sy;
      }
      return count;
    }

    makeSimMove(move) {
      const piece = this.pieceMap.get(move.pieceId);
      const captured = move.capturedId ? this.pieceMap.get(move.capturedId) : null;
      // 模擬時若目標有聖盾：只破盾不移動位置
      if (this.enableArcadeRules && captured && captured.shielded) {
        captured.shielded = false;
        return { piece, fromX: piece.x, fromY: piece.y, captured, brokeShieldOnly: true };
      }
      const rec = { piece, fromX: piece.x, fromY: piece.y, captured, brokeShieldOnly: false };
      this.grid[piece.y][piece.x] = null;
      if (captured) captured.alive = false;
      piece.x = move.to.x;
      piece.y = move.to.y;
      this.grid[piece.y][piece.x] = piece;
      return rec;
    }

    undoSimMove(rec) {
      const { piece, fromX, fromY, captured, brokeShieldOnly } = rec;
      if (brokeShieldOnly) {
        if (captured) captured.shielded = true;
        return;
      }
      this.grid[piece.y][piece.x] = null;
      if (captured) {
        captured.alive = true;
        this.grid[captured.y][captured.x] = captured;
      }
      piece.x = fromX;
      piece.y = fromY;
      this.grid[fromY][fromX] = piece;
    }

    getLegalMovesForPiece(pieceId) {
      const piece = this.pieceMap.get(pieceId);
      if (!piece || !piece.alive) return [];
      const pseudo = this.getPseudoLegalMoves(piece);
      const legal = [];
      for (let i = 0; i < pseudo.length; i++) {
        const m = pseudo[i];
        const rec = this.makeSimMove(m);
        const safe = !this.isKingInCheck(piece.faction);
        this.undoSimMove(rec);
        if (safe) legal.push(m);
      }
      return legal;
    }

    getAllLegalMoves(faction = this.currentTurn) {
      const all = [];
      for (let i = 0; i < this.pieces.length; i++) {
        const p = this.pieces[i];
        if (!p.alive || p.faction !== faction) continue;
        const ms = this.getLegalMovesForPiece(p.id);
        for (let j = 0; j < ms.length; j++) all.push(ms[j]);
      }
      return all;
    }

    formatNotation(move, piece, captured, shieldBlocked = false) {
      const isRed = piece.faction === FACTIONS.RED;
      const numArr = isRed ? CN_NUM_RED : CN_NUM_BLK;
      const fromCol = numArr[move.from.x];
      const toCol = numArr[move.to.x];
      let action = "";
      if (move.from.y === move.to.y) action = `平${toCol}`;
      else {
        const forward = isRed ? move.to.y < move.from.y : move.to.y > move.from.y;
        const dy = Math.abs(move.to.y - move.from.y);
        const dirWord = forward ? "進" : "退";
        if (["R", "C", "P", "K"].includes(piece.type) && move.from.x === move.to.x) {
          action = `${dirWord}${["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"][dy] || dy}`;
        } else {
          action = `${dirWord}${toCol}`;
        }
      }
      if (shieldBlocked && captured) return `${piece.name}${fromCol}${action} (破${captured.name}盾!)`;
      return `${piece.name}${fromCol}${action}${captured ? ` ×${captured.name}` : ""}`;
    }

    _captureSnapshot() {
      return {
        pieces: this.pieces.map((p) => ({ ...p })),
        currentTurn: this.currentTurn,
        turnNumber: this.turnNumber,
        plyCount: this.plyCount,
        pliesWithoutCapture: this.pliesWithoutCapture,
        capturedByRed: this.capturedByRed.map((p) => ({ ...p })),
        capturedByBlack: this.capturedByBlack.map((p) => ({ ...p })),
        status: this.status,
        winner: this.winner,
        winReason: this.winReason,
        lastMove: this.lastMove ? JSON.parse(JSON.stringify(this.lastMove)) : null,
        inCheckFaction: this.inCheckFaction,
        fury: { ...this.fury },
        overdriveArmed: this.overdriveArmed,
        relics: this.relics.map((r) => ({ ...r })),
        portals: this.portals.map((pt) => ({ ...pt })),
        blessings: { red: [...this.blessings.red], black: [...this.blessings.black] },
        draftedTurns: [...this.draftedTurns],
        activeLoadout: { red: { ...this.activeLoadout.red }, black: { ...this.activeLoadout.black } },
        rerollUsedTurn: { ...this.rerollUsedTurn },
        killStreak: JSON.parse(JSON.stringify(this.killStreak)),
        stats: JSON.parse(JSON.stringify(this.stats)),
      };
    }

    _tickFrozenForFaction(faction) {
      for (const p of this.pieces) {
        if (p.alive && p.faction === faction && p.frozenTurns > 0) {
          p.frozenTurns--;
        }
      }
    }

    /* ================= 主動元素奧義技能（動態輪換 14 招！） ================= */

    getSlotSkillDef(faction, slot) {
      const pool = slot === "q" ? SKILLS.q_pool : SKILLS.w_pool;
      const curId = (this.activeLoadout[faction] && this.activeLoadout[faction][slot]) || (slot === "q" ? "overdrive" : "shield");
      return pool[curId] || Object.values(pool)[0];
    }

    _rotateSlotSkill(faction, slot) {
      const pool = slot === "q" ? SKILLS.q_pool : SKILLS.w_pool;
      const keys = Object.keys(pool);
      const curId = this.activeLoadout[faction][slot];
      const others = keys.filter((k) => k !== curId);
      if (others.length > 0) {
        this.activeLoadout[faction][slot] = others[Math.floor(Math.random() * others.length)];
      }
    }

    /**
     * 🔄 [R] 變換奧義：每回合免費換招 1 次（之後花費 10 戰意），同時將 [Q] 與 [W] 換成全新技能！
     */
    rerollSkillLoadout(faction = this.currentTurn) {
      if (!this.enableArcadeRules || this.status !== "playing" || faction !== this.currentTurn) return null;
      const isFree = this.rerollUsedTurn[faction] !== this.turnNumber;
      const cost = isFree ? 0 : 10;
      if (this.fury[faction] < cost) return { ok: false, reason: "戰意不足 10 點，下回合可免費換招！" };
      this.fury[faction] -= cost;
      this.rerollUsedTurn[faction] = this.turnNumber;
      this._rotateSlotSkill(faction, "q");
      this._rotateSlotSkill(faction, "w");
      return {
        ok: true,
        skill: "reroll",
        faction,
        wasFree: isFree,
        qDef: this.getSlotSkillDef(faction, "q"),
        wDef: this.getSlotSkillDef(faction, "w"),
      };
    }

    /**
     * 統一執行 [Q] / [W] 動態技能池（8 大招式全支援悔棋與王不見王禁手保護！）
     */
    castDynamicSkill(faction, slot, payload = {}) {
      if (!this.enableArcadeRules || this.status !== "playing" || faction !== this.currentTurn) return null;
      const def = this.getSlotSkillDef(faction, slot);
      if (!def) return null;
      const cost = this.getSkillCost(faction, def.cost);
      if (this.fury[faction] < cost) return null;

      if (def.id === "overdrive") {
        if (this.overdriveArmed) return null;
        this.snapshots.push(this._captureSnapshot());
        this.fury[faction] -= cost;
        this.overdriveArmed = true;
        this.stats[faction].skillsUsed++;
        this._rotateSlotSkill(faction, slot);
        return { ok: true, skill: "overdrive", faction, nextDef: this.getSlotSkillDef(faction, slot) };
      }

      if (def.id === "shield") {
        const target = this.pieceMap.get(payload.targetPieceId);
        if (!target || !target.alive || target.faction !== faction || target.shielded) return null;
        this.snapshots.push(this._captureSnapshot());
        this.fury[faction] -= cost;
        target.shielded = true;
        this.stats[faction].skillsUsed++;
        this._rotateSlotSkill(faction, slot);
        return { ok: true, skill: "shield", faction, target, nextDef: this.getSlotSkillDef(faction, slot) };
      }

      if (def.id === "blink_step") {
        const piece = this.pieceMap.get(payload.pieceId);
        const tx = payload.x, ty = payload.y;
        if (!piece || !piece.alive || piece.faction !== faction || piece.type === "K") return null;
        if (!this.inBounds(tx, ty) || this.grid[ty][tx]) return null;
        if (Math.max(Math.abs(tx - piece.x), Math.abs(ty - piece.y)) > 2) return null;

        this.snapshots.push(this._captureSnapshot());
        const from = { x: piece.x, y: piece.y };
        this.grid[piece.y][piece.x] = null;
        piece.x = tx;
        piece.y = ty;
        this.grid[ty][tx] = piece;
        if (this.isKingInCheck(faction)) {
          this.undoMoves(1);
          return { ok: false, reason: "閃現後會使己方主帥陷入將軍風險！" };
        }
        this.fury[faction] -= cost;
        this.stats[faction].skillsUsed++;
        this._rotateSlotSkill(faction, slot);
        this._updateCheckState();
        return { ok: true, skill: "blink_step", faction, piece, from, to: { x: tx, y: ty }, nextDef: this.getSlotSkillDef(faction, slot) };
      }

      if (def.id === "battle_cry") {
        const target = this.pieceMap.get(payload.targetPieceId);
        if (!target || !target.alive || target.faction !== faction || target.type === "K") return null;
        if (target.level >= 3 && target.shielded) return { ok: false, reason: "該英雄已達 Lv.3 無雙霸主顛峰！" };
        this.snapshots.push(this._captureSnapshot());
        this.fury[faction] -= cost;
        target.level = Math.min(3, (target.level || 1) + 1);
        target.awakened = true;
        if (target.level >= 3) target.shielded = true;
        this.stats[faction].skillsUsed++;
        this._rotateSlotSkill(faction, slot);
        return { ok: true, skill: "battle_cry", faction, target, newLevel: target.level, nextDef: this.getSlotSkillDef(faction, slot) };
      }

      if (def.id === "shock_push") {
        const target = this.pieceMap.get(payload.targetPieceId);
        if (!target || !target.alive || target.faction === faction || target.type === "K") return null;
        const pushDy = faction === FACTIONS.RED ? -1 : 1;
        const nx = target.x;
        const ny = target.y + pushDy;
        const wasInCheck = this.isKingInCheck(faction);

        this.snapshots.push(this._captureSnapshot());
        const from = { x: target.x, y: target.y };
        let pushed = false;
        let stunned = false;
        const brokeShield = !!target.shielded;
        if (target.shielded) target.shielded = false;

        if (this.inBounds(nx, ny) && !this.grid[ny][nx]) {
          this.grid[target.y][target.x] = null;
          target.y = ny;
          this.grid[ny][nx] = target;
          if ((!wasInCheck && this.isKingInCheck(faction)) || this.areKingsFacing()) {
            this.undoMoves(1);
            return { ok: false, reason: "擊退該敵將將觸發「王不見王」或將軍禁手！" };
          }
          pushed = true;
        } else {
          target.frozenTurns = Math.max(target.frozenTurns, 1);
          stunned = true;
        }
        this.fury[faction] -= cost;
        this.stats[faction].skillsUsed++;
        this._rotateSlotSkill(faction, slot);
        this._updateCheckState();
        return { ok: true, skill: "shock_push", faction, target, from, to: { x: target.x, y: target.y }, pushed, stunned, brokeShield, nextDef: this.getSlotSkillDef(faction, slot) };
      }

      if (def.id === "gravity_bind") {
        const target = this.pieceMap.get(payload.targetPieceId);
        if (!target || !target.alive || target.faction === faction || target.type === "K") return null;
        this.snapshots.push(this._captureSnapshot());
        this.fury[faction] -= cost;
        target.frozenTurns = Math.max(target.frozenTurns, 1);
        this.stats[faction].skillsUsed++;
        this._rotateSlotSkill(faction, slot);
        this._updateCheckState();
        return { ok: true, skill: "gravity_bind", faction, target, nextDef: this.getSlotSkillDef(faction, slot) };
      }

      if (def.id === "summon_portal") {
        this.snapshots.push(this._captureSnapshot());
        this.fury[faction] -= cost;
        this._spawnPortals();
        this.addFury(faction, 10);
        this.stats[faction].skillsUsed++;
        this._rotateSlotSkill(faction, slot);
        return { ok: true, skill: "summon_portal", faction, portals: this.portals, nextDef: this.getSlotSkillDef(faction, slot) };
      }

      if (def.id === "relic_rain") {
        this.snapshots.push(this._captureSnapshot());
        this.fury[faction] -= cost;
        const spawned = this._spawnRelics(Math.min(4, this.relics.length + 2));
        this.stats[faction].skillsUsed++;
        this._rotateSlotSkill(faction, slot);
        return { ok: true, skill: "relic_rain", faction, spawned, nextDef: this.getSlotSkillDef(faction, slot) };
      }

      return null;
    }

    activateOverdrive(faction = this.currentTurn) {
      return this.castDynamicSkill(faction, "q");
    }

    castShield(faction, targetPieceId) {
      if (!this.enableArcadeRules || this.status !== "playing" || faction !== this.currentTurn) return null;
      const cost = this.getSkillCost(faction, SKILLS.shield.cost);
      const target = this.pieceMap.get(targetPieceId);
      if (!target || !target.alive || target.faction !== faction || target.shielded) return null;
      if (this.fury[faction] < cost) return null;

      this.snapshots.push(this._captureSnapshot());
      this.fury[faction] -= cost;
      target.shielded = true;
      this.stats[faction].skillsUsed++;
      return { ok: true, skill: "shield", faction, target };
    }

    castMapUltimate(faction, payload = {}) {
      if (!this.enableArcadeRules || this.status !== "playing" || faction !== this.currentTurn) return null;
      const ultDef = SKILLS.map_ult[this.mapId];
      const ultCost = ultDef ? this.getSkillCost(faction, ultDef.cost) : 999;
      if (!ultDef || this.fury[faction] < ultCost) return null;

      if (this.mapId === "magma") {
        // 🔥 天降隕石：直接轟殺敵方任一非主帥單位（若有護盾則破盾）
        const target = this.pieceMap.get(payload.targetPieceId);
        if (!target || !target.alive || target.faction === faction || target.type === "K") return null;
        const wasInCheck = this.isKingInCheck(faction);
        this.snapshots.push(this._captureSnapshot());
        let brokeShield = false;
        if (target.shielded) {
          target.shielded = false;
          brokeShield = true;
        } else {
          target.alive = false;
          this.grid[target.y][target.x] = null;
          if ((!wasInCheck && this.isKingInCheck(faction)) || this.areKingsFacing()) {
            this.undoMoves(1);
            return { ok: false, reason: "轟毀該單位將觸發「王不見王」或將軍禁手！" };
          }
          if (faction === FACTIONS.RED) this.capturedByRed.push({ ...target });
          else this.capturedByBlack.push({ ...target });
          this.stats[faction].captures++;
          this.addFury(this.opponentOf(faction), 18);
        }
        this.fury[faction] -= ultCost;
        this.stats[faction].skillsUsed++;
        this._updateCheckState();
        return { ok: true, skill: "magma_meteor", faction, target, brokeShield };
      }

      if (this.mapId === "ice") {
        // ❄️ 極冰封凍：冰封敵方任一非主帥單位 2 回合！
        const target = this.pieceMap.get(payload.targetPieceId);
        if (!target || !target.alive || target.faction === faction || target.type === "K") return null;
        this.snapshots.push(this._captureSnapshot());
        this.fury[faction] -= ultCost;
        target.frozenTurns = 2;
        this.stats[faction].skillsUsed++;
        this._updateCheckState();
        return { ok: true, skill: "ice_freeze", faction, target };
      }

      if (this.mapId === "thunder") {
        // ⚡ 雷霆換位：己方兩名非主帥角色瞬間互換位置！
        const pA = this.pieceMap.get(payload.pieceIdA);
        const pB = this.pieceMap.get(payload.pieceIdB);
        if (!pA || !pB || !pA.alive || !pB.alive || pA.id === pB.id) return null;
        if (pA.faction !== faction || pB.faction !== faction || pA.type === "K" || pB.type === "K") return null;

        this.snapshots.push(this._captureSnapshot());
        const ax = pA.x, ay = pA.y, bx = pB.x, by = pB.y;
        this.grid[ay][ax] = pB;
        this.grid[by][bx] = pA;
        pA.x = bx; pA.y = by;
        pB.x = ax; pB.y = ay;

        // 不可換成讓自己主帥被將軍或王不見王
        if (this.isKingInCheck(faction)) {
          this.undoMoves(1);
          return { ok: false, reason: "換位後會使己方主帥暴露於將軍風險！" };
        }
        this.fury[faction] -= ultCost;
        this.stats[faction].skillsUsed++;
        this._updateCheckState();
        return { ok: true, skill: "thunder_swap", faction, pieceA: pA, pieceB: pB };
      }

      if (this.mapId === "forest") {
        // 🌿 萬木復甦：從己方陣亡列表復活最強一尊大將於指定己方半場空位！
        const tx = payload.x, ty = payload.y;
        if (!this.inBounds(tx, ty) || !this.isHomeSide(ty, faction) || this.grid[ty][tx]) return null;
        const deadAllies = this.pieces.filter((p) => !p.alive && p.faction === faction && p.type !== "K");
        if (deadAllies.length === 0) return { ok: false, reason: "目前尚無陣亡友軍可供復活！" };

        deadAllies.sort((a, b) => PIECE_TYPES[b.type].value - PIECE_TYPES[a.type].value);
        const revived = deadAllies[0];

        const wasInCheck = this.isKingInCheck(faction);
        this.snapshots.push(this._captureSnapshot());
        revived.alive = true;
        revived.x = tx;
        revived.y = ty;
        revived.shielded = true; // 重生附贈一層靈森護盾！
        revived.frozenTurns = 0;
        this.grid[ty][tx] = revived;

        if (!wasInCheck && this.isKingInCheck(faction)) {
          this.undoMoves(1);
          return { ok: false, reason: "於此格復甦會成為敵方炮架使主帥受將軍！" };
        }

        // 同步從對方俘虜欄移除
        const oppTray = faction === FACTIONS.RED ? this.capturedByBlack : this.capturedByRed;
        const idx = oppTray.findIndex((c) => c.id === revived.id);
        if (idx >= 0) oppTray.splice(idx, 1);

        this.fury[faction] -= ultCost;
        this.stats[faction].skillsUsed++;
        this._updateCheckState();
        return { ok: true, skill: "forest_revive", faction, revived };
      }

      if (this.mapId === "ocean") {
        // 🌊 怒海狂濤：沿指定縱列掀起巨型海嘯，將整列敵方非主帥擊退一格、震碎護盾並冰封領頭！
        const target = payload.targetPieceId ? this.pieceMap.get(payload.targetPieceId) : null;
        const colX = target ? target.x : payload.colX;
        if (colX === undefined || colX < 0 || colX >= BOARD_COLS) return null;
        const opp = this.opponentOf(faction);
        const colEnemies = this.pieces.filter((p) => p.alive && p.faction === opp && p.type !== "K" && p.x === colX);
        if (colEnemies.length === 0) return { ok: false, reason: "該縱列沒有敵方非主帥目標！" };

        const pushDy = faction === FACTIONS.RED ? -1 : 1; // 紅方向上推(-1)，黑方向下推(+1)
        const wasInCheck = this.isKingInCheck(faction);
        this.snapshots.push(this._captureSnapshot());

        // 從靠近敵方底線的單位先往後推，避免互撞
        colEnemies.sort((a, b) => (pushDy < 0 ? a.y - b.y : b.y - a.y));
        const affected = [];
        for (const e of colEnemies) {
          const from = { x: e.x, y: e.y };
          if (e.shielded) e.shielded = false;
          const ny = e.y + pushDy;
          if (this.inBounds(e.x, ny) && !this.grid[ny][e.x]) {
            this.grid[e.y][e.x] = null;
            e.y = ny;
            this.grid[ny][e.x] = e;
          }
          affected.push({ piece: e, from, to: { x: e.x, y: e.y } });
        }
        // 最前排敵軍被狂濤凍結 1 回合！
        const frontEnemy = colEnemies[colEnemies.length - 1];
        if (frontEnemy) frontEnemy.frozenTurns = Math.max(frontEnemy.frozenTurns, 1);

        if ((!wasInCheck && this.isKingInCheck(faction)) || this.areKingsFacing()) {
          this.undoMoves(1);
          return { ok: false, reason: "海嘯擊退將觸發「王不見王」或將軍禁手！" };
        }

        this.fury[faction] -= ultCost;
        this.stats[faction].skillsUsed++;
        this._updateCheckState();
        return { ok: true, skill: "ocean_tsunami", faction, colX, affected, leadTitle: frontEnemy ? frontEnemy.title : "" };
      }

      if (this.mapId === "cosmos") {
        // 🌌 黑洞坍縮：於敵方目標降下 3D 旋轉黑洞，破盾並凍結目標及周圍相鄰敵軍 1 回合＋虹吸 20 戰意！
        const target = this.pieceMap.get(payload.targetPieceId);
        if (!target || !target.alive || target.faction === faction || target.type === "K") return null;
        const opp = this.opponentOf(faction);

        this.snapshots.push(this._captureSnapshot());
        const victims = this.pieces.filter(
          (e) => e.alive && e.faction === opp && e.type !== "K" && Math.abs(e.x - target.x) <= 1 && Math.abs(e.y - target.y) <= 1
        );
        for (const v of victims) {
          if (v.shielded) v.shielded = false;
          v.frozenTurns = Math.max(v.frozenTurns, 1);
        }
        this.fury[faction] -= ultCost;
        this.fury[opp] = Math.max(0, (this.fury[opp] || 0) - 20);
        this.addFury(faction, 15);
        this.stats[faction].skillsUsed++;
        this._updateCheckState();
        return { ok: true, skill: "cosmos_singularity", faction, target, affectedCount: victims.length };
      }

      return null;
    }

    /**
     * 正式執行落子（支援護盾擋殺、神符搶點、連殺賞金、疾風再動與將軍絕殺）
     */
    commitMove(move) {
      if (this.status !== "playing") return null;
      const piece = this.pieceMap.get(move.pieceId);
      if (!piece || !piece.alive || piece.faction !== this.currentTurn) return null;

      this.snapshots.push(this._captureSnapshot());

      const captured = move.capturedId ? this.pieceMap.get(move.capturedId) : null;
      const st = this.stats[piece.faction];
      const oppFaction = this.opponentOf(piece.faction);

      // ===== 情況 1：目標擁有「元素聖盾」→ 破盾反彈，目標存活且攻擊方退回原格！ =====
      if (this.enableArcadeRules && captured && captured.shielded) {
        captured.shielded = false;
        st.moves++;
        this.addFury(piece.faction, 16);
        this.addFury(oppFaction, 14);
        this.plyCount++;

        const notation = this.formatNotation(move, piece, captured, true);
        const grantedExtra = this.overdriveArmed;
        this.overdriveArmed = false;

        this._tickFrozenForFaction(piece.faction);
        const nextFaction = grantedExtra ? piece.faction : oppFaction;
        if (nextFaction === FACTIONS.RED && !grantedExtra) this.turnNumber++;
        this.currentTurn = nextFaction;

        const committed = {
          ...move,
          capturedId: null, // 目標未死！
          shieldBrokenTargetId: captured.id,
          shieldBrokenTargetTitle: captured.title,
          blockedByShield: true,
          notation,
          pieceName: piece.name,
          pieceTitle: piece.title,
          capturedName: null,
          capturedTitle: null,
          pickedRelic: null,
          streakCount: 0,
          extraTurnGranted: grantedExtra,
          turnNumber: this.turnNumber,
          ply: this.plyCount,
          deliveredCheck: false,
        };
        this.lastMove = committed;
        this.history.push(committed);
        this._updateCheckState();
        return committed;
      }

      // ===== 情況 2：正常移動或擊殺 =====
      const notation = this.formatNotation(move, piece, captured, false);
      this.grid[piece.y][piece.x] = null;
      if (captured) {
        captured.alive = false;
        captured.frozenTurns = 0;
        if (piece.faction === FACTIONS.RED) this.capturedByRed.push({ ...captured });
        else this.capturedByBlack.push({ ...captured });
      }
      piece.x = move.to.x;
      piece.y = move.to.y;
      piece.moveCount++;
      if (captured) piece.captures++;
      this.grid[piece.y][piece.x] = piece;

      st.moves++;
      let streakCount = 0;
      let evolvedToLevel = 0;
      let splashFrozenTitle = null;
      if (captured) {
        st.captures++;
        if (["R", "C", "N"].includes(captured.type)) st.majorCaptures++;
        this.pliesWithoutCapture = 0;
        this.addFury(piece.faction, 25);
        this.addFury(oppFaction, 18); // 逆風戰意補償！
        if (this.hasBlessing(piece.faction, "bloodlust_ascend")) this.addFury(piece.faction, 15);
        if (piece.type === "C" && this.hasBlessing(piece.faction, "dragon_overdrive")) this.addFury(piece.faction, 25);

        // ⭐ 英雄擊殺進化系統 (Lv.1 → Lv.2 覺醒英靈 → Lv.3 無雙霸主！)
        if (this.enableArcadeRules && piece.type !== "K") {
          if (piece.captures === 1 && piece.level < 2) {
            piece.level = 2;
            piece.awakened = true;
            if (this.hasBlessing(piece.faction, "bloodlust_ascend")) piece.shielded = true;
            evolvedToLevel = 2;
          } else if (piece.captures >= 2 && piece.level < 3) {
            piece.level = 3;
            piece.awakened = true;
            piece.shielded = true;
            evolvedToLevel = 3;
          }
        }

        // ❄️ 震盪冰裂天賦：擊殺時隨機冰封 1 名鄰近敵方非主帥大將！
        if (this.hasBlessing(piece.faction, "splash_frost")) {
          const adjEnemies = this.pieces.filter(
            (e) =>
              e.alive &&
              e.faction === oppFaction &&
              e.type !== "K" &&
              e.frozenTurns === 0 &&
              Math.abs(e.x - piece.x) <= 1 &&
              Math.abs(e.y - piece.y) <= 1
          );
          if (adjEnemies.length > 0) {
            const victim = adjEnemies[Math.floor(Math.random() * adjEnemies.length)];
            victim.frozenTurns = 1;
            splashFrozenTitle = victim.title;
          }
        }

        // 連殺賞金判定（4 半步內連續擊殺即觸發連殺！）
        const ks = this.killStreak[piece.faction];
        if (this.plyCount - ks.lastPly <= 4) ks.count++;
        else ks.count = 1;
        ks.lastPly = this.plyCount;
        streakCount = ks.count;
        if (streakCount > st.maxStreak) st.maxStreak = streakCount;
        if (streakCount >= 2) this.addFury(piece.faction, 15);
      } else {
        this.pliesWithoutCapture++;
        this.addFury(piece.faction, 12);
      }
      if (move.isCannonLeap) st.cannonLeaps++;

      // 🌀 檢查是否踏入「3D 雙向空間傳送門」觸發瞬間傳送（甚至傳送擊殺 Telefrag！）
      let portalWarp = null;
      if (this.enableArcadeRules && (!captured || captured.type !== "K")) {
        const enteredPortal = this.getPortalAt(piece.x, piece.y);
        if (enteredPortal) {
          const exitPortal = this.getLinkedPortal(enteredPortal);
          if (exitPortal) {
            const exitOcc = this.grid[exitPortal.y][exitPortal.x];
            const canTelefrag = exitOcc && exitOcc.faction !== piece.faction && exitOcc.type !== "K" && !exitOcc.shielded;
            if (!exitOcc || canTelefrag) {
              const prevX = piece.x, prevY = piece.y;
              this.grid[prevY][prevX] = null;
              if (canTelefrag) exitOcc.alive = false;
              piece.x = exitPortal.x;
              piece.y = exitPortal.y;
              this.grid[piece.y][piece.x] = piece;
              if (this.isKingInCheck(piece.faction)) {
                // 傳送會導致自己被將軍則取消傳送
                this.grid[piece.y][piece.x] = canTelefrag ? exitOcc : null;
                if (canTelefrag) exitOcc.alive = true;
                piece.x = prevX;
                piece.y = prevY;
                this.grid[prevY][prevX] = piece;
              } else {
                st.portalsUsed = (st.portalsUsed || 0) + 1;
                if (canTelefrag) {
                  if (piece.faction === FACTIONS.RED) this.capturedByRed.push({ ...exitOcc });
                  else this.capturedByBlack.push({ ...exitOcc });
                  st.captures++;
                  this.addFury(piece.faction, 20);
                }
                if (this.hasBlessing(piece.faction, "portal_master")) {
                  this.addFury(piece.faction, 25);
                  piece.shielded = true;
                }
                portalWarp = {
                  from: { x: prevX, y: prevY },
                  to: { x: exitPortal.x, y: exitPortal.y },
                  telefragId: canTelefrag ? exitOcc.id : null,
                  telefragTitle: canTelefrag ? exitOcc.title : null,
                };
              }
            }
          }
        }
      }

      // 檢查是否搶到戰場元素神符！
      let pickedRelic = null;
      let relicExtraTurn = false;
      if (this.enableArcadeRules) {
        const rIdx = this.relics.findIndex((r) => r.x === piece.x && r.y === piece.y);
        if (rIdx >= 0) {
          pickedRelic = this.relics.splice(rIdx, 1)[0];
          st.relicsPicked++;
          if (pickedRelic.type === "fury") this.addFury(piece.faction, 45);
          else if (pickedRelic.type === "shield") piece.shielded = true;
          else if (pickedRelic.type === "swift") relicExtraTurn = true;
          else if (pickedRelic.type === "ascend") piece.awakened = true;
        }
      }

      this.plyCount++;
      const wasOverdrive = this.overdriveArmed;
      const grantedExtra = wasOverdrive || relicExtraTurn;
      this.overdriveArmed = false;

      // 每 3 半步自動於戰場補充新元素神符，維持中場搶點樂趣
      let newlySpawnedRelics = [];
      if (this.enableArcadeRules && this.plyCount % 3 === 0 && this.relics.length < 2) {
        newlySpawnedRelics = this._spawnRelics(2);
      }

      const committed = {
        ...move,
        blockedByShield: false,
        notation,
        pieceName: piece.name,
        pieceTitle: piece.title,
        capturedName: captured ? captured.name : null,
        capturedTitle: captured ? captured.title : null,
        pickedRelic,
        newlySpawnedRelics,
        portalWarp,
        evolvedToLevel,
        splashFrozenTitle,
        streakCount,
        extraTurnGranted: false,
        turnNumber: this.turnNumber,
        ply: this.plyCount,
        deliveredCheck: false,
      };

      // 判定勝負
      if (captured && captured.type === "K") {
        this.status = "king_captured";
        this.winner = piece.faction;
        this.winReason = "長驅直入，斬將奪帥！";
        this.endedAt = Date.now();
        this.inCheckFaction = null;
      } else {
        const oppInCheck = this.isKingInCheck(oppFaction);
        committed.deliveredCheck = oppInCheck;
        if (oppInCheck) {
          st.checks++;
          this.addFury(piece.faction, 15);
          this.inCheckFaction = oppFaction;
        } else {
          this.inCheckFaction = null;
        }

        // 若沒觸發額外再動，才檢查對手是否困斃並推進回合
        if (grantedExtra && !oppInCheck) {
          committed.extraTurnGranted = true;
          this.currentTurn = piece.faction;
        } else {
          if (wasOverdrive && oppInCheck) this.addFury(piece.faction, this.getSkillCost(piece.faction, SKILLS.overdrive.cost));
          this._tickFrozenForFaction(piece.faction);
          this.currentTurn = oppFaction;
          if (oppFaction === FACTIONS.RED) this.turnNumber++;

          const oppMoves = this.getAllLegalMoves(oppFaction);
          if (oppMoves.length === 0) {
            this.status = oppInCheck ? "checkmate" : "stalemate";
            this.winner = piece.faction;
            this.winReason = oppInCheck ? "神機絕殺・無路可逃！" : "重圍困斃・大獲全勝！";
            this.endedAt = Date.now();
          } else if (this.pliesWithoutCapture >= 120) {
            this.status = "draw";
            this.winner = "draw";
            this.winReason = "六十回合未見勝負，雙方休戰和局";
            this.endedAt = Date.now();
          }
        }
      }

      this.lastMove = committed;
      this.history.push(committed);
      return committed;
    }

    _updateCheckState() {
      if (this.isKingInCheck(FACTIONS.RED)) this.inCheckFaction = FACTIONS.RED;
      else if (this.isKingInCheck(FACTIONS.BLACK)) this.inCheckFaction = FACTIONS.BLACK;
      else this.inCheckFaction = null;
    }

    undoMoves(steps = 1) {
      let undone = 0;
      while (steps > 0 && this.snapshots.length > 0) {
        const snap = this.snapshots.pop();
        if (this.history.length > 0 && snap.plyCount < this.plyCount) this.history.pop();
        this.pieces = snap.pieces.map((p) => ({ ...p }));
        this.pieceMap = new Map();
        this.grid = this._createEmptyGrid();
        for (const p of this.pieces) {
          this.pieceMap.set(p.id, p);
          if (p.alive) this.grid[p.y][p.x] = p;
        }
        this.currentTurn = snap.currentTurn;
        this.turnNumber = snap.turnNumber;
        this.plyCount = snap.plyCount;
        this.pliesWithoutCapture = snap.pliesWithoutCapture;
        this.capturedByRed = snap.capturedByRed;
        this.capturedByBlack = snap.capturedByBlack;
        this.status = snap.status;
        this.winner = snap.winner;
        this.winReason = snap.winReason;
        this.lastMove = snap.lastMove;
        this.inCheckFaction = snap.inCheckFaction;
        this.fury = { ...snap.fury };
        this.overdriveArmed = snap.overdriveArmed;
        this.relics = snap.relics.map((r) => ({ ...r }));
        this.portals = (snap.portals || []).map((pt) => ({ ...pt }));
        this.blessings = snap.blessings ? { red: [...snap.blessings.red], black: [...snap.blessings.black] } : { red: [], black: [] };
        this.draftedTurns = [...(snap.draftedTurns || [])];
        if (snap.activeLoadout) {
          this.activeLoadout = { red: { ...snap.activeLoadout.red }, black: { ...snap.activeLoadout.black } };
        }
        if (snap.rerollUsedTurn) this.rerollUsedTurn = { ...snap.rerollUsedTurn };
        this.killStreak = snap.killStreak;
        this.stats = snap.stats;
        this.endedAt = null;
        steps--;
        undone++;
      }
      return undone;
    }

    resign(faction) {
      if (this.status !== "playing") return;
      this.status = "resigned";
      this.winner = this.opponentOf(faction);
      this.winReason = faction === FACTIONS.RED ? "紅方主動鳴金認輸" : "黑方主動鳴金認輸";
      this.endedAt = Date.now();
    }

    getSettlementReport(perspectiveFaction = this.playerFaction) {
      const endMs = this.endedAt || Date.now();
      const durationSec = Math.max(1, Math.round((endMs - this.startedAt) / 1000));
      const isDraw = this.winner === "draw";
      const playerWon = !isDraw && this.winner === perspectiveFaction;
      const mySt = this.stats[perspectiveFaction];
      const oppFaction = this.opponentOf(perspectiveFaction);
      const oppSt = this.stats[oppFaction];

      const myPieces = this.pieces.filter((p) => p.faction === perspectiveFaction);
      let mvp = myPieces[0] || null;
      let bestMvpScore = -1;
      for (const p of myPieces) {
        const sc = p.captures * 55 + p.moveCount * 4 + (p.awakened ? 40 : 0) + (p.alive ? 12 : 0);
        if (sc > bestMvpScore) {
          bestMvpScore = sc;
          mvp = p;
        }
      }

      let myMaterial = 0;
      for (const p of this.pieces) {
        if (p.alive && p.faction === perspectiveFaction && p.type !== "K") {
          myMaterial += PIECE_TYPES[p.type].value;
        }
      }

      let score = playerWon ? 1200 : isDraw ? 550 : 200;
      score += mySt.captures * 130 + mySt.majorCaptures * 140 + mySt.cannonLeaps * 120 + mySt.checks * 90;
      score += mySt.skillsUsed * 110 + mySt.relicsPicked * 100 + mySt.maxStreak * 150;
      score += Math.round(myMaterial * 0.16);

      let rank = "C";
      if (playerWon && score >= 2500) rank = "S";
      else if (playerWon && score >= 1800) rank = "A";
      else if (playerWon || score >= 1100) rank = "B";

      const badges = [];
      if (playerWon && rank === "S") badges.push({ icon: "👑", title: "萬象棋聖", desc: "以 S 級傳奇戰績稱霸元素戰場" });
      if (mySt.maxStreak >= 2) badges.push({ icon: "🔥", title: `${mySt.maxStreak} 連斬無雙`, desc: `單局創下最高 ${mySt.maxStreak} 連殺紀錄` });
      if (mySt.skillsUsed >= 2) badges.push({ icon: "⚡", title: "奧義大師", desc: `靈活施放 ${mySt.skillsUsed} 次元素主動大招` });
      if (mySt.relicsPicked >= 2) badges.push({ icon: "💎", title: "神符獵手", desc: `搶奪 ${mySt.relicsPicked} 枚戰場元素神符` });
      if (mySt.cannonLeaps >= 2) badges.push({ icon: "💥", title: "神砲無雙", desc: `精準施展 ${mySt.cannonLeaps} 次翻山砲擊` });
      if (playerWon && oppSt.captures <= 3) badges.push({ icon: "🛡️", title: "銅牆鐵壁", desc: "戰損不超過 3 子便贏得勝利" });
      if (badges.length === 0) badges.push({ icon: "♟️", title: "初戰神域", desc: "完成一場萬象元素象棋對局" });

      let endingKey = "temporal_defeat";
      if (isDraw) endingKey = "draw_balance";
      else if (playerWon) {
        if (rank === "S") endingKey = "true_sovereign";
        else endingKey = perspectiveFaction === FACTIONS.RED ? "red_victory" : "black_victory";
      }

      return {
        winner: this.winner,
        playerFaction: perspectiveFaction,
        playerWon,
        isDraw,
        status: this.status,
        winReason: this.winReason,
        boardMode: this.boardMode,
        mapId: this.mapId,
        turnNumber: this.turnNumber,
        plyCount: this.plyCount,
        durationSec,
        score,
        rank,
        myStats: mySt,
        oppStats: oppSt,
        capturedEnemies: perspectiveFaction === FACTIONS.RED ? this.capturedByRed : this.capturedByBlack,
        lostAllies: perspectiveFaction === FACTIONS.RED ? this.capturedByBlack : this.capturedByRed,
        mvpPiece: mvp,
        badges,
        endingKey,
      };
    }
  }

  global.ChronoLogic = global.ChronoLogic || {};
  global.ChronoLogic.Engine = ChronoXiangqiEngine;
})(window);
