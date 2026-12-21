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
  errors: { "wrong-setup": "Dieser Installationscode stimmt nicht.", "wrong-invite": "Dieser Code stimmt nicht oder ist abgelaufen. Bitte um einen neuen.", taken: "Diesen Chat gibt es schon.", "wrong-words": "Ein Wort stimmt nicht. Prüf, ob es alle 12 in der richtigen Reihenfolge sind.", unknown: "Zu diesen Wörtern gibt es keinen Chat.", "no-push": "Der Server kann noch keine Mitteilungen senden.", other: "Keine Verbindung. Versuch es noch einmal." },
};
export const deviceLang = globalThis.navigator?.language?.startsWith("de") ? "de" : "es";
export const texts = lang => (lang ?? deviceLang) === "de" ? de : es;
export const errorText = (t, e) => t.errors[e.message] ?? t.errors.other;
