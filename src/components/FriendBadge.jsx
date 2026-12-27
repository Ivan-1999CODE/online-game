import React from 'react';
import { HeroBadge } from './MasteryArt.jsx';
import { masteryThemes } from '../utils/mastery-themes.js';

export default function FriendBadge({style,showEntry=false}) {
    if (!style || style.borrowed) return <small className="friend-borrow">借用角色 · 無精通</small>;
    const theme=masteryThemes[style.hero];
    return <span className="friend-badge">
        <small>{style.count>=theme.rewards[0].at && <HeroBadge hero={style.hero}/>}
            {style.level} · {style.count} 場</small>
        {style.title && <small className="gold">{style.title}</small>}
        {showEntry && style.count>=theme.rewards[3].at &&
            <small>{style.entrance?theme.entrance+' · 開':'出場動畫已關閉'}</small>}
    </span>;
}
