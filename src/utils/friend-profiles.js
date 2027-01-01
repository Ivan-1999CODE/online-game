export const profiles = {
    vista:'風景試玩', albumA:'收藏試玩 A', albumB:'收藏試玩 B',
    climb:'晉級前夕', gate:'金牌晉級挑戰', promote:'跨日晉級試玩', shine:'金卡選號試玩', daily:'每日冷知識試玩',
    duoA:'玩家 A', duoB:'玩家 B',
    mastery:'全角色精通', banana:'香蕉貓試玩', shield:'刀盾狗試玩',
    album:'圖鑑試玩', market:'外觀商店試玩', season:'學期任務試玩',
    frog:'奶蛙展示', frog29:'頭框試玩', frog59:'出場試玩', frog199:'傳奇試玩',
    packs:'卡包試玩', weekly:'週報試玩', bonus:'跨週試玩', stars:'全勤試玩', ready:'玩家 A', blue:'玩家 B', green:'玩家 C', gold:'玩家 D',
    new:'新手', nine:'練習生', shop:'商店玩家', shards:'碎片玩家', rank:'排位玩家'
};
export const friendRoomKey = user => 'friend-room:' + user;
export const trialPlayer = search => {
    const name = new URLSearchParams(search).get('student');
    return Object.hasOwn(profiles,name) ? name : 'ready';
};
