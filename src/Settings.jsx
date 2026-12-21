import { useEffect, useRef, useState } from "react";
import { Close } from "./parts.jsx";
import { WordList } from "./Setup.jsx";
import { get, set } from "./store.js";
import { canNotify, notifyMe, useTalk } from "./talk.js";
import { errorText } from "./texts.js";

export default function Settings({ me, t, close }) {
  const sheet = useRef(), [words, setWords] = useState(false), [error, setError] = useState("");
  const { alerts } = useTalk(), allowed = !canNotify() ? "none" : alerts ? "granted" : Notification.permission === "denied" ? "denied" : "default";
  const [preview, setPreview] = useState(true);
  useEffect(() => { sheet.current.showModal(); get("preview").then(p => setPreview(p !== false)); }, []);
  const turnOn = () => notifyMe().then(() => setError(Notification.permission === "denied" ? t.alertsBlocked : ""), e => setError(errorText(t, e)));
  return (
    <dialog ref={sheet} className="sheet" onClose={close} onClick={e => { if (e.target === sheet.current) sheet.current.close(); }}>
      <div>
        <header><h2>{t.settings}</h2><button className="icon" onClick={() => sheet.current.close()} aria-label={t.close}><Close /></button></header>
        <section>
          <h3>{t.alerts}</h3>
          <p>{error || { granted: t.alertsOn, denied: t.alertsBlocked, default: t.alertsOff, none: t.alertsNone }[allowed]}</p>
          {allowed === "default" && <button className="btn main" onClick={turnOn}>{t.turnOn}</button>}
        </section>
        <section>
          <label className="switch"><span>{t.preview}</span><input type="checkbox" checked={preview} onChange={e => { setPreview(e.target.checked); set("preview", e.target.checked); }} /></label>
          <p>{t.previewWhy}</p>
        </section>
        <section>
          <h3>{t.wordsTitle}</h3>
          <p>{t.wordsWhy}</p>
          {words && <WordList me={me} />}
          <button className="btn" onClick={() => setWords(!words)}>{words ? t.hideWords : t.showWords}</button>
        </section>
        <section>
          <h3>{t.dictTitle}</h3>
          <p>{t.dictSource}</p>
        </section>
      </div>
    </dialog>
  );
}
