// End-to-end encryption for two people. The server only ever sees what seal() returns.
//
//   12 words (128 random bits) -> each phone's X25519 secret, its login for the server and the key of its vault
//   invite code (100 random bits, told in person) -> seals the two public keys, so the server can't swap them
//   X25519(mine, theirs) -> one key for all messages, XChaCha20-Poly1305 with a random nonce each
//
// The same 12 words on a new phone give the same keys: with the vault (the other's public key) the whole history opens.
// The price: no forward secrecy, whoever gets the words can read the old messages too.
import { xchacha20poly1305 } from "@noble/ciphers/chacha.js";
import { x25519 } from "@noble/curves/ed25519.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, concatBytes, hexToBytes, randomBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { entropyToMnemonic, mnemonicToEntropy } from "@scure/bip39";
import { wordlist as english } from "@scure/bip39/wordlists/english.js";
import { wordlist as spanish } from "@scure/bip39/wordlists/spanish.js";

const derive = (secret, label, salt) => hkdf(sha256, secret, salt, utf8ToBytes("uns v1 " + label), 32);

export const b64 = bytes => btoa(String.fromCharCode(...bytes));
export const unb64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));

// ---- sealing: JSON in, base64 out. "about" is not secret but must match to open: who sent it and which message it is.
const BLOCK = 64; // padded with spaces, which JSON.parse ignores: the size says little about the text
export function seal(key, value, about) {
  const text = utf8ToBytes(JSON.stringify(value));
  const padded = new Uint8Array(Math.ceil(text.length / BLOCK) * BLOCK).fill(32);
  padded.set(text);
  const nonce = randomBytes(24);
  return b64(concatBytes(nonce, xchacha20poly1305(key, nonce, utf8ToBytes(about)).encrypt(padded)));
}
export function open(key, sealed, about) { // throws when the key, "about" or a single byte is wrong
  const bytes = unb64(sealed);
  const text = xchacha20poly1305(key, bytes.subarray(0, 24), utf8ToBytes(about)).decrypt(bytes.subarray(24));
  return JSON.parse(new TextDecoder().decode(text));
}

// the same for a photo or an audio: bytes in, bytes out
export function sealBytes(key, bytes, about) {
  const nonce = randomBytes(24);
  return concatBytes(nonce, xchacha20poly1305(key, nonce, utf8ToBytes(about)).encrypt(bytes));
}
export const openBytes = (key, sealed, about) => xchacha20poly1305(key, sealed.subarray(0, 24), utf8ToBytes(about)).decrypt(sealed.subarray(24));

// ---- who I am: everything comes from 16 random bytes, written down as 12 words
export const newEntropy = () => bytesToHex(randomBytes(16));
export const toWords = (entropy, lang) => entropyToMnemonic(hexToBytes(entropy), lang === "es" ? spanish : english);
export function fromWords(text) {
  const words = text.trim().toLowerCase().split(/\s+/).join(" ").normalize("NFKD");
  for (const list of [spanish, english]) {
    try { return bytesToHex(mnemonicToEntropy(words, list)); } catch { /* the other list */ }
  }
  return null;
}
export function identity(entropy) {
  const seed = hexToBytes(entropy), secret = derive(seed, "x25519");
  return { secret, pub: bytesToHex(x25519.getPublicKey(secret)), token: bytesToHex(derive(seed, "login")), vaultKey: derive(seed, "vault") };
}

// ---- the invite: 20 letters and digits, without the ones that look alike
const LETTERS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const newInvite = () => [...randomBytes(20)].map(b => LETTERS[b & 31]).join("");
export const showInvite = code => code.match(/.{4}/g).join(" ");
export function readInvite(text) {
  const code = text.toUpperCase().replace(/O/g, "0").replace(/[IL]/g, "1").replace(/[^0-9A-Z]/g, "");
  return code.length === 20 && [...code].every(c => LETTERS.includes(c)) ? code : null;
}
export const inviteKeys = code => ({ id: bytesToHex(derive(utf8ToBytes(code), "invite id")), key: derive(utf8ToBytes(code), "invite card") });

// ---- the key both phones arrive at on their own
export function messageKey(me, peerPub) {
  const salt = utf8ToBytes([me.pub, peerPub].sort().join(""));
  return derive(x25519.getSharedSecret(me.secret, hexToBytes(peerPub)), "messages", salt);
}
export const aboutMessage = (sender, id) => `message ${sender} ${id}`;
export const aboutFile = (sender, id) => `file ${sender} ${id}`;
