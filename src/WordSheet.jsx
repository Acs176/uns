import { useEffect, useRef, useState } from "react";
import { Close } from "./parts.jsx";
import { sendWord } from "./talk.js";
import { asWritten, wordKey } from "./words.js";

// A word of a message, to give it their own translation (or take theirs away). What's typed in Spanish is what gets
// translated: the word as the dictionary has it ("quedar", which covers "quedamos"), or an expression.
export default function WordSheet({ piece, text, own, t, close }) {
  const sheet = useRef(), [es, setEs] = useState(piece.key), [de, setDe] = useState(piece.own || piece.lang === "de" ? piece.meaning ?? "" : "");
  useEffect(() => { sheet.current.showModal(); }, []);
  const key = wordKey(es);
  const save = e => { e.preventDefault(); if (key && de.trim()) sendWord(key, de.trim(), asWritten(text, piece, key, de.trim(), own)); sheet.current.close(); };
  return (
    <dialog ref={sheet} className="sheet" onClose={close} onClick={e => { if (e.target === sheet.current) sheet.current.close(); }}>
      <form onSubmit={save}>
        <header><h2 lang="es">{piece.text}</h2><button type="button" className="icon" onClick={() => sheet.current.close()} aria-label={t.close}><Close /></button></header>
        <p className="soft">{piece.meaning ? <>{piece.own ? t.word : t.inDict}{piece.lang === "en" && ` (${t.english})`}: <span className="gloss" lang={piece.lang ?? "de"}>{piece.meaning}</span></> : t.noMeaning}</p>
        <label>{t.spanish}<input lang="es" value={es} onChange={e => setEs(e.target.value)} required autoCapitalize="none" autoCorrect="off" /></label>
        <label>{t.german}<input lang="de" value={de} onChange={e => setDe(e.target.value)} required autoCapitalize="none" /></label>
        <p className="soft">{t.ownWhy}</p>
        <div className="row">
          <button className="btn main">{t.save}</button>
          {own.has(key) && <button type="button" className="btn bare" onClick={() => { sendWord(key, ""); sheet.current.close(); }}>{t.removeOwn}</button>}
        </div>
      </form>
    </dialog>
  );
}
