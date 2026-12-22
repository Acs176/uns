import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { onlyEmoji, signs } from "./emoji.js";
import { MessageMenu, Panel } from "./Emoji.jsx";
import { AudioBody, PhotoBody, RecordTray, StickerBody, Viewer } from "./Media.jsx";
import { shrink } from "./media.js";
import { Bell, Clock, Close, Down, Mic, Orb, Pencil, Picture, Reply, Smile, Ticks, Up } from "./parts.jsx";
import Settings from "./Settings.jsx";
import { canNotify, isMedia, notifyMe, send, sendFix, sendPhoto, sendSticker, typing, useTalk } from "./talk.js";
import { errorText, texts } from "./texts.js";
import WordSheet from "./WordSheet.jsx";
import { changes, dictReady, formText, glossed, loadDict, ownWords } from "./words.js";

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

// what a message is, in one line
const inShort = (m, fix, t) => m.kind ? t[m.kind] : m.broken ? t.unreadable : fix?.text ?? m.text;

const Quote = ({ m, fix, name, t, onClick }) => (
  <button type="button" className={`quote ${m.mine ? "me" : ""}`} onClick={e => { e.stopPropagation(); onClick(); }}><strong>{name}</strong><span>{inShort(m, fix, t)}</span></button>
);

// One message with what goes with it. A drag to the right answers it; holding it (or a right click) opens its menu.
function Line({ m, off, hold, reply, reactions, t, children }) {
  const touch = useRef(null);
  const rest = s => { clearTimeout(s.timer); s.el.style.removeProperty("--pull"); delete s.el.dataset.pull; };
  const over = answer => {
    const s = touch.current;
    if (!s) return;
    rest(s);
    if (answer && s.pull >= 48) reply(m);
    setTimeout(() => { if (touch.current === s) touch.current = null; }, 300); // the click that follows is still part of it
  };
  const on = off || m.broken ? {} : {
    onPointerDown: e => {
      if (e.pointerType === "mouse" || !e.isPrimary || e.target.closest("input")) return;
      const s = touch.current = { el: e.currentTarget, x: e.clientX, y: e.clientY, pull: 0 };
      s.timer = setTimeout(() => { s.done = true; navigator.vibrate?.(12); hold(m, s.el.querySelector(".bubble")); }, 420);
    },
    onPointerMove: e => {
      const s = touch.current;
      if (!s || s.done) return;
      const dx = e.clientX - s.x, dy = e.clientY - s.y;
      if (!s.pulling) {
        if (Math.hypot(dx, dy) < 10) return;
        clearTimeout(s.timer);
        if (dx < 1.5 * Math.abs(dy)) { touch.current = null; return; }
        s.pulling = true;
      }
      s.pull = Math.max(0, Math.min(72, dx - 10));
      s.el.style.setProperty("--pull", `${s.pull}px`);
      s.el.dataset.pull = s.pull >= 48 ? "ready" : "some";
    },
    onPointerUp: () => over(true),
    onPointerCancel: () => over(false),
    onClickCapture: e => { if (touch.current?.done || touch.current?.pulling) { e.stopPropagation(); e.preventDefault(); } },
    onContextMenu: e => {
      if (e.target.closest("a, input")) return;
      e.preventDefault();
      if (!touch.current?.done) hold(m, e.currentTarget.querySelector(".bubble"));
      if (touch.current) { clearTimeout(touch.current.timer); touch.current.done = true; }
    },
  };
  const given = [reactions?.his, reactions?.mine].filter(Boolean);
  return (
    <div className={`line ${m.mine ? "mine" : "his"}`} data-id={m.id} {...on}>
      <span className="pulled" aria-hidden="true"><Reply /></span>
      {children}
      {given.length > 0 && <button type="button" className="given" aria-label={`${t.reactions}: ${given.join(" ")}`} disabled={off} onClick={e => hold(m, e.currentTarget.parentElement.querySelector(".bubble"))}>{given.map((e, i) => <span key={i}>{e}</span>)}</button>}
    </div>
  );
}

const MediaBubble = ({ m, first, last, theirs, t, dim, quote, view }) => (
  <div className={`bubble ${m.kind} ${m.kind === "sticker" ? "plain" : ""} ${m.mine ? "mine" : "his"} ${first ? "first" : ""} ${last ? "last" : ""} ${dim ? "dim" : ""}`}>
    {quote}
    {m.kind === "photo" ? <PhotoBody m={m} t={t} view={view} /> : m.kind === "audio" ? <AudioBody m={m} t={t} /> : <StickerBody m={m} t={t} />}
    <Time m={m} theirs={theirs} t={t} />
  </div>
);

function Bubble({ m, fix, first, last, theirs, me, t, open, toggle, pieces, at, pick, fixing, draft, dim, quote }) {
  const shown = fix?.text ?? m.text, time = <Time m={m} theirs={theirs} t={t} />;
  const opens = !m.broken && !fixing && /\p{L}/u.test(shown), big = !m.broken && !quote && onlyEmoji(shown); // nothing to translate in "😂" or "18:30"
  const body = m.broken ? <em>{t.unreadable}</em>
    : fixing ? <span lang="es" className="changes"><Changes from={m.text} to={draft} /></span>
    : open && pieces ? <span lang="es" className="marked"><Marked text={shown} pieces={pieces} at={at} pick={pick} /></span>
    : fix ? <span lang="es" className="changes"><Changes from={m.text} to={fix.text} /></span>
    : <span lang="es"><Text>{m.text}</Text></span>;
  const cls = `bubble ${m.mine ? "mine" : "his"} ${first ? "first" : ""} ${last ? "last" : ""} ${open || fixing ? "open" : ""} ${fix && !fixing ? "fixed" : ""} ${dim ? "dim" : ""} ${big ? "plain big" : ""}`;
  return (
    <div className={cls} role={opens ? "button" : undefined} tabIndex={opens ? 0 : undefined} aria-expanded={opens ? open : undefined}
      onClick={opens ? toggle : undefined} onKeyDown={e => { if (opens && e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); toggle(); } }}>
      <div className="inner">{quote}{body}{time}</div>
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
function Composer({ t, photos, setPhotos, stickers, reply, setReply, quoted, box }) {
  const [text, setText] = useState(() => localStorage.getItem("uns-draft") ?? ""), files = useRef(), caret = useRef(null);
  const [panel, setPanel] = useState(false);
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
    setReply(null);
    caret.current = null;
    if (said && !panel) box.current.focus();
    let re = reply?.id; // the first thing sent is the answer
    for (const photo of photos) { URL.revokeObjectURL(photo.url); await sendPhoto(photo, re); re = undefined; }
    if (said) send(said, re);
  };
  // from the panel, where the cursor was; the phone's keyboard stays closed
  const type = emoji => { const at = caret.current ?? text.length; setText(text.slice(0, at) + emoji + text.slice(at)); caret.current = at + emoji.length; typing(); };
  const erase = () => { const at = caret.current ?? text.length, before = signs(text.slice(0, at)).slice(0, -1).join(""); setText(before + text.slice(at)); caret.current = before.length; };
  const answer = quoted && (
    <div className="answer">{quoted}<button type="button" className="icon" onClick={() => setReply(null)} aria-label={t.noReply}><Close /></button></div>
  );
  if (recording) return <>{answer}<RecordTray t={t} re={reply?.id} done={(problem, sent) => { setRecording(false); setError(problem ?? ""); if (sent) setReply(null); }} /></>;
  return (
    <>
    <form className="tray compose" onSubmit={submit}>
      {answer}
      {error && <p className="problem" role="alert">{error}</p>}
      {photos.length > 0 && (
        <div className="picked">{photos.map(p => (
          <span key={p.url}><img src={p.url} alt={t.photo} /><button type="button" onClick={() => remove(p)} aria-label={t.removePhoto}><Close /></button></span>
        ))}</div>
      )}
      <input ref={files} type="file" accept="image/*" multiple hidden onChange={pick} />
      <button type="button" className="icon" onClick={() => files.current.click()} aria-label={t.addPhotos}><Picture /></button>
      <div className="field">
      <textarea ref={box} rows="1" value={text} placeholder={t.message} aria-label={t.message} maxLength="8000"
        onChange={e => { setText(e.target.value); caret.current = e.target.selectionStart; typing(); }}
        onSelect={e => { caret.current = e.target.selectionStart; }} onFocus={() => setPanel(false)}
        onKeyDown={e => { if (finePointer && e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) submit(e); }} />
      <button type="button" className="icon" aria-label={panel ? t.keyboard : t.openPanel} aria-pressed={panel} onClick={() => { setPanel(!panel); if (panel) box.current.focus(); else box.current.blur(); }}><Smile /></button>
      </div>
      {nothing && !opening
        ? <button key="mic" type="button" className="key" aria-label={t.record} onClick={() => { setError(""); setRecording(true); }}><Mic /></button>
        : <button key="send" className="key" aria-label={t.send} disabled={opening} onPointerDown={e => e.preventDefault() /* the keyboard stays */}><Up /></button>}
    </form>
    {panel && <Panel t={t} stickers={stickers} type={type} erase={erase} sendSticker={s => { sendSticker(s, reply?.id); setReply(null); }} />}
    </>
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
  const [open, setOpen] = useState(null), [at, setAt] = useState(-1), [picked, setPicked] = useState(null), [fixing, setFixing] = useState(null), [draft, setDraft] = useState("");
  const [photos, setPhotos] = useState([]), [viewing, setViewing] = useState(null), [menu, setMenu] = useState(null), [reply, setReply] = useState(null), box = useRef();
  // the conversation, the latest correction and reactions of each message, their own words and their stickers, newest first
  const messages = all.filter(m => !m.kind || isMedia(m)), byId = new Map(messages.map(m => [m.id, m])), fixes = new Map(), reactions = new Map(), stock = new Map();
  for (const m of all) {
    if (m.kind === "fix") fixes.set(m.of, m);
    if (m.kind === "react") reactions.set(m.of, { ...reactions.get(m.of), [m.mine ? "mine" : "his"]: m.emoji });
    if (m.kind === "stock") stock.set(m.id, m);
    if (m.kind === "unstock") stock.delete(m.of);
  }
  const own = ownWords(all.filter(m => m.kind === "word")), stickers = [...stock.values()].reverse();
  const quoteOf = (m, onClick) => m && <Quote m={m} fix={fixes.get(m.id)} name={m.mine ? t.you : me.peer.name} t={t} onClick={onClick} />;
  const answerTo = m => { setReply(m); setOpen(null); box.current?.focus(); };
  const jump = id => {
    const el = list.current.querySelector(`[data-id="${CSS.escape(id)}"]`);
    el?.scrollIntoView({ block: "center" });
    el?.querySelector(".bubble").animate([{ filter: "brightness(1.7)" }, { filter: "none" }], { duration: 1100, easing: "ease-out" });
  };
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
  // "at" is a place in the text, not a number of piece: an expression just added makes one piece of two
  const shownAt = pieces && Math.max(0, pieces.findIndex(p => at >= 0 ? at < p.end : p.meaning));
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
  useLayoutEffect(() => { if (stuck.current && !focus.current) down("instant"); }, [all.length]); // a reaction under the last one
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
              dim: fixing && fixing.id !== m.id, quote: quoteOf(byId.get(m.re), () => jump(m.re)) };
            return [
              newDay && <p className={`day ${fixing ? "dim" : ""}`} key={"day" + m.id}>{dayName(m.at, t)}</p>,
              isOpen && <WordCard key={"card" + m.id} piece={pieces?.[shownAt]} mine={m.mine} failed={failed} t={t} change={() => setPicked(pieces[shownAt])} />,
              <Line key={m.id} m={m} t={t} off={!!fixing} hold={(m, bubble) => setMenu({ m, bubble })} reply={answerTo} reactions={reactions.get(m.id)}>{isMedia(m)
                ? <MediaBubble {...place} view={setViewing} />
                : <Bubble {...place} me={me} fix={fixes.get(m.id)} pieces={isOpen ? pieces : null} at={shownAt} pick={i => setAt(pieces[i].start)}
                  open={isOpen} toggle={() => toggle(m)} fixing={fixing?.id === m.id} draft={draft} />}</Line>,
              isOpen && canFix && !m.mine && !m.broken && <button key={"fix" + m.id} className="btn small fixit" onClick={() => startFix(m)}>{t.fix}</button>,
            ];
          })}
        </div>
      </main>
      <div className="foot">
        {far && <button className="icon glass down" onClick={() => down("smooth")} aria-label={t.latest}><Down /></button>}
        {fixing
          ? <FixTray m={fixing} fix={fixes.get(fixing.id)} draft={draft} setDraft={setDraft} done={() => setFixing(null)} t={t} name={me.peer.name} />
          : <Composer t={t} photos={photos} setPhotos={setPhotos} stickers={stickers} reply={reply} setReply={setReply} quoted={quoteOf(reply, () => jump(reply.id))} box={box} />}
      </div>
      {settings && <Settings me={me} t={t} close={() => setSettings(false)} />}
      {menu && <MessageMenu {...menu} mine={reactions.get(menu.m.id)?.mine} text={!menu.m.kind && inShort(menu.m, fixes.get(menu.m.id), t)} t={t} reply={() => answerTo(menu.m)} close={() => setMenu(null)} />}
      {viewing && <Viewer m={viewing} t={t} close={() => setViewing(null)} />}
      {picked && <WordSheet piece={picked} text={openText ?? ""} own={own} t={t} close={() => setPicked(null)} />}
    </div>
  );
}
