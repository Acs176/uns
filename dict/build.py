#!/usr/bin/env python3
"""Builds public/dict.json, the Spanish dictionary that lives on the phone (src/words.js reads it). Messages never leave the
phone to be translated: everything a tap needs is in this file.

    python3 -I dict/build.py kaikki-spanish.jsonl.gz ../spanish-buddy/server/dict.sqlite3 public/dict.json

Sources, both from Wiktionary (CC BY-SA 4.0):
  - German: Spanish Buddy's dict.sqlite3, built from WikDict (https://www.wikdict.com) by its server/build_dict.py: 60,000
    words and expressions, with its own fixes for the small words.
  - The forms and English: English Wiktionary as extracted by kaikki.org / wiktextract (Tatu Ylonen,
    https://kaikki.org/dictionary/Spanish/), kaikki.org-dictionary-Spanish.jsonl.gz. It knows which word each form comes from
    ("tengo" -> tener, "días" -> día) and gives the English when there is no German.
Left out of the forms: voseo, the future subjunctive (archaic), and the forms with pronouns attached ("dámelo"), which the
phone takes apart itself.

The file: {"de": {word: German}, "en": {word: English}, "forms": {word: "codes"}}. A form's code says how many letters to
take off the end of its word and what to add, then after "=" what form it is: quedar "1mos=p1p,i1p" = quedamos, we,
present or preterite; ser "3fui=i1s" = fui. The letters are in GRAMMAR; a person is 1-3 and s or p."""
import gzip, json, re, sqlite3, sys

wiktionary, german_db, out = sys.argv[1:4]
SKIP_SENSE = {"obsolete", "archaic", "dated", "rare", "historical"}

de = dict(sqlite3.connect(f"file:{german_db}?mode=ro", uri=True).execute("SELECT word, de FROM entry"))
# frequent words WikDict gets wrong ("buena": Masseltopp, "tuya": Thuja); a word here is never read as a plural or a feminine
# ("gracias" is danke, not the plural of gracia)
FIXES = {"gracias": "danke", "buena": "gut", "buenas": "gut", "ti": "dich, dir", "ella": "sie", "ni": "nicht einmal, weder … noch",
         "ante": "vor, angesichts", "antes": "vorher, früher", "tuyo": "dein", "tuya": "dein", "suyo": "sein, ihr", "suya": "sein, ihr",
         "años": "Jahre", "adiós": "tschüss, auf Wiedersehen", "volver": "zurückkommen, wiederkommen", "vale": "okay, gut",
         "bien": "gut, sehr", "hola": "hallo"}
de.update(FIXES)


# what a form is, from its Wiktionary tags: the tense or mood, then the person
GRAMMAR = [("p", {"indicative", "present"}), ("i", {"indicative", "preterite"}), ("m", {"indicative", "imperfect"}),
           ("f", {"indicative", "future"}), ("c", {"conditional"}), ("s", {"subjunctive", "present"}),
           ("t", {"subjunctive", "imperfect"}), ("v", {"imperative"}), ("g", {"gerund"}), ("a", {"participle"}),
           ("P", {"plural"}), ("F", {"feminine"})]


def grammar(tags):
    """{"first-person", "indicative", "plural", "present", "preterite"} -> ["p1p", "i1p"]; hablaba is m1s and m3s; nouns and
    adjectives get P, F or FP"""
    persons = [f"{i}{'p' if 'plural' in tags else 's'}" for i, w in enumerate(("first", "second", "third"), 1) if f"{w}-person" in tags] or [""]
    if "preterite" in tags and "present" in tags:  # quedamos
        return [t + p for t in "pi" for p in persons]
    verb = [c for c, need in GRAMMAR[:10] if need <= tags]
    if verb:
        return [verb[0] + p for p in persons]
    return ["".join(c for c, need in GRAMMAR[10:][::-1] if need <= tags)] if tags & {"plural", "feminine"} else []


def short(gloss):
    """"to have; to possess" -> "to have"; "day (any period of 24 hours)" -> "day" """
    g = re.sub(r"\s*\([^)]*\)", "", gloss).split(";")[0].strip(" .,")
    return g if 0 < len(g) <= 40 else ""


en, forms = {}, {}
for line in gzip.open(wiktionary, "rt", encoding="utf-8"):
    e = json.loads(line)
    word = e["word"]
    if word != word.strip() or not re.fullmatch(r"[^\W\d_]+(?:[ -][^\W\d_]+)*", word):
        continue
    for s in e.get("senses", []):
        tags = set(s.get("tags", []))
        if s.get("form_of"):
            if not re.fullmatch(r"[^\W\d_]+", word) or "with-voseo" in tags or {"future", "subjunctive"} <= tags or any(t.startswith("object-") for t in tags):
                continue
            for f in s["form_of"]:
                if f.get("word") and f["word"] != word:
                    forms.setdefault(f["word"], {}).setdefault(word, set()).update(grammar(tags))
        elif not tags & SKIP_SENSE and s.get("glosses"):
            g = short(s["glosses"][0])
            have = en.setdefault(word, [])
            if g and g not in have and len(have) < 2:
                have.append(g)

en = {w: ", ".join(g) for w, g in en.items() if g and w not in de}


ORDER = "pimfcstvgaFP"


def code(word, form, what):
    keep = 0
    while keep < min(len(word), len(form)) and word[keep] == form[keep]:
        keep += 1
    what = sorted((w for w in what if w), key=lambda w: (ORDER.index(w[0]), w))
    return f"{len(word) - keep}{form[keep:]}" + ("=" + ",".join(what) if what else "")


for fs in forms.values():
    for f, what in fs.items():
        if f in FIXES and what and all(w[0] in "PF" for w in what):
            what.add("x")
forms = {w: {f: what for f, what in fs.items() if "x" not in what} for w, fs in forms.items()}
forms = {w: fs for w, fs in forms.items() if fs}
known = de.keys() | en.keys()
forms = {w: " ".join(sorted(code(w, f, what) for f, what in fs.items())) for w, fs in sorted(forms.items()) if w in known}
with open(out, "w", encoding="utf-8") as f:
    json.dump({"de": de, "en": en, "forms": forms}, f, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
print(f"{len(de)} German, {len(en)} English only, {sum(len(v.split()) for v in forms.values())} forms of {len(forms)} words")
