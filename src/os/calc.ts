/**
 * A small, safe calculator for the terminal: numbers, + - * / % ^ and brackets.
 * Parsed by hand (no eval), so nothing else can run.
 */
export function calc(input: string): number {
  const src = input.replace(/,/g, '.').replace(/×/g, '*').replace(/÷/g, '/').replace(/\s+/g, '');
  let i = 0;
  const peek = () => src[i];
  const fail = (): never => {
    throw new Error(i < src.length ? `unerwartetes Zeichen „${src[i]}“` : 'Ausdruck unvollständig');
  };
  const number = (): number => {
    const m = /^\d*\.?\d+(e[+-]?\d+)?/i.exec(src.slice(i));
    if (!m) return fail();
    i += m[0].length;
    return parseFloat(m[0]);
  };
  const factor = (): number => {
    if (peek() === '-') return (i++, -factor());
    if (peek() === '+') return (i++, factor());
    let v: number;
    if (peek() === '(') {
      i++;
      v = expr();
      if (peek() !== ')') fail();
      i++;
    } else v = number();
    if (peek() === '^') {
      i++;
      v = Math.pow(v, factor());
    }
    return v;
  };
  const term = (): number => {
    let v = factor();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = src[i++];
      const r = factor();
      if (op === '/' && r === 0) throw new Error('Division durch 0');
      v = op === '*' ? v * r : op === '/' ? v / r : v % r;
    }
    return v;
  };
  const expr = (): number => {
    let v = term();
    while (peek() === '+' || peek() === '-') v = src[i++] === '+' ? v + term() : v - term();
    return v;
  };
  if (!src) throw new Error('Ausdruck fehlt');
  const v = expr();
  if (i < src.length) fail();
  if (!Number.isFinite(v)) throw new Error('Ergebnis zu groß');
  return Math.round(v * 1e10) / 1e10;
}
