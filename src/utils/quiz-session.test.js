import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { loadQuizComponents } from '../../scripts/test-helpers/load-quiz-components.mjs';
import { createSeededRandom } from './phrase-library.js';
import { buildMistakePracticeQuestions, selectMistakes } from './mistake-notebook.js';
import { getMistakeNotebookUpdates } from './mistake-notebook-service.js';
import { selectQuizOptions } from '../constants/quizOptionRules.js';

const { BattleMode, StudyMode, PhraseGroupStudy, MistakePractice, audioCalls } = await loadQuizComponents();
const words = Array.from({ length: 24 }, (_, index) => ({
    id: `word-${index}`, word: `word${index}`, chinese: `中文${index}`,
    book: 1, unit: 1, audioScope: 'test', groupId: 'group-1', partId: 'part-1'
}));
const textOf = node => typeof node === 'string' || typeof node === 'number'
    ? String(node) : (node?.children || []).map(textOf).join('');
const buttons = renderer => renderer.root.findAllByType('button');
const button = (renderer, text) => buttons(renderer).find(node => textOf(node).includes(text));
const click = node => {
    assert.ok(node, 'expected button exists');
    assert.ok(!node.props.disabled, 'expected button is enabled');
    act(() => node.props.onClick({ stopPropagation() {} }));
};
const optionButtons = renderer => buttons(renderer).filter(node => node.props.className?.includes('h-14 border-4'));
const wave = renderer => renderer.root.findAllByType('div').map(textOf).find(text => /^WAVE \d+\/\d+$/.test(text));
const timer = renderer => renderer.root.findAllByType('span').map(textOf).find(text => /^\d\.\ds$/.test(text));
const currentQuestion = renderer => ({
    question: renderer.root.findAllByType('h3').map(textOf),
    options: optionButtons(renderer).map(textOf),
    wave: wave(renderer),
    hearts: renderer.root.findAllByType('svg').filter(node => node.props.className?.includes('lucide-heart')).map(node => node.props.fill),
    score: renderer.root.findAllByType('div').filter(node => node.props.className?.includes('text-rpg-accent text-lg flex')).map(textOf)
});

function setup(t) {
    t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 100000 });
    t.mock.method(Math, 'random', createSeededRandom(123));
    audioCalls.length = 0;
    let renderer;
    t.after(() => { if (renderer) act(() => renderer.unmount()); });
    return {
        mount: element => { act(() => { renderer = TestRenderer.create(element); }); return renderer; },
        tick: ms => act(() => t.mock.timers.tick(ms))
    };
}

const modes = [
    ['一般困難', {}], ['一般簡單', { difficulty: 'easy' }],
    ['進階 10 題', { questionLimit: 10, requiresPassingGrade: true }],
    ['BOSS', { isBoss: true }],
    ['一般終極試煉', { isChallenge: true }],
    ['進階終極試煉', { isChallenge: true, requiresPassingGrade: true }],
    ['片語關卡', { isPhrase: true, questionLimit: 10 }],
    ['片語終極試煉', { isPhrase: true, isChallenge: true }]
];
const styles = [['standard', '標準模式'], ['simple', '簡易模式'], ['listening', '聽力模式']];

// A four-option question must contain one entry from each row.
const optionGroups = [
    [['human', '人；人類的'], ['person', '人'], ['people', '人們']],
    [['spring', '春天；泉水'], ['fountain', '噴泉，泉水']],
    [['bat', '蝙蝠'], ['bat', '球棒']],
    [['pencil', '鉛筆']]
];
const ambiguityPool = optionGroups.flat().map(([word, chinese], id) => ({ id: String(id), word, chinese }));
const groupOfLabel = label => optionGroups.findIndex(group => group.some(entry => entry.includes(label)));
const assertDistinctChoices = labels => {
    assert.deepEqual(labels.map(groupOfLabel).sort(), [0, 1, 2, 3], labels.join(' / '));
};

function playEveryTarget(t, { quizData, ...props }, checkChoices) {
    const clock = setup(t);
    const renderer = clock.mount(React.createElement(BattleMode, {
        quizData, ...props, onComplete() {}, onFlee() {}
    }));
    click(button(renderer, '標準模式'));
    click(button(renderer, 'FIGHT!'));
    const seenIds = new Set();
    for (let index = 0; index < quizData.length; index++) {
        const { question: [prompt], options, wave: progress } = currentQuestion(renderer);
        assert.equal(progress, `WAVE ${index + 1}/${quizData.length}`);
        checkChoices(options);
        const target = quizData.find(item =>
            (item.word === prompt && options.includes(item.chinese)) || (item.chinese === prompt && options.includes(item.word)));
        assert.ok(target, `找不到與題目 ${prompt} 相符的答案`);
        seenIds.add(target.id);
        const answer = prompt === target.word ? target.chinese : target.word;
        click(optionButtons(renderer)[options.indexOf(answer)]);
        clock.tick(1000);
    }
    assert.equal(seenIds.size, quizData.length);
}

for (const [name, isPhrase] of [['一般戰鬥', false], ['片語戰鬥', true]]) {
    test(`${name}每題保留四個可區分的選項，近義字也能各自當題目`, t =>
        playEveryTarget(t, { quizData: ambiguityPool, isPhrase }, assertDistinctChoices));
}

test('一般第 8 單元的四個搭配字遇到衝突時，從同單元補選項並保留四個原題目', t => {
    const quizData = [
        ['get along', '相處'], ['get in', '上（小車）'], ['get on', '上（大型交通工具）'], ['get off', '下車']
    ].map(([word, chinese]) => ({ id: word, word, chinese }));
    const optionPool = [...quizData, { id: 'bus', word: 'bus', chinese: '公車' }];
    playEveryTarget(t, { quizData, optionPool }, options => {
        assert.equal(options.length, 4);
        assert.ok(options.includes('bus') || options.includes('公車'));
        const boarding = ['get in', '上（小車）', 'get on', '上（大型交通工具）'];
        assert.equal(options.filter(label => boarding.includes(label)).length, 1);
    });
});

test('錯題練習也會避開彼此近義、部分中譯相同或英文相同的選項', () => {
    const questions = buildMistakePracticeQuestions(ambiguityPool, [], createSeededRandom(123));
    assert.deepEqual(new Set(questions.map(question => question.target.id)), new Set(ambiguityPool.map(item => item.id)));
    for (const { options } of questions) assertDistinctChoices(options.map(option => option.chinese));
});

test('先抽到多義字卡住其他選項時，仍能找出原本可用的三個干擾選項', () => {
    const [target, ...candidates] = [
        ['pencil', '鉛筆'], ['spring', '春天；泉水'], ['springtime', '春天'], ['fountain', '泉水'], ['lamp', '燈']
    ].map(([word, chinese]) => ({ id: word, word, chinese }));
    const distractors = selectQuizOptions(target, candidates).filter(option => option.id !== target.id);
    assert.deepEqual(distractors.map(option => option.word).sort(), ['fountain', 'lamp', 'springtime']);
});

for (const [name, modeProps] of modes) {
    for (const [style, styleLabel] of styles) {
        test(`${name} / ${style}: mute, volume and background rerenders preserve questions and deadline`, t => {
            const clock = setup(t);
            const count = modeProps.questionLimit || 20;
            const source = modeProps.isPhrase ? words.slice(0, count) : words;
            const props = { quizData: source, optionPool: modeProps.isPhrase ? words : null,
                onComplete() {}, onFlee() {}, ...modeProps };
            const renderer = clock.mount(React.createElement(BattleMode, { ...props, key: 'run' }));
            click(button(renderer, styleLabel));
            click(button(renderer, 'FIGHT!'));
            const before = currentQuestion(renderer);
            assert.equal(before.options.length, 4);
            assert.equal(before.wave, `WAVE 1/${count}`);
            if (style === 'listening') assert.ok(before.options.every(value => value.startsWith('中文')));
            const spoken = audioCalls.length;
            assert.equal(spoken, style === 'standard' ? 0 : 1);
            clock.tick(1200);
            assert.equal(timer(renderer), '5.8s');

            // Each UI/background state change can supply new random arrays and
            // new callbacks, just like App's existing renderContent path.
            for (const event of ['mute', 'unmute', 'volume', 'activity-sync']) {
                act(() => renderer.update(React.createElement(BattleMode, {
                    ...props, quizData: source.slice().reverse().map(item => ({ ...item })),
                    optionPool: props.optionPool?.slice().reverse(),
                    arenaHistory: {}, onComplete() {}, onFlee() {}, key: 'run'
                })));
                assert.deepEqual(currentQuestion(renderer), before, event);
                assert.equal(audioCalls.length, spoken, `${event} must not replay pronunciation`);
                assert.equal(timer(renderer), '5.8s', `${event} must not reset deadline`);
            }
            clock.tick(1000);
            assert.equal(timer(renderer), '4.8s');
        });
    }
}

test('retry remount creates a new session, resets progress and keeps its new question stable', t => {
    const clock = setup(t);
    const props = { quizData: words, isBoss: true, onComplete() {}, onFlee() {} };
    const renderer = clock.mount(React.createElement(BattleMode, { ...props, key: 'first' }));
    click(button(renderer, '標準模式')); click(button(renderer, 'FIGHT!'));
    const first = currentQuestion(renderer);
    click(optionButtons(renderer)[0]);
    clock.tick(1000);
    assert.equal(wave(renderer), 'WAVE 2/20');
    act(() => renderer.update(React.createElement(BattleMode, { ...props, key: 'retry' })));
    assert.ok(button(renderer, 'FIGHT!'));
    click(button(renderer, '聽力模式')); click(button(renderer, 'FIGHT!'));
    assert.equal(wave(renderer), 'WAVE 1/20');
    assert.equal(timer(renderer), '7.0s');
    assert.notDeepEqual(currentQuestion(renderer).options, first.options);
});

test('rerenders during feedback and timeout keep the displayed question and saved answers aligned', async t => {
    const clock = setup(t);
    const saved = [];
    const props = { quizData: words, questionLimit: 2, onComplete: result => saved.push(result), onFlee() {} };
    const renderer = clock.mount(React.createElement(BattleMode, { ...props, key: 'run' }));
    click(button(renderer, '標準模式')); click(button(renderer, 'FIGHT!'));
    const first = currentQuestion(renderer);
    const selected = first.options[0];
    click(optionButtons(renderer)[0]);
    const answered = currentQuestion(renderer);
    act(() => renderer.update(React.createElement(BattleMode, { ...props, quizData: words.slice().reverse(), key: 'run' })));
    assert.deepEqual(currentQuestion(renderer), answered, 'feedback, HP and score must remain attached to the answered question');
    clock.tick(1000);
    const second = currentQuestion(renderer);
    clock.tick(3000);
    act(() => renderer.update(React.createElement(BattleMode, { ...props, quizData: words.slice(), key: 'run' })));
    assert.deepEqual(currentQuestion(renderer), second);
    clock.tick(4000);
    assert.equal(timer(renderer), '0.0s');
    clock.tick(1000);
    await act(async () => button(renderer, 'CONTINUE').props.onClick({ stopPropagation() {} }));
    assert.equal(saved.length, 1);
    assert.equal(saved[0].battleLog.length, 2);
    assert.equal(saved[0].battleLog[0].question, first.question[0]);
    assert.equal(saved[0].battleLog[0].selectedAnswer, selected);
    assert.equal(saved[0].battleLog[1].question, second.question[0]);
    assert.equal(saved[0].battleLog[1].isTimeout, true);
});

const practiceRun = (count = 2) => ({ id: 'practice-1', label: '一般・Unit 1', questions: words.slice(0, count).map(target => ({
    target, mode: 'choice', options: words.slice(0, 4)
})) });
const practiceAnswer = renderer => buttons(renderer).find(node => textOf(node).startsWith('A.'));
const practiceProgress = renderer => renderer.root.findByType('header').findAllByType('span').map(textOf).find(text => /^\d+ \/ \d+$/.test(text));

test('mistake practice saves each answer immediately and advances at 650ms despite a new save callback', async t => {
    const clock = setup(t);
    const saved = [];
    const props = { run: practiceRun(), mistakeStats: {}, onSavePractice: value => { saved.push(value); }, onBack() {}, onRetry() {} };
    const renderer = clock.mount(React.createElement(MistakePractice, props));
    click(practiceAnswer(renderer));
    await act(async () => {});
    assert.equal(saved.length, 1);
    assert.equal(saved[0].sessionId, 'practice-1:0');
    assert.deepEqual(saved[0].answers, [{ id: 'word-0', isCorrect: true }]);
    assert.ok(!Number.isNaN(Date.parse(saved[0].completedAt)));
    clock.tick(400);
    act(() => renderer.update(React.createElement(MistakePractice, { ...props, onSavePractice: value => { saved.push(value); } })));
    clock.tick(250);
    assert.equal(practiceProgress(renderer), '2 / 2');
    click(practiceAnswer(renderer));
    await act(async () => {});
    assert.equal(saved.length, 2);
    assert.equal(saved[1].sessionId, 'practice-1:1');
    assert.deepEqual(saved[1].answers, [{ id: 'word-1', isCorrect: false }]);
});

test('last mistake answer saves once immediately using the latest callback', async t => {
    const clock = setup(t);
    const oldCalls = [], latestCalls = [];
    const props = { run: practiceRun(1), mistakeStats: {}, onSavePractice: value => { oldCalls.push(value); }, onBack() {}, onRetry() {} };
    const renderer = clock.mount(React.createElement(MistakePractice, props));
    act(() => renderer.update(React.createElement(MistakePractice, { ...props, onSavePractice: value => { latestCalls.push(value); } })));
    click(practiceAnswer(renderer));
    await act(async () => {});
    assert.equal(oldCalls.length, 0);
    assert.equal(latestCalls.length, 1);
    assert.equal(latestCalls[0].sessionId, 'practice-1:0');
    assert.deepEqual(latestCalls[0].answers, [{ id: 'word-0', isCorrect: true }]);
    await act(async () => t.mock.timers.tick(650));
    assert.equal(latestCalls.length, 1);
});

test('mistake practice still pauses automatic advancement while exit confirmation is open', async t => {
    const clock = setup(t);
    const previousDocument = globalThis.document;
    globalThis.document = { activeElement: null };
    t.after(() => { globalThis.document = previousDocument; });
    const props = { run: practiceRun(), mistakeStats: {}, onSavePractice() {}, onBack() {}, onRetry() {} };
    const renderer = clock.mount(React.createElement(MistakePractice, props));
    click(practiceAnswer(renderer));
    await act(async () => {});
    clock.tick(400);
    click(buttons(renderer).find(node => node.props['aria-label'] === '返回錯題筆記本'));
    clock.tick(1000);
    assert.equal(practiceProgress(renderer), '1 / 2');
    click(button(renderer, '取消')); clock.tick(650);
    assert.equal(practiceProgress(renderer), '2 / 2');
});

test('failed mistake save retries with the latest callback and the same submission', async t => {
    const clock = setup(t);
    let failedPayload;
    const retried = [];
    const props = { run: practiceRun(1), mistakeStats: {}, onBack() {}, onRetry() {},
        onSavePractice: value => { failedPayload = value; throw new Error('offline'); } };
    const renderer = clock.mount(React.createElement(MistakePractice, props));
    click(practiceAnswer(renderer));
    await act(async () => {});
    assert.equal(failedPayload.sessionId, 'practice-1:0');
    assert.deepEqual(failedPayload.answers, [{ id: 'word-0', isCorrect: true }]);
    assert.ok(button(renderer, '重試儲存'));
    clock.tick(650);
    assert.equal(practiceProgress(renderer), '1 / 1');
    act(() => renderer.update(React.createElement(MistakePractice, { ...props, onSavePractice: value => { retried.push(value); } })));
    await act(async () => button(renderer, '重試儲存').props.onClick());
    assert.equal(retried.length, 1);
    assert.equal(retried[0], failedPayload);
    clock.tick(650);
    assert.equal(practiceProgress(renderer), '1 / 1');
});

test('partly completed mistake practice keeps saved correct words familiar after leaving', async t => {
    const clock = setup(t);
    const previousDocument = globalThis.document;
    globalThis.document = { activeElement: null };
    t.after(() => { globalThis.document = previousDocument; });
    let data = { mistakeStats: Object.fromEntries(words.slice(0, 2).map(word => [word.id, {
        word: word.word, chinese: word.chinese, source: 'main', gameUnitId: 1, count: 1
    }])) };
    let returned = false;
    const props = { run: practiceRun(), mistakeStats: data.mistakeStats, onBack: () => { returned = true; }, onRetry() {},
        onSavePractice: result => {
            data = { ...data, ...getMistakeNotebookUpdates(data, { type: 'practice-answer', result }) };
            return data.mistakeStats;
        } };
    const renderer = clock.mount(React.createElement(MistakePractice, props));
    click(practiceAnswer(renderer));
    await act(async () => {});
    act(() => renderer.update(React.createElement(MistakePractice, { ...props, mistakeStats: data.mistakeStats })));
    clock.tick(650);
    assert.equal(practiceProgress(renderer), '2 / 2');
    click(buttons(renderer).find(node => node.props['aria-label'] === '返回錯題筆記本'));
    click(button(renderer, '返回筆記本'));
    assert.equal(returned, true);
    assert.deepEqual(selectMistakes(data.mistakeStats, { status: 'familiar' }).map(entry => entry.id), ['word-0']);
    assert.deepEqual(selectMistakes(data.mistakeStats, { status: 'pending' }).map(entry => entry.id), ['word-1']);
});

test('stale saved mistake answer stays on its question and can return to the notebook', async t => {
    const clock = setup(t);
    const previousDocument = globalThis.document;
    globalThis.document = { activeElement: null };
    t.after(() => { globalThis.document = previousDocument; });
    const saved = [];
    let returned = false;
    const staleStats = { 'word-0': {
        word: 'word0', chinese: '中文0', count: 1, gameUnitId: 1,
        reviewStatus: 'pending', lastPracticeSessionId: 'another-run:0'
    } };
    const renderer = clock.mount(React.createElement(MistakePractice, {
        run: practiceRun(), mistakeStats: staleStats,
        onSavePractice: payload => { saved.push(payload); return staleStats; },
        onBack: () => { returned = true; }, onRetry() {}
    }));
    click(practiceAnswer(renderer));
    await act(async () => {});
    assert.equal(saved.length, 1);
    assert.equal(saved[0].sessionId, 'practice-1:0');
    assert.ok(textOf(renderer.toJSON()).includes('紀錄已在其他地方更新'));
    assert.equal(button(renderer, '重試儲存'), undefined);
    clock.tick(1000);
    assert.equal(practiceProgress(renderer), '1 / 2');
    assert.equal(textOf(renderer.toJSON()).includes('已熟悉'), false);
    click(buttons(renderer).find(node => node.props['aria-label'] === '返回錯題筆記本'));
    click(button(renderer, '返回筆記本'));
    assert.equal(returned, true);
});

test('mistake spelling preserves typed input during parent rerenders', t => {
    const clock = setup(t);
    const run = practiceRun(1);
    run.questions[0].mode = 'spelling';
    const props = { run, mistakeStats: {}, onSavePractice() {}, onBack() {}, onRetry() {} };
    const renderer = clock.mount(React.createElement(MistakePractice, props));
    act(() => renderer.root.findByType('input').props.onChange({ target: { value: 'wor' } }));
    act(() => renderer.update(React.createElement(MistakePractice, { ...props, mistakeStats: {}, onSavePractice() {} })));
    assert.equal(renderer.root.findByType('input').props.value, 'wor');
    assert.equal(practiceProgress(renderer), '1 / 1');
});

for (const unitId of [1, 'adv_1']) {
    test(`${unitId}: study card, flip and list selection survive parent rerenders`, t => {
        const clock = setup(t);
        const props = { unitId, categoryId: 'vocab', data: { vocab: words }, onBack() {}, onStartQuiz() {} };
        const renderer = clock.mount(React.createElement(StudyMode, props));
        click(button(renderer, '下一張'));
        const card = renderer.root.findAllByType('div').find(node => node.props.style?.perspective === '1000px');
        act(() => card.props.onClick());
        const before = JSON.stringify(renderer.toJSON());
        act(() => renderer.update(React.createElement(StudyMode, { ...props, data: { vocab: words.slice() }, onBack() {}, onStartQuiz() {} })));
        assert.equal(JSON.stringify(renderer.toJSON()), before);
        assert.equal(renderer.root.findByType('h2').children.join(''), 'word1');
        click(buttons(renderer).find(node => node.props.title === '切換為列表模式'));
        act(() => renderer.update(React.createElement(StudyMode, { ...props, data: { vocab: words.slice() } })));
        assert.equal(renderer.root.findAllByType('h3').length, words.length);
        assert.equal(audioCalls.length, 0);
    });
}

test('phrase study keeps its current card and does not replay audio on parent rerenders', t => {
    const clock = setup(t);
    const props = { group: { id: 'group-1', title: '片語群組', phrases: words }, part: { id: 'part-1', title: '片語篇章' }, onBack() {}, onStartQuiz() {} };
    const renderer = clock.mount(React.createElement(PhraseGroupStudy, props));
    click(button(renderer, '下一張'));
    const before = JSON.stringify(renderer.toJSON());
    act(() => renderer.update(React.createElement(PhraseGroupStudy, { ...props, group: { ...props.group, phrases: words.slice() }, onBack() {}, onStartQuiz() {} })));
    assert.equal(JSON.stringify(renderer.toJSON()), before);
    assert.equal(renderer.root.findByType('h3').children.join(''), 'word1');
    assert.equal(audioCalls.length, 0);
});
