/**
 * Le calcul d'une formule écrite comme dans le code (tâche 03s) : « Math.acos(-nz) * 180 / Math.PI » avec nz = -1.
 * Jamais `eval` : un petit lecteur d'expressions, sans accès à rien d'autre que les nombres donnés.
 */
export type FormulaValue = number | boolean;
export type FormulaResult = { ok: true; value: FormulaValue; steps: { name: string; value: FormulaValue }[] } | { ok: false; why: string };

const FUNCTIONS: Record<string, (...args: number[]) => number> = Object.fromEntries(
  (['abs', 'acos', 'asin', 'atan', 'atan2', 'cbrt', 'ceil', 'cos', 'exp', 'floor', 'hypot', 'log', 'log10', 'log2', 'max', 'min', 'pow', 'round', 'sign', 'sin', 'sqrt', 'tan', 'trunc'] as const).map((name) => [name, Math[name] as (...args: number[]) => number]),
);
const TOKEN = /\s*(?:(\d+(?:[_\d]*\d)?(?:\.\d+)?(?:e[+-]?\d+)?|\.\d+)|([\p{L}_$][\p{L}\p{N}_$]*(?:\.[\p{L}_$][\p{L}\p{N}_$]*)*)|(\*\*|===|!==|==|!=|<=|>=|&&|\|\||[-+*/%()<>!?:,]))/uy;
const LEVELS: readonly (readonly string[])[] = [['||'], ['&&'], ['===', '!==', '==', '!='], ['<', '>', '<=', '>='], ['+', '-'], ['*', '/', '%']];

class Unreadable extends Error {}

function evaluate(text: string, values: ReadonlyMap<string, FormulaValue>): FormulaValue {
  const tokens: { kind: 'number' | 'name' | 'sign'; text: string }[] = [];
  TOKEN.lastIndex = 0;
  const source = text.trim();
  while (TOKEN.lastIndex < source.length) {
    const from = TOKEN.lastIndex;
    const found = TOKEN.exec(source);
    if (!found) throw new Unreadable(`« ${source.slice(from, from + 20).trim()} » ne se calcule pas ici`);
    tokens.push(found[1] ? { kind: 'number', text: found[1] } : found[2] ? { kind: 'name', text: found[2] } : { kind: 'sign', text: found[3]! });
  }
  let at = 0;
  let depth = 0;
  const is = (sign: string): boolean => tokens[at]?.kind === 'sign' && tokens[at]!.text === sign;
  const need = (sign: string): void => {
    if (!is(sign)) throw new Unreadable(`il manque « ${sign} »`);
    at += 1;
  };

  function ternary(): FormulaValue {
    if ((depth += 1) > 60) throw new Unreadable('formule trop profonde');
    const test = level(0);
    if (!is('?')) return (depth -= 1), test;
    at += 1;
    const yes = ternary();
    need(':');
    const no = ternary();
    depth -= 1;
    return test ? yes : no;
  }
  function level(rank: number): FormulaValue {
    const signs = LEVELS[rank];
    if (!signs) return unary();
    let left = level(rank + 1);
    while (tokens[at]?.kind === 'sign' && signs.includes(tokens[at]!.text)) {
      const sign = tokens[at]!.text;
      at += 1;
      const right = level(rank + 1);
      const [a, b] = [Number(left), Number(right)];
      if (sign === '||') left = left || right;
      else if (sign === '&&') left = left && right;
      else if (sign.startsWith('==')) left = left === right;
      else if (sign.startsWith('!=')) left = left !== right;
      else if (sign === '<') left = a < b;
      else if (sign === '>') left = a > b;
      else if (sign === '<=') left = a <= b;
      else if (sign === '>=') left = a >= b;
      else left = sign === '+' ? a + b : sign === '-' ? a - b : sign === '*' ? a * b : sign === '/' ? a / b : a % b;
    }
    return left;
  }
  function unary(): FormulaValue {
    if ((depth += 1) > 60) throw new Unreadable('formule trop profonde');
    let result: FormulaValue;
    if (is('-') || is('+') || is('!')) {
      const sign = tokens[at]!.text;
      at += 1;
      const inner = unary();
      result = sign === '!' ? !inner : sign === '-' ? -Number(inner) : Number(inner);
    } else {
      result = atom();
      if (is('**')) {
        at += 1;
        result = Number(result) ** Number(unary());
      }
    }
    depth -= 1;
    return result;
  }
  function atom(): FormulaValue {
    const token = tokens[at];
    if (!token) throw new Unreadable('formule coupée');
    at += 1;
    if (token.kind === 'number') return Number(token.text.replace(/_/g, ''));
    if (token.text === '(') {
      const inside = ternary();
      need(')');
      return inside;
    }
    if (token.kind === 'sign') throw new Unreadable(`« ${token.text} » mal placé`);
    const name = token.text.replace(/^Math\./, '');
    if (is('(')) {
      at += 1;
      const args: number[] = [];
      while (!is(')')) {
        args.push(Number(ternary()));
        if (!is(')')) need(',');
      }
      at += 1;
      if (!Object.hasOwn(FUNCTIONS, name)) throw new Unreadable(`« ${token.text} » n’est pas une fonction connue`);
      return FUNCTIONS[name]!(...args);
    }
    const given = values.get(token.text);
    if (given !== undefined) return given;
    if (token.text === 'true' || token.text === 'false') return token.text === 'true';
    if (/^(?:Math\.)?PI$/.test(token.text)) return Math.PI;
    if (/^(?:Math\.)?E$/.test(token.text)) return Math.E;
    throw new Unreadable(`la valeur de « ${token.text} » n’est pas donnée`);
  }

  const result = ternary();
  if (at < tokens.length) throw new Unreadable(`« ${tokens[at]!.text} » mal placé`);
  return result;
}

/** `text` : une formule, ou plusieurs étapes (« angle = Math.acos(-nz); angle * 180 / Math.PI »). */
export function computeFormula(text: string, given: Readonly<Record<string, number>> = {}): FormulaResult {
  if (text.length > 600) return { ok: false, why: 'formule trop longue' };
  const values = new Map<string, FormulaValue>(Object.entries(given));
  const steps: { name: string; value: FormulaValue }[] = [];
  try {
    for (const part of text.split(/;|(?<![-+*/%(,?:&|=<>]\s*)\n(?!\s*[-+*/%),?:&|=<>])/).map((one) => one.trim()).filter(Boolean)) {
      const named = /^(?:const |let )?\s*([\p{L}_$][\p{L}\p{N}_$]*)\s*=(?!=)\s*(.+)$/su.exec(part);
      const value = evaluate(named?.[2] ?? part, values);
      if (named) values.set(named[1]!, value);
      steps.push({ name: named?.[1] ?? part, value });
    }
  } catch (error) {
    if (error instanceof Unreadable) return { ok: false, why: error.message };
    throw error;
  }
  return steps.length ? { ok: true, value: steps.at(-1)!.value, steps } : { ok: false, why: 'formule vide' };
}

export const sayValue = (value: FormulaValue): string => (typeof value === 'boolean' ? (value ? 'vrai' : 'faux') : String(Number(value.toFixed(6)) + 0));

/** Le même résultat, à l'arrondi près. Un angle annoncé en degrés pour une formule en radians est le même angle. */
export function sameResult(value: FormulaValue, wanted: FormulaValue): boolean {
  if (typeof value === 'boolean' || typeof wanted === 'boolean') return value === wanted;
  const near = (a: number, b: number): boolean => Math.abs(a - b) <= Math.max(0.01, Math.abs(b) * 0.005);
  return near(value, wanted) || (wanted !== 0 && near((value * 180) / Math.PI, wanted));
}
