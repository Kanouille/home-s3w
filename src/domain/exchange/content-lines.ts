// Ce que vCard et iCalendar ont en commun : des lignes « NOM;PARAMÈTRE=x:valeur », repliées à 75
// octets, dans des blocs BEGIN / END.

export interface ContentLine {
  name: string;
  params: Record<string, string[]>;
  /** Valeur brute : la décoder avec textOf, ou partsOf si elle a plusieurs morceaux. */
  value: string;
}

export interface Component {
  name: string;
  lines: ContentLine[];
  children: Component[];
}

const isQuotedPrintable = (line: string) =>
  /^[^:]*ENCODING=QUOTED-PRINTABLE|^[^:]*;QUOTED-PRINTABLE/i.test(line);

function unfold(text: string): string[] {
  const lines = text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n[ \t]/g, '')
    .split('\n');
  // vCard 2.1 : une ligne quoted-printable finie par « = » continue sur la suivante.
  const joined: string[] = [];
  let open = false;
  for (const line of lines) {
    if (open) joined[joined.length - 1] = joined[joined.length - 1].slice(0, -1) + line;
    else joined.push(line);
    const last = joined[joined.length - 1];
    open = last.endsWith('=') && isQuotedPrintable(last);
  }
  return joined;
}

/** Coupe text aux séparateurs qui ne sont pas entre guillemets. */
function splitUnquoted(text: string, separator: string): string[] {
  const parts = [''];
  let quoted = false;
  for (const char of text) {
    if (char === '"') quoted = !quoted;
    if (char === separator && !quoted) parts.push('');
    else parts[parts.length - 1] += char;
  }
  return parts;
}

function parseLine(line: string): ContentLine | null {
  let quoted = false;
  let colon = -1;
  for (let i = 0; i < line.length && colon < 0; i++) {
    if (line[i] === '"') quoted = !quoted;
    else if (line[i] === ':' && !quoted) colon = i;
  }
  if (colon < 1) return null;
  const [name, ...rest] = splitUnquoted(line.slice(0, colon), ';');
  const params: Record<string, string[]> = {};
  for (const param of rest) {
    const equal = param.indexOf('=');
    // vCard 2.1 écrit « TEL;CELL » pour « TEL;TYPE=CELL ».
    const key = equal < 0 ? 'TYPE' : param.slice(0, equal).toUpperCase();
    const values = splitUnquoted(param.slice(equal + 1), ',').map((value) => value.replace(/"/g, ''));
    params[key] = [...(params[key] ?? []), ...values];
  }
  // « item1.TEL » : le groupe devant le nom ne sert qu'à associer des lignes entre elles.
  return { name: name.replace(/^.*\./, '').toUpperCase(), params, value: line.slice(colon + 1) };
}

/** Blocs de premier niveau d'un fichier. Une ligne illisible est ignorée. */
export function parseComponents(text: string): Component[] {
  const root: Component = { name: '', lines: [], children: [] };
  const stack = [root];
  for (const raw of unfold(text)) {
    const line = parseLine(raw);
    if (!line) continue;
    const current = stack[stack.length - 1];
    if (line.name === 'BEGIN') {
      const child: Component = { name: line.value.trim().toUpperCase(), lines: [], children: [] };
      current.children.push(child);
      stack.push(child);
    } else if (line.name === 'END') {
      if (stack.length > 1) stack.pop();
    } else current.lines.push(line);
  }
  return root.children;
}

function decodeQuotedPrintable(value: string, charset = 'utf-8'): string {
  const bytes: number[] = [];
  const encoder = new TextEncoder();
  for (const part of value.match(/=[0-9a-f]{2}|[^=]+|=/gi) ?? []) {
    if (/^=[0-9a-f]{2}$/i.test(part)) bytes.push(parseInt(part.slice(1), 16));
    else bytes.push(...encoder.encode(part));
  }
  try {
    return new TextDecoder(charset).decode(new Uint8Array(bytes));
  } catch {
    return new TextDecoder().decode(new Uint8Array(bytes)); // jeu de caractères inconnu
  }
}

function decoded({ value, params }: ContentLine): string {
  const encodings = [...(params.ENCODING ?? []), ...(params.TYPE ?? [])];
  return encodings.some((e) => e.toUpperCase() === 'QUOTED-PRINTABLE')
    ? decodeQuotedPrintable(value, params.CHARSET?.[0])
    : value;
}

const unescape = (text: string) =>
  text.replace(/\\([\\;,:nN])/g, (_, char: string) => (char.toLowerCase() === 'n' ? '\n' : char)).trim();

/** Coupe aux séparateurs qui ne sont pas précédés d'une barre oblique inverse. */
function splitUnescaped(text: string, separator: string): string[] {
  const parts = [''];
  for (const token of text.match(/\\[\s\S]|[\s\S]/g) ?? []) {
    if (token === separator) parts.push('');
    else parts[parts.length - 1] += token;
  }
  return parts;
}

export const textOf = (line: ContentLine | undefined): string => (line ? unescape(decoded(line)) : '');
/** Morceaux d'une valeur : « ; » sépare les champs d'une adresse, « , » les mots d'une liste. */
export const partsOf = (line: ContentLine, separator: ';' | ','): string[] =>
  splitUnescaped(decoded(line), separator).map(unescape);

export const linesOf = ({ lines }: Component, name: string) => lines.filter((line) => line.name === name);
export const lineOf = ({ lines }: Component, name: string) => lines.find((line) => line.name === name);

// ---------- Écriture ----------

export const escapeText = (text: string) =>
  text
    .replace(/\r\n?/g, '\n')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '')
    .replace(/[\\;,]/g, '\\$&')
    .replace(/\n/g, '\\n');

const MAX_BYTES = 74;

function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const folded = [''];
  let length = 0;
  for (const char of line) {
    const bytes = char.charCodeAt(0) < 128 ? 1 : encoder.encode(char).length;
    if (length + bytes > MAX_BYTES) {
      folded.push(' ');
      length = 1;
    }
    folded[folded.length - 1] += char;
    length += bytes;
  }
  return folded.join('\r\n');
}

export const writeLines = (lines: readonly string[]) => lines.map((line) => foldLine(line) + '\r\n').join('');
