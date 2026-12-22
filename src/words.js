// What each word of a message means. All of it happens on the phone: the dictionary (public/dict.json, see dict/build.py)
// comes with the app, and the words the two of them add (own) arrive sealed like messages.
//
// A word is looked up as it is, then as the words it is a form of ("tengo": tener), then without the pronouns stuck to its
// end ("dímelo": di, decir). Expressions are found the same way, so "te echo de menos" finds "echar de menos".
// Their own words come first, then German, then English. A piece also says what form it is: quedamos is quedar, p1p and
// i1p (the letters are in dict/build.py).

let dict = null, loading = null;
export const dictReady = () => dict !== null;
export function loadDict(url = import.meta.env.BASE_URL + "dict.json") {
  loading ??= fetch(url).then(r => { if (!r.ok) throw new Error("dict"); return r.json(); }).then(d => { dict = index(d); })
    .catch(e => { loading = null; throw e; });
  return loading;
}
export const useDict = d => { dict = index(d); }; // the tests, without fetch

function index({ de, en, forms }) {
  const lower = o => { // "no" and "NO" (Nordwest) are one key: the lowercase one wins
    const m = new Map();
    for (const [k, v] of Object.entries(o)) if (k === k.toLowerCase() || !m.has(k.toLowerCase())) m.set(k.toLowerCase(), v);
    return m;
  };
  const formOf = new Map(), what = new Map();
  for (const [word, codes] of Object.entries(forms)) {
    if (PRONOUNS.has(word)) continue; // "la" as a form of "ella" turns "a las siete" into "a ellas"
    for (const c of codes.split(" ")) {
      const [, cut, add, is] = c.match(/^(\d+)([^=]*)=?(.*)$/), form = word.slice(0, word.length - Number(cut)) + add;
      if (is) what.set(form + " " + word, is.split(","));
      const list = formOf.get(form);
      list ? list.includes(word) || list.push(word) : formOf.set(form, [word]);
    }
  }
  // vengamos: venir before vengar; but a lemma it is only the imperative of goes last (sé: saber before ser)
  const onlyOrder = (form, lemma) => what.get(form + " " + lemma)?.every(x => x[0] === "v") ? 1 : 0;
  const common = v => COMMON.includes(v) ? COMMON.indexOf(v) : COMMON.length; // siento: sentir before sentar
  for (const [form, list] of formOf) list.sort((a, b) => onlyOrder(form, a) - onlyOrder(form, b) || common(a) - common(b) || a.length - b.length);
  const d = { de: lower(de), en: lower(en), formOf, what, de2: new Map(), en2: new Map() };
  // "en la" or "a las" aren't expressions, whatever the dictionary says
  for (const [map, phrases] of [[d.de, d.de2], [d.en, d.en2]]) for (const key of map.keys()) if (/\p{L}{4}/u.test(key)) addPhrase(phrases, key);
  return d;
}
function addPhrase(phrases, key) {
  const parts = key.split(/[ -]/);
  if (parts.length < 2 || parts.length > 6) return;
  const list = phrases.get(parts[0]);
  list ? list.push(parts) : phrases.set(parts[0], [parts]);
}

// the verbs people use most: a form of one of them beats a word spelt the same ("son" is ser, not Vox; "van" is ir), but
// for a participle ("estado" stays Staat unless haber comes before it) and for "hay", which is es gibt
const COMMON = ["ser", "estar", "haber", "tener", "hacer", "poder", "decir", "ir", "ver", "dar", "saber", "querer", "llegar", "pasar",
  "deber", "poner", "parecer", "quedar", "creer", "hablar", "llevar", "dejar", "seguir", "encontrar", "llamar", "venir", "pensar",
  "salir", "volver", "tomar", "conocer", "vivir", "sentir", "mirar", "esperar", "dormir"]; // not trabajar or gustar: "mucho trabajo", "mucho gusto"
const PRONOUNS = new Set(["yo", "tú", "él", "ella", "ello", "nosotros", "nosotras", "vosotros", "vosotras", "ellos", "ellas", "usted", "ustedes"]);
const STUCK = /^(.{2,}?)(me|te|se|nos|os|lo|la|los|las|le|les)$/;
const unaccent = w => w.replace(/[áéíóú]/g, c => "aeiou"["áéíóú".indexOf(c)]);

// the words "w" can stand for, the most likely first
export function lemmas(w) {
  w = w.toLowerCase();
  const of = dict.formOf.get(w) ?? [];
  // a plural that the dictionary has on its own is mostly a rare sense ("entradas": Geheimratsecke): the singular first
  const verb = w !== "hay" && of.find(x => COMMON.includes(x) && !dict.what.get(w + " " + x)?.every(r => r === "a"));
  const out = of.some(x => x.length > 3 && (w === x + "s" || w === x + "es")) ? [...of, w] : verb ? [verb, w, ...of] : [w, ...of];
  let rest = w, m;
  for (let i = 0; i < 2 && (m = rest.match(STUCK)); i++) { // a verb then: llámame is llamar before it is llama
    rest = m[1];
    for (const r of new Set([rest, unaccent(rest)])) out.push(...dict.formOf.get(r) ?? [], r);
    rest = unaccent(rest);
  }
  return [...new Set(out)];
}

// how the word "w" comes from "lemma": { lemma, what: ["p1p", "i1p"] }, or null when it is the lemma itself. Through
// the pronouns stuck to it too: dímelo is di, v2s of decir.
function formOf(w, lemma) {
  w = w.toLowerCase();
  if (w === lemma) return null;
  let rest = w, m;
  for (let i = 0; i < 3; i++) {
    for (const r of new Set([rest, unaccent(rest)])) {
      if (r === lemma) return i ? { lemma, what: ["n"] } : null; // verte: ver
      const what = dict.what.get(r + " " + lemma);
      if (what) return { lemma, what };
    }
    if (!(m = rest.match(STUCK))) break;
    rest = m[1];
  }
  return dict.formOf.get(w)?.includes(lemma) ? { lemma, what: [] } : null;
}

const meaning = (keys, own) => {
  for (const k of keys) if (own.get(k)) return { key: k, text: own.get(k), own: true };
  for (const k of keys) if (dict.de.has(k)) return { key: k, text: dict.de.get(k), lang: "de" };
  for (const k of keys) if (dict.en.has(k)) return { key: k, text: dict.en.get(k), lang: "en" };
  return null;
};

// Their own words, from the messages that brought them; one without German takes a word away. "as" is the word as it was in
// the message, when what they wrote for it is another ("xurrar" for "xurra"). With its article, a word the dictionary
// doesn't have counts without it too; one it has stays as it was ("los dos" is not every "dos").
export const wordKey = es => (es.toLowerCase().match(WORD) ?? []).join(" ");
export function ownWords(sent) {
  const own = new Map();
  for (const { es, de, as } of sent) {
    const key = wordKey(es), bare = key.match(/^(?:el|la|los|las|un|una|unos|unas) (\S+)$/)?.[1];
    for (const k of [key, bare && !(dict && meaning(lemmas(bare), new Map())) && bare, as]) if (k) de ? own.set(k, de) : own.delete(k);
  }
  return own;
}
// what to send so that the piece tapped in "text", which had no meaning, gets this one
export function asWritten(text, piece, es, de, own) {
  if (piece.meaning) return undefined;
  const now = glossed(text, new Map([...own, ...ownWords([{ es, de }])])).find(p => p.start <= piece.start && piece.end <= p.end);
  return now?.own ? undefined : piece.key;
}

// the message in pieces: { text, start, end, key, meaning, lang, own }, a piece being one word or one expression. Each piece
// takes the punctuation after it, and the first one what comes before it ("¿Quedamos").
const WORD = /[\p{L}\p{M}]+/gu;
export function glossed(text, own = new Map()) {
  const tokens = [...text.matchAll(WORD)].map(m => ({ w: m[0], start: m.index, end: m.index + m[0].length }));
  const ownPhrases = new Map();
  for (const k of own.keys()) addPhrase(ownPhrases, k);
  const cands = tokens.map(t => lemmas(t.w));
  // after haber it is the participle: "he ido" is ir, not the language Ido; "ha hecho" is hacer, not Tatsache
  cands.forEach((c, i) => {
    if (!i || !cands[i - 1].includes("haber")) return;
    const verb = c.filter(l => dict.what.get(tokens[i].w.toLowerCase() + " " + l)?.includes("a"));
    if (verb.length) cands[i] = [...verb, ...c.filter(l => !verb.includes(l))];
  });
  const pieces = [];
  for (let i = 0; i < tokens.length;) {
    const at = (j, sets) => {
      let found = null;
      for (const phrases of sets) for (const c of cands[j]) for (const parts of phrases.get(c) ?? []) {
        if (j + parts.length > tokens.length || (found && parts.length <= found.parts.length)) continue;
        if (parts.every((p, k) => cands[j + k].includes(p))) found = { parts, key: parts.join(" ") };
      }
      return found;
    };
    let best = at(i, [ownPhrases, dict.de2]);
    if (!best) { // English only when no German expression starts inside it: "te echo de menos" is te + echar de menos
      const en = at(i, [dict.en2]);
      if (en && ![...en.parts.keys()].slice(1).some(k => at(i + k, [ownPhrases, dict.de2]))) best = en;
    }
    const n = best ? best.parts.length : 1;
    const found = meaning(best ? [best.key] : cands[i], own);
    const key = found?.key ?? tokens[i].w.toLowerCase();
    // the form a word of it is in: "echo de menos" is echar de menos, with echo as p1s
    const from = best ? best.parts.map((part, k) => formOf(tokens[i + k].w, part)).find(Boolean) : formOf(tokens[i].w, key);
    pieces.push({ start: tokens[i].start, end: tokens[i + n - 1].end, key, meaning: found ? short(found.text) : null, lang: found?.lang,
      own: !!found?.own, ...from && { from: { ...from, lemma: key } } });
    i += n;
  }
  // what lies between two pieces: up to the last space it belongs to the first one ("mañana?"), after it to the next ("¿Qué")
  const cut = pieces.map((p, i) => { const next = pieces[i + 1]; if (!next) return text.length; const gap = text.slice(p.end, next.start), sp = gap.search(/\s\S*$/); return sp < 0 ? next.start : p.end + sp; });
  pieces.forEach((p, i) => { p.text = text.slice(i ? cut[i - 1] : 0, cut[i]).trim(); });
  return pieces;
}

// "von quedar: wir, Präsens oder Indefinido"; hablaba is "ich oder er/sie, Imperfecto". One form only where one is what
// people say: "he" is haber, ich, Präsens, not also the imperative nobody uses.
const INDICATIVE = "pimfc";
export function formText({ lemma, what }, t) {
  const plain = what.some(w => INDICATIVE.includes(w[0])) ? what.filter(w => !"stv".includes(w[0]))
    : what.some(w => w[0] !== "v") ? what.filter(w => w[0] !== "v") : what;
  const tenses = [];
  for (const w of plain) {
    const tense = w[0] === "F" || w[0] === "P" ? w : w[0], person = tense === w ? "" : w.slice(1);
    const g = tenses.find(x => x.tense === tense) ?? tenses[tenses.push({ tense, persons: [] }) - 1];
    if (person) g.persons.push(t.persons[person]);
  }
  if (!tenses.length) return `${t.of} ${lemma}`; // muchísimo: the dictionary only says it comes from mucho
  const who = g => g.persons.join(` ${t.or} `), same = tenses.every(g => who(g) === who(tenses[0]));
  const said = same ? [who(tenses[0]), tenses.map(g => t.forms[g.tense]).join(` ${t.or} `)].filter(Boolean).join(", ")
    : tenses.slice(0, 2).map(g => [who(g), t.forms[g.tense]].filter(Boolean).join(", ")).join("; ");
  return `${t.of} ${lemma}${said ? `: ${said}` : ""}`;
}

// two meanings are enough under a word
const short = text => text.split(/[,;] /).slice(0, 2).join(", ");

// what a correction changed: { t, k: same | old | new, sp }, neighbours of one kind together, sp when a space comes
// before. Words and punctuation apart, so a comma added is just the comma.
const bits = text => [...text.matchAll(/(\s*)([\p{L}\p{M}\p{N}]+|[^\s\p{L}\p{M}\p{N}])/gu)].map(m => ({ t: m[2], sp: m[1].length > 0 }));
export function changes(before, after) {
  const a = bits(before.trim()), b = bits(after.trim());
  const n = a.length, m = b.length, t = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = a[i].t === b[j].t ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const parts = [], add = (k, x) => { const l = parts.at(-1); if (l?.k === k) l.t += (x.sp ? " " : "") + x.t; else parts.push({ k, t: x.t, sp: x.sp }); };
  for (let i = 0, j = 0; i < n || j < m;) {
    if (i < n && j < m && a[i].t === b[j].t) { add("same", b[j]); i++; j++; }
    else if (i < n && (j >= m || t[i + 1][j] >= t[i][j + 1])) add("old", a[i++]);
    else add("new", b[j++]);
  }
  if (parts[0]) parts[0].sp = false;
  return parts;
}
