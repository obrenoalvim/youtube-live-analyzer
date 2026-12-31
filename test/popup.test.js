import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const context = vm.createContext({});
vm.runInContext(readFileSync(new URL('../popup-lib.js', import.meta.url), 'utf8'), context);
const { buildTopicsCsv, topicsCsvFileName } = vm.runInContext('PopupLib', context);

const rowsOf = (csv) => csv.split('\r\n').slice(1).filter(Boolean);

test('the CSV starts with a BOM and a header, and quotes fields with semicolons, quotes or line breaks', () => {
  const csv = buildTopicsCsv([
    ['copa; final', 3],
    ['o "craque"', 2],
    ['linha\nnova', 1],
  ]);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.deepEqual(rowsOf(csv), [
    '"copa; final";3',
    '"o ""craque""";2',
    '"linha\nnova";1',
  ]);
  assert.ok(csv.startsWith('\uFEFFassunto;contagem\r\n'));
});

test('topics starting with =, +, - or @ get an apostrophe so spreadsheets do not run them as formulas', () => {
  const csv = buildTopicsCsv([
    ['=SUM(A1)', 5],
    ['+55', 4],
    ['-x', 3],
    ['@joao', 2],
    ['normal', 1],
  ]);
  assert.deepEqual(rowsOf(csv), ["'=SUM(A1);5", "'+55;4", "'-x;3", "'@joao;2", 'normal;1']);
});

test('the file name uses the local date and time with two digits', () => {
  assert.equal(
    topicsCsvFileName(new Date(2026, 0, 5, 7, 9)),
    'live-topics-2026-01-05-0709.csv'
  );
});

test('rows go from the highest count to the lowest', () => {
  const csv = buildTopicsCsv([
    ['b', 1],
    ['a', 9],
    ['c', 4],
  ]);
  assert.deepEqual(rowsOf(csv), ['a;9', 'c;4', 'b;1']);
});

test('at most 1000 rows are written, keeping the highest counts', () => {
  const topics = Array.from({ length: 1200 }, (_, i) => [`t${i}`, i]);
  const rows = rowsOf(buildTopicsCsv(topics));
  assert.equal(rows.length, 1000);
  assert.equal(rows[0], 't1199;1199');
  assert.equal(rows[999], 't200;200');
});
