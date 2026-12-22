import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { EMOJIS, QUICK, recent, used } from "./emoji.js";
import { StickerImage } from "./Media.jsx";
import { makeSticker } from "./media.js";
import { Backspace, Close, Copy, Plus, Reply } from "./parts.jsx";
import { addSticker, react, removeSticker } from "./talk.js";

function EmojiGrid({ pick }) {
  const [last] = useState(recent); // they don't move under the finger
  return (
    <div className="emojis">{[last, ...EMOJIS].map((group, i) => group.length > 0 && (
      <div key={i}>{group.map(e => <button key={e} type="button" onClick={() => { used(e); pick(e); }}>{e}</button>)}</div>
    ))}</div>
  );
}

// Under the composer, in place of the keyboard. The stickers are the same for both: what one adds, the other has too.
let lastTab = "emojis";
export function Panel({ t, stickers, type, erase, sendSticker }) {
  const [tab, setTab] = useState(lastTab), [editing, setEditing] = useState(false), [error, setError] = useState(""), files = useRef();
  const go = to => { setTab(lastTab = to); setEditing(false); setError(""); };
  const add = async e => {
    const chosen = [...e.target.files];
    e.target.value = "";
    setError("");
    for (const file of chosen) { try { await addSticker(await makeSticker(file)); } catch { setError(t.photoFailed); } }
  };
  return (
    <div className="panel">
      <div className="tabs">
        <button type="button" aria-pressed={tab === "emojis"} onClick={() => go("emojis")}>{t.emojis}</button>
        <button type="button" aria-pressed={tab === "stickers"} onClick={() => go("stickers")}>{t.stickers}</button>
        {tab === "emojis" ? <button type="button" className="icon" onClick={erase} aria-label={t.erase}><Backspace /></button>
          : stickers.length > 0 && <button type="button" className="edit" onClick={() => setEditing(!editing)}>{editing ? t.done : t.edit}</button>}
      </div>
      {tab === "emojis" ? <EmojiGrid pick={type} /> : (
        <div className="stickers">
          <input ref={files} type="file" accept="image/*" multiple hidden onChange={add} />
          {(error || !stickers.length) && <p>{error || t.stickersEmpty}</p>}
          <button type="button" className="add" onClick={() => files.current.click()} aria-label={t.addSticker}><Plus /></button>
          {stickers.map(s => (
            <button key={s.id} type="button" onClick={() => editing ? removeSticker(s.id) : sendSticker(s)} aria-label={editing ? t.removeSticker : t.sticker}>
              <StickerImage m={s} />{editing && <span className="off"><Close /></span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// What can be done with a message, next to it: react, answer, copy
export function MessageMenu({ m, bubble, mine, text, t, reply, close }) {
  const box = useRef(), inner = useRef(), [all, setAll] = useState(false);
  useEffect(() => { box.current.showModal(); }, []);
  useLayoutEffect(() => { // above the message, or below when there is no room. Again when the keyboard goes and all moves.
    if (all) return;
    const place = () => {
      const b = bubble.getBoundingClientRect(), { offsetHeight: h, offsetWidth: w } = inner.current, height = window.visualViewport?.height ?? innerHeight;
      const top = b.top - h - 10 > 12 ? b.top - h - 10 : b.bottom + h + 22 < height ? b.bottom + 10 : (height - h) / 2;
      inner.current.style.top = `${top}px`;
      inner.current.style.left = `${Math.max(10, Math.min(m.mine ? b.right - w : b.left, innerWidth - w - 10))}px`;
    };
    const first = requestAnimationFrame(place), later = () => requestAnimationFrame(place);
    addEventListener("resize", later);
    window.visualViewport?.addEventListener("resize", later);
    return () => { cancelAnimationFrame(first); removeEventListener("resize", later); window.visualViewport?.removeEventListener("resize", later); };
  }, [all]);
  const shut = () => { box.current.close(); close(); }; // at once: its event can come late, and would close the next one
  const choose = emoji => { react(m.id, emoji === mine ? "" : emoji); shut(); };
  const quick = mine && !QUICK.includes(mine) ? [...QUICK.slice(0, 5), mine] : QUICK;
  return (
    <dialog ref={box} className={all ? "sheet" : "menu"} aria-label={t.react} onClose={close} onClick={e => { if (e.target === box.current) shut(); }}>
      {all ? <EmojiGrid pick={choose} /> : (
        <div ref={inner} className="beside">
          <div className="quick">
            {quick.map(e => <button key={e} type="button" aria-pressed={e === mine} onClick={() => choose(e)}>{e}</button>)}
            <button type="button" className="more" onClick={() => setAll(true)} aria-label={t.moreEmojis}><Plus /></button>
          </div>
          <div className="acts">
            <button type="button" onClick={() => { shut(); reply(); }}><Reply />{t.reply}</button>
            {text && <button type="button" onClick={() => { navigator.clipboard?.writeText(text).catch(() => {}); shut(); }}><Copy />{t.copy}</button>}
          </div>
        </div>
      )}
    </dialog>
  );
}
