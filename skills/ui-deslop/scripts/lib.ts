export type SmellId =
  | 'eyebrow'
  | 'leakage'
  | 'telemetry'
  | 'purple'
  | 'gradient'
  | 'glass'
  | 'cards'
  | 'emoji'
  | 'copy'
  | 'faux-editorial';

export interface Hit {
  path: string;
  line: number;
  smell: SmellId;
  match: string;
}

type Scope = 'code' | 'text';

interface Rule {
  smell: SmellId;
  scope: Scope;
  pattern: RegExp;
}

const STYLE_EXTENSIONS = new Set(['.css', '.scss', '.sass', '.less']);
const MARKUP_EXTENSIONS = new Set(['.html', '.htm', '.vue', '.svelte', '.astro', '.mdx', '.md', '.erb', '.hbs']);
export const EXTENSIONS = new Set([...STYLE_EXTENSIONS, ...MARKUP_EXTENSIONS, '.jsx', '.tsx', '.js', '.ts']);

const RULES: Rule[] = [
  {
    pattern: /(?:^|[>"'`])\s*(?:\d{2}\s*[—–/|-]+\s*[A-Z]{3,}|\/\/\s*[A-Z][A-Z ]{2,})/u,
    scope: 'code',
    smell: 'eyebrow',
  },
  {
    pattern:
      /\b(?:client-side|in your browser|processed locally|built with|powered by|written (?:in|from)|no mocks|real services|webassembly|serverless|in the queue|not processed)\b/iu,
    scope: 'text',
    smell: 'leakage',
  },
  {
    pattern:
      /\banimate-(?:pulse|ping)\b|@keyframes\s+(?:pulse|ping|glow|blink)\b|animation:[^;]*\b(?:pulse|ping|glow)\b/u,
    scope: 'code',
    smell: 'telemetry',
  },
  {
    pattern:
      /(?:>\s*|["'`])(?:LIVE|SYNCED|VERIFIED|ACTIVE|ONLINE|OPERATIONAL|SYSTEM READY|ALL SYSTEMS OPERATIONAL)\s*(?:<|["'`])/u,
    scope: 'code',
    smell: 'telemetry',
  },
  {
    pattern: /#(?:6366f1|8b5cf6|7c3aed|a855f7|4f46e5|a78bfa|818cf8|9333ea|6d28d9|c084fc)\b/iu,
    scope: 'code',
    smell: 'purple',
  },
  {
    pattern:
      /\b(?:bg|text|from|via|to|border|ring|fill|stroke|shadow|outline|accent)-(?:indigo|violet|purple|fuchsia)-\d{2,3}\b/u,
    scope: 'code',
    smell: 'purple',
  },
  {
    pattern: /\bbg-(?:gradient|linear|radial|conic)-|\b(?:linear|radial|conic)-gradient\(/u,
    scope: 'code',
    smell: 'gradient',
  },
  { pattern: /\bblur-(?:2xl|3xl|\[\d{2,}px\])|filter:\s*blur\(\s*\d{2,}px/u, scope: 'code', smell: 'gradient' },
  { pattern: /\bbackdrop-(?:blur|filter)\b/u, scope: 'code', smell: 'glass' },
  { pattern: /repeat\(\s*auto-(?:fit|fill)\s*,\s*minmax\(/u, scope: 'code', smell: 'cards' },
  { pattern: /\p{Emoji_Presentation}|\p{Extended_Pictographic}️/u, scope: 'code', smell: 'emoji' },
  {
    pattern:
      /\b(?:elevate|supercharge|unleash|streamline|empower|unlock|revolutioni[sz]e|seamless(?:ly)?|intuitive|cutting-edge|next-gen(?:eration)?|game-chang\w*|effortless(?:ly)?|world-class|blazing(?:ly)?[ -]fast|harness the power)\b/iu,
    scope: 'text',
    smell: 'copy',
  },
  { pattern: /\bnot just an? [^.—–]{1,40}[—–-]+\s*it['’]?s\b/iu, scope: 'text', smell: 'copy' },
  {
    pattern: /#(?:fbf9f5|faf7f2|f5f1e8|fdfbf7|f7f3ec)\b|\b(?:Fraunces|Playfair|Cormorant|JetBrains Mono)\b/iu,
    scope: 'code',
    smell: 'faux-editorial',
  },
];

const COMMENT_LINE = /^\s*(?:\/\/|\/\*|\*|<!--)/u;
const CODE_CHARS = /[;{}=()]|^\s*(?:import|export|const|let|return)\b/u;

function extension(path: string) {
  const dot = path.lastIndexOf('.');
  return dot === -1 ? '' : path.slice(dot).toLowerCase();
}

export function textOf(line: string, ext: string) {
  if (STYLE_EXTENSIONS.has(ext)) return '';
  const parts = [...line.matchAll(/"([^"]*)"|'([^']*)'|`([^`]*)`|>([^<]+)</gu)].map(
    (m) => m.slice(1).find(Boolean) ?? '',
  );
  if (MARKUP_EXTENSIONS.has(ext) || !CODE_CHARS.test(line)) parts.push(line.replaceAll(/<[^>]*>/gu, ' '));
  return parts.join('\n');
}

function isCard(line: string) {
  return /\brounded-(?:lg|xl|2xl|3xl)\b/u.test(line) && /\bborder\b/u.test(line) && /\bshadow(?:-\w+)?\b/u.test(line);
}

function isEyebrowClass(line: string) {
  return /\bfont-mono\b/u.test(line) && /\buppercase\b/u.test(line) && /\btracking-/u.test(line);
}

function trimmed(match: string) {
  const text = match.trim();
  return text.length > 120 ? `${text.slice(0, 117)}...` : text;
}

function lineHits(path: string, ext: string, line: string, number: number): Hit[] {
  const hits: Hit[] = [];
  const text = textOf(line, ext);
  for (const rule of RULES) {
    const found = rule.pattern.exec(rule.scope === 'text' ? text : line);
    if (found) hits.push({ line: number, match: trimmed(found[0]), path, smell: rule.smell });
  }
  if (isCard(line)) hits.push({ line: number, match: trimmed(line), path, smell: 'cards' });
  if (isEyebrowClass(line)) hits.push({ line: number, match: trimmed(line), path, smell: 'eyebrow' });
  return hits;
}

function cssEyebrows(path: string, source: string): Hit[] {
  const hits: Hit[] = [];
  for (const block of source.matchAll(/[^{}]*\{[^{}]*\}/gu)) {
    const [body] = block;
    if (
      /text-transform:\s*uppercase/u.test(body) &&
      /letter-spacing/u.test(body) &&
      /font-family:[^;]*mono/iu.test(body)
    ) {
      const start = (block.index ?? 0) + body.length - body.trimStart().length;
      const line = source.slice(0, start).split('\n').length;
      hits.push({ line, match: trimmed(body.slice(0, body.indexOf('{'))), path, smell: 'eyebrow' });
    }
  }
  return hits;
}

export function scanSource(path: string, source: string): Hit[] {
  const ext = extension(path);
  const hits = source
    .split('\n')
    .flatMap((line, index) => (COMMENT_LINE.test(line) ? [] : lineHits(path, ext, line, index + 1)));
  if (STYLE_EXTENSIONS.has(ext) || MARKUP_EXTENSIONS.has(ext)) hits.push(...cssEyebrows(path, source));
  return hits.toSorted((a, b) => a.line - b.line);
}

export function render(hits: Hit[]) {
  if (hits.length === 0) return 'No candidate smells found.\n';
  const lines = hits.map((hit) => `${hit.path}:${hit.line}  [${hit.smell}]  ${hit.match}`);
  const counts = new Map<SmellId, number>();
  for (const hit of hits) counts.set(hit.smell, (counts.get(hit.smell) ?? 0) + 1);
  const summary = [...counts].map(([smell, count]) => `${smell}: ${count}`).join(', ');
  return `${lines.join('\n')}\n\n${hits.length} candidates (${summary})\n`;
}
