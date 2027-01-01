// Atlas order. Each fighter has a custom 24×24 silhouette and highlight,
// three techniques, stance, hit reaction and sound. Damage is shared.
export const moves = [
    ['奶蛙','珍珠彈跳','黑糖珍珠雨','吸管突刺','reel','bounce','bubble','#ffbc47','M4 6H20L18 21H6ZM12 6L16 1H19L15 6','M7 11H17M9 16H10M14 18H15'],
    ['香蕉貓','香蕉迴旋','淚光滑壘','果皮絆腳','skate','slip','splash','#ffe34b','M3 15Q18 19 17 3L20 2Q24 24 4 19Z','M7 17Q16 18 19 9'],
    ['刀盾狗','飛盾反擊','十字裂空斬','劍柄重擊','vault','cross','metal','#8dd9ff','M3 4L12 2 21 4V12Q20 18 12 22Q4 18 3 12Z','M12 5V18M7 10H17'],
    ['牛來','牛角突刺','狂牛踏地','鼻息衝擊','charge','launch','stone','#ff8854','M2 3Q6 14 12 9Q18 14 22 3Q23 18 15 16L12 22 9 16Q1 18 2 3','M8 13L12 15 16 13'],
    ['奶蛋','溏心飛蛋','蛋殼爆裂','蛋白彈床','hop','splat','bubble','#ffd765','M12 2C18 2 26 21 12 22C-2 21 6 2 12 2','M8 12L11 9 13 13 17 10'],
    ['邪惡小貓','暗影爪','午夜狩獵','喵影偷襲','blink','frenzy','cut','#d091ff','M2 20L8 6 11 4 6 18ZM9 21L15 4 18 2 13 19ZM16 19L21 6 23 5 20 17Z','M12 16L15 8'],
    ['老吳','伸縮喵拳','百足衝鋒','長尾掃堂','spring','tumble','rubber','#ff9955','M2 8H14L16 4 19 8 22 5V17L17 19H4Z','M6 10V16M10 10V16M17 12H19'],
    ['雞你太美','運球過人','空中灌籃','假傳換手','dunk','slam','ball','#ffa24c','M2 12A10 10 0 1 0 22 12A10 10 0 1 0 2 12','M3 12H21M12 3V21M6 5Q12 12 6 19M18 5Q12 12 18 19'],
    ['黑豬肉','蹄印連打','山豬大暴走','蹄印衝刺','charge','fling','stone','#f586b3','M3 8L9 3 11 15 7 20 2 16ZM21 8L15 3 13 15 17 20 22 16Z','M6 10L7 14M18 10L17 14'],
    ['咕咕嘎嘎','羽毛飛鏢','旋風羽陣','翼刃剪擊','soar','twirl','wind','#abedfe','M3 21L8 5 21 2 19 12 14 13 16 15Z','M5 19L16 7M10 14V9'],
    ['菲比啾比','愛心電波','心動爆擊','飛吻偷心','hop','charm','bells','#ff8cde','M12 21L2 10V6L6 3H9L12 6 15 3H19L22 6V10Z','M6 9V7H9'],
    ['木棍人','木棒揮擊','落木破地','短棍橫掃','vault','squash','wood','#ffc577','M2 19L9 12 15 3 19 2 22 6 21 10 11 16 6 22Z','M12 12L18 6'],
    ['奶鼠','起司飛盤','乳酪隕石','乳酪夾擊','dig','slam','stone','#ffce3c','M2 10L14 3 22 10V20H2Z','M4 11H20M6 16H8M15 14H16'],
    ['大肥魚','魚尾浪','巨浪翻肚','水花拍臉','swim','surf','splash','#5ff1eb','M2 5L8 9Q16 2 22 12Q16 22 8 15L2 19Z','M16 11H17M11 10V14'],
    ['耄耋','哈氣砲','獅吼連波','氣流推掌','roar','fling','wind','#c2ff87','M4 4L10 8 20 4 16 12 22 19 10 16 3 21 6 12Z','M10 10L12 13 14 10'],
    ['蛤貓','疑問鉤拳','滿頭問號','當頭問號','spring','daze','rubber','#c1b4ff','M4 8V5L8 2H17L21 6V11L14 15V17H9V12L16 8V6H10V8ZM9 19H14V23H9Z','M8 4H13'],
    ['oiioi','音浪彈','低音轟炸','切分音','beat','bounce','bass','#8cffbb','M7 16V5L21 2V16L18 19H14V15L18 13V8L10 10V19L6 22H2V18Z','M10 6L17 5'],
    ['奶粉','奶霜泡泡','奶霜旋渦','泡泡囚籠','soar','float','bubble','#a2e4ff','M2 15A6 6 0 1 0 14 15A6 6 0 1 0 2 15M12 6A5 5 0 1 0 22 6A5 5 0 1 0 12 6','M5 15L7 12M15 6L17 4'],
    ['書寶鴞','書頁飛箭','千羽紙鳥','摺紙突襲','soar','fling','paper','#f4d39c','M2 3L23 11 9 21 10 14Z','M10 14L20 11 8 9'],
    ['焰尾狐','焰尾斬','狐火包圍','火花踏步','blink','spin','fire','#ff793b','M5 8L10 12Q14 8 10 1Q23 10 20 16Q16 24 8 21Q1 19 5 8','M10 18L13 14 15 18'],
    ['滿分兔','紅勾突擊','滿分重印','紅筆圈選','dunk','squash','wood','#ff7093','M3 3H21V21H3Z','M6 12L10 16 18 7'],
    ['補丁熊','鈕扣飛擊','縫線彈簧','穿針引線','reel','launch','rubber','#ffa169','M3 6L7 2H17L21 6V18L17 22H7L3 18Z','M8 8L16 16M16 8L8 16'],
    ['星冠龍','星角衝撞','六芒流星','星塵連線','vault','slam','bells','#79deff','M12 1L15 8 23 9 17 15 19 22 12 18 5 22 7 15 1 9 9 8Z','M10 12L12 9 14 12'],
    ['泡湯水豚','柚子拋投','溫泉爆湧','熱氣噴發','hop','float','splash','#ffa73d','M3 14A9 8 0 1 0 21 14A9 8 0 1 0 3 14M12 6Q13 1 20 2L17 6Z','M7 13L9 10'],
    ['蛤？土撥鼠','碎石上勾','地裂岩柱','地底偷襲','dig','launch','stone','#b4cced','M2 19L4 10 10 2 17 5 22 17 18 21H6Z','M5 11L14 9 19 16M14 9L11 5'],
    ['破音羊','高音破甲','破音震盪','音叉共鳴','roar','tumble','glass','#ffbd94','M2 10H6L12 4V20L6 14H2ZM16 5L22 12 16 19 18 12Z','M8 10V14'],
    ['踩點喵','節拍貓掌','連環踩點','貓掌滑步','beat','frenzy','bass','#8ebeff','M5 18Q12 3 19 18L18 21H6ZM2 7H6V12H2ZM9 2H14V8H9ZM17 6H22V11H17Z','M10 17L12 15'],
    ['肌肉鴨','鐵拳直擊','重磅碎地','拳風夾擊','charge','slam','ball','#ffd944','M2 7H5V4H18L21 7V15L16 20H5L2 16Z','M7 6V10M12 6V10M17 6V10M5 14H13'],
    ['吐司升天','奶油飛片','天降吐司','奶油滑道','soar','squash','bells','#fff2a3','M5 21V11Q-3 3 12 2Q27 3 19 11V21Z','M9 10H15V15H9Z'],
    ['氣噗河豚','尖刺彈','怒氣炸裂','氣泡膨脹','spring','fling','bubble','#5ef8dc','M12 1L15 6 21 4 19 10 23 14 18 16 17 22 12 19 6 22 5 16 1 13 5 9 3 4 9 6Z','M8 10L10 12M16 10L14 12'],
    ['咕咕法師','祕法光束','星環結界','符文禁錮','blink','float','magic','#de96ff','M12 1L21 12 12 23 3 12Z','M12 7L16 12 12 17 8 12Z'],
    ['金湯匙蝦王','黃金湯匙','王者旋斬','蝦尾抽擊','spin','twirl','metal','#ffc941','M2 19L11 10Q10 1 20 2Q25 9 15 13L5 22Z','M15 8L18 5'],
    ['盯書獺','翻頁狂風','書海淹沒','書角突擊','swim','surf','paper','#58ebd6','M2 4L12 7 22 4V18L12 21 2 18Z','M12 8V19M5 9L9 10M15 10L19 9'],
    ['存錢鴨','零錢連彈','金庫大爆發','硬幣飛擲','dunk','twirl','metal','#ffd258','M7 2H17L22 7V17L17 22H7L2 17V7Z','M8 9H16V15H8Z'],
    ['暴走飯糰','海苔滑壘','白米雪崩','米粒彈射','charge','slam','ball','#ff8364','M10 2H14L23 17 20 21H4L1 17Z','M8 20V13H16V20'],
    ['背書蝸牛','螺旋波','漩渦倒帶','慢速迴旋','reel','daze','rubber','#b59cff','M2 9L8 2H16L22 9V16L17 21H6L2 16Z','M5 12L10 6H15L18 11 15 16H10L9 12 12 10'],
    ['招財蟹','夾鉗出擊','海底聚寶盆','橫行突刺','skate','cross','cut','#ff6693','M2 3L9 10 17 2 22 10 18 17 12 22 4 17 1 11Z','M6 11L9 15 17 9'],
    ['電量兔','充電衝鋒','十萬伏特跳','電光踢','hop','launch','magic','#b2ff58','M12 1H21L14 10H21L5 23 10 14H3Z','M14 5L10 11H15'],
    ['星羽企鵝','星羽滑翔','極夜流星雨','冰翼拍擊','skate','launch','magic','#7be9ff','M12 1L15 8L23 9L17 15L19 23L12 19L5 23L7 15L1 9L9 8Z','M7 11L12 14L17 11']
].map(([name, skill, ultimate, quick, stance, reaction, sound, color, path, light]) =>
    ({ name, skill, ultimate, quick, stance, reaction, sound, color, path, light }));

// The second and fifth correct answers share the light technique. These
// are presentation cues only. All timing and damage remain server-owned.
export function phase(streak) {
    return [0,2,3,0,2,6][(streak-1)%6] ?? 0;
}

export function technique(id, streak) {
    const spec=moves[id];
    return ({2:spec.quick,3:spec.skill,6:spec.ultimate})[phase(streak)] ?? '普通攻擊';
}
