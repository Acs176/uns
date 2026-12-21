// The app's own words: Spanish for Adrián, German for Angela, by the phone's language.
const es = {
  locale: "es-ES", newMessage: "Mensaje nuevo", unreadable: "Este mensaje no se puede leer",
  tagline: "Un chat solo para dos.", haveInvite: "Tengo una invitación", create: "Crear el chat", restore: "Recuperar con mis 12 palabras", back: "Volver", next: "Continuar",
  name: "Tu nombre", inviteCode: "Código de invitación", setupCode: "Código de instalación", words12: "Tus 12 palabras, separadas por espacios", recover: "Recuperar", enter: "Entrar",
  wordsTitle: "Tus 12 palabras", wordsWhy: "Son la única forma de recuperar vuestros mensajes en un móvil nuevo. Escríbelas en papel y no se las enseñes a nadie: quien las tenga puede leerlo todo.", wordsDone: "Ya las he guardado",
  inviteTitle: "Invita a la otra persona", inviteWhy: "Dile este código en persona o por teléfono. Vale para una sola vez, durante 24 horas.", inviteWait: "Esperando a que entre…", inviteNew: "Crear otro código",
  installTitle: "Primero, añádela a tu pantalla de inicio", installSteps: ["Pulsa Compartir en Safari.", "Elige «Añadir a pantalla de inicio».", "Abre Uns desde su icono."],
  online: "en línea", typing: "escribiendo…", connecting: "conectando…", away: "", message: "Mensaje", send: "Enviar", today: "Hoy", yesterday: "Ayer", latest: "Ir al último mensaje",
  waiting: "Pendiente", sent: "Enviado", delivered: "Entregado", read: "Leído", empty: "Escribe el primer mensaje.",
  settings: "Ajustes", close: "Cerrar", alerts: "Avisos", alertsOn: "Activados en este móvil", alertsOff: "Te avisa cuando llega un mensaje, también con la app cerrada.", alertsBlocked: "Están bloqueados. Actívalos en los ajustes del móvil.", alertsNone: "Este navegador no puede avisarte.", turnOn: "Activar", notNow: "Ahora no",
  preview: "Mostrar el mensaje en el aviso", previewWhy: "Se descifra en tu móvil. Apágalo si no quieres que se lea con la pantalla bloqueada.", showWords: "Ver mis 12 palabras", hideWords: "Ocultar",
  fix: "Corregir", fixTitle: n => `Corregir a ${n}`, sendFix: "Enviar corrección", cancel: "Cancelar", fixedByMe: "Corregido", fixedByPeer: n => `${n} te ha corregido`, fixPush: "Te ha corregido",
  word: "Traducción", spanish: "En español", german: "En alemán", save: "Guardar", removeOwn: "Quitar la vuestra", inDict: "En el diccionario", english: "en inglés", change: "Cambiar", of: "de", or: "o",
  forms: { p: "presente", i: "indefinido", m: "imperfecto", f: "futuro", c: "condicional", s: "subjuntivo", t: "imperfecto de subjuntivo", v: "imperativo", g: "gerundio", a: "participio", n: "infinitivo", P: "plural", F: "femenino", FP: "femenino plural" },
  persons: { "1s": "yo", "2s": "tú", "3s": "él/ella", "1p": "nosotros", "2p": "vosotros", "3p": "ellos" }, noMeaning: "El diccionario no la conoce.", ownWhy: "Se guarda para los dos y tiene prioridad sobre el diccionario.",
  dictLoading: "Cargando el diccionario…", dictFailed: "No se ha podido cargar el diccionario. Inténtalo con internet.", dictTitle: "Diccionario", dictSource: "Wiktionary (CC BY-SA 4.0), a través de WikDict y kaikki.org. Las palabras que añadís se guardan cifradas y solo las veis vosotros.",
  photo: "Foto", audio: "Mensaje de voz", addPhotos: "Añadir fotos", removePhoto: "Quitar la foto", photoFailed: "No se ha podido abrir esa foto.", record: "Grabar un audio", recording: "Grabando", discard: "Descartar el audio", sendAudio: "Enviar el audio",
  play: "Escuchar", pause: "Pausar", position: "Posición en el audio", noFile: "No se ha podido cargar. Toca para reintentar.", micBlocked: "Uns no puede usar el micrófono. Permítelo en los ajustes del móvil.",
  errors: { "wrong-setup": "Ese código de instalación no es correcto.", "wrong-invite": "Ese código no es correcto o ha caducado. Pide uno nuevo.", taken: "Este chat ya está creado.", "wrong-words": "Alguna palabra no es correcta. Revisa que estén las 12 y en orden.", unknown: "No hay ningún chat con esas palabras.", "no-push": "El servidor aún no puede enviar avisos.", other: "No se ha podido conectar. Inténtalo otra vez." },
};
const de = {
  locale: "de-DE", newMessage: "Neue Nachricht", unreadable: "Diese Nachricht lässt sich nicht lesen",
  tagline: "Ein Chat nur für zwei.", haveInvite: "Ich habe eine Einladung", create: "Chat erstellen", restore: "Mit meinen 12 Wörtern wiederherstellen", back: "Zurück", next: "Weiter",
  name: "Dein Name", inviteCode: "Einladungscode", setupCode: "Installationscode", words12: "Deine 12 Wörter, mit Leerzeichen getrennt", recover: "Wiederherstellen", enter: "Beitreten",
  wordsTitle: "Deine 12 Wörter", wordsWhy: "Nur damit bekommst du eure Nachrichten auf ein neues Handy. Schreib sie auf Papier und zeig sie niemandem: Wer sie hat, kann alles lesen.", wordsDone: "Ich habe sie notiert",
  inviteTitle: "Lade die andere Person ein", inviteWhy: "Sag ihr diesen Code persönlich oder am Telefon. Er gilt einmal, 24 Stunden lang.", inviteWait: "Warten, bis sie beitritt…", inviteNew: "Neuen Code erstellen",
  installTitle: "Leg sie zuerst auf deinen Home-Bildschirm", installSteps: ["Tippe in Safari auf Teilen.", "Wähle „Zum Home-Bildschirm“.", "Öffne Uns über das Symbol."],
  online: "online", typing: "schreibt…", connecting: "verbinden…", away: "", message: "Nachricht", send: "Senden", today: "Heute", yesterday: "Gestern", latest: "Zur letzten Nachricht",
  waiting: "Wartet", sent: "Gesendet", delivered: "Zugestellt", read: "Gelesen", empty: "Schreib die erste Nachricht.",
  settings: "Einstellungen", close: "Schließen", alerts: "Mitteilungen", alertsOn: "Auf diesem Handy an", alertsOff: "Du erfährst, wenn eine Nachricht kommt, auch wenn die App zu ist.", alertsBlocked: "Sie sind blockiert. Erlaube sie in den Einstellungen deines Handys.", alertsNone: "Dieser Browser kann dir nichts melden.", turnOn: "Einschalten", notNow: "Nicht jetzt",
  preview: "Nachricht in der Mitteilung zeigen", previewWhy: "Sie wird auf deinem Handy entschlüsselt. Schalte es aus, wenn man sie auf dem Sperrbildschirm nicht lesen soll.", showWords: "Meine 12 Wörter zeigen", hideWords: "Verbergen",
  fix: "Korrigieren", fixTitle: n => `${n} korrigieren`, sendFix: "Korrektur senden", cancel: "Abbrechen", fixedByMe: "Korrigiert", fixedByPeer: n => `${n} hat korrigiert`, fixPush: "Hat dich korrigiert",
  word: "Übersetzung", spanish: "Auf Spanisch", german: "Auf Deutsch", save: "Speichern", removeOwn: "Eure entfernen", inDict: "Im Wörterbuch", english: "auf Englisch", change: "Ändern", of: "von", or: "oder",
  forms: { p: "Präsens", i: "Indefinido", m: "Imperfecto", f: "Futur", c: "Konditional", s: "Subjuntivo", t: "Subjuntivo Imperfecto", v: "Imperativ", g: "Gerundio", a: "Partizip", n: "Infinitiv", P: "Plural", F: "weiblich", FP: "weiblich, Plural" },
  persons: { "1s": "ich", "2s": "du", "3s": "er/sie", "1p": "wir", "2p": "ihr", "3p": "sie" }, noMeaning: "Das Wörterbuch kennt es nicht.", ownWhy: "Wird für euch beide gespeichert und gilt vor dem Wörterbuch.",
  dictLoading: "Wörterbuch wird geladen…", dictFailed: "Das Wörterbuch konnte nicht geladen werden. Versuch es mit Internet.", dictTitle: "Wörterbuch", dictSource: "Wiktionary (CC BY-SA 4.0), über WikDict und kaikki.org. Eure eigenen Wörter werden verschlüsselt gespeichert, nur ihr seht sie.",
  photo: "Foto", audio: "Sprachnachricht", addPhotos: "Fotos hinzufügen", removePhoto: "Foto entfernen", photoFailed: "Dieses Foto lässt sich nicht öffnen.", record: "Sprachnachricht aufnehmen", recording: "Aufnahme", discard: "Aufnahme verwerfen", sendAudio: "Sprachnachricht senden",
  play: "Anhören", pause: "Pause", position: "Stelle in der Aufnahme", noFile: "Konnte nicht geladen werden. Tippe, um es noch einmal zu versuchen.", micBlocked: "Uns darf das Mikrofon nicht benutzen. Erlaube es in den Einstellungen deines Handys.",
  errors: { "wrong-setup": "Dieser Installationscode stimmt nicht.", "wrong-invite": "Dieser Code stimmt nicht oder ist abgelaufen. Bitte um einen neuen.", taken: "Diesen Chat gibt es schon.", "wrong-words": "Ein Wort stimmt nicht. Prüf, ob es alle 12 in der richtigen Reihenfolge sind.", unknown: "Zu diesen Wörtern gibt es keinen Chat.", "no-push": "Der Server kann noch keine Mitteilungen senden.", other: "Keine Verbindung. Versuch es noch einmal." },
};
export const deviceLang = globalThis.navigator?.language?.startsWith("de") ? "de" : "es";
export const texts = lang => (lang ?? deviceLang) === "de" ? de : es;
export const errorText = (t, e) => t.errors[e.message] ?? t.errors.other;
