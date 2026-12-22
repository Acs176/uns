import assert from "node:assert/strict";
import { test } from "node:test";
import { EMOJIS, onlyEmoji } from "./emoji.js";

test("a message of one to three emojis is shown big, and nothing else is", () => {
  for (const text of ["😂", "❤️", "👨‍👩‍👧 🇪🇸", "🤷‍♀️👍🏽😘"]) assert.ok(onlyEmoji(text), text);
  for (const text of ["", " ", "7", "123", "sí 😂", "😂😂😂😂", "!", "©"]) assert.ok(!onlyEmoji(text), text);
});

test("each key of the panel is one emoji, and none is there twice", () => {
  const all = EMOJIS.flat();
  assert.deepEqual(all.filter(e => !onlyEmoji(e)), []);
  assert.deepEqual(all.filter((e, i) => all.indexOf(e) !== i), []);
});
