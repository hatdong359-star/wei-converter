'use client';

import { ArrowRightLeft, Check, Copy } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Header } from '@/ui/components/Header';
import { Badge, Card, FieldLabel } from '@/ui/components/ui';

type Unit = 'wei' | 'kwei' | 'mwei' | 'gwei' | 'szabo' | 'finney' | 'ether';

const UNITS: { id: Unit; label: string; wei: bigint; precision: number }[] = [
  { id: 'wei', label: 'Wei', wei: 1n, precision: 0 },
  { id: 'kwei', label: 'Kwei (Babbage)', wei: 1_000n, precision: 3 },
  { id: 'mwei', label: 'Mwei (Lovelace)', wei: 1_000_000n, precision: 6 },
  { id: 'gwei', label: 'Gwei (Shannon)', wei: 1_000_000_000n, precision: 9 },
  { id: 'szabo', label: 'Szabo', wei: 1_000_000_000_000n, precision: 12 },
  { id: 'finney', label: 'Finney', wei: 1_000_000_000_000_000n, precision: 15 },
  { id: 'ether', label: 'Ether', wei: 1_000_000_000_000_000_000n, precision: 18 },
];

const ZERO = 0n;
const MAX_SAFE_WEI = 10n ** 30n;

function sanitize(input: string): string {
  return input.replace(/[,_\s]/g, '').trim();
}

function isDecimal(input: string): boolean {
  return /^-?\d*\.?\d*$/.test(input) && input !== '' && input !== '-' && input !== '.';
}

function parseToWei(input: string, unit: Unit): bigint | null {
  const cleaned = sanitize(input);
  if (!cleaned || !isDecimal(cleaned)) return null;
  const negative = cleaned.startsWith('-');
  const body = negative ? cleaned.slice(1) : cleaned;
  if (!body || body === '.') return null;

  const dot = body.indexOf('.');
  const intPart = dot === -1 ? body : body.slice(0, dot);
  const fracPart = dot === -1 ? '' : body.slice(dot + 1);
  const def = UNITS.find((u) => u.id === unit);
  if (!def) return null;

  const fracPad = fracPart.slice(0, 18);
  const fracTrim = fracPad.replace(/0+$/, '');
  const intTrim = intPart.replace(/^0+(?=\d)/, '');
  const combined = fracTrim.length > 0 ? `${intTrim}${fracTrim}` : intTrim;
  if (combined === '') return ZERO;

  if (fracTrim.length < fracPart.length) {
    const lost = fracPart.slice(fracTrim.length);
    if (/[1-9]/.test(lost)) return null;
  }

  if (combined.length > 60) return null;

  const unitDecimals = def.wei.toString().length - 1;
  if (fracTrim.length > unitDecimals) {
    const lost = fracTrim.slice(unitDecimals);
    if (/[1-9]/.test(lost)) return null;
    const kept = fracTrim.slice(0, unitDecimals).replace(/0+$/, '');
    const scaled = kept.length > 0 ? `${intTrim}${kept}` : intTrim;
    try {
      const abs = BigInt(scaled || '0');
      return negative ? -abs : abs;
    } catch {
      return null;
    }
  }

  const padded = fracTrim.padEnd(unitDecimals, '0');
  const scaledStr = `${intTrim}${padded}`;
  try {
    const abs = BigInt(scaledStr || '0');
    return negative ? -abs : abs;
  } catch {
    return null;
  }
}

function formatUnit(wei: bigint, unit: Unit): string {
  const def = UNITS.find((u) => u.id === unit);
  if (!def) return '0';
  const unitDecimals = def.wei.toString().length - 1;
  const negative = wei < ZERO;
  const abs = negative ? -wei : wei;
  const s = abs.toString().padStart(unitDecimals + 1, '0');
  const intPart = s.slice(0, s.length - unitDecimals) || '0';
  const fracPart = s.slice(s.length - unitDecimals).replace(/0+$/, '');
  const out = fracPart ? `${intPart}.${fracPart}` : intPart;
  return negative ? `-${out}` : out;
}

function truncateForDisplay(value: string, maxLen = 24): string {
  if (value.length <= maxLen) return value;
  const head = Math.ceil((maxLen - 1) / 2);
  const tail = Math.floor((maxLen - 1) / 2);
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
}

function CopyButton({ value, label }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  async function handleCopy() {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else if (typeof document !== 'undefined') {
        const ta = document.createElement('textarea');
        ta.value = value;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={label ? `Copy ${label}` : 'Copy value'}
      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line bg-white text-ink-soft transition hover:border-brand-100 hover:text-brand-700"
    >
      {copied ? <Check className="h-4 w-4 text-positive" /> : <Copy className="h-4 w-4" />}
    </button>
  );
}

export default function WeiConverterPage() {
  const [sourceUnit, setSourceUnit] = useState<Unit>('ether');
  const [targetUnit, setTargetUnit] = useState<Unit>('gwei');
  const [rawValue, setRawValue] = useState('1');

  const cleaned = sanitize(rawValue);
  const isValidInput = cleaned === '' || isDecimal(cleaned);
  const wei = useMemo(() => (isValidInput && cleaned !== '' ? parseToWei(cleaned, sourceUnit) : ZERO), [
    cleaned,
    sourceUnit,
    isValidInput,
  ]);

  const overflow = wei !== null && wei !== ZERO && wei > MAX_SAFE_WEI;
  const parsed: bigint | null = cleaned === '' ? ZERO : isValidInput ? wei : null;
  const displayWei = parsed === null || overflow ? null : parsed;

  function swapUnits() {
    setSourceUnit(targetUnit);
    setTargetUnit(sourceUnit);
  }

  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-3xl px-5 py-12">
        <div className="relative overflow-hidden rounded-2xl border border-line bg-gradient-to-br from-brand-50 via-white to-accent-50 px-6 py-8">
          <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-brand-100/60 blur-2xl" />
          <div className="absolute -bottom-12 -left-8 h-36 w-36 rounded-full bg-accent-50/80 blur-2xl" />
          <div className="relative">
            <Badge className="mb-4">Offline · No RPC · Bigint Math</Badge>
            <h1 className="font-display text-4xl font-bold tracking-tight text-ink">
              Wei <span className="text-brand-700">⇄</span> Gwei <span className="text-brand-700">⇄</span> Ether
            </h1>
            <p className="mt-3 max-w-xl text-ink-soft">
              Convert between Ethereum denominations live in your browser. No network calls, no signing, just
              math. Copy any value with one tap.
            </p>
          </div>
        </div>

        <Card className="mt-8 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="source">From</FieldLabel>
              <div className="mt-2 flex gap-2">
                <input
                  id="source"
                  value={rawValue}
                  onChange={(e) => setRawValue(e.target.value)}
                  inputMode="decimal"
                  spellCheck={false}
                  autoComplete="off"
                  placeholder="0.0"
                  className="field tnum"
                />
                <select
                  aria-label="Source unit"
                  value={sourceUnit}
                  onChange={(e) => setSourceUnit(e.target.value as Unit)}
                  className="field tnum !w-auto shrink-0 pr-8"
                >
                  {UNITS.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <FieldLabel htmlFor="target">To</FieldLabel>
              <div className="mt-2 flex gap-2">
                <input
                  id="target"
                  readOnly
                  value={displayWei !== null ? formatUnit(displayWei, targetUnit) : '—'}
                  className="field tnum"
                />
                <select
                  aria-label="Target unit"
                  value={targetUnit}
                  onChange={(e) => setTargetUnit(e.target.value as Unit)}
                  className="field tnum !w-auto shrink-0 pr-8"
                >
                  {UNITS.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={swapUnits}
              className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-3.5 py-1.5 text-sm font-medium text-ink-soft transition hover:border-brand-100 hover:text-brand-700"
            >
              <ArrowRightLeft className="h-4 w-4" />
              Swap
            </button>
            <button
              type="button"
              onClick={() => setRawValue('')}
              className="btn-ghost inline-flex items-center rounded-full px-3.5 py-1.5 text-sm font-medium"
            >
              Clear
            </button>
          </div>

          {!isValidInput && (
            <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">
              Enter a valid decimal number.
            </p>
          )}
          {overflow && (
            <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
              Value exceeds safe precision. Trim trailing digits and retry.
            </p>
          )}
        </Card>

        <Card className="mt-6">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <div className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-700" />
              <p className="text-sm font-medium text-ink-soft">All denominations</p>
            </div>
            <p className="text-xs text-ink-soft">Base unit: Wei</p>
          </div>
          <ul className="mt-4 divide-y divide-line">
            {UNITS.map((u) => {
              const value = displayWei === null ? '—' : formatUnit(displayWei, u.id);
              const compact = u.id === 'wei' || u.id === 'ether' ? value : truncateForDisplay(value, 22);
              return (
                <li key={u.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="text-sm text-ink-soft">{u.label}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm text-ink tnum" title={value}>
                      {compact}
                    </span>
                    <CopyButton value={value} label={u.label} />
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card className="mt-6">
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-700" />
            <p className="text-sm font-medium text-ink-soft">Raw value</p>
          </div>
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-line bg-mist px-3 py-2.5">
            <code className="flex-1 break-all font-mono text-xs text-ink tnum">
              {displayWei === null ? '—' : displayWei.toString()} wei
            </code>
            <CopyButton value={displayWei === null ? '' : `${displayWei.toString()} wei`} label="wei" />
          </div>
          <p className="mt-3 text-xs text-ink-soft">
            Computed locally in JavaScript bigints. Precision capped at 18 decimals (wei = 10⁻¹⁸ ETH).
          </p>
        </Card>
      </main>
    </div>
  );
}
