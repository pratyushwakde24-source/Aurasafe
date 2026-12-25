import { useRef, useState } from 'react';
import { StickyNote, Calculator, Plus, Trash2 } from 'lucide-react';
import { triggerHapticPulse } from '../../lib/voice';

interface StealthCalculatorProps {
  onUnlock: () => void;
  onSilentSos: () => void;
  unlockCode?: string;
}

interface NoteItem {
  id: string;
  title: string;
  body: string;
  updated: string;
}

const DEFAULT_NOTES: NoteItem[] = [
  {
    id: 'n1',
    title: 'Grocery list',
    body: 'Oat milk, sourdough, cherry tomatoes, pesto, sparkling water, bananas',
    updated: 'Today, 4:18 PM',
  },
  {
    id: 'n2',
    title: 'Lab notes — Week 7',
    body: 'Review titration curve before Thursday quiz. Bring notebook + calculator.',
    updated: 'Yesterday',
  },
  {
    id: 'n3',
    title: 'Weekend errands',
    body: 'Pick up dry cleaning, return library book on 2nd floor, renew transit pass.',
    updated: 'Mon',
  },
];

function evaluateExpression(a: number, b: number, op: string): number {
  switch (op) {
    case '+':
      return a + b;
    case '−':
      return a - b;
    case '×':
      return a * b;
    case '÷':
      return b === 0 ? NaN : a / b;
    default:
      return b;
  }
}

export function StealthCalculator({
  onUnlock,
  onSilentSos,
  unlockCode = '7373',
}: StealthCalculatorProps) {
  const [skin, setSkin] = useState<'calculator' | 'notes'>('calculator');

  // Calculator state
  const [display, setDisplay] = useState('0');
  const [storedValue, setStoredValue] = useState<number | null>(null);
  const [operator, setOperator] = useState<string | null>(null);
  const [waitingForNext, setWaitingForNext] = useState(false);
  const [expressionHint, setExpressionHint] = useState('');
  const [digitBuffer, setDigitBuffer] = useState('');
  const [sosConfirmedPulse, setSosConfirmedPulse] = useState(false);

  // Notes skin state
  const [notes, setNotes] = useState<NoteItem[]>(DEFAULT_NOTES);
  const [activeNoteId, setActiveNoteId] = useState<string>('n1');
  const [noteInput, setNoteInput] = useState('');

  // Long-press "=" tracking (2 seconds -> silent SOS)
  const longPressTimerRef = useRef<number | null>(null);
  const longPressFiredRef = useRef(false);

  const handleDigit = (digit: string) => {
    const nextBuffer = (digitBuffer + digit).slice(-unlockCode.length);
    setDigitBuffer(nextBuffer);
    if (nextBuffer === unlockCode) {
      triggerHapticPulse(25);
      onUnlock();
      return;
    }

    if (waitingForNext) {
      setDisplay(digit === '.' ? '0.' : digit);
      setWaitingForNext(false);
      return;
    }
    if (digit === '.' && display.includes('.')) return;
    setDisplay(display === '0' && digit !== '.' ? digit : display + digit);
  };

  const handleClear = () => {
    setDisplay('0');
    setStoredValue(null);
    setOperator(null);
    setWaitingForNext(false);
    setExpressionHint('');
    setDigitBuffer('');
  };

  const handleToggleSign = () => {
    if (display === '0') return;
    setDisplay(display.startsWith('-') ? display.slice(1) : `-${display}`);
  };

  const handlePercent = () => {
    const val = parseFloat(display);
    if (Number.isNaN(val)) return;
    setDisplay(String(Number((val / 100).toPrecision(10))));
  };

  const handleOperator = (nextOp: string) => {
    setDigitBuffer('');
    const current = parseFloat(display);
    if (Number.isNaN(current)) return;

    if (storedValue !== null && operator && !waitingForNext) {
      const result = evaluateExpression(storedValue, current, operator);
      const formatted = Number.isNaN(result) ? 'Error' : String(Number(result.toPrecision(10)));
      setDisplay(formatted);
      setStoredValue(Number.isNaN(result) ? null : result);
      setExpressionHint(`${formatted} ${nextOp}`);
    } else {
      setStoredValue(current);
      setExpressionHint(`${current} ${nextOp}`);
    }
    setOperator(nextOp);
    setWaitingForNext(true);
  };

  const handleEquals = () => {
    if (longPressFiredRef.current) {
      longPressFiredRef.current = false;
      return;
    }
    if (display === unlockCode) {
      triggerHapticPulse(25);
      onUnlock();
      return;
    }
    if (storedValue === null || !operator) return;
    const current = parseFloat(display);
    const result = evaluateExpression(storedValue, current, operator);
    const formatted = Number.isNaN(result) ? 'Error' : String(Number(result.toPrecision(10)));
    setExpressionHint(`${storedValue} ${operator} ${current} =`);
    setDisplay(formatted);
    setStoredValue(null);
    setOperator(null);
    setWaitingForNext(true);
  };

  const startEqualsLongPress = () => {
    longPressFiredRef.current = false;
    if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = window.setTimeout(() => {
      longPressFiredRef.current = true;
      triggerHapticPulse([30, 40, 30]);
      setSosConfirmedPulse(true);
      onSilentSos();
      window.setTimeout(() => setSosConfirmedPulse(false), 350);
    }, 2000);
  };

  const cancelEqualsLongPress = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const activeNote = notes.find((n) => n.id === activeNoteId) ?? notes[0];

  const handleNoteChange = (body: string) => {
    setNoteInput(body);
    if (body.includes(unlockCode)) {
      onUnlock();
      return;
    }
    setNotes((prev) =>
      prev.map((n) =>
        n.id === activeNote.id ? { ...n, body, updated: 'Just now' } : n
      )
    );
  };

  const handleAddNote = () => {
    const newNote: NoteItem = {
      id: `n_${Date.now()}`,
      title: `Note ${notes.length + 1}`,
      body: '',
      updated: 'Just now',
    };
    setNotes((prev) => [newNote, ...prev]);
    setActiveNoteId(newNote.id);
    setNoteInput('');
  };

  const handleDeleteNote = (id: string) => {
    if (notes.length <= 1) return;
    const remaining = notes.filter((n) => n.id !== id);
    setNotes(remaining);
    setActiveNoteId(remaining[0].id);
  };

  const displayFontSize =
    display.length > 10 ? 'text-4xl' : display.length > 7 ? 'text-5xl' : 'text-[60px]';

  return (
    <div className="flex-1 flex flex-col bg-black text-white select-none">
      {/* Subtle utility switcher (looks like standard calculator/notes quick toggle) */}
      <div className="flex items-center justify-between px-5 pt-2 pb-1">
        <button
          type="button"
          onClick={() => setSkin(skin === 'calculator' ? 'notes' : 'calculator')}
          aria-label={skin === 'calculator' ? 'Switch to notes' : 'Switch to calculator'}
          className="inline-flex items-center gap-1.5 text-xs text-neutral-500 hover:text-neutral-300 transition-colors cursor-pointer py-1"
        >
          {skin === 'calculator' ? (
            <>
              <StickyNote className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Notes</span>
            </>
          ) : (
            <>
              <Calculator className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Calculator</span>
            </>
          )}
        </button>
        <span className="text-[11px] text-neutral-700 font-mono-data">
          {skin === 'calculator' ? 'Standard' : 'All iCloud'}
        </span>
      </div>

      {skin === 'calculator' ? (
        <div className="flex-1 flex flex-col justify-end px-4 pb-5">
          {/* Expression + display */}
          <div className="px-3 pb-4 text-right min-h-[116px] flex flex-col justify-end">
            <div className="text-sm text-neutral-500 min-h-[20px] font-mono-data">
              {expressionHint}
            </div>
            <div
              data-testid="calc-display"
              className={`${displayFontSize} font-light tracking-tight leading-none truncate tabular-nums transition-opacity duration-200 ${
                sosConfirmedPulse ? 'opacity-65' : 'opacity-100'
              }`}
            >
              {display}
            </div>
          </div>

          {/* 5x4 keypad */}
          <div className="grid grid-cols-4 gap-3">
            {[
              { label: display !== '0' || storedValue !== null ? 'C' : 'AC', type: 'fn', onClick: handleClear },
              { label: '±', type: 'fn', onClick: handleToggleSign },
              { label: '%', type: 'fn', onClick: handlePercent },
              { label: '÷', type: 'op', onClick: () => handleOperator('÷') },
              { label: '7', type: 'num', onClick: () => handleDigit('7') },
              { label: '8', type: 'num', onClick: () => handleDigit('8') },
              { label: '9', type: 'num', onClick: () => handleDigit('9') },
              { label: '×', type: 'op', onClick: () => handleOperator('×') },
              { label: '4', type: 'num', onClick: () => handleDigit('4') },
              { label: '5', type: 'num', onClick: () => handleDigit('5') },
              { label: '6', type: 'num', onClick: () => handleDigit('6') },
              { label: '−', type: 'op', onClick: () => handleOperator('−') },
              { label: '1', type: 'num', onClick: () => handleDigit('1') },
              { label: '2', type: 'num', onClick: () => handleDigit('2') },
              { label: '3', type: 'num', onClick: () => handleDigit('3') },
              { label: '+', type: 'op', onClick: () => handleOperator('+') },
              { label: '0', type: 'zero', onClick: () => handleDigit('0') },
              { label: '.', type: 'num', onClick: () => handleDigit('.') },
              { label: '=', type: 'eq', onClick: handleEquals },
            ].map((btn) => {
              const isSelectedOp = btn.type === 'op' && operator === btn.label && waitingForNext;
              const styleClass =
                btn.type === 'fn'
                  ? 'bg-[#a5a5a5] text-black hover:bg-[#b8b8b8]'
                  : btn.type === 'op' || btn.type === 'eq'
                  ? isSelectedOp
                    ? 'bg-white text-[#ff9f0a]'
                    : 'bg-[#ff9f0a] text-white hover:bg-[#ffb13b]'
                  : 'bg-[#333333] text-white hover:bg-[#444444]';

              const isEq = btn.type === 'eq';
              return (
                <button
                  key={btn.label}
                  type="button"
                  data-testid={isEq ? 'calc-equals' : `calc-key-${btn.label}`}
                  onClick={btn.onClick}
                  onMouseDown={isEq ? startEqualsLongPress : undefined}
                  onMouseUp={isEq ? cancelEqualsLongPress : undefined}
                  onMouseLeave={isEq ? cancelEqualsLongPress : undefined}
                  onTouchStart={isEq ? startEqualsLongPress : undefined}
                  onTouchEnd={isEq ? cancelEqualsLongPress : undefined}
                  onTouchCancel={isEq ? cancelEqualsLongPress : undefined}
                  aria-label={btn.label === 'AC' ? 'All Clear' : btn.label}
                  className={`${
                    btn.type === 'zero' ? 'col-span-2 text-left pl-7' : 'justify-center'
                  } h-[64px] rounded-full flex items-center text-2xl font-normal active:brightness-125 transition-all cursor-pointer`}
                >
                  <span
                    className={`w-full h-full rounded-full flex items-center ${
                      btn.type === 'zero' ? 'justify-start pl-7' : 'justify-center'
                    } ${styleClass}`}
                  >
                    {btn.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col px-4 pb-4 overflow-hidden">
          <div className="flex items-center justify-between py-2 border-b border-neutral-800">
            <h2 className="text-lg font-semibold text-amber-400">Notes</h2>
            <button
              type="button"
              onClick={handleAddNote}
              aria-label="New note"
              className="p-1.5 text-amber-400 hover:bg-neutral-900 rounded-md cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <div className="flex gap-2 py-2 overflow-x-auto thin-scroll border-b border-neutral-800">
            {notes.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  setActiveNoteId(n.id);
                  setNoteInput(n.body);
                }}
                className={`px-3 py-1.5 rounded-md text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                  n.id === activeNote.id
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-neutral-900 text-neutral-400 hover:text-neutral-200'
                }`}
              >
                {n.title}
              </button>
            ))}
          </div>
          <div className="flex-1 flex flex-col pt-3 overflow-hidden">
            <div className="flex items-center justify-between mb-1">
              <span className="text-base font-semibold text-white">{activeNote.title}</span>
              {notes.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleDeleteNote(activeNote.id)}
                  aria-label="Delete note"
                  className="text-neutral-500 hover:text-rose-400 cursor-pointer p-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <span className="text-[11px] text-neutral-500 mb-3">{activeNote.updated}</span>
            <textarea
              value={noteInput || activeNote.body}
              onChange={(e) => handleNoteChange(e.target.value)}
              placeholder="Write a note..."
              className="flex-1 w-full bg-transparent text-sm text-neutral-200 leading-relaxed resize-none focus:outline-none"
            />
          </div>
        </div>
      )}
    </div>
  );
}
