'use strict';

const LIMIT = 1024 * 1024;
const MAX_LINES = 5000;

class ProfileError extends Error {
  constructor(code, at = 0, field = '') {
    super(code);
    this.at = at;
    this.field = field;
  }
}

function ensure(condition, code, segment, field) {
  if (!condition) throw new ProfileError(code, segment?.at, field);
}

// Parse once. Splitting the decoded string again would turn released delimiters
// inside identifiers into additional elements, components or whole segments.
function tokenize(text) {
  ensure(typeof text === 'string' && Buffer.byteLength(text) <= LIMIT, 'size');
  text = text.replace(/^\uFEFF/, '');
  const explicit = text.startsWith('UNA');
  const service = explicit ? text.slice(3, 9) : ":+.? '";
  const [component, element, decimal, release, reserved, end] = service;
  ensure(service.length === 6 && reserved === ' ' && ['.', ','].includes(decimal)
    && new Set(service).size === 6
    && [component, element, release, end].every(c => /^[!-~]$/.test(c) && !/[a-z0-9]/i.test(c)), 'una');

  const result = [];
  let fields = [['']];
  let escaped = false;
  let gap = true;
  for (let i = explicit ? 9 : 0; i < text.length; i++) {
    const c = text[i];
    if (gap && (c === '\r' || c === '\n')) continue;
    gap = false;
    const here = { at: result.length + 1 };
    ensure(c >= ' ' && c <= '~', 'ascii', here);
    const parts = fields.at(-1);
    if (escaped) {
      ensure(service.includes(c) && c !== ' ', 'escape', here);
      parts[parts.length - 1] += c;
      escaped = false;
    } else if (c === release) {
      escaped = true;
    } else if (c === component) {
      parts.push('');
    } else if (c === element) {
      fields.push(['']);
    } else if (c === end) {
      const [tag] = fields.shift();
      ensure(/^[A-Z]{3}$/.test(tag) && fields.length > 0 && result.length < 20000, 'syntax', here);
      result.push({ at: here.at, tag, fields });
      fields = [['']];
      gap = true;
    } else {
      parts[parts.length - 1] += c;
    }
    ensure(fields.length <= 20 && parts.length <= 10 && parts.at(-1).length <= 128, 'syntax', here);
    ensure(fields.length > 1 || fields[0].length === 1, 'syntax', here);
  }
  ensure(!escaped, 'escape', { at: result.length + 1 });
  ensure(gap && result.length > 0, 'end', { at: result.length + 1 });
  return { segments: result, decimal: explicit ? decimal : null };
}

function simple(segment, index) {
  const part = segment.fields[index];
  ensure(part?.length === 1, 'shape', segment, segment.tag);
  return part[0];
}

function identifier(value, max = 35) {
  return value && value.length <= max && value.trim() === value;
}

function calendar(day) {
  if (!/^\d{8}$/.test(day) || day.startsWith('0000')) return false;
  const iso = day.replace(/^(....)(..)(..)$/, '$1-$2-$3');
  const date = new Date(iso + 'T00:00:00Z');
  return Number.isFinite(date.valueOf()) && date.toISOString().startsWith(iso);
}

function dateOf(segment, qualifier) {
  const [q, value, format] = segment.fields[0];
  ensure(segment.fields.length === 1 && segment.fields[0].length === 3 &&
    q === qualifier && format === '102' && calendar(value), 'date', segment, 'DTM+' + qualifier);
  return value.replace(/^(....)(..)(..)$/, '$1-$2-$3');
}

function quantity(segment, qualifier, decimal) {
  const [q, value, unit] = segment.fields[0];
  ensure(segment.fields.length === 1 && segment.fields[0].length === 3 &&
    q === qualifier && /^\d+(?:[.,]\d+)?$/.test(value) && value.replace(/[.,]/, '').length <= 15 &&
    (!decimal || !value.includes(decimal === '.' ? ',' : '.')) && /^[A-Z0-9]{1,3}$/.test(unit),
    'quantity', segment, 'QTY+' + qualifier);
  const [whole, fraction = ''] = value.split(/[.,]/);
  const significant = fraction.replace(/0+$/, '');
  // Compare exact decimal strings, independent of IEEE-754 rounding.
  return { amount: whole.replace(/^0+(?=\d)/, '') + (significant ? '.' + significant : ''), unit };
}

function parse(text, type) {
  const response = type === 'ORDRSP';
  const dateCode = response ? '69' : '2';
  const { segments, decimal } = tokenize(text);
  let index = 0;
  const current = () => segments[index];
  const nextIs = tag => current()?.tag === tag;
  function take(tag, min, max = min) {
    const s = current();
    ensure(nextIs(tag), 'expected', s || { at: index + 1 }, tag);
    ensure(s.fields.length >= min && s.fields.length <= max, 'shape', s, tag);
    index++;
    return s;
  }

  function noRepeat(tag) {
    ensure(!nextIs(tag), 'repeat', current(), tag);
  }

  let control, envelope;
  if (nextIs('UNB')) {
    const unb = take('UNB', 5);
    control = simple(unb, 4);
    const [syntax, sender, recipient, time] = unb.fields;
    ensure(syntax.length === 2 && /^UNO[ABC]$/.test(syntax[0]) && syntax[1] === '3' &&
      [sender, recipient].every(p => p.length <= 2 && p.every(v => identifier(v))) &&
      time.length === 2 && /^\d{6}$/.test(time[0]) && calendar('20' + time[0]) &&
      /^(?:[01]\d|2[0-3])[0-5]\d$/.test(time[1]) && identifier(control, 14), 'envelope', unb);
    envelope = { sender: JSON.stringify(sender), recipient: JSON.stringify(recipient) };
  }
  const header = take('UNH', 2);
  const ref = simple(header, 0);
  const message = header.fields[1];
  ensure(identifier(ref, 14) && message.length === 4 && message[0] === type &&
    message[1] === 'D' && message[2] === '96A' && message[3] === 'UN', 'type', header, type);
  const bgm = take('BGM', 3);
  const id = simple(bgm, 1);
  const action = simple(bgm, 2);
  ensure(simple(bgm, 0) === (response ? '231' : '220') && identifier(id), 'shape', bgm, 'BGM');
  if (response && action === '27') throw new ProfileError('rejected', bgm.at);
  ensure(response ? ['4', '29'].includes(action) : action === '9', 'action', bgm, 'BGM');
  dateOf(take('DTM', 1), '137');
  const commonDate = nextIs('DTM') ? dateOf(take('DTM', 1), dateCode) : undefined;
  noRepeat('DTM');
  let orderId = id;
  if (response) {
    const rff = take('RFF', 1);
    const [kind, value] = rff.fields[0];
    ensure(kind === 'ON' && rff.fields[0].length === 2 && identifier(value), 'reference', rff);
    orderId = value;
    noRepeat('RFF');
  }

  const parties = new Map();
  while (nextIs('NAD')) {
    const nad = take('NAD', 2);
    const role = simple(nad, 0);
    const key = nad.fields[1];
    ensure(['BY', 'SU', 'DP'].includes(role) && !parties.has(role) && key.length <= 3 &&
      identifier(key[0]), 'shape', nad, 'NAD');
    parties.set(role, JSON.stringify(key));
  }
  const lines = new Map();
  while (nextIs('LIN')) {
    const lin = take('LIN', 3);
    const number = simple(lin, 0);
    const status = simple(lin, 1);
    const [item, kind] = lin.fields[2];
    ensure(/^[1-9]\d{0,5}$/.test(number) && identifier(item) &&
      lin.fields[2].length === 2 && /^[A-Z0-9]{1,3}$/.test(kind), 'line', lin);
    ensure(!lines.has(number), 'duplicate', lin, 'LIN ' + number);
    ensure(lines.size < MAX_LINES, 'size', lin);
    if (response && status === '7') throw new ProfileError('lineRejected', lin.at, 'LIN ' + number);
    ensure(response ? ['', '1', '3', '5', '6'].includes(status) : status === '', 'action', lin, 'LIN');
    const qty = quantity(take('QTY', 1), response ? '113' : '21', decimal);
    noRepeat('QTY');
    const specific = nextIs('DTM');
    const date = specific ? dateOf(take('DTM', 1), dateCode) : commonDate;
    noRepeat('DTM');
    noRepeat('QTY');
    ensure(date, 'date', lin, 'DTM+' + dateCode);
    lines.set(number, { number, item, kind, status, ...qty, date, inherited: !specific, at: lin.at });
  }
  ensure(lines.size > 0, 'noLines', current());
  const divider = take('UNS', 1);
  ensure(simple(divider, 0) === 'S', 'shape', divider, 'UNS');
  if (nextIs('CNT')) {
    const cnt = take('CNT', 1);
    const [q, count] = cnt.fields[0];
    ensure(cnt.fields[0].length === 2 && q === '2' && count === String(lines.size), 'count', cnt);
  }
  const trailer = take('UNT', 2);
  ensure(simple(trailer, 0) === String(trailer.at - header.at + 1) &&
    simple(trailer, 1) === ref, 'trailer', trailer);
  if (control) {
    const unz = take('UNZ', 2);
    ensure(simple(unz, 0) === '1' && simple(unz, 1) === control, 'envelope', unz);
  }
  ensure(!current(), 'extra', current());
  return { orderId, id, action, lines, parties, envelope };
}

module.exports = { LIMIT, ProfileError, parse };
