// Permanent cosmetics only. No mastery item or free rotation scene is for sale.
export const palettes = [
    {id:'mint', name:'薄荷蘇打', price:300, color:'#5affce'},
    {id:'berry', name:'莓果牛奶', price:300, color:'#ff91c1'},
    {id:'iris', name:'星夜紫晶', price:300, color:'#c1a0ff'}
];
export const scenery = [
    {id:'grove', name:'螢光秘林', price:900},
    {id:'lantern', name:'花燈水城', price:1800}
];
export const equippedScene = w=>scenery.find(s=>s.id===w.scenery && w.cosmetics?.includes(s.id));
export function heroPalette(w,hero) {
    const id = w.palettes?.[hero];
    return w.owned.includes(hero) && w.cosmetics?.includes(id) && palettes.some(p=>p.id===id) ? id : null;
}

// purchase() supplies a fresh wallet after checking week and revision.
export function changeCosmetic(w,{kind,slot,id,hero}) {
    const palette = slot==='palette';
    if (!palette && slot!=='scene') return false;
    const item = (palette ? palettes : scenery).find(p=>p.id===id);
    const owned = w.cosmetics || [];
    if (kind==='buyCosmetic') {
        if (!item || owned.includes(id) || w.coins<item.price) return false;
        w.coins -= item.price;
        w.cosmetics = [...owned,id];
        return true;
    }
    if (kind!=='wearCosmetic' || (id!==null && (!item || !owned.includes(id)))) return false;
    if (palette) {
        if (!Number.isInteger(hero) || !w.owned.includes(hero) || (w.palettes?.[hero] ?? null)===id) return false;
        w.palettes = {...w.palettes,[hero]:id};
    } else {
        if ((w.scenery ?? null)===id) return false;
        w.scenery = id;
    }
    return true;
}
