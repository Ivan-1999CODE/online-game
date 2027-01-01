// Audio and Speech Management

let availableVoices = [];
let pronunciationAudio = null;
const TTS_VOICE_KEY_PREFIX = 'englishQuestTtsVoice';
const loadVoices = () => {
    if (!window.speechSynthesis) return;
    availableVoices = window.speechSynthesis.getVoices();
};
loadVoices();
if (window.speechSynthesis) window.speechSynthesis.onvoiceschanged = loadVoices;

export const getTtsPilotVoice = (scopeKey = 'default') => {
    if (typeof window === 'undefined') return 'cedar';
    try {
        return window.localStorage.getItem(`${TTS_VOICE_KEY_PREFIX}:${scopeKey}`) === 'marin'
            ? 'marin'
            : 'cedar';
    } catch {
        return 'cedar';
    }
};

export const setTtsPilotVoice = (voice, scopeKey = 'default') => {
    const safeVoice = voice === 'cedar' ? 'cedar' : 'marin';
    if (typeof window !== 'undefined') {
        try {
            window.localStorage.setItem(`${TTS_VOICE_KEY_PREFIX}:${scopeKey}`, safeVoice);
        } catch {
            // Browsers may block storage in strict privacy mode; the current
            // selection still works for this screen through React state.
        }
    }
    return safeVoice;
};

const speakWithDeviceTts = (text) => {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    let selectedVoice = availableVoices.find(v => (v.lang === 'en-US' || v.lang === 'en_US') && !v.name.includes("Network"));
    if (!selectedVoice) selectedVoice = availableVoices.find(v => v.lang.includes('en'));
    if (selectedVoice) utterance.voice = selectedVoice;
    utterance.rate = 0.8;
    window.speechSynthesis.speak(utterance);
};

export const speakText = (text, audioSources = null, scopeKey = 'default', voiceOverride = null) => {
    if (!text) return;

    const selectedVoice = voiceOverride === 'marin' || voiceOverride === 'cedar'
        ? voiceOverride
        : getTtsPilotVoice(scopeKey);
    const audioSource = typeof audioSources === 'string'
        ? audioSources
        : audioSources?.[selectedVoice];

    if (!audioSource) {
        speakWithDeviceTts(text);
        return;
    }

    if (window.speechSynthesis) window.speechSynthesis.cancel();
    if (pronunciationAudio) {
        pronunciationAudio.pause();
        pronunciationAudio.currentTime = 0;
    }

    const audio = new Audio(audioSource);
    pronunciationAudio = audio;
    let hasFallenBack = false;
    const fallback = () => {
        if (hasFallenBack || pronunciationAudio !== audio) return;
        hasFallenBack = true;
        speakWithDeviceTts(text);
    };
    audio.addEventListener('error', fallback, { once: true });
    audio.play().catch(fallback);
};

// --- BGM Logic ---
let bgmAudio = new Audio(); // Create singleton instance
bgmAudio.loop = true;
const musicTracks = {
    lobby: '/audio/HOME.MP3',
    challenge: '/audio/BATTLE.MP3',
    arena: '/audio/TREASURE_SHOP_BELLS.mp3',
    duel: '/audio/PIXEL_HERO_CLASH.mp3'
};
let currentTrackType = null;
let isMuted = false;
let currentVolume = 0.5; // Default volume
let bgmAudioContext = null;
let bgmSourceNode = null;
let bgmGainNode = null;
let victory = null;

// The hero index is shared by the collection, combat and ranked matches.
export const victoryClips = [
    'frog', 'banana', 'shield', 'niulai', 'egg', 'evil', 'laowu', 'chicken', 'pork',
    'gugu', 'chupi', 'tung', 'mouse', 'fish', 'maodie', 'huh', 'oiia', 'milk',
    'owl', 'fox', 'rabbit', 'bear', 'dragon', 'capybara', 'marmot', 'goat', 'beat',
    'duck', 'toast', 'puffer', 'wizard', 'shrimp',
    'otter', 'saver', 'rice', 'snail', 'crab', 'charge', 'starwing'
];
const victoryBuffers = new Map();
const musicLevel = () => isMuted ? 0 : currentVolume * (victory?.source ? .22 : 1);

function loadVictory(id) {
    const name = victoryClips[id];
    if (!name || !ensureBgmAudioGraph()) return Promise.resolve(null);
    if (!victoryBuffers.has(name)) {
        const ctx = bgmAudioContext;
        const buffer = fetch('/audio/victory/' + name + '.mp3')
            .then(response => {
                if (!response.ok) throw Error('Victory audio unavailable');
                return response.arrayBuffer();
            })
            .then(bytes => ctx.decodeAudioData(bytes))
            .catch(() => {
                victoryBuffers.delete(name);
                return null;
            });
        victoryBuffers.set(name, buffer);
    }
    return victoryBuffers.get(name);
}

export function prepareVictory(first, second) {
    if (isMuted || !currentVolume) return;
    loadVictory(first);
    loadVictory(second);
}

export function stopVictory() {
    const cue = victory;
    if (!cue) return;
    victory = null;
    if (cue.source) {
        cue.source.onended = null;
        cue.source.stop();
        cue.source.disconnect();
        cue.gain.disconnect();
        bgmGainNode.gain.value = musicLevel();
    }
}

// Pass null for a draw. Cleanup also invalidates a pending download, so an
// old result cannot play over a rematch, pronunciation or correction.
export function playVictory(id) {
    stopVictory();
    if (isMuted || !currentVolume) return;
    if (id == null) {
        playSound('paired');
        return;
    }
    resumeBgmAudioContext();
    const cue = {};
    victory = cue;
    const cancel = () => { if (victory === cue) stopVictory(); };
    loadVictory(id).then(buffer => {
        if (victory !== cue) return;
        if (!buffer) {
            cancel();
            playSound('paired');
            return;
        }
        const ctx = bgmAudioContext;
        const gain = ctx.createGain();
        const source = ctx.createBufferSource();
        gain.gain.value = currentVolume;
        source.buffer = buffer;
        source.connect(gain).connect(ctx.destination);
        source.onended = cancel;
        source.start();
        Object.assign(cue, { source, gain });
        bgmGainNode.gain.value = musicLevel();
    }).catch(cancel);
    return cancel;
}

const ensureBgmAudioGraph = () => {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return false;

    try {
        if (!bgmAudioContext) bgmAudioContext = new AudioContext();
        if (!bgmGainNode) {
            bgmGainNode = bgmAudioContext.createGain();
            bgmGainNode.gain.value = musicLevel();
            bgmGainNode.connect(bgmAudioContext.destination);
        }
        if (!bgmSourceNode) {
            bgmSourceNode = bgmAudioContext.createMediaElementSource(bgmAudio);
            bgmSourceNode.connect(bgmGainNode);
        }
        return true;
    } catch (error) {
        console.log("BGM Web Audio setup failed; using media element volume fallback:", error);
        return false;
    }
};

const resumeBgmAudioContext = () => {
    if (
        !ensureBgmAudioGraph()
        || bgmAudioContext.state === 'running'
        || bgmAudioContext.state === 'closed'
    ) return;
    bgmAudioContext.resume().catch(error => {
        console.log("BGM audio context resume failed:", error);
    });
};

export const unlockAudio = () => {
    // Mobile browsers require a user gesture to "unlock" the AudioContext/Element
    resumeBgmAudioContext();
    if (bgmAudio) {
        bgmAudio.play().then(() => {
            bgmAudio.pause();
            bgmAudio.currentTime = 0;
        }).catch(e => {
            console.log("Audio unlock failed (likely already unlocked or policy restricted):", e);
        });
    }
};

export const playMusic = (type) => {
    // Muting can span a scene change. Resume the current scene on unmute.
    if (isMuted) {
        currentTrackType = type;
        return;
    }
    try {
        if (currentTrackType === type && !bgmAudio.paused) return; // Already playing same track

        currentTrackType = type;
        const path = musicTracks[type] ?? musicTracks.lobby;

        if (!bgmAudio.src.includes(path)) {
            bgmAudio.src = path;
        }

        const usesWebAudioVolume = ensureBgmAudioGraph();
        if (usesWebAudioVolume) {
            bgmAudio.volume = 1;
            bgmGainNode.gain.value = musicLevel();
            resumeBgmAudioContext();
        } else {
            bgmAudio.volume = currentVolume;
        }

        const playPromise = bgmAudio.play();
        if (playPromise !== undefined) {
            playPromise.catch(error => {
                console.log("Audio autoplay prevented. User interaction needed.", error);
            });
        }
    } catch (error) {
        // Some mobile Safari versions can throw synchronously while switching
        // media sources or setting up Web Audio. Music must never take down UI.
        console.log("Background music switch failed; continuing without music.", error);
    }
};

export const stopMusic = () => {
    stopVictory();
    bgmAudio.pause();
    bgmAudio.currentTime = 0;
    currentTrackType = null;
};

export const setMute = (mute) => {
    isMuted = mute;
    if (isMuted) stopVictory();
    if (bgmGainNode) bgmGainNode.gain.value = musicLevel();
    if (isMuted) {
        bgmAudio.pause();
    } else if (currentTrackType) {
        playMusic(currentTrackType);
    }
};

export const setVolume = (value) => {
    currentVolume = Math.max(0, Math.min(1, value));
    if (!currentVolume) stopVictory();
    if (victory?.gain) victory.gain.gain.value = currentVolume;
    if (ensureBgmAudioGraph()) {
        bgmAudio.volume = 1;
        bgmGainNode.gain.value = musicLevel();
        resumeBgmAudioContext();
        if (!isMuted && currentTrackType && bgmAudio.paused) {
            bgmAudio.play().catch(error => console.log("BGM slider resume failed:", error));
        }
    } else if (bgmAudio) {
        bgmAudio.volume = currentVolume;
    }
};

export const getMuteStatus = () => isMuted;

// Short pitched taps and chimes share the existing audio graph and volume control.
const tonesFor = output => (from, to, peak, length, delay = 0) => {
    const ctx = output.context;
    const osc = ctx.createOscillator();
    const envelope = ctx.createGain();
    const at = ctx.currentTime + delay;
    osc.type = from === to ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length);
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(peak, at + .003);
    envelope.gain.exponentialRampToValueAtTime(.0001, at + length);
    osc.connect(envelope).connect(output);
    osc.start(at);
    osc.stop(at + length);
};

// Combat feedback uses the same volume and mute controls as the soundtrack.
const timbres = {
    bubble:[450,990,.09,1.52], splash:[690,160,.18,1.7],
    metal:[1470,1470,.29,1.34], stone:[132,42,.17,.79],
    cut:[1700,218,.12,1.14], rubber:[184,712,.14,1.48],
    ball:[270,73,.13,1.36], wind:[360,980,.24,.65],
    bells:[1046,1046,.26,1.5], wood:[533,246,.08,.74],
    bass:[93,51,.26,1.5], paper:[1290,396,.073,.85],
    fire:[220,86,.21,1.54], glass:[1900,1810,.24,1.2],
    magic:[659,988,.28,1.5]
};
export function playCombatSound(kind, material, technique) {
    if (isMuted || !currentVolume) return;
    resumeBgmAudioContext();
    if (!bgmGainNode || bgmAudioContext.state === 'closed') return;
    const tone = tonesFor(bgmGainNode);
    if (kind === 'good') {
        tone(880, 880, .38, .18);
        tone(1318.51, 1318.51, .34, .36, .095);
    } else if (kind === 'miss') {
        tone(330, 220, .35, .15);
        tone(220, 110, .3, .24, .12);
    } else if (kind === 'block') {
        tone(1800, 1100, .16, .14);
        tone(2200, 2200, .09, .26, .025);
    } else {
        tone(230, 62, .4, .14);
        if (kind === 'special') tone(118, 39, .49, .32, .045);
        if (technique && timbres[material]) {
            const [from,to,length,ratio]=timbres[material];
            tone(from,to,.15,length);
            if (technique>=3) tone(from*ratio,to*ratio,.12,length,.075);
            if (technique===6) tone(to*ratio,to,.12,length*1.3,.166);
        }
    }
}

// The dialog owns one phase at a time. Use the game's volume control and a
// single audio context for the entire spin, including the three stops.
export function playReelPhase(stops, brakeMs) {
    if (isMuted || !currentVolume) return;
    resumeBgmAudioContext();
    const ctx = bgmAudioContext;
    if (!ctx || !bgmGainNode || ctx.state === 'closed') return;
    const output = ctx.createGain();
    output.connect(bgmGainNode);
    const tone = tonesFor(output);

    if (stops === 0) {
        // The pawl releases, then the lever hits its metal stop.
        tone(1860, 490, .17, .028);
        tone(335, 92, .32, .06);
        tone(225, 62, .48, .15, .05);
        tone(728, 728, .11, .15, .05);
        tone(1173, 1173, .06, .10, .05);
    } else {
        // A short latch followed by C, E and G. Resolve up an octave on the last reel.
        const note = [523.25, 659.25, 784][stops - 1];
        tone(380, 78, .46, .095);
        tone(note, note, .32, stops === 3 ? .52 : .32, .016);
        if (stops === 3) tone(1046.5, 1046.5, .23, .55, .115);
    }
    let timer;
    let beat = 0;
    const start = ctx.currentTime;
    const tick = () => {
        const progress = brakeMs ? Math.min(1, (ctx.currentTime - start) * 1000 / brakeMs) : 0;
        const pitch = [1080, 920, 990, 890][beat++ % 4] * (1 - .32 * progress);
        tone(pitch, pitch * .37, .15, .042);
        timer = setTimeout(tick, 82 + stops * 12 + 240 * progress ** 2);
    };
    if (stops < 3) timer = setTimeout(tick, 105);
    return () => {
        clearTimeout(timer);
        output.gain.setTargetAtTime(0, ctx.currentTime, .004);
        setTimeout(() => output.disconnect(), 25);
    };
}

export const playSound = (type) => {
    if ((type === 'paired' || type === 'countdown') && (isMuted || !currentVolume)) return;
    try {
        if (type === 'foil') {
            if (isMuted || !currentVolume) return;
            resumeBgmAudioContext();
            const ctx=bgmAudioContext;
            if (!ctx || !bgmGainNode || ctx.state!=='running') return;
            // A short, irregular train of noise bursts as the crimp separates.
            const buffer=ctx.createBuffer(1,Math.ceil(.32*ctx.sampleRate),ctx.sampleRate);
            const samples=buffer.getChannelData(0);
            let previous=0;
            for(let i=0;i<samples.length;i++) {
                const t=i/samples.length;
                const noise=Math.random()-.5;
                const grain=Math.abs(Math.sin(t*(34+18*t)));
                samples[i]=(noise-previous)*.36*grain*grain*Math.sin(Math.PI*t);
                previous=noise;
            }
            const tear=ctx.createBufferSource();
            tear.buffer=buffer;
            tear.connect(bgmGainNode);
            tear.start();
            return;
        }
        if (type === 'opponentTick' || type === 'opponentSelected') {
            if (isMuted || !currentVolume) return;
            resumeBgmAudioContext();
            if (!bgmGainNode || bgmAudioContext.state === 'closed') return;
            const tone = tonesFor(bgmGainNode);
            if (type === 'opponentTick') {
                tone(587.33, 392, .29, .092);
            } else {
                // One accented strike with a longer, brighter ring.
                tone(440, 155, .36, .11);
                tone(880, 880, .40, .70);
                tone(1320, 1320, .14, .46);
            }
            return;
        }
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        const ctx = new AudioContext();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        const now = ctx.currentTime;

        if (type === 'countdown') {
            // A short descending tap, distinct from the longer pairing chime.
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(1350, now);
            osc.frequency.exponentialRampToValueAtTime(420, now + 0.052);
            gain.gain.setValueAtTime(0.001, now);
            gain.gain.exponentialRampToValueAtTime(0.48 * currentVolume, now + 0.003);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
            osc.onended = () => ctx.close();
            osc.start(now);
            osc.stop(now + 0.1);
        } else if (type === 'paired') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(1318.51, now);
            gain.gain.setValueAtTime(0.001, now);
            gain.gain.exponentialRampToValueAtTime(0.35 * currentVolume, now + 0.009);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
            osc.onended = () => ctx.close();
            osc.start(now);
            osc.stop(now + 0.66);
        } else if (type === 'correct') {
            osc.type = 'square';
            osc.frequency.setValueAtTime(900, now);
            osc.frequency.setValueAtTime(1200, now + 0.1);
            gain.gain.setValueAtTime(0.1, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
            osc.start(now);
            osc.stop(now + 0.4);
        } else if (type === 'wrong') {
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(150, now);
            osc.frequency.linearRampToValueAtTime(50, now + 0.3);
            gain.gain.setValueAtTime(0.2, now);
            gain.gain.linearRampToValueAtTime(0.01, now + 0.3);
            osc.start(now);
            osc.stop(now + 0.3);
        } else if (type === 'click') {
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(600, now);
            gain.gain.setValueAtTime(0.05, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
            osc.start(now);
            osc.stop(now + 0.1);
        } else if (type === 'tick') {
            osc.type = 'square';
            osc.frequency.setValueAtTime(800, now);
            gain.gain.setValueAtTime(0.05, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
            osc.start(now);
            osc.stop(now + 0.05);
        } else if (type === 'start') {
            // Simple start sound effect
            osc.type = 'sine';
            osc.frequency.setValueAtTime(400, now);
            osc.frequency.exponentialRampToValueAtTime(800, now + 0.2);
            gain.gain.setValueAtTime(0.1, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
            osc.start(now);
            osc.stop(now + 0.3);
        } else if (type === 'success') {
            // Success chime
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(500, now);
            osc.frequency.setValueAtTime(1000, now + 0.1);
            gain.gain.setValueAtTime(0.1, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.5);
            osc.start(now);
            osc.stop(now + 0.5);
        }
    } catch (e) {
        console.error(e);
    }
};

export const shuffleArray = (array) => {
    const newArray = [...array];
    for (let i = newArray.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [newArray[i], newArray[j]] = [newArray[j], newArray[i]];
    }
    return newArray;
};
