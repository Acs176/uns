import { useEffect, useRef, useState } from "react";
import { BARS, record } from "./media.js";
import { Close, Pause, Play, Up } from "./parts.jsx";
import { fileOf, sendAudio, useTalk } from "./talk.js";

const minutes = secs => `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, "0")}`;

// The file of a message as an address to show, once it is about to be seen. Photos far away are let go again; an audio
// stays, it may be playing. What failed is tried again when the connection is back, or by hand.
function useFile(m, box) {
  const { online } = useTalk();
  const [near, setNear] = useState(!box), [url, setUrl] = useState(null), [failed, setFailed] = useState(false), [tries, setTries] = useState(0);
  const retry = () => setTries(n => n + 1);
  useEffect(() => {
    if (!box) return;
    const watch = new IntersectionObserver(([e]) => setNear(was => e.isIntersecting || (was && m.kind === "audio")), { root: box.current.closest("main"), rootMargin: "800px 0px" });
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    if (!near) return;
    let made, gone = false;
    setFailed(false);
    fileOf(m).then(blob => { if (!gone) setUrl(made = URL.createObjectURL(blob)); }, () => { if (!gone) setFailed(true); });
    return () => { gone = true; if (made) URL.revokeObjectURL(made); setUrl(null); };
  }, [near, tries]);
  useEffect(() => { if (online && failed) retry(); }, [online]);
  return { url, failed, retry };
}

export function PhotoBody({ m, t, view }) {
  const box = useRef(), { url, failed, retry } = useFile(m, box);
  const shape = Math.min(2, Math.max(.6, m.w / m.h)); // its place is there before the photo, so nothing jumps
  return (
    <button type="button" ref={box} className="frame" style={{ width: Math.min(290, 370 * shape), aspectRatio: shape }} onClick={() => failed ? retry() : url && view(m)} aria-label={failed ? t.noFile : t.photo}>
      {url ? <img src={url} alt="" /> : failed && <span>{t.noFile}</span>}
    </button>
  );
}

export function StickerImage({ m }) { // in the panel
  const box = useRef(), { url } = useFile(m, box);
  return <span ref={box} className="art">{url && <img src={url} alt="" />}</span>;
}
export function StickerBody({ m, t }) {
  const box = useRef(), { url, failed, retry } = useFile(m, box), by = 150 / Math.max(m.w, m.h);
  return (
    <div ref={box} className="art" style={{ width: m.w * by, height: m.h * by }}>
      {url ? <img src={url} alt={t.sticker} /> : failed && <button type="button" onClick={retry}>{t.noFile}</button>}
    </div>
  );
}

export function Viewer({ m, t, close }) {
  const box = useRef(), { url } = useFile(m);
  useEffect(() => { box.current.showModal(); }, []);
  return (
    <dialog ref={box} className="viewer" onClose={close} onClick={() => box.current.close()}>
      {url && <img src={url} alt={t.photo} />}
      <button className="icon" aria-label={t.close}><Close /></button>
    </dialog>
  );
}

const Bars = ({ peaks, upTo }) => <span className="bars" aria-hidden="true">{peaks.map((p, i) => <i key={i} className={i < upTo ? "on" : ""} style={{ height: `${12 + p * .88}%` }} />)}</span>;

let sounding = null; // one at a time
export function AudioBody({ m, t }) {
  const box = useRef(), audio = useRef(), { url, failed, retry } = useFile(m, box);
  const [playing, setPlaying] = useState(false), [at, setAt] = useState(0);
  useEffect(() => { // more often than the audio itself tells, so the bars move smoothly
    if (!playing) return;
    const tick = setInterval(() => setAt(audio.current.currentTime), 60);
    return () => clearInterval(tick);
  }, [playing]);
  const press = () => {
    const el = audio.current;
    if (failed) return retry();
    if (!el.paused) return el.pause();
    if (sounding !== el) sounding?.pause();
    sounding = el;
    el.play().catch(() => {});
  };
  const ended = () => { setPlaying(false); setAt(0); audio.current.currentTime = 0; };
  return (
    <div ref={box} className="voice">
      <audio ref={audio} src={url ?? undefined} preload="auto" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={ended} />
      <button type="button" className="play" onClick={press} disabled={!url && !failed} aria-label={failed ? t.noFile : playing ? t.pause : t.play}>{playing ? <Pause /> : <Play />}</button>
      {failed ? <p className="failed">{t.noFile}</p> : (
        <div className="track">
          <Bars peaks={m.peaks} upTo={at / m.secs * BARS} />
          <input type="range" min="0" max={m.secs} step=".1" value={Math.min(at, m.secs)} disabled={!url} aria-label={t.position} aria-valuetext={minutes(at)}
            onChange={e => { setAt(+e.target.value); audio.current.currentTime = +e.target.value; }} />
        </div>
      )}
      <span className="long">{minutes(at || m.secs)}</span>
    </div>
  );
}

// in place of the composer while recording: throw it away, or send it
export function RecordTray({ t, re, done }) {
  const [secs, setSecs] = useState(0), [levels, setLevels] = useState([]), [ready, setReady] = useState(false);
  const recorder = useRef(null);
  useEffect(() => {
    let gone = false;
    sounding?.pause();
    record((s, all) => { setSecs(s); setLevels(all.slice(-BARS)); }).then(r => {
      if (gone) return r.cancel(); // left while the phone was asking for permission
      recorder.current = r;
      setReady(true);
    }, () => { if (!gone) done(t.micBlocked); });
    return () => { gone = true; recorder.current?.cancel(); };
  }, []);
  const submit = async e => {
    e.preventDefault();
    setReady(false); // a second tap doesn't send it twice
    const audio = await recorder.current.finish();
    if (audio.bytes.length) await sendAudio(audio, re);
    done(null, true);
  };
  const live = [...Array(BARS - levels.length).fill(0), ...levels.map(l => Math.min(100, l * 400))];
  return (
    <form className="tray recording" onSubmit={submit}>
      <button type="button" className="icon" onClick={() => done()} aria-label={t.discard}><Close /></button>
      <div className="live" role="img" aria-label={t.recording}><Bars peaks={live} upTo={BARS} /><span className="long">{minutes(secs)}</span></div>
      <button className="key" disabled={!ready} aria-label={t.sendAudio}><Up /></button>
    </form>
  );
}
