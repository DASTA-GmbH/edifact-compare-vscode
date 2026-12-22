'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { compare } = require('../src/compare');
const { parse, ProfileError, LIMIT } = require('../src/parse');
const { describe, render } = require('../src/report');

const read = type => fs.readFileSync(path.join(__dirname, '../examples/', type + '.edi'), 'utf8');
const orders = read('ORDERS');
const response = read('ORDRSP');
function one(reply, amount = '1', item = 'ABC', date = '20280229', unit = 'PCE') {
  return [
    reply ? 'UNH+20+ORDRSP:D:96A:UN' : 'UNH+10+ORDERS:D:96A:UN',
    reply ? 'BGM+231+ABC-2+29' : 'BGM+220+ABC-1+9',
    'DTM+137:20270101:102',
    ...(reply ? ['RFF+ON:ABC-1'] : []),
    'LIN+1+' + (reply ? '5' : '') + '+' + item + ':SA',
    'QTY+' + (reply ? '113' : '21') + ':' + amount + ':' + unit,
    'DTM+' + (reply ? '69' : '2') + ':' + date + ':102',
    'UNS+S',
    reply ? 'UNT+9+20' : 'UNT+8+10'
  ].join("'") + "'";
}
const order = one(false);
const reply = one(true);
function envelope(text, reverse) {
  return 'UNB+UNOC:3+' + (reverse ? 'B+A' : 'A+B') + "+270101:1122+REF'" + text + "UNZ+1+REF'";
}
function fails(code) {
  return e => e instanceof ProfileError && e.message === code;
}

test('reordered lines, repeated item and no accidental matching by item', () => {
  const { changed, same } = compare(orders, response);
  assert.deepEqual(changed.map(r => [r.number, ...r.issues]), [
    ['10', 'amount', 'date'], ['30', 'missing'], ['40', 'unit'], ['50', 'extraLine']
  ]);
  assert.equal(changed[0].before.item, changed[1].before.item);
  assert.equal(same.length, 1);
  assert.equal(same[0].number, '20');
  assert.equal(same[0].before.amount, '18.5');
  assert.equal(same[0].after.amount, '18.5');
});

test('same fields even when optional NAD absent, BOM and CRLF accepted', () => {
  const { changed, same } = compare('\uFEFF' + order.replaceAll("'", "'\r\n"), reply);
  assert.equal(changed.length, 0);
  assert.equal(same.length, 1);
  assert.match(render(order, reply, true), /Geschäftspartner manuell prüfen/);
});

test('custom UNA delimiters, released separators, release character and terminator', () => {
  const other = 'UNA*|,! ~' + order.replaceAll(':', '*').replaceAll('+', '|').replaceAll("'", '~')
    .replace('ABC:SA', 'ABC*SA').replace('ABC*SA', 'A!|B!*C!!D!~E*SA');
  assert.equal(parse(other, 'ORDERS').lines.get('1').item, 'A|B*C!D~E');
  assert.equal(parse(one(false, '1', "A?+B?:C??D?'E"), 'ORDERS').lines.get('1').item, "A+B:C?D'E");
});

test('exact canonical quantities, including zero and fifteen digits', () => {
  assert.equal(compare(one(false, '000.000'), one(true, '0')).same.length, 1);
  assert.equal(compare(one(false, '001.0100'), one(true, '1,01')).same.length, 1);
  const a = compare(one(false, '0.00000000000001'), one(true, '0.00000000000002'));
  assert.deepEqual(a.changed[0].issues, ['amount', 'status']);
});

test('different item ID or qualifier triggers a finding', () => {
  assert.deepEqual(compare(order, one(true, '1', 'DEF')).changed[0].issues, ['item', 'status']);
  assert.deepEqual(compare(order, reply.replace(':SA', ':IN')).changed[0].issues, ['item', 'status']);
});

test('header delivery dates, explicit line overrides and date origins', () => {
  const header = order.replace("DTM+2:20280229:102'", '').replace('LIN+', "DTM+2:20280229:102'LIN+");
  assert.ok(compare(header, reply).same[0].before.inherited);
  assert.match(render(header, reply), /2028-02-29\*/);
  const override = order.replace('LIN+', "DTM+2:20270228:102'LIN+").replace('UNT+8', 'UNT+9');
  assert.equal(compare(override, reply).same[0].before.inherited, false);
});

test('contradictory status and function are visible', () => {
  assert.match(render(order, one(true, '8')), /BGM 29 claims/);
  assert.match(render(order, reply.replace('+29\'', '+4\'')), /BGM 4 indicates/);
  assert.match(render(order, reply.replace('+5+', '+3+')), /Review LIN status/);
  assert.match(render(order, reply.replace('+5+', '+6+')), /Review LIN status/);
  assert.match(render(order, reply.replace('+5+', '+1+')), /Review LIN status/);
});

test('envelope and partner direction', () => {
  assert.equal(compare(envelope(order), envelope(reply, true)).same.length, 1);
  assert.throws(() => compare(envelope(order), envelope(reply)), fails('party'));
  assert.throws(() => compare(envelope(order), reply), fails('party'));
  assert.throws(() => compare(orders, response.replace('BUYER', 'OTHER')), fails('party'));
  assert.throws(() => compare(orders, response.replace("NAD+BY+BUYER'\n", '').replace('UNT+21', 'UNT+20')), fails('party'));
});

for (const [name, text, code] of [
  ['missing reference', reply.replace("RFF+ON:ABC-1'", ''), 'expected'],
  ['wrong order reference', reply.replace('ON:ABC-1', 'ON:XYZ'), 'mismatch'],
  ['reference qualifier', reply.replace('+ON:', '+VN:'), 'reference'],
  ['duplicate reference', reply.replace('LIN+', "RFF+ON:ABC-1'LIN+"), 'repeat'],
  ['ORDERS as response', order, 'type'],
  ['different directory', reply.replace(':96A:', ':01B:'), 'type'],
  ['different document', reply.replace('+231', '+220'), 'shape'],
  ['no line number', reply.replace('LIN+1+', 'LIN++'), 'line'],
  ['duplicate line number', reply.replace('UNS+S', "LIN+1+3+XYZ:SA'UNS+S"), 'duplicate'],
  ['item qualifier missing', reply.replace(':SA', ''), 'line'],
  ['rejected order', reply.replace("+29'", "+27'"), 'rejected'],
  ['unsupported function', reply.replace("+29'", "+12'"), 'action'],
  ['rejected line', reply.replace('+5+', '+7+'), 'lineRejected'],
  ['non-supported line status', reply.replace('+5+', '+2+'), 'action'],
  ['unsupported QTY qualifier', reply.replace('113:', '21:'), 'quantity'],
  ['duplicate QTY', reply.replace('DTM+69', "QTY+113:1:PCE'DTM+69"), 'repeat'],
  ['missing QTY', reply.replace("QTY+113:1:PCE'", ''), 'expected'],
  ['unit missing', reply.replace(':PCE', ''), 'quantity'],
  ['negative quantity', one(true, '-1'), 'quantity'],
  ['exponent', one(true, '1e10'), 'quantity'],
  ['quantity overflow', one(true, '1234567890123456'), 'quantity'],
  ['wrong UNA decimal', "UNA:+,? '" + one(true, '1.1'), 'quantity'],
  ['invalid date', one(true, '1', 'ABC', '20270229'), 'date'],
  ['invalid document date', reply.replace('20270101', '20270229'), 'date'],
  ['wrong date format', reply.replace(':102', ':203'), 'date'],
  ['wrong date qualifier', reply.replace('DTM+69', 'DTM+2'), 'date'],
  ['duplicate DTM', reply.replace('UNS+S', "DTM+69:20280101:102'UNS+S"), 'repeat'],
  ['missing delivery date', reply.replace("DTM+69:20280229:102'", ''), 'date'],
  ['split delivery', reply.replace('QTY+', "SCC+1'QTY+"), 'expected'],
  ['bad CNT', reply.replace('UNT+9', "CNT+2:2'UNT+10"), 'count'],
  ['bad UNT count', reply.replace('UNT+9', 'UNT+8'), 'trailer'],
  ['wrong reference in UNT', reply.replace("9+20'", "9+10'"), 'trailer'],
  ['extra message', reply + reply, 'extra'],
  ['missing UNT', reply.replace("UNT+9+20'", ''), 'expected'],
  ['empty message', '', 'end'],
  ['missing terminator', reply.slice(0, -1), 'end'],
  ['dangling release', reply + '?', 'escape'],
  ['bad release', reply.replace('ABC', 'A?BC'), 'escape'],
  ['overlapping UNA separators', "UNA++.? '" + reply, 'una'],
  ['misleading bidi control', reply.replace('ABC', 'A\u202eBC'), 'ascii'],
  ['invalid tag', reply.replace('LIN', 'LIN:A'), 'syntax'],
  ['oversized segment', reply.replace('ABC', 'a'.repeat(129)), 'syntax'],
  ['oversized message', 'A'.repeat(LIMIT + 1), 'size'],
  ['UNZ count', envelope(reply, true).replace('UNZ+1', 'UNZ+2'), 'envelope'],
  ['UNZ ref', envelope(reply, true).replace('UNZ+1+REF', 'UNZ+1+XXX'), 'envelope']
]) test(name, () => assert.throws(() => compare(order, text), fails(code)));

test('no file data leaks through localized error messages', () => {
  for (const de of [true, false]) {
    assert.ok(!describe(new Error('secret'), de).includes('secret'));
    assert.throws(() => compare(order, reply.replace('QTY+113:1', 'QTY+113:secret')), e => {
      const shown = describe(e, de);
      return shown.includes('ORDRSP') && shown.includes('Segment 6') && !shown.includes('secret');
    });
  }
});
