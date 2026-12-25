# Bok

[Open Bok](https://tayhill1.github.io/bok/) · [Translate](https://tayhill1.github.io/bok/#translate) · [Banter](https://tayhill1.github.io/bok/#banter) · [Little words](https://tayhill1.github.io/bok/#little)

A pocket English–Croatian phrasebook and two-way translator. Look up a word, play it aloud or show it to someone across the counter.

- Search in English or Croatian. Accents are optional.
- Swap languages to change which translation is spoken.
- Tap a phrase to enlarge it and hear either language at normal or slow speed.
- Open **Banter** for informal phrases. Use **Little words** for prepositions, pronouns, connectors and short sentence starters. Tap a row for examples and usage notes where available.
- Save phrases on the current device. Search and saved items stay in the browser.
- Open once with a connection and let the offline files finish caching. Reopen in the same browser or install it on your home screen.

Croatian pronunciation hints are approximations for English speakers. Speech uses a compatible device voice when available and a small offline speech engine otherwise. Device voices and pronunciation vary. Check critical medical or legal translations with a qualified interpreter.

## Translate a sentence

1. Open **Translate** and choose the input language with the arrows at the top. Type up to 1,000 characters. On a keyboard, Enter translates and Shift+Enter adds a line break.
2. Tap **Translate**. A complete, unambiguous phrasebook match works immediately, with its pronunciation guide. For words with several meanings, such as *u* and *from*, tap a matching phrase to see its use in context. Other sentences use a local machine translation model. The button shows any download needed for that direction.
3. Use either speaker to hear that side. You can change playback speed, copy the result or swap the two languages. After a swap, **Original** identifies the text you entered.

Before going offline, open **Translate** in the browser or home-screen app you plan to use. Tap **Both** on Wi-Fi and wait for **Ready**. Both directions together need about 53 MB in addition to the phrasebook. Interrupted downloads resume from completed parts when you try again. **This tab only** means the browser cannot keep the files. You can remove just the language files from Settings.

Use a current browser with WebAssembly SIMD, Web Workers, DecompressionStream and Web Crypto. Offline use also needs service workers and cache storage. A browser can evict cached files if storage is low. Keep important phrases handy. Machine translation may miss slang, names, gender, context or an important distinction.

## Audio and privacy

The translator downloads static files from this site and processes text on your device. It keeps no translation history. Playback in Translate uses a local device voice or the bundled offline synthesizer. For saved and browsed phrasebook entries, Auto mode may use an online speech service for the selected phrase. Choose **Settings → Voice → Offline** to use only the bundled synthesizer. Bok has no user accounts, analytics or search service. Bookmarks are local to the current browser and site. Clearing site data removes bookmarks and offline files.

## Editing the phrasebook

All interface code is plain HTML, CSS and JavaScript. Serve the repository root over HTTPS or a localhost web server. The service worker supports a GitHub Pages project subdirectory.

1. Edit `phrases.txt`. Topic headers use `@key|English|Croatian`. The entries below each header use `English|Croatian|pronunciation|optional search aliases|optional usage note`. Use distinct English labels to keep bookmark IDs unique.
2. With a recent Node.js release, run `node tools/check.mjs --generate` to regenerate `english.json` and exercise search and both voices. Run `node tools/check.mjs` for verification without changing files.
3. Bump the release in `sw.js` when any offline asset changes. Keep the asset list current. Commit the changes to the branch served by Pages.

## Translation files

The packaged translator is ready to serve. Run `node tools/check-translation.mjs` with Node.js 22+ to verify each part and test both directions locally. No npm installation is needed for the tests.

To rebuild the optional language files, run `npm install --no-save --ignore-scripts @browsermt/bergamot-translator@0.4.9` and then `node tools/pack.mjs`. The script pins the upstream releases, builds a worker with a smaller memory workspace, and splits gzipped data into parts of at most 3 MB. It writes sizes and SHA-256 digests to `mt/files.mjs`. Review the new files and notices, run both checks and update the service worker release. Keep `mt/packs/` out of the initial offline download.

## Sources and notices

- The translation worker and WebAssembly engine are from [Bergamot](https://github.com/browsermt/bergamot-translator), distributed as [@browsermt/bergamot-translator 0.4.9](https://www.npmjs.com/package/@browsermt/bergamot-translator/v/0.4.9). [The packaging script](tools/pack.mjs) records the worker modifications. The translation models come from [Mozilla Translations](https://github.com/mozilla/translations) and its [model registry](https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/db/models.json). English to Croatian uses `en-hr`. Croatian to English uses the shared `hbs-en` model. See the [Mozilla Public License 2.0](mt/MPL-2.0.txt).
- [DM Sans](https://github.com/googlefonts/dm-fonts) from [Fontsource](https://www.npmjs.com/package/@fontsource-variable/dm-sans/v/5.3.1) is bundled under the [SIL Open Font License](fonts/OFL.txt).
- The optional speech engine and dictionaries are [eSpeak NG](https://github.com/espeak-ng/espeak-ng) under the [GNU GPL v3](voice/COPYING.txt). The English phonetic hints were generated with the US English voice. The source code and build instructions for the speech engine are available in [Echogarden’s source fork](https://github.com/echogarden-project/espeak-ng/tree/fork) and the [Emscripten port](https://github.com/echogarden-project/espeak-ng-emscripten/tree/ea36b43595facf07f1c5dc487b9f0de3340c1b5e).
- To reproduce this project's language subset, install [@echogarden/espeak-ng-emscripten 0.3.5](https://www.npmjs.com/package/@echogarden/espeak-ng-emscripten/v/0.3.5) with `npm install --no-save --ignore-scripts @echogarden/espeak-ng-emscripten@0.3.5` and run `node tools/offline-voice.mjs`. The script retains English and Croatian dictionaries and shared phoneme tables, updates their byte offsets and preserves the compiled speech code.
