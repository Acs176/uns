import assert from "node:assert/strict";
import { test } from "node:test";
import { aboutFile, aboutMessage, fromWords, identity, inviteKeys, messageKey, newEntropy, newInvite, open, openBytes, readInvite, seal, sealBytes, showInvite, toWords, unb64, b64 } from "./crypto.js";

const pair = () => { const a = identity(newEntropy()), b = identity(newEntropy()); return [a, b]; };

test("both phones arrive at the same key, and a third one doesn't", () => {
  const [a, b] = pair(), eve = identity(newEntropy());
  assert.deepEqual(messageKey(a, b.pub), messageKey(b, a.pub));
  assert.notDeepEqual(messageKey(eve, a.pub), messageKey(b, a.pub));
});

test("a message opens only untouched, from its sender and under its id", () => {
  const [a, b] = pair(), key = messageKey(a, b.pub);
  const sealed = seal(key, { text: "Te echo de menos. ñ 💛" }, aboutMessage("a", "1"));
  assert.equal(open(messageKey(b, a.pub), sealed, aboutMessage("a", "1")).text, "Te echo de menos. ñ 💛");
  assert.throws(() => open(key, sealed, aboutMessage("b", "1"))); // the server says the other one wrote it
  assert.throws(() => open(key, sealed, aboutMessage("a", "2"))); // the server repeats it as a new message
  const bytes = unb64(sealed);
  bytes[40] ^= 1;
  assert.throws(() => open(key, b64(bytes), aboutMessage("a", "1")));
});

test("texts of similar length look the same from outside, and equal texts look different", () => {
  const [a, b] = pair(), key = messageKey(a, b.pub);
  const [si, no, again] = ["Sí", "No puedo hoy", "Sí"].map(text => seal(key, { text }, "x"));
  assert.equal(si.length, no.length);
  assert.notEqual(si, again);
});

test("the 12 words bring everything back, in both languages and however they are typed", () => {
  const entropy = newEntropy();
  for (const lang of ["es", "de"]) {
    const words = toWords(entropy, lang);
    assert.equal(words.split(" ").length, 12);
    assert.equal(fromWords("  " + words.toUpperCase().replace(/ /g, "\n ")), entropy);
    assert.equal(fromWords(words.normalize("NFC")), entropy);
  }
  assert.equal(fromWords("hola que tal"), null);
});

test("an invite can be read out loud and typed back", () => {
  const code = newInvite();
  assert.equal(readInvite(showInvite(code).toLowerCase()), code);
  assert.equal(readInvite("0".repeat(19)), null);
  assert.equal(readInvite("O".repeat(20)), "0".repeat(20));
  assert.notEqual(inviteKeys(code).id, inviteKeys(newInvite()).id);
});

test("a file opens only untouched, from its sender and under its message", () => {
  const [a, b] = pair(), key = messageKey(a, b.pub), bytes = Uint8Array.from({ length: 70_000 }, (_, i) => i);
  const sealed = sealBytes(key, bytes, aboutFile("a", "1"));
  assert.deepEqual(openBytes(messageKey(b, a.pub), sealed, aboutFile("a", "1")), bytes);
  assert.throws(() => openBytes(key, sealed, aboutFile("a", "2")));
  assert.throws(() => openBytes(key, sealed, aboutFile("b", "1")));
  sealed[40] ^= 1;
  assert.throws(() => openBytes(key, sealed, aboutFile("a", "1")));
});
