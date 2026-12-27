遊戲背景音樂（檔名區分大小寫）

HOME.MP3 — 世界地圖與一般選單
TREASURE_SHOP_BELLS.mp3 — 英雄競技場大廳、商店、抽角色、排位賽配對倒數與賽後結算
BATTLE.MP3 — 單人測驗、終極試煉與片語測驗
PIXEL_HERO_CLASH.mp3 — 休閒賽從雙方進場開始，排位賽從第 1 題開始，播放至本場結束
休閒賽挑選與確定對手時只播放音效，取消配對後恢復大廳音樂。

victory/ — 各角色的勝利音效，依 src/utils/audio.js 的 victoryClips 對應圖鑑順序。
一般對戰與即時切磋共用，平手只播放提示音。素材來源與剪輯區間見 reports/duel-victory-sounds.md。
