import { openingQuotes } from '../config/quotes.js';
import { platform } from '../core/platform.js';

// UI randomness stays independent of the battle seed and replay streams.
export function createQuotePicker(storage = platform) {
  const session = {};
  return function nextQuote(side) {
    const pool = openingQuotes[side];
    const key = 'dd_opening_' + side;
    const saved = session[side] ?? storage.getStorage(key);
    const seen = Array.isArray(saved) ? saved : [];
    let choices = pool.filter(q => !seen.includes(q.id));
    const firstVisit = choices.length === pool.length;
    const newRound = choices.length === 0;
    if (newRound && pool.length > 1) choices = pool.filter(q => q.id !== seen.at(-1));
    const quote = firstVisit || pool.length === 1 ? pool[0] : choices[Math.floor(Math.random() * choices.length)];
    session[side] = newRound || firstVisit ? [quote.id] : [...seen, quote.id];
    storage.setStorage(key, session[side]);
    return quote;
  };
}
