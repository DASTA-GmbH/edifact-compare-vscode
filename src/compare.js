'use strict';

const { parse, ProfileError } = require('./parse');

function parseInput(text, type) {
  try {
    return parse(text, type);
  } catch (error) {
    if (error instanceof ProfileError) error.type = type;
    throw error;
  }
}

function compare(orders, ordrsp) {
  const order = parseInput(orders, 'ORDERS');
  const reply = parseInput(ordrsp, 'ORDRSP');
  if (order.envelope?.sender !== reply.envelope?.recipient ||
      order.envelope?.recipient !== reply.envelope?.sender) {
    throw new ProfileError('party', 0, 'UNB');
  }
  if (order.id !== reply.orderId) throw new ProfileError('mismatch');
  for (const role of new Set([...order.parties.keys(), ...reply.parties.keys()])) {
    if (order.parties.get(role) !== reply.parties.get(role)) {
      throw new ProfileError('party', 0, 'NAD+' + role);
    }
  }

  const rows = [];
  for (const number of new Set([...order.lines.keys(), ...reply.lines.keys()])) {
    const before = order.lines.get(number);
    const after = reply.lines.get(number);
    const issues = [];
    if (!before) issues.push('extraLine');
    else if (!after) issues.push('missing');
    else {
      if (before.item !== after.item || before.kind !== after.kind) issues.push('item');
      if (before.unit !== after.unit) issues.push('unit');
      if (before.amount !== after.amount) issues.push('amount');
      if (before.date !== after.date) issues.push('date');
    }
    // Surface conflicting claims and changes outside the compared fields.
    if ((after?.status === '1' && before) ||
        (['3', '6'].includes(after?.status) && (!before || !issues.length)) ||
        (after?.status === '5' && issues.length)) issues.push('status');
    rows.push({ number, before, after, issues });
  }
  const changed = rows.filter(row => row.issues.length);
  const same = rows.filter(row => !row.issues.length);
  return { order, reply, changed, same };
}

module.exports = { compare };
