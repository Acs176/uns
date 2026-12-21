import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AudioBody, PhotoBody, RecordTray, Viewer } from "./Media.jsx";
import { shrink } from "./media.js";
import { Bell, Clock, Close, Down, Mic, Orb, Pencil, Picture, Ticks, Up } from "./parts.jsx";
import Settings from "./Settings.jsx";
import { canNotify, hasFile, notifyMe, send, sendFix, sendPhoto, typing, useTalk } from "./talk.js";
import { errorText, texts } from "./texts.js";
import WordSheet from "./WordSheet.jsx";
import { changes, dictReady, glossed, loadDict } from "./words.js";

const other = role => role === "a" ? "b" : "a";
const dayOf = at => new Date(at).toDateString();
function dayName(at, t) {
  const d = new Date(at), today = new Date(), yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (dayOf(d) === dayOf(today)) return t.today;
  if (dayOf(d) === dayOf(yesterday)) return t.yesterday;
  return d.toLocaleDateString(t.locale, { weekday: "long", day: "numeric", month: "long", ...d.getFullYear() !== today.getFullYear() && { year: "numeric" } });
}

const LINK = /(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]])/;
const Text = ({ children }) => children.split(LINK).map((part, i) => i % 2 ? <a key={i} href={part} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()}>{part}</a> : part);
const clock = (at, t) => new Date(at).toLocaleTimeString(t.locale, { hour: "numeric", minute: "2-digit" });

// what a correction changed: struck what went, honey what came
const Changes = ({ from, to }) => changes(from, to).map((p, i) => [p.sp && " ",
  p.k === "same" ? <span key={i}>{p.t}</span> : p.k === "old" ? <s key={i}>{p.t}</s> : <b key={i}>{p.t}</b>]);

// tapped: the message as it was written, each word or expression a button
const Marked = ({ text, pieces, at, pick }) => pieces.flatMap((p, i) => [
  text.slice(i ? pieces[i - 1].end : 0, p.start),
  <button key={i} type="button" className={`w ${p.own ? "own" : ""} ${i === at ? "on" : ""}`} aria-pressed={i === at}
    onClick={e => { e.stopPropagation(); pick(i); }}>{text.slice(p.start, p.end)}</button>,
  i === pieces.length - 1 && text.slice(p.end),
]);

// "von quedar: wir, Präsens oder Indefinido"; hablaba is "ich oder er/sie, Imperfecto". One form only where one is what
// people say: "he" is haber, ich, Präsens, not also the imperative nobody uses.
const INDICATIVE = "pimfc";
function formText({ lemma, what }, t) {
  const plain = what.some(w => INDICATIVE.includes(w[0])) ? what.filter(w => !"stv".includes(w[0]))
    : what.some(w => w[0] !== "v") ? what.filter(w => w[0] !== "v") : what;
  const tenses = [];
  for (const w of plain) {
    const tense = w[0] === "F" || w[0] === "P" ? w : w[0], person = tense === w ? "" : w.slice(1);
    const g = tenses.find(x => x.tense === tense) ?? tenses[tenses.push({ tense, persons: [] }) - 1];
    if (person) g.persons.push(t.persons[person]);
  }
  const who = g => g.persons.join(` ${t.or} `), same = tenses.every(g => who(g) === who(tenses[0]));
  const said = same ? [who(tenses[0]), tenses.map(g => t.forms[g.tense]).join(` ${t.or} `)].filter(Boolean).join(", ")
    : tenses.slice(0, 2).map(g => [who(g), t.forms[g.tense]].filter(Boolean).join(", ")).join("; ");
  return `${t.of} ${lemma}${said ? `: ${said}` : ""}`;
}

// "haben (Hilfsverb), hay: es gibt" -> "haben", with "Hilfsverb" as a note; what is about another word ("hay: …") goes
function cleanMeaning(text) {
  const items = [];
  let depth = 0, at = 0;
  for (let i = 0; i <= text.length; i++) {
    const c = text[i];
    if (c === "(") depth++;
    if (c === ")") depth--;
    if (i === text.length || (depth === 0 && (c === "," || c === ";") && text[i + 1] === " ")) { items.push(text.slice(at, i).trim()); at = i + 2; i++; }
  }
  const kept = items.filter(x => x && !x.includes(":"));
  const notes = kept.flatMap(x => [...x.matchAll(/\(([^)]*)\)/g)].map(m => m[1]));
  return { main: kept.map(x => x.replace(/\s*\([^)]*\)/g, "")).filter(Boolean).join(", ") || text, note: notes[0] };
}

// the word tapped, in honey above its message, its point on the word
function WordCard({ piece, mine, failed, t, change }) {
  const card = useRef();
  useLayoutEffect(() => { // the point goes over the word tapped, wherever that is in the message
    const word = card.current.parentElement.querySelector(".bubble.open .w.on");
    if (!word) return;
    const c = card.current.getBoundingClientRect(), w = word.getBoundingClientRect();
    card.current.style.setProperty("--point", `${Math.min(Math.max(w.left + w.width / 2 - c.left, 22), c.width - 22)}px`);
  });
  if (!piece) return <p ref={card} className={`card ${mine ? "mine" : ""}`}><span className="form">{failed ? t.dictFailed : t.dictLoading}</span></p>;
  const { main, note } = piece.meaning ? cleanMeaning(piece.meaning) : {};
  const line = [note, piece.from && formText(piece.from, t), piece.lang === "en" && t.english].filter(Boolean).join(", ");
  return (
    <div ref={card} className={`card ${mine ? "mine" : ""}`} aria-live="polite">
      <div className="say" key={piece.start}>
        <p className={`gloss ${piece.lang === "en" ? "en" : ""} ${piece.meaning ? "" : "none"}`} lang={piece.meaning ? piece.lang ?? "de" : undefined}>{main ?? t.noMeaning}</p>
        {line && <p className="form">{line}</p>}
      </div>
      <button type="button" className="icon" onClick={change} aria-label={t.change}><Pencil /></button>
    </div>
  );
}

function Time({ m, theirs, t }) {
  const status = m.seq === null ? "waiting" : theirs?.read >= m.seq ? "read" : theirs?.delivered >= m.seq ? "delivered" : "sent";
  return (
    <span className={`time ${status}`}>
      {clock(m.at, t)}
      {m.mine && (status === "waiting" ? <Clock label={t.waiting} /> : <Ticks two={status !== "sent"} label={t[status]} />)}
    </span>
  );
}

const MediaBubble = ({ m, first, last, theirs, t, dim, view }) => (
  <div className={`bubble ${m.kind} ${m.mine ? "mine" : "his"} ${first ? "first" : ""} ${last ? "last" : ""} ${dim ? "dim" : ""}`}>
    {m.kind === "photo" ? <PhotoBody m={m} t={t} view={view} /> : <AudioBody m={m} t={t} />}
    <Time m={m} theirs={theirs} t={t} />
  </div>
);

function Bubble({ m, fix, first, last, theirs, me, t, open, toggle, pieces, at, pick, fixing, draft, dim }) {
  const shown = fix?.text ?? m.text, time = <Time m={m} theirs={theirs} t={t} />;
  const body = m.broken ? <em>{t.unreadable}</em>
    : fixing ? <span lang="es" className="changes"><Changes from={m.text} to={draft} /></span>
    : open && pieces ? <span lang="es" className="marked"><Marked text={shown} pieces={pieces} at={at} pick={pick} /></span>
    : fix ? <span lang="es" className="changes"><Changes from={m.text} to={fix.text} /></span>
    : <span lang="es"><Text>{m.text}</Text></span>;
  const cls = `bubble ${m.mine ? "mine" : "his"} ${first ? "first" : ""} ${last ? "last" : ""} ${open || fixing ? "open" : ""} ${fix && !fixing ? "fixed" : ""} ${dim ? "dim" : ""}`;
  return (
    <div className={cls} data-id={m.id} role={m.broken || fixing ? undefined : "button"} tabIndex={m.broken || fixing ? undefined : 0} aria-expanded={m.broken || fixing ? undefined : open}
      onClick={m.broken || fixing ? undefined : toggle} onKeyDown={e => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); toggle(); } }}>
      <div className="inner">{body}{time}</div>
      {fix && !fixing && (
        <p className="by"><Orb role={fix.mine ? me.role : other(me.role)} size={20} /><span>{fix.mine ? t.fixedByMe : t.fixedByPeer(me.peer.name)}</span><span className="at">{clock(fix.at, t)}</span></p>
      )}
    </div>
  );
}

// Adrián's tray while he corrects one of Angela's messages: her words to edit, the changes live in her bubble
function FixTray({ m, fix, draft, setDraft, done, t, name }) {
  const box = useRef();
  useEffect(() => { box.current.focus(); box.current.setSelectionRange(draft.length, draft.length); }, []);
  const submit = e => {
    e.preventDefault();
    const text = draft.trim().replace(/\s+/g, " ");
    if (text && text !== (fix?.text ?? m.text)) sendFix(m.id, text);
    done();
  };
  return (
    <form className="tray fixing" onSubmit={submit} onKeyDown={e => { if (e.key === "Escape") done(); }}>
      <div className="title"><label htmlFor="fix">{t.fixTitle(name)}</label><button type="button" className="icon" onClick={done} aria-label={t.cancel}><Close /></button></div>
      <div className="row">
        <textarea id="fix" ref={box} lang="es" rows="2" value={draft} onChange={e => setDraft(e.target.value)} autoCapitalize="sentences" />
        <button className="key" aria-label={t.sendFix} onPointerDown={e => e.preventDefault()}><Up /></button>
      </div>
    </form>
  );
}

const finePointer = matchMedia("(pointer: fine)").matches;
// photos wait above the text until they are sent; with nothing written, the key records
function Composer({ t, photos, setPhotos }) {
  const [text, setText] = useState(() => localStorage.getItem("uns-draft") ?? ""), box = useRef(), files = useRef();
  const [recording, setRecording] = useState(false), [error, setError] = useState(""), [opening, setOpening] = useState(false);
  const pick = async e => {
    const chosen = [...e.target.files];
    e.target.value = ""; // the same photo can be chosen again
    setError("");
    setOpening(true);
    for (const file of chosen) { // one at a time: several big ones at once are too much for a phone
      try { const photo = await shrink(file); setPhotos(list => [...list, photo]); } catch { setError(t.photoFailed); }
    }
    setOpening(false);
  };
  const remove = photo => { URL.revokeObjectURL(photo.url); setPhotos(list => list.filter(p => p !== photo)); };
  useLayoutEffect(() => { // as tall as what's written, up to six lines
    const el = box.current;
    if (!el) return; // recording
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
    localStorage.setItem("uns-draft", text); // survives an update or iOS closing the app
  }, [text, recording]);
  const nothing = !text.trim() && !photos.length;
  const submit = async e => {
    e?.preventDefault();
    if (nothing || opening) return;
    const said = text.trim();
    setText("");
    setPhotos([]);
    setError("");
    if (said) box.current.focus();
    for (const photo of photos) { URL.revokeObjectURL(photo.url); await sendPhoto(photo); }
    if (said) send(said);
  };
  if (recording) return <RecordTray t={t} done={problem => { setRecording(false); setError(problem ?? ""); }} />;
  return (
    <form className="tray compose" onSubmit={submit}>
      {error && <p className="problem" role="alert">{error}</p>}
      {photos.length > 0 && (
        <div className="picked">{photos.map(p => (
          <span key={p.url}><img src={p.url} alt={t.photo} /><button type="button" onClick={() => remove(p)} aria-label={t.removePhoto}><Close /></button></span>
        ))}</div>
      )}
      <input ref={files} type="file" accept="image/*" multiple hidden onChange={pick} />
      <button type="button" className="icon" onClick={() => files.current.click()} aria-label={t.addPhotos}><Picture /></button>
      <textarea ref={box} rows="1" value={text} placeholder={t.message} aria-label={t.message} maxLength="8000"
        onChange={e => { setText(e.target.value); typing(); }}
        onKeyDown={e => { if (finePointer && e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) submit(e); }} />
      {nothing && !opening
        ? <button key="mic" type="button" className="key" aria-label={t.record} onClick={() => { setError(""); setRecording(true); }}><Mic /></button>
        : <button key="send" className="key" aria-label={t.send} disabled={opening} onPointerDown={e => e.preventDefault() /* the keyboard stays */}><Up /></button>}
    </form>
  );
}

function AskAlerts({ t }) {
  const [hidden, setHidden] = useState(() => !canNotify() || Notification.permission !== "default" || localStorage.getItem("uns-alerts") === "later");
  const [error, setError] = useState("");
  if (hidden) return null;
  const on = () => notifyMe().then(() => setHidden(true), e => setError(errorText(t, e)));
  const later = () => { localStorage.setItem("uns-alerts", "later"); setHidden(true); };
  return (
    <div className="ask"><Bell /><p>{error || t.alertsOff}</p>
      <div><button className="btn small main" onClick={on}>{t.turnOn}</button><button className="btn small bare" onClick={later}>{t.notNow}</button></div></div>
  );
}

export default function Chat() {
  const { me, messages: all, marks, online, here, typing: writing } = useTalk();
  const t = texts(me.lang), list = useRef(), stuck = useRef(true);
  const [far, setFar] = useState(false), [settings, setSettings] = useState(false);
  const [open, setOpen] = useState(null), [at, setAt] = useState(0), [picked, setPicked] = useState(null), [fixing, setFixing] = useState(null), [draft, setDraft] = useState("");
  const [photos, setPhotos] = useState([]), [viewing, setViewing] = useState(null);
  // the conversation, the latest correction of each message, and their own words (an empty one takes a word away)
  const messages = all.filter(m => !m.kind || hasFile(m)), fixes = new Map(), own = new Map();
  for (const m of all) {
    if (m.kind === "fix" && !m.broken) fixes.set(m.of, m);
    if (m.kind === "word" && !m.broken) m.de ? own.set(m.es, m.de) : own.delete(m.es);
  }
  const canFix = me.lang === "es"; // the one whose language it is corrects the other
  useEffect(() => { // the dictionary is ready before the first tap
    const later = setTimeout(() => loadDict().catch(() => {}), 2500);
    return () => clearTimeout(later);
  }, []);
  // the open message in pieces, once the dictionary is there; the first word that means something comes up first
  const [, loaded] = useState(0), [failed, setFailed] = useState(false);
  useEffect(() => { if (open && !dictReady()) loadDict().then(() => loaded(n => n + 1), () => setFailed(true)); }, [open]);
  const opened = messages.find(m => m.id === open), openText = opened && (fixes.get(opened.id)?.text ?? opened.text);
  const pieces = opened && dictReady() ? glossed(openText, own) : null;
  const toggle = m => { setOpen(open === m.id ? null : m.id); setAt(-1); };
  const shownAt = pieces && (at >= 0 ? at : Math.max(0, pieces.findIndex(p => p.meaning)));
  const startFix = m => { setDraft(fixes.get(m.id)?.text ?? m.text); setFixing(m); setOpen(null); };
  // what is being opened or corrected stays in sight, also when the keyboard comes up
  const focus = useRef(null);
  focus.current = fixing?.id ?? open;
  const show = () => { // with the card above an open message, clear of the fade at the top; its top first if both don't fit
    const main = list.current, el = main.querySelector(`[data-id="${focus.current}"]`);
    if (!el) return;
    const box = main.getBoundingClientRect(), bottom = el.getBoundingClientRect().bottom, top = (main.querySelector(".card") ?? el).getBoundingClientRect().top;
    let by = Math.max(0, bottom - box.bottom + 12);
    if (top - by < box.top + 30) by = top - box.top - 30;
    main.scrollTop += by;
  };
  useLayoutEffect(() => { if (focus.current) show(); }, [fixing, open, !!pieces]);
  const down = behavior => list.current.scrollTo({ top: list.current.scrollHeight, behavior });

  // new messages show themselves, unless one is reading further up; one's own always do
  const lastId = messages.at(-1)?.id, lastMine = messages.at(-1)?.mine;
  useLayoutEffect(() => { if (stuck.current || lastMine) down("instant"); }, [lastId]);
  useEffect(() => { // the keyboard opens, the composer grows
    const watch = new ResizeObserver(() => { if (focus.current) show(); else if (stuck.current) down("instant"); });
    watch.observe(list.current);
    return () => watch.disconnect();
  }, []);
  const scrolled = () => {
    const el = list.current;
    stuck.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    setFar(!stuck.current);
  };

  return (
    <div className="chat">
      <header>
        <button className="who" onClick={() => setSettings(true)} aria-label={`${me.peer.name}, ${t.settings}`}>
          <Orb role={other(me.role)} />
          <span><strong>{me.peer.name}</strong><small aria-live="polite">{!online ? t.connecting : writing ? t.typing : here ? t.online : t.away}</small></span>
        </button>
      </header>
      <AskAlerts t={t} />
      <main ref={list} onScroll={scrolled}>
        <div className="list" role="log">
          {!messages.length && <p className="day">{t.empty}</p>}
          {messages.map((m, i) => {
            const before = messages[i - 1], after = messages[i + 1], newDay = !before || dayOf(before.at) !== dayOf(m.at);
            const isOpen = open === m.id;
            const place = { m, t, theirs: marks[other(me.role)], first: newDay || before.mine !== m.mine, last: !after || after.mine !== m.mine || dayOf(after.at) !== dayOf(m.at),
              dim: fixing && fixing.id !== m.id };
            return [
              newDay && <p className={`day ${fixing ? "dim" : ""}`} key={"day" + m.id}>{dayName(m.at, t)}</p>,
              isOpen && <WordCard key={"card" + m.id} piece={pieces?.[shownAt]} mine={m.mine} failed={failed} t={t} change={() => setPicked(pieces[shownAt])} />,
              hasFile(m) ? <MediaBubble key={m.id} {...place} view={setViewing} />
                : <Bubble key={m.id} {...place} me={me} fix={fixes.get(m.id)} pieces={isOpen ? pieces : null} at={shownAt} pick={setAt}
                  open={isOpen} toggle={() => toggle(m)} fixing={fixing?.id === m.id} draft={draft} />,
              isOpen && canFix && !m.mine && !m.broken && <button key={"fix" + m.id} className="btn small fixit" onClick={() => startFix(m)}>{t.fix}</button>,
            ];
          })}
        </div>
      </main>
      <div className="foot">
        {far && <button className="icon glass down" onClick={() => down("smooth")} aria-label={t.latest}><Down /></button>}
        {fixing
          ? <FixTray m={fixing} fix={fixes.get(fixing.id)} draft={draft} setDraft={setDraft} done={() => setFixing(null)} t={t} name={me.peer.name} />
          : <Composer t={t} photos={photos} setPhotos={setPhotos} />}
      </div>
      {settings && <Settings me={me} t={t} close={() => setSettings(false)} />}
      {viewing && <Viewer m={viewing} t={t} close={() => setViewing(null)} />}
      {picked && <WordSheet piece={picked} own={own} t={t} close={() => setPicked(null)} />}
    </div>
  );
}
