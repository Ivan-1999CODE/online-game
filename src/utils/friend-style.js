import { masteryView } from './hero-mastery.js';
import { masteryThemes } from './mastery-themes.js';
import { heroPalette, palettes } from './duel-shop.js';

// The local trial owns its save in the browser. Only send display fields,
// never the collection, answers, wallet or other characters' records.
export function friendStyle(hero, records, wallet) {
    if (!wallet.owned.includes(hero)) return publicStyle(hero,null);
    const view=masteryView(records?.[hero],hero);
    return publicStyle(hero,{count:view.count,frame:view.frame,entrance:view.entrance,
        palette:heroPalette(wallet,hero)});
}

// Display data is untrusted. Derive labels locally, limit equipment to the
// reported tier and never use the result for rewards, scoring or ownership.
export function publicStyle(hero,input) {
    const borrowed = input?.borrowed===true || !Number.isSafeInteger(input?.count) || input.count<0;
    const count = borrowed ? 0 : input.count;
    const view = masteryView({count,frame:input?.frame,entrance:input?.entrance===true},hero);
    const palette = !borrowed && palettes.some(p=>p.id===input.palette) ? input.palette : null;
    return {hero,borrowed,count,level:view.level,title:view.tier>=2?masteryThemes[hero].title:null,
        frame:view.frame,entrance:view.entrance,palette};
}
