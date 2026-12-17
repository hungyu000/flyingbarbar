# 遊戲邏輯分支 (`遊戲邏輯`) — 《萬象神域：4D 元素象棋》

- `ARCHITECTURE.md`：架構與四大元素地圖規則規格書
- `pieceConfig.js`：四大可選元素地圖 (`magma` / `ice` / `thunder` / `forest`)、各主題專屬棋子稱號與開局模式
- `gameEngine.js`：完整 9×10 中國象棋合法步、將軍/絕殺/困斃/王不見王、悔棋與結算系統
- `aiEngine.js`：三段難度 Alpha-Beta 剪枝 AI 與提示引擎
- `tests/test_logic.html`：自動化規則單元測試頁
