# Bok

[Open the phrasebook](https://tayhill1.github.io/bok/)

A pocket English–Croatian phrasebook for looking up a word, hearing it and showing it to someone across the counter.

- Search in English or Croatian. Accents are optional.
- Swap languages to change which translation is spoken.
- Tap a phrase to enlarge it and hear either language at normal or slow speed.
- Save phrases on the current device. Search and saved items stay in the browser.
- Open once with a connection and let the offline files finish caching. Reopen in the same browser or install it on your home screen.

Croatian pronunciation hints are approximations for English speakers. Speech uses a compatible device voice when available and a small offline speech engine otherwise. Device voices and pronunciation vary. Check critical medical or legal translations with a qualified interpreter.


## Audio and privacy

The built-in voice runs on your device. In Auto mode a browser may use an online speech service for the selected phrase. Choose **Settings → Voice → Offline** to use only the bundled synthesizer. Bok has no user accounts, analytics or search service. Bookmarks are local to the current browser and site. Clearing site data removes bookmarks and offline files.

## Editing the phrasebook

All interface code is plain HTML, CSS and JavaScript. Serve the repository root over HTTPS or a localhost web server. The service worker supports a GitHub Pages project subdirectory.

1. Edit `phrases.txt`. Topic headers use `@key|English|Croatian`. The entries below each header use `English|Croatian|pronunciation|optional search aliases`. Use distinct English labels to keep bookmark IDs unique.
2. With a recent Node.js release, run `node tools/check.mjs --generate` to regenerate `english.json` and exercise search and both voices. Run `node tools/check.mjs` for verification without changing files.
3. Bump the release in `sw.js` when any offline asset changes. Keep the asset list current. Commit the changes to the branch served by Pages.

## Sources and notices

- [DM Sans](https://github.com/googlefonts/dm-fonts) from [Fontsource](https://www.npmjs.com/package/@fontsource-variable/dm-sans/v/5.3.1) is bundled under the [SIL Open Font License](fonts/OFL.txt).
- The optional speech engine and dictionaries are [eSpeak NG](https://github.com/espeak-ng/espeak-ng) under the [GNU GPL v3](voice/COPYING.txt). The English phonetic hints were generated with the US English voice. The source code and build instructions for the speech engine are available in [Echogarden’s source fork](https://github.com/echogarden-project/espeak-ng/tree/fork) and the [Emscripten port](https://github.com/echogarden-project/espeak-ng-emscripten/tree/ea36b43595facf07f1c5dc487b9f0de3340c1b5e).
- To reproduce this project's language subset, install [@echogarden/espeak-ng-emscripten 0.3.5](https://www.npmjs.com/package/@echogarden/espeak-ng-emscripten/v/0.3.5) with `npm install --no-save --ignore-scripts @echogarden/espeak-ng-emscripten@0.3.5` and run `node tools/offline-voice.mjs`. The script retains English and Croatian dictionaries and shared phoneme tables, updates their byte offsets and preserves the compiled speech code.
