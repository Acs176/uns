import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { texts } from "./texts.js";
import { asWritten, changes, formText, glossed, ownWords, useDict, wordKey } from "./words.js";

useDict(JSON.parse(readFileSync(new URL("../public/dict.json", import.meta.url))));
const read = (text, own) => glossed(text, own).map(p => [p.text, p.key, p.meaning]);
const keys = (text, own) => glossed(text, own).map(p => p.key);

test("forms are found through their word", () => {
  assert.deepEqual(keys("Tengo dos días y quedamos a las siete"), ["tener", "dos", "día", "y", "quedar", "a", "las", "siete"]);
});

test("a piece says what form its word is", () => {
  const from = text => glossed(text).map(p => p.from && [p.from.lemma, p.from.what.join(" ")]);
  assert.deepEqual(from("Quedamos mañana. Hablaba. Guapas"), [["quedar", "p1p i1p"], undefined, ["hablar", "m1s m3s"], ["guapo", "FP"]]);
  assert.deepEqual(from("Te echo de menos, quiero verte"), [undefined, ["echar de menos", "p1s"], ["querer", "p1s"], ["ver", "n"]]);
});

test("a form is told in words, also when the dictionary doesn't say which one it is", () => {
  const told = text => formText(glossed(text)[0].from, texts("es"));
  assert.equal(told("muchísimo"), "de mucho");
  assert.equal(told("quedamos"), "de quedar: nosotros, presente o indefinido");
});

test("the everyday words are read as people mean them", () => {
  assert.deepEqual(keys("No, he ido. Son ellas. Mucho trabajo, gracias"), ["no", "haber", "ir", "ser", "ellas", "mucho", "trabajo", "gracias"]);
  assert.deepEqual(read("No sé")[0][2], "nicht, nein"); // not NO, Nordwest
  assert.deepEqual(keys("No sé"), ["no", "saber"]);
});

test("an expression is one piece, also conjugated", () => {
  const [te, misses] = read("Te echo de menos.");
  assert.equal(te[0], "Te");
  assert.deepEqual(misses, ["echo de menos.", "echar de menos", "vermissen"]);
});

test("pronouns stuck to the end come off", () => {
  assert.deepEqual(keys("quiero verte, llámame"), ["querer", "ver", "llamar"]);
});

test("each piece keeps its punctuation, and nothing of the message is lost", () => {
  const text = "¿Vienes mañana? ¡Qué bien! 💛";
  assert.deepEqual(glossed(text).map(p => p.text), ["¿Vienes", "mañana?", "¡Qué", "bien! 💛"]);
});

test("their own words come before the dictionary, expressions too", () => {
  const own = new Map([["quedar", "sich treffen"], ["qué pinta", "sieht lecker aus"]]);
  assert.deepEqual(read("¿Quedamos? Qué pinta", own).map(p => p[2]), ["sich treffen", "sieht lecker aus"]);
});

test("a word they add is known from then on, however they wrote it", () => {
  const add = (text, tapped, es, de) => {
    const piece = glossed(text).find(p => text.slice(p.start, p.end) === tapped), as = asWritten(text, piece, es, de, new Map());
    const now = glossed(text, ownWords([{ es, de, as }])).find(p => p.start <= piece.start && piece.end <= p.end);
    return [now.meaning, as];
  };
  assert.deepEqual(add("Qué xurro tía", "xurro", "xurro", "Glück"), ["Glück", undefined]);
  assert.deepEqual(add("Qué xurro tía", "xurro", "el xurro", "Glück"), ["Glück", undefined]);
  assert.deepEqual(add("Me xurra mucho", "xurra", "xurrar", "gefallen"), ["gefallen", "xurra"]);
  assert.deepEqual(add("¡Qué xurro!", "xurro", "¡Qué xurro!", "so ein Glück"), ["so ein Glück", undefined]);
  assert.deepEqual(add("Mi ex-xurro", "xurro", "ex-xurro", "Ex"), ["Ex", undefined]);
});

test("an article doesn't change a word the dictionary has, and an own word can be taken away", () => {
  assert.deepEqual([...ownWords([{ es: "los dos", de: "beide" }]).keys()], ["los dos"]);
  assert.equal(ownWords([{ es: "el xurro", de: "Glück" }, { es: "el xurro", de: "" }]).size, 0);
  assert.equal(wordKey(" ¿Qué  Pinta? "), "qué pinta");
});

test("without German, English; a word nobody knows has no meaning", () => {
  const [worry, none] = glossed("no te preocupes xqzv");
  assert.deepEqual([worry.key, worry.lang], ["no te preocupes", "en"]);
  assert.equal(none.meaning, null);
});

test("a correction shows what went and what came", () => {
  assert.deepEqual(changes("Ayer he ido a el mercado con mi hermana", "Ayer fui al mercado con mi hermana"),
    [{ k: "same", t: "Ayer", sp: false }, { k: "old", t: "he ido a el", sp: true }, { k: "new", t: "fui al", sp: true }, { k: "same", t: "mercado con mi hermana", sp: true }]);
  assert.deepEqual(changes("Sí, tengo trabajo pero", "¡Sí, tengo trabajo, pero").filter(p => p.k !== "same"),
    [{ k: "new", t: "¡", sp: false }, { k: "new", t: ",", sp: false }]);
});
