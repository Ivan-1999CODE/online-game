import React from 'react';

// Five original, mirrored pixel sprites. Half rows run from the left edge
// to the centre. Merge adjacent pixels of each colour into one SVG path.
const palettes = [
    ['#4a2b65','#815198','#c498eb'], ['#982d36','#f36328','#ffb446'],
    ['#9956a6','#f398cb','#ffe0f1'], ['#874128','#c87a48','#ffd090'],
    ['#244794','#338bb4','#72f1df']
];
const sprites = [
    // Book owl
    `..............
..##..........
..#c##........
..#bcc######..
..#abbbccccc##
...#abbbbbbbbb
...#bbbaaaaaab
..#bbaawwwwwaa
..#bawwwwwwwwa
..#bawww###www
.#abaww#W###ww
.#abaww#####ww
.#abawww###wwy
.#abaawwwwwwyo
.#abbaaaaaaaay
.#aabbbbbbbbbb
.#cabbaaa#####
#bba##hhh#wwww
#baa#wwwwwhhhh
#bba#whhhhwwww
#aba#wwwwwhhhh
.#aa#whhhhwwww
..###wwwwwyyyy
...a#ggggggggg
....##########
.....#oyyo#...
......####....`,
    // Flame fox
    `...#..........
..#b#.........
..#cc#........
..#cbb#.......
..#bawb###....
..#bahwbbc####
..#bahhbbbcccc
..#babbbbbbbbc
..#bbbbbbcbbbb
.#abbbb#bbbbbb
.#abbb#W##bbbb
.#abbb####bbbw
#bawwb####bbww
#aawwwwwwbww##
.#ahwwwwwwwww#
..##hhwwwwwwaa
....##hhwwwwww
.#...#aaaooooo
#w#..#bbaaayyy
#wh##bbbbbwoyo
#bhw#baabbwwww
#bbw#baabbhwww
#abb#baabbhwww
.#aba#aabbhhhh
..###a#hhh####
.....#wwww#...
.....######...`,
    // Ribbon rabbit
    `.......###....
......#www#...
.....#wbbbw#..
.....#wbabw#..
.....#wbabw#..
.....#wbabw#..
.....#wbbbw#..
......#bcww###
.....##wwwwwww
....#wwwwwwwww
...#wwwwwwwwww
...#www##wwwww
..#www#W##wwww
..#www####wwwb
..#wbww##www#b
..#wppwwwwwww#
...#ccwwwwwwww
....##cccccccc
.....#rr##cc##
....#rrppr##yy
....#crrrryyoy
...#cwwrr#oyyy
...#cwwc#wwoyo
....#cc#wwwwww
.....##ccccccc
.....#wwwc####
.....#####....`,
    // Patchwork bear
    `..............
..............
....####......
...#cccc#.....
..#cbaabc#####
..#baabbcbbccc
..#aabbcbbbbbb
...#abbbybybbb
...#bbbyyybbbb
..#bbbbbybybbb
..#bbbbbbbbbbb
..#bbb###bbbcc
..#bb#W###bcww
..#bb#####bc##
..#bbp###bbcw#
..#abbbbbbwcww
...#abbbbbcccc
....##aaaaaabb
.....#tttttttt
....#bbaatttty
...#bbbbbawwwy
...#abcbbawwww
...#aabbbaahhh
....##aaa#hwww
....#bbbaahhhh
....#accba####
.....####.....`,
    // Star dragon
    `.............#
........#...#y
........#y##yg
...#....#yyyyy
..#c#...#ooooo
..#bc###bbbbcc
..#bcabbccbbbc
...#babbbbbybb
..##bbbccbbbyy
.#ccabbbbbbbby
..#abb#W##bbbb
...#bb####bbbb
..#abb#tt#bccc
...#bbbbbbcw#w
....#abbbbcwww
..##.#aabbhwww
.#cb###aaaabbb
#bbaab#bbbbbyy
#babaa#bbbcbyo
#aa#aa#bbbaaoy
.#..##abbbaaah
....#aabbba#wh
...#baa####www
...#abbbbbaahh
....##abba####
.....#whwh#...
.....#####....`
];

export function pixelLayers(sprite, [a,b,c]) {
    const colors = { '#':'#210f32', a,b,c, w:'#fff0ca', W:'#fff', h:'#edb880',
        y:'#ffe968', o:'#ed9628', t:'#39d5d6', g:'#46b4a5', r:'#c22252', p:'#ff9295' };
    const layers = {};
    sprite.split('\n').forEach((row, y) => {
        for (const match of row.matchAll(/([^.])\1*/g)) {
            const color = colors[match[1]];
            const n = match[0].length;
            layers[color] = (layers[color] || '') + 'M' + match.index + ' ' + y + 'h' + n + 'v1h-' + n + 'z';
        }
    });
    return Object.entries(layers).map(([fill,d]) => <path key={fill} fill={fill} d={d}/>);
}

const paths = sprites.map((sprite,index)=>pixelLayers(sprite,palettes[index]));

export default function SecretHero({ index, size, palette }) {
    return <svg className="duel-art secret-hero" data-palette={palette} aria-hidden="true" width={size} height={size}
        viewBox="0 0 28 28" shapeRendering="crispEdges">
        <g>{paths[index]}</g>
        <g transform="translate(28 0) scale(-1 1)">{paths[index]}</g>
    </svg>;
}
