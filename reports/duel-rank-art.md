# 英雄競技場的段位夥伴

使用內建 imagegen 生成 [透明像素角色圖](../src/components/duel-ranks.png)。段位圖鑑、大廳、升階畫面和對戰共用這張圖，分別裁出每隻夥伴。動畫由 CSS 控制，支援減少動態效果。

## 迷因靈感

從 Know Your Meme 上的 [水豚](https://knowyourmeme.com/memes/subcultures/capybaras)、[戲劇性回頭](https://knowyourmeme.com/memes/dramatic-chipmunk/)、[尖叫山羊](https://knowyourmeme.com/memes/yelling-goat-screaming-goat) 和 [點頭貓](https://knowyourmeme.com/memes/catjam-vibing-cat/) 取材，搭配 [動物和日用品混搭的荒謬感](https://knowyourmeme.com/memes/italian-brainrot-ai-italian-animals)。每隻夥伴都有原創造型與配件。

| 段位 | 夥伴 | 造型 |
| --- | --- | --- |
| 木牌 | 泡湯水豚 | 戴著橘子，穿木桶當盔甲 |
| 石牌 | 蛤？土撥鼠 | 抱著巨石瞪大眼睛 |
| 銅牌 | 破音羊 | 頭上長了銅喇叭 |
| 銀牌 | 踩點喵 | 戴銀耳機跟著音樂搖擺 |
| 金牌 | 肌肉鴨 | 戴上金拳套展示肌肉 |
| 白金 | 吐司升天 | 附翅膀的薄荷綠烤麵包機 |
| 鑽石 | 氣噗河豚 | 全身膨起結晶尖刺 |
| 大師 | 咕咕法師 | 拿鉛筆當魔杖的貓頭鷹 |
| 傳奇 | 金湯匙蝦王 | 用巨大金湯匙當權杖 |

## 生成提示詞原文

```text
Use case: stylized-concept. Make ONE transparent PNG game sprite atlas in a square 3 by 3 grid, for an original Taiwanese classroom quiz RPG. Exactly NINE distinct, full-body original humorous animal mascots. NO text, numbers, effects beyond silhouettes, borders, tiles, shadows, backdrop or watermark. Genuine transparent background. Each sprite is centered in its own invisible equal cell with clear wide gaps, no clipping. Crisp 16-bit pixel art, ~64 pixels per character, stepped edges, dark aubergine outlines, hand-clustered highlights and rich shadows, highly legible at small size. Silly expressive deadpan memes, saturated colors. Each is an individual playable character standing independently. Faces frontal or 3/4 view. Read in this exact order:
Top left: wooden rank, stoic chunky brown capybara wearing a wooden bath bucket as armor and an orange balanced on head.
Top center: stone rank, shocked round upright prairie dog with huge staring eyes, holding a heavy gray rock like a schoolbag.
Top right: bronze rank, screaming cream goat with open mouth and copper brass megaphone as a horn.
Middle left: silver rank, cool black and white tuxedo cat dancing in chunky silver headphones, eyes closed blissfully.
Middle center: gold rank, muscular little golden-yellow duck flexing its arms with golden boxing gloves and arched eyebrow.
Middle right: platinum rank, deadpan mint-green and pearl metallic toaster with wings, a confused buttered toast face poking out, tiny legs.
Bottom left: diamond rank, a cobalt and icy diamond pufferfish puffed up, tiny feet, comically unimpressed face, faceted crystal spines.
Bottom center: master rank, tiny purple round wizard owl wearing huge lavender pointed hat, round gold glasses and holding a glowing pencil wand.
Bottom right: legend rank, absurd majestic orange-red shrimp king in a royal red cape with a golden crown and an oversized golden spoon scepter.
Keep full bodies with accessories separated in their cells, equally spaced, with ~20% padding. Do not include any known fictional characters, brand marks or real people.
```
