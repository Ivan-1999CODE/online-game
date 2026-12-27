export const duelScenes = [
    { id: 'castle', name: '夕陽古堡' },
    { id: 'coast', name: '月光海灣' },
    { id: 'peaks', name: '極光雪山' }
];

export function pairingTime(random = Math.random) {
    const roll = random();
    const seconds = roll < .25 ? 2 : roll < .85 ? 3 : 5;
    return seconds * 1000 + Math.floor(random() * 1000);
}

// A player can preview a lobby and leave without playing that scene.
export function pickDuelScene(lastShown, lastPlayed, random = Math.random) {
    const fresh = duelScenes.filter(scene => scene.id !== lastShown && scene.id !== lastPlayed);
    return fresh[Math.floor(random() * fresh.length)];
}
