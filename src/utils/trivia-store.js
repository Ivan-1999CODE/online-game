import { doc } from 'firebase/firestore';
import { TRIVIA_CARDS } from '../constants/triviaData.js';
import { createGoldDeck, drawFromDeck, ownedColorChanges } from './trivia-deck.js';

// Only the ID and color of the redeemed card (or changes to existing
// unlocks on upgrade) are returned to the app. Never put a deck on users/.
export async function resolveTrivia(tx,db,uid,album,draw) {
    if (__DUEL_TRIAL__) {
        const owned=TRIVIA_CARDS.filter(({id})=>album[id])
            .map(({id})=>[id,!!album[id].isSpecial,album[id].unlockedAt ?? null]);
        const response=await fetch('/__trivia',{
            method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({uid,owned,draw})
        });
        const result=await response.json();
        if (!response.ok) throw Error(result.error);
        return result;
    }

    // Non-trial storage is separate from the student profile. Before public
    // release move this transaction behind an authenticated server boundary.
    const ref=doc(db,'users',uid,'private','triviaDeck');
    const snapshot=await tx.get(ref);
    const deck=snapshot.exists() ? snapshot.data() : createGoldDeck(album);
    if (!snapshot.exists()) tx.set(ref,deck);
    return draw ? drawFromDeck(deck,album,draw) : ownedColorChanges(deck,album);
}
