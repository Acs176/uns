import { useState } from "react";
import { readInvite, showInvite, toWords } from "./crypto.js";
import { Back, Orb } from "./parts.jsx";
import { createChat, invite, join, restore, wordsKept } from "./talk.js";
import { errorText, texts } from "./texts.js";

// on an iPhone the app on the home screen keeps its own things, apart from Safari's: starting in Safari would be for nothing
const inSafari = /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone;

const Pair = () => <div className="pair"><Orb role="a" size={76} /><Orb role="b" size={76} /></div>;

// runs what a button does, with its error under it
function useAct(t) {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const act = async f => {
    setBusy(true);
    setError("");
    try { await f(); } catch (e) { setError(errorText(t, e)); }
    setBusy(false);
  };
  return [act, busy, error];
}

export default function Setup() {
  const t = texts(), [step, setStep] = useState("start");
  const [act, busy, error] = useAct(t);
  if (inSafari) return (
    <main className="setup"><Pair /><h1>{t.installTitle}</h1><ol className="steps">{t.installSteps.map(s => <li key={s}>{s}</li>)}</ol></main>
  );
  if (step === "start") return (
    <main className="setup">
      <Pair /><h1>Uns</h1><p>{t.tagline}</p>
      <div className="buttons">
        <button className="btn main" onClick={() => setStep("join")}>{t.haveInvite}</button>
        <button className="btn" onClick={() => setStep("create")}>{t.create}</button>
        <button className="btn bare" onClick={() => setStep("restore")}>{t.restore}</button>
      </div>
    </main>
  );
  const submit = e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target)), name = f.name?.trim();
    act(async () => {
      if (step === "restore") return restore(f.words);
      if (step === "create") return createChat(f.code.trim(), name);
      const code = readInvite(f.code);
      if (!code) throw new Error("wrong-invite");
      return join(code, name);
    });
  };
  return (
    <main className="setup form">
      <div className="top"><button className="icon" onClick={() => setStep("start")} aria-label={t.back}><Back /></button></div>
      <h1>{{ join: t.haveInvite, create: t.create, restore: t.recover }[step]}</h1>
      <form onSubmit={submit}>
        {step === "restore"
          ? <label>{t.words12}<textarea name="words" rows="4" required autoCapitalize="none" autoCorrect="off" spellCheck="false" /></label>
          : <>
            <label>{t.name}<input name="name" required maxLength="40" autoComplete="given-name" /></label>
            <label>{step === "join" ? t.inviteCode : t.setupCode}<input name="code" required autoComplete="off" autoCapitalize={step === "join" ? "characters" : "none"} autoCorrect="off" spellCheck="false" /></label>
          </>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn main" disabled={busy}>{{ join: t.enter, create: t.next, restore: t.recover }[step]}</button>
      </form>
    </main>
  );
}

export const WordList = ({ me }) => <ol className="words" translate="no">{toWords(me.entropy, me.lang).split(" ").map((w, i) => <li key={i}>{w}</li>)}</ol>;

export function Words({ me }) {
  const t = texts(me.lang);
  return <main className="setup form"><h1>{t.wordsTitle}</h1><p>{t.wordsWhy}</p><WordList me={me} /><button className="btn main" onClick={wordsKept}>{t.wordsDone}</button></main>;
}

export function Invite({ me }) {
  const t = texts(me.lang), [act, busy, error] = useAct(t);
  return (
    <main className="setup">
      <Pair /><h1>{t.inviteTitle}</h1><p>{t.inviteWhy}</p>
      {me.invite && <><p className="code" translate="no">{showInvite(me.invite)}</p><p className="soft">{t.inviteWait}</p></>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="buttons"><button className={me.invite ? "btn bare" : "btn main"} disabled={busy} onClick={() => act(invite)}>{me.invite ? t.inviteNew : t.next}</button></div>
    </main>
  );
}
