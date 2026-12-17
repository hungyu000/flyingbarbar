/**
 * 遊戲邏輯分支：標準中國象棋 Alpha-Beta 智慧對弈 AI 與棋聖指路引擎 (ChronoAI)
 * 暴露於 window.ChronoLogic.AI
 */
(function (global) {
  const Cfg = global.ChronoLogic.Config;
  const { FACTIONS, PIECE_TYPES, AI_DIFFICULTIES } = Cfg;

  function evaluatePiecePosition(p) {
    const isRed = p.faction === FACTIONS.RED;
    const forwardRank = isRed ? 9 - p.y : p.y; // 0 = 底線, 9 = 敵底線
    const centerDist = Math.abs(p.x - 4);
    let bonus = 0;

    if (p.type === "P") {
      if (forwardRank >= 5) {
        bonus += 85 + (forwardRank - 5) * 22 - centerDist * 9;
      } else {
        bonus += forwardRank * 6;
      }
    } else if (p.type === "N") {
      bonus += (4 - centerDist) * 16 + Math.min(forwardRank, 7) * 11;
    } else if (p.type === "C") {
      bonus += (4 - centerDist) * 18 + (forwardRank === 2 ? 12 : 0);
    } else if (p.type === "R") {
      bonus += (4 - centerDist) * 10 + Math.min(forwardRank, 8) * 9;
    } else if (p.type === "A" || p.type === "B") {
      bonus += forwardRank === 1 || forwardRank === 2 ? 12 : 0;
    } else if (p.type === "K") {
      bonus += (2 - Math.abs(p.x - 4)) * 14;
    }
    return bonus;
  }

  function evaluateBoard(engine, aiFaction) {
    let score = 0;
    for (let i = 0; i < engine.pieces.length; i++) {
      const p = engine.pieces[i];
      if (!p.alive) continue;
      const val = PIECE_TYPES[p.type].value + evaluatePiecePosition(p);
      score += p.faction === aiFaction ? val : -val;
    }
    return score;
  }

  function scoreMoveHeuristic(move) {
    let s = 0;
    if (move.capturedType) {
      s += PIECE_TYPES[move.capturedType].value * 10 - PIECE_TYPES[move.pieceType].value;
    }
    if (move.isCannonLeap) s += 160;
    if (move.relicAtTarget) s += 240; // 鼓勵 AI 主動爭奪元素神符！
    return s;
  }

  class ChronoAI {
    constructor(difficulty = "master") {
      this.difficulty = difficulty;
    }

    setDifficulty(diff) {
      if (AI_DIFFICULTIES[diff]) this.difficulty = diff;
    }

    chooseBestMove(engine, faction = engine.currentTurn, overrideDiff = null) {
      const diffCfg = AI_DIFFICULTIES[overrideDiff || this.difficulty] || AI_DIFFICULTIES.master;
      const legalMoves = engine.getAllLegalMoves(faction);
      if (legalMoves.length === 0) return null;
      if (legalMoves.length === 1) return legalMoves[0];

      legalMoves.sort((a, b) => scoreMoveHeuristic(b) - scoreMoveHeuristic(a));

      const maxDepth = diffCfg.depth;
      const startTime = performance.now();
      const timeBudgetMs = maxDepth >= 3 ? 680 : 320;
      let nodesVisited = 0;
      const maxNodes = maxDepth >= 3 ? 22000 : 6000;

      const alphabeta = (depth, alpha, beta, maximizing, sideToMove) => {
        nodesVisited++;
        if (depth === 0 || nodesVisited >= maxNodes || performance.now() - startTime > timeBudgetMs) {
          return evaluateBoard(engine, faction);
        }

        const moves = engine.getAllLegalMoves(sideToMove);
        if (moves.length === 0) {
          return maximizing ? -90000 - depth * 100 : 90000 + depth * 100;
        }

        moves.sort((a, b) => scoreMoveHeuristic(b) - scoreMoveHeuristic(a));
        const limit = depth >= 2 ? Math.min(moves.length, 28) : Math.min(moves.length, 38);
        const opp = engine.opponentOf(sideToMove);

        if (maximizing) {
          let best = -Infinity;
          for (let i = 0; i < limit; i++) {
            const rec = engine.makeSimMove(moves[i]);
            const val = alphabeta(depth - 1, alpha, beta, false, opp);
            engine.undoSimMove(rec);
            if (val > best) best = val;
            if (best > alpha) alpha = best;
            if (beta <= alpha) break;
          }
          return best;
        } else {
          let best = Infinity;
          for (let i = 0; i < limit; i++) {
            const rec = engine.makeSimMove(moves[i]);
            const val = alphabeta(depth - 1, alpha, beta, true, opp);
            engine.undoSimMove(rec);
            if (val < best) best = val;
            if (best < beta) beta = best;
            if (beta <= alpha) break;
          }
          return best;
        }
      };

      const opp = engine.opponentOf(faction);
      const scored = [];
      let alpha = -Infinity;

      for (let i = 0; i < legalMoves.length; i++) {
        const m = legalMoves[i];
        const rec = engine.makeSimMove(m);
        const oppKingDead = !engine.getKing(opp);
        let val;
        if (oppKingDead) {
          val = 100000;
        } else if (maxDepth <= 1) {
          val = evaluateBoard(engine, faction);
          if (engine.isKingInCheck(opp)) val += 55;
        } else {
          val = alphabeta(maxDepth - 1, alpha, Infinity, false, opp);
          if (engine.isKingInCheck(opp)) val += 35;
        }
        engine.undoSimMove(rec);

        const noise = (Math.random() - 0.5) * diffCfg.randomness;
        scored.push({ move: m, score: val + noise });
        if (val > alpha) alpha = val;
        if (val >= 85000) break;
      }

      scored.sort((a, b) => b.score - a.score);
      return scored[0].move;
    }

    /**
     * AI 智慧判斷是否於本回合施放主動技能（護盾／冰凍／隕石），增添對局刺激感！
     */
    chooseAISkill(engine, faction) {
      if (!engine.enableArcadeRules || engine.status !== "playing") return null;
      const fury = engine.fury[faction] || 0;
      const ultDef = Cfg.SKILLS.map_ult[engine.mapId];
      const opp = engine.opponentOf(faction);

      // 高戰意時優先考慮施放地圖大招（50% 機率避免過於無解）
      if (ultDef && fury >= engine.getSkillCost(faction, ultDef.cost) && Math.random() < 0.55) {
        const enemies = engine.pieces.filter((p) => p.alive && p.faction === opp && p.type !== "K");
        enemies.sort((a, b) => PIECE_TYPES[b.type].value - PIECE_TYPES[a.type].value);
        if (engine.mapId === "magma" && enemies.length > 0 && PIECE_TYPES[enemies[0].type].value >= 460) {
          return { kind: "map_ult", payload: { targetPieceId: enemies[0].id } };
        }
        if (engine.mapId === "ice" && enemies.length > 0 && enemies[0].frozenTurns === 0) {
          return { kind: "map_ult", payload: { targetPieceId: enemies[0].id } };
        }
        if ((engine.mapId === "ocean" || engine.mapId === "cosmos") && enemies.length > 0) {
          return { kind: "map_ult", payload: { targetPieceId: enemies[0].id } };
        }
        if (engine.mapId === "forest") {
          const dead = engine.pieces.filter((p) => !p.alive && p.faction === faction && p.type !== "K");
          if (dead.length > 0) {
            const homeY = faction === FACTIONS.RED ? 7 : 2;
            for (let x = 2; x <= 6; x++) {
              if (!engine.getPieceAt(x, homeY)) return { kind: "map_ult", payload: { x, y: homeY } };
            }
          }
        }
      }

      // 中戰意時幫大子（車/馬/炮）或被威脅主帥上聖盾
      if (fury >= engine.getSkillCost(faction, Cfg.SKILLS.shield.cost) && Math.random() < 0.35) {
        const myMajors = engine.pieces.filter(
          (p) => p.alive && p.faction === faction && !p.shielded && ["R", "C", "N"].includes(p.type)
        );
        if (myMajors.length > 0) {
          const pick = myMajors[Math.floor(Math.random() * myMajors.length)];
          return { kind: "shield", targetPieceId: pick.id };
        }
      }
      return null;
    }

    getBestHint(engine) {
      return this.chooseBestMove(engine, engine.currentTurn, "master");
    }
  }

  global.ChronoLogic = global.ChronoLogic || {};
  global.ChronoLogic.AI = ChronoAI;
})(window);
