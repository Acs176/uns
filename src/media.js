// Photos and voice messages, before they are sent: plain bytes and the little their bubble needs to draw itself at once.
const LONGEST = 2048; // pixels of a photo's longer side

// drawn again as a smaller JPEG, which also leaves out what the camera wrote in it, like the place
export async function shrink(file) {
  const url = URL.createObjectURL(file), img = new Image();
  try {
    await new Promise((done, fail) => { img.onload = done; img.onerror = fail; img.src = url; }); // decode() would wait while the app is hidden
    const by = Math.min(1, LONGEST / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas"), pen = canvas.getContext("2d");
    const w = canvas.width = Math.max(1, Math.round(img.naturalWidth * by)), h = canvas.height = Math.max(1, Math.round(img.naturalHeight * by));
    pen.fillStyle = "#fff"; // a JPEG has no transparency
    pen.fillRect(0, 0, w, h);
    pen.drawImage(img, 0, 0, w, h);
    const small = await new Promise(done => canvas.toBlob(done, "image/jpeg", .82));
    canvas.width = canvas.height = 0; // iOS is slow to give this memory back
    return { bytes: new Uint8Array(await small.arrayBuffer()), w, h, url: URL.createObjectURL(small) };
  } finally { URL.revokeObjectURL(url); }
}

// Small, and with its transparency. A WebP or GIF that is small already stays as it is: it may move.
const STICKER = 512, AS_IS = 1_500_000;
export async function makeSticker(file) {
  const url = URL.createObjectURL(file), img = new Image();
  try {
    await new Promise((done, fail) => { img.onload = done; img.onerror = fail; img.src = url; });
    if (/^image\/(webp|gif)$/.test(file.type) && file.size <= AS_IS) return { bytes: new Uint8Array(await file.arrayBuffer()), type: file.type, w: img.naturalWidth, h: img.naturalHeight };
    const by = Math.min(1, STICKER / Math.max(img.naturalWidth, img.naturalHeight)), canvas = document.createElement("canvas");
    const w = canvas.width = Math.max(1, Math.round(img.naturalWidth * by)), h = canvas.height = Math.max(1, Math.round(img.naturalHeight * by));
    canvas.getContext("2d").drawImage(img, 0, 0, w, h);
    const small = await new Promise(done => canvas.toBlob(done, "image/webp", .88)); // an iPhone makes a PNG of it
    return { bytes: new Uint8Array(await small.arrayBuffer()), type: small.type, w, h };
  } finally { URL.revokeObjectURL(url); }
}

export const BARS = 36, LIMIT = 600; // seconds: far below what the server takes
// AAC first: Android and iPhone both play it
const TYPES = ["audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/webm;codecs=opus"];

// the loudest moment of each stretch, 0 to 100
export function peaksOf(levels) {
  const top = Math.max(...levels, .02); // silence stays flat
  return Array.from({ length: BARS }, (_, i) => {
    const from = Math.floor(i * levels.length / BARS), to = Math.max(from + 1, Math.floor((i + 1) * levels.length / BARS));
    return Math.round(Math.max(0, ...levels.slice(from, to)) / top * 100);
  });
}

// It can stop by itself (the limit, a call coming in): what was said until then can still be sent.
export async function record(heard) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mimeType = TYPES.find(type => MediaRecorder.isTypeSupported(type));
  const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 48_000 });
  const sound = new AudioContext(), meter = sound.createAnalyser(), wave = new Float32Array(meter.fftSize), parts = [], levels = [];
  sound.createMediaStreamSource(stream).connect(meter);
  sound.resume().catch(() => {});
  recorder.ondataavailable = e => parts.push(e.data);
  const began = performance.now(), secs = () => (performance.now() - began) / 1000;
  const stop = () => { if (recorder.state !== "inactive") recorder.stop(); };
  const tick = setInterval(() => {
    meter.getFloatTimeDomainData(wave);
    levels.push(Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length));
    heard(secs(), levels);
    if (secs() >= LIMIT) stop();
  }, 100);
  let length;
  const ended = new Promise(done => { recorder.onstop = () => {
    length = secs();
    clearInterval(tick);
    stream.getTracks().forEach(track => track.stop()); // the phone's microphone light goes out
    sound.close();
    done();
  }; });
  recorder.start();
  return {
    cancel: stop,
    async finish() {
      stop();
      await ended;
      return { bytes: new Uint8Array(await new Blob(parts).arrayBuffer()), type: (recorder.mimeType || mimeType).split(";")[0], secs: length, peaks: peaksOf(levels) };
    },
  };
}
