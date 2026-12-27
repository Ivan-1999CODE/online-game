# 英雄競技場｜Suno 配樂提示詞

3 個場景各有 1 首比賽曲和 1 段結算短曲。先做同一景的兩段，挑到喜歡的組合再做下一景。每段英文可單獨複製到 Suno，一次生成一段純音樂。

比賽曲從倒數結束、第 1 題出現時開始。結算曲從最終比分開始跑數字時進入，前 1.5 秒保留懸念，再把同一組 4 個音換成較輕的樂器。勝利、平手和落敗都能用，勝負情緒交給遊戲的提示音。

以下檔名與時間是製作建議。遊戲尚未接入新曲。

## 月光海灣　coast

[查看場景](../src/components/duel-coast.svg) · 燈塔掃過海面，木琴像小船在浪尖上跳動。兩段都用 A、C、E、D。

### 比賽｜追著燈塔跑　DUEL_COAST.MP3

> Instrumental 16-bit adventure game music for a friendly timed vocabulary duel by a moonlit bay. 108 BPM, 4/4, A Dorian. Open on a syncopated marimba hook, A–C–E–D, answered by muted guitar plucks. Warm electric piano, round pixel bass and brushed drums give a quick, rolling boat-like bounce. Keep phrases short with space for spoken words. Start on beat one, 32 bars, loop cleanly. No vocals, wave samples, countdown, big ending or fade.

### 結算｜月光靠岸　RESULT_COAST.MP3

> Short instrumental game results cue, moonlit harbor, 108 BPM, A Dorian. Start with two quiet ripples of muted guitar while the score climbs. At about 1.5 seconds play A–C–E–D once on a soft marimba, then land on a warm electric piano A minor ninth chord by 3 seconds. A gentle sense of arrival, curious and kind. Let the chord ring out softly. No vocals, drums, fanfare, beeps or loop.

## 夕陽古堡　castle

[查看場景](../src/components/duel-castle.svg) · 銅管和跳弓弦樂像騎士在城牆前相互挑戰。兩段都用 D、A、B、F♯。

### 比賽｜城門前的決鬥　DUEL_CASTLE.MP3

> Instrumental 16-bit fantasy game music for a friendly quiz duel outside a medieval European castle at sunset. 120 BPM, 4/4, D major. Warm French horns call D–A–B–F sharp, answered by bouncing spiccato strings. Light marching snare, plucked lute and round pixel bass. Playful knightly rivalry, brisk and brave. Leave space for spoken words. Start on beat one, 32 bars, loop cleanly. No vocals, battle noises, countdown, big ending or fade.

### 結算｜騎士致意　RESULT_CASTLE.MP3

> Short instrumental game results cue in a sunset castle courtyard. 120 BPM, D major. Begin with a quiet rising pizzicato figure. At about 1.5 seconds a mellow solo horn plays D–A–B–F sharp once, like two knights saluting after a fair duel. Resolve gently on a plucked D sixth chord by 3 seconds, followed by a soft natural tail. Dignified and friendly. No vocals, victory blast, drums, beeps or loop.

## 極光雪山　peaks

[查看場景](../src/components/duel-peaks.svg) · 清亮的鋼片琴配上持續前進的低音，像沿著雪脊往上跑。兩段都用 E、B、F♯、G。

### 比賽｜極光追逐　DUEL_PEAKS.MP3

> Instrumental 16-bit adventure game music for a timed quiz race along a snowy ridge beneath the aurora. 116 BPM, 4/4, E minor. Soft celesta plays E–B–F sharp–G over a nimble synth arpeggio, airy pads and a steady pulsing pixel bass. Crisp muted drums keep the climb moving. Sparkling and focused, with room for spoken words. Start on beat one, 32 bars, loop cleanly. No vocals, sharp bells, wind samples, countdown, big ending or fade.

### 結算｜雪峰上的光　RESULT_PEAKS.MP3

> Short instrumental game results cue under the northern lights. 116 BPM, E minor. Open with a soft rising shimmer of strings. At about 1.5 seconds play E–B–F sharp–G once on a delicate celesta. A warm low string chord opens into G major by 3 seconds, then dissolves gently into the snowy air. Quiet wonder and relief. No vocals, sharp bells, drums, victory fanfare, beeps or loop.

## 輸出建議

先保留 WAV 母檔，另匯出立體聲 MP3 試聽。音符、節拍與秒數都是目標，挑曲時先聽兩段是否像同一個場景。

- 比賽曲連播兩輪，確認接點沒有停頓，手機播放時仍聽得清楚英文發音。
- 結算曲擷取最有辨識度的 3 秒，另留 1～2 秒尾音。前半段不暗示輸贏，後半段避開密集打擊聲，讓加分和升階音效有空間。
