# Uns

A private chat for two people: an app for the home screen (PWA) and a small server that keeps the messages without being
able to read them.

- `src/crypto.js`: how messages are sealed, and what the 12 words and the invite are for
- `src/talk.js`, `src/api.js`, `src/store.js`: the conversation, kept whole on the phone and sent when there's internet
- `src/media.js`, `src/Media.jsx`: photos (made smaller, without their location) and voice messages
- `src/emoji.js`, `src/Emoji.jsx`: reactions, the emoji panel and the stickers the two share
- `src/sw.js`: opens without internet, and shows the notifications (the message is opened on the phone)
- `server/server.js`: the mailbox (Node, SQLite, web push)
- `src/words.js`: what each word of a message means, from `public/dict.json` (on the phone, never online) and their own words
- `dict/build.py`: builds `public/dict.json` from Wiktionary; how to run it and the sources are at its top

    npm install
    SETUP_CODE=prueba npm run server      # 127.0.0.1:8790, data in ./data
    npm run dev                           # http://localhost:5180; for notifications: npm run build && npx vite preview, then http://localhost:5180/uns/
    npm test

Deploy: a push to main publishes the app on GitHub Pages (acs176.github.io/uns/); `sh deploy/deploy.sh
https://acs176.github.io` puts the server on the VM. The app shares its origin with Spanish Buddy: what it keeps on the
phone is named `uns` so the two never mix.
