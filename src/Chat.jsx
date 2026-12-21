import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Bell, Clock, Down, Orb, Ticks, Up } from "./parts.jsx";
import Settings from "./Settings.jsx";
import { canNotify, notifyMe, send, typing, useTalk } from "./talk.js";
import { errorText, texts } from "./texts.js";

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
const Text = ({ children }) => children.split(LINK).map((part, i) => i % 2 ? <a key={i} href={part} target="_blank" rel="noreferrer">{part}</a> : part);

function Bubble({ m, first, last, theirs, t }) {
  const status = m.seq === null ? "waiting" : theirs?.read >= m.seq ? "read" : theirs?.delivered >= m.seq ? "delivered" : "sent";
  return (
    <div className={`bubble ${m.mine ? "mine" : "his"} ${first ? "first" : ""} ${last ? "last" : ""}`}>
      {m.broken ? <em>{t.unreadable}</em> : <Text>{m.text}</Text>}
      <span className={`time ${status}`}>
        {new Date(m.at).toLocaleTimeString(t.locale, { hour: "numeric", minute: "2-digit" })}
        {m.mine && (status === "waiting" ? <Clock label={t.waiting} /> : <Ticks two={status !== "sent"} label={t[status]} />)}
      </span>
    </div>
  );
}

const finePointer = matchMedia("(pointer: fine)").matches;
function Composer({ t }) {
  const [text, setText] = useState(() => localStorage.getItem("uns-draft") ?? ""), box = useRef();
  useLayoutEffect(() => { // as tall as what's written, up to six lines
    const el = box.current;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
    localStorage.setItem("uns-draft", text); // survives an update or iOS closing the app
  }, [text]);
  const submit = e => {
    e?.preventDefault();
    if (!text.trim()) return;
    send(text.trim());
    setText("");
    box.current.focus();
  };
  return (
    <form className="tray" onSubmit={submit}>
      <textarea ref={box} rows="1" value={text} placeholder={t.message} aria-label={t.message} maxLength="8000"
        onChange={e => { setText(e.target.value); typing(); }}
        onKeyDown={e => { if (finePointer && e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) submit(e); }} />
      <button className="key" aria-label={t.send} disabled={!text.trim()} onPointerDown={e => e.preventDefault() /* the keyboard stays */}><Up /></button>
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
  const { me, messages, marks, online, here, typing: writing } = useTalk();
  const t = texts(me.lang), list = useRef(), stuck = useRef(true);
  const [far, setFar] = useState(false), [settings, setSettings] = useState(false);
  const down = behavior => list.current.scrollTo({ top: list.current.scrollHeight, behavior });

  // new messages show themselves, unless one is reading further up; one's own always do
  const lastId = messages.at(-1)?.id, lastMine = messages.at(-1)?.mine;
  useLayoutEffect(() => { if (stuck.current || lastMine) down("instant"); }, [lastId]);
  useEffect(() => { // the keyboard opens, the composer grows
    const watch = new ResizeObserver(() => { if (stuck.current) down("instant"); });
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
            return [
              newDay && <p className="day" key={"day" + m.id}>{dayName(m.at, t)}</p>,
              <Bubble key={m.id} m={m} t={t} theirs={marks[other(me.role)]} first={newDay || before.mine !== m.mine} last={!after || after.mine !== m.mine || dayOf(after.at) !== dayOf(m.at)} />,
            ];
          })}
        </div>
      </main>
      <div className="foot">
        {far && <button className="icon glass down" onClick={() => down("smooth")} aria-label={t.latest}><Down /></button>}
        <Composer t={t} />
      </div>
      {settings && <Settings me={me} t={t} close={() => setSettings(false)} />}
    </div>
  );
}
