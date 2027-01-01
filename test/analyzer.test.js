import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../content-script.js', import.meta.url), 'utf8');

function chat(...messages) {
  const elements = messages.map((text) => ({
    getAttribute: () => null,
    querySelector: () => ({ textContent: text }),
  }));
  const items = { querySelectorAll: () => elements };
  const list = { querySelector: () => items };
  return { contentDocument: { querySelector: () => list } };
}

function load(path, frame) {
  const page = { frame, now: 0 };
  const location = new URL(path, 'https://www.youtube.com');
  const context = vm.createContext({
    console: { log() {}, warn() {} },
    URLSearchParams,
    Date: { now: () => page.now },
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
    chrome: { runtime: { onMessage: { addListener() {} }, sendMessage() {} } },
    window: { location },
    document: {
      readyState: 'loading',
      addEventListener() {},
      getElementById: () => null,
      querySelector: (selector) => (selector === '#chatframe' ? page.frame : {}),
    },
  });
  vm.runInContext(`${source}; YouTubeLiveAnalyzer.prototype.init = () => {};`, context);
  const analyzer = vm.runInContext('new YouTubeLiveAnalyzer()', context);
  return { analyzer, page, location };
}

test('a video without live chat is not a live', () => {
  const { analyzer } = load('/watch?v=a', null);
  analyzer.checkPage();
  assert.equal(analyzer.isLive, false);
  assert.equal(analyzer.isAnalyzing, false);
});

test('going to another live starts the ranking again from the new chat', () => {
  const { analyzer, page, location } = load('/watch?v=a', chat('futebol'));
  analyzer.checkPage();
  assert.deepEqual([...analyzer.topicCounts.keys()], ['futebol']);

  location.search = '?v=b';
  analyzer.checkPage();
  assert.equal(analyzer.isLive, false);

  page.frame = chat('xadrez');
  page.now = 5000;
  analyzer.checkPage();
  assert.deepEqual([...analyzer.topicCounts.keys()], ['xadrez']);
});

test('a reloaded chat keeps what was already counted', () => {
  const { analyzer, page } = load('/watch?v=a', chat('futebol'));
  analyzer.checkPage();
  page.frame = chat('futebol', 'basquete');
  analyzer.checkPage();
  assert.equal(analyzer.topicCounts.get('futebol'), 1);
  assert.equal(analyzer.topicCounts.get('basquete'), 1);
});

test('the same text from different people counts once per message', () => {
  const { analyzer } = load('/watch?v=a', null);
  const message = (id) => ({
    tagName: 'YT-LIVE-CHAT-TEXT-MESSAGE-RENDERER',
    id,
    getAttribute: () => null,
    querySelector: () => ({ textContent: 'pênalti' }),
  });
  for (const id of ['one', 'two', 'two']) analyzer.processNewComment(message(id));
  assert.equal(analyzer.commentHistory.size, 2);
  assert.equal(analyzer.topicCounts.get('pênalti'), 2);
});

test('hashtags, mentions and words keep their accents', () => {
  const { analyzer } = load('/watch?v=a', null);
  analyzer.analyzeComment('#política @joão.silva città');
  for (const topic of ['#política', '@joão.silva', 'città'])
    assert.equal(analyzer.topicCounts.get(topic), 1);
});

test('a word repeated in one message counts once and repeated words do not form phrases', () => {
  const { analyzer } = load('/watch?v=a', null);
  analyzer.analyzeComment('gol gol gol gol');
  assert.equal(analyzer.topicCounts.get('gol'), 1);
  assert.equal(analyzer.topicCounts.has('gol gol'), false);
  assert.equal(analyzer.topicCounts.has('gol gol gol'), false);
});

test('a phrase hides its parts in the ranking when it has at least 80% of their count', () => {
  const { analyzer } = load('/watch?v=a', null);
  for (let i = 0; i < 10; i++) analyzer.analyzeComment('futebol jogo');
  for (let i = 0; i < 45; i++) analyzer.analyzeComment('gol');
  for (let i = 0; i < 5; i++) analyzer.analyzeComment('gol brasil');
  assert.deepEqual(
    [...analyzer.rankedTopics()].map(([topic]) => topic),
    ['gol', 'futebol jogo', 'gol brasil']
  );
});

test('hashtags and mentions count only with their symbol', () => {
  const { analyzer } = load('/watch?v=a', null);
  analyzer.analyzeComment('#copa @fulano');
  assert.equal(analyzer.topicCounts.get('#copa'), 1);
  assert.equal(analyzer.topicCounts.get('@fulano'), 1);
  assert.equal(analyzer.topicCounts.has('copa'), false);
  assert.equal(analyzer.topicCounts.has('fulano'), false);
});

test('words glued to a hashtag after punctuation are still counted', () => {
  const { analyzer } = load('/watch?v=a', null);
  analyzer.analyzeComment('#Brasil-Argentina');
  analyzer.analyzeComment('#copa...golaço');
  for (const topic of ['#brasil', 'argentina', '#copa', 'golaço'])
    assert.equal(analyzer.topicCounts.get(topic), 1);
});

test('the repeat memory keeps only the 5000 most recent comments and the counter keeps the total', () => {
  const { analyzer } = load('/watch?v=a', null);
  for (let i = 0; i < 5001; i++) {
    analyzer.processNewComment({
      tagName: 'YT-LIVE-CHAT-TEXT-MESSAGE-RENDERER',
      id: `m${i}`,
      getAttribute: () => null,
      querySelector: () => ({ textContent: 'jogo' }),
    });
  }
  assert.equal(analyzer.commentCount, 5001);
  assert.equal(analyzer.commentHistory.size, 5000);
  assert.equal(analyzer.commentHistory.has('m0'), false);
});

function renderer(tagName, id, message, author = '12:30 PM Fulano Silva') {
  return {
    tagName,
    id,
    getAttribute: () => null,
    querySelector: (selector) => {
      if (selector === '#message') return message === undefined ? null : { textContent: message };
      return { textContent: author };
    },
  };
}

test('an emoji-only or very short message counts as a comment without its author in the ranking', () => {
  const { analyzer } = load('/watch?v=a', null);
  const tag = 'YT-LIVE-CHAT-TEXT-MESSAGE-RENDERER';
  analyzer.processNewComment(renderer(tag, 'e1', '😀😀'));
  analyzer.processNewComment(renderer(tag, 'e2', 'gg'));
  assert.equal(analyzer.commentCount, 2);
  assert.equal(analyzer.topicCounts.size, 0);
});

test('the same chat item id counts once', () => {
  const { analyzer } = load('/watch?v=a', null);
  for (const id of ['x', 'x'])
    analyzer.processNewComment(renderer('YT-LIVE-CHAT-TEXT-MESSAGE-RENDERER', id, '😀'));
  assert.equal(analyzer.commentCount, 1);
});

test('a paid sticker counts as a comment but its author name is not a topic', () => {
  const { analyzer } = load('/watch?v=a', null);
  analyzer.processNewComment(renderer('YT-LIVE-CHAT-PAID-STICKER-RENDERER', 'p1'));
  assert.equal(analyzer.commentCount, 1);
  assert.equal(analyzer.topicCounts.size, 0);
});

test('laughter is not a topic, but words that only look like it are', () => {
  const { analyzer } = load('/watch?v=a', null);
  analyzer.analyzeComment('kkkkkkkkk hahahahaha rsrsrsrsrs hehehehe');
  assert.equal(analyzer.topicCounts.size, 0);
  analyzer.analyzeComment('gol kkkkkkkkk');
  assert.deepEqual([...analyzer.topicCounts.keys()], ['gol']);
  analyzer.analyzeComment('harpa hino jajazinho haha2 haja');
  for (const topic of ['harpa', 'hino', 'jajazinho', 'haha2', 'haja'])
    assert.equal(analyzer.topicCounts.get(topic), 1);
});

test('topics with a single count are dropped once there are more than 20000', () => {
  const { analyzer } = load('/watch?v=a', null);
  analyzer.analyzeComment('jogo');
  analyzer.analyzeComment('jogo');
  for (let i = 0; i < 20001; i++) analyzer.analyzeComment(`palavra${i.toString(36)}`);
  assert.ok(analyzer.topicCounts.size <= 20000);
  assert.equal(analyzer.topicCounts.get('jogo'), 2);
});
