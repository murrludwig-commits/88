import { useCallback, useEffect, useState } from 'react';
import type { WindowProps } from '../../os/types';

type Op = '+' | '−' | '×' | '÷';

const apply = (a: number, b: number, op: Op) => {
  switch (op) {
    case '+':
      return a + b;
    case '−':
      return a - b;
    case '×':
      return a * b;
    case '÷':
      return b === 0 ? NaN : a / b;
  }
};

/** Avoid floating point noise like 0.1 + 0.2 = 0.30000000000000004 */
const clean = (n: number) => (Number.isFinite(n) ? parseFloat(n.toPrecision(12)) : n);

function format(display: string) {
  if (display === 'Fehler') return display;
  const [int, dec] = display.split('.');
  const neg = int.startsWith('-');
  const digits = neg ? int.slice(1) : int;
  const grouped = digits.length > 3 ? digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : digits;
  return (neg ? '-' : '') + grouped + (dec !== undefined ? ',' + dec : '');
}

const toDisplay = (n: number) => {
  if (!Number.isFinite(n)) return 'Fehler';
  const c = clean(n);
  if (Math.abs(c) >= 1e12 || (Math.abs(c) < 1e-9 && c !== 0)) return c.toExponential(5);
  return String(c);
};

export default function Calculator({ focused }: WindowProps) {
  const [display, setDisplay] = useState('0');
  const [acc, setAcc] = useState<number | null>(null);
  const [op, setOp] = useState<Op | null>(null);
  const [fresh, setFresh] = useState(true);
  const [lastOp, setLastOp] = useState<{ op: Op; b: number } | null>(null);

  const value = parseFloat(display) || 0;

  const digit = useCallback(
    (d: string) => {
      if (display === 'Fehler' || fresh) {
        setDisplay(d === '.' ? '0.' : d);
        setFresh(false);
        return;
      }
      if (d === '.' && display.includes('.')) return;
      if (display.replace(/[-.]/g, '').length >= 12) return;
      setDisplay(display === '0' && d !== '.' ? d : display + d);
    },
    [display, fresh],
  );

  const operator = useCallback(
    (next: Op) => {
      if (op && acc !== null && !fresh) {
        const r = apply(acc, value, op);
        setDisplay(toDisplay(r));
        setAcc(r);
      } else setAcc(value);
      setOp(next);
      setFresh(true);
      setLastOp(null);
    },
    [op, acc, fresh, value],
  );

  const equals = useCallback(() => {
    if (op && acc !== null) {
      const b = fresh ? acc : value;
      const r = apply(acc, b, op);
      setDisplay(toDisplay(r));
      setLastOp({ op, b });
      setAcc(null);
      setOp(null);
      setFresh(true);
    } else if (lastOp) {
      // repeated "=" repeats the last operation like on a real calculator
      setDisplay(toDisplay(apply(value, lastOp.b, lastOp.op)));
      setFresh(true);
    }
  }, [op, acc, fresh, value, lastOp]);

  const clear = useCallback(() => {
    if (display !== '0' && !fresh) {
      setDisplay('0');
      setFresh(true);
    } else {
      setDisplay('0');
      setAcc(null);
      setOp(null);
      setLastOp(null);
      setFresh(true);
    }
  }, [display, fresh]);

  const percent = useCallback(() => {
    // 200 + 10 % → 200 + 20 (percentage of accumulator), otherwise value / 100
    const r = acc !== null && (op === '+' || op === '−') ? (acc * value) / 100 : value / 100;
    setDisplay(toDisplay(r));
    setFresh(false);
  }, [acc, op, value]);

  const negate = () => display !== 'Fehler' && setDisplay(display.startsWith('-') ? display.slice(1) : display === '0' ? '0' : '-' + display);

  const backspace = useCallback(() => {
    if (fresh || display === 'Fehler') return;
    setDisplay(display.length <= 1 || (display.length === 2 && display.startsWith('-')) ? '0' : display.slice(0, -1));
  }, [display, fresh]);

  useEffect(() => {
    if (!focused) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT' || e.metaKey || e.ctrlKey) return;
      const k = e.key;
      if (/^\d$/.test(k)) digit(k);
      else if (k === '.' || k === ',') digit('.');
      else if (k === '+') operator('+');
      else if (k === '-') operator('−');
      else if (k === '*' || k === 'x') operator('×');
      else if (k === '/') (e.preventDefault(), operator('÷'));
      else if (k === 'Enter' || k === '=') (e.preventDefault(), equals());
      else if (k === '%') percent();
      else if (k === 'Escape' || k === 'c' || k === 'Delete') clear();
      else if (k === 'Backspace') backspace();
      else return;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focused, digit, operator, equals, percent, clear, backspace]);

  const shown = format(display);
  const size = shown.length > 9 ? Math.max(26, 64 - (shown.length - 9) * 5) : 64;

  const Btn = ({ label, kind = 'num', onClick, wide, active }: { label: string; kind?: 'num' | 'fn' | 'op'; onClick: () => void; wide?: boolean; active?: boolean }) => (
    <button
      onClick={onClick}
      className={`flex items-center rounded-full text-[26px] font-normal transition-[filter,background] active:brightness-150 ${wide ? 'col-span-2 justify-start pl-[26px]' : 'justify-center'} ${
        kind === 'op' ? (active ? 'bg-white text-[#ff9f0a]' : 'bg-[#ff9f0a] text-white') : kind === 'fn' ? 'bg-[#a5a5a5] text-black' : 'bg-[#333] text-white'
      }`}
      style={{ aspectRatio: wide ? undefined : '1 / 1' }}
    >
      {label}
    </button>
  );

  return (
    <div className="flex h-full flex-col bg-black p-3 select-none">
      <div className="flex flex-1 items-end justify-end overflow-hidden px-2 pb-2">
        <div className="truncate font-light text-white tabular-nums" style={{ fontSize: size, lineHeight: 1 }} aria-live="polite">
          {shown}
        </div>
      </div>
      <div className="grid grid-cols-4 gap-2.5">
        <Btn label={display !== '0' && !fresh ? 'C' : 'AC'} kind="fn" onClick={clear} />
        <Btn label="+/−" kind="fn" onClick={negate} />
        <Btn label="%" kind="fn" onClick={percent} />
        <Btn label="÷" kind="op" active={op === '÷' && fresh} onClick={() => operator('÷')} />
        {['7', '8', '9'].map((d) => <Btn key={d} label={d} onClick={() => digit(d)} />)}
        <Btn label="×" kind="op" active={op === '×' && fresh} onClick={() => operator('×')} />
        {['4', '5', '6'].map((d) => <Btn key={d} label={d} onClick={() => digit(d)} />)}
        <Btn label="−" kind="op" active={op === '−' && fresh} onClick={() => operator('−')} />
        {['1', '2', '3'].map((d) => <Btn key={d} label={d} onClick={() => digit(d)} />)}
        <Btn label="+" kind="op" active={op === '+' && fresh} onClick={() => operator('+')} />
        <Btn label="0" wide onClick={() => digit('0')} />
        <Btn label="," onClick={() => digit('.')} />
        <Btn label="=" kind="op" onClick={equals} />
      </div>
    </div>
  );
}
