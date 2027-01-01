# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- "Baixar CSV" in the popup saves the ranking as a semicolon-separated UTF-8 file with a BOM, so it opens in Portuguese spreadsheets. Fields starting with `=`, `+`, `-` or `@` get an apostrophe so they are not run as formulas.
- The widget button in the popup says whether it will show or hide the widget, and is disabled outside a live stream.
- `npm test` runs the analyzer and CSV tests with Node's built-in test runner.

### Changed
- A topic counts once per comment, so one person repeating a word no longer inflates it.
- The ranking no longer repeats itself: "boa" and "noite" give way to "boa noite" when they almost always come together.
- Hashtags and mentions count only with their symbol.
- Memory stays bounded in long streams. The comment counter still shows the total.
- The build uses Vite 8 and CI runs on Node 24.

### Fixed
- Only videos with a live chat count as live. Any video used to be detected, because the player always carries the live badge and titles such as "Stayin' Alive" matched.
- The same text sent by different people counts once per message. Before, a chat full of "goal" counted it a single time.
- YouTube's own welcome message no longer enters the ranking.
- Going from one live to another, or reloading the chat, no longer freezes the ranking on the old chat.
- Hashtags and words with accents outside Portuguese are no longer cut (`#política` was counted as `#pol`).
- The time in the popup is the time of the analysis, not how long the popup has been open.
- Comments are no longer written to the browser console, and the badge color stays in its own tab.
- Replaced `innerHTML` string interpolation with safe DOM APIs (`textContent`/`createElement`) when rendering chat-derived topic labels in the widget and popup, closing an XSS vector where a malicious chat comment could inject markup into the ranking UI.
- Guarded `background.js`'s `updateBadge` handler against a missing `sender.tab`, which previously threw when a message arrived from a non-tab context.
- Removed duplicate `isCommentElement`/`extractCommentText`/`processExistingComments` method definitions in `content-script.js` that silently shadowed the earlier ones.
- Added `chrome.runtime.lastError` handling on `chrome.storage.local.set` calls instead of failing silently.
- Author names no longer enter the ranking from emoji-only, very short or paid sticker messages, which still count as comments.
- Laughter such as `kkkkkkkkk`, `hahahaha` or `rsrsrs` no longer enters the ranking.

### Changed
- Replaced the whole-document `MutationObserver` used to detect SPA navigation with `yt-navigate-finish`/`popstate` listeners, avoiding an expensive full-body observer.
- Added `aria-label`/`aria-expanded` attributes and `:focus-visible` styles to the widget's toggle controls for keyboard/screen-reader accessibility.
- `eslint.config.js` now scopes browser/extension globals to the extension files and Node globals to config files, instead of applying the Vite/React config to the whole repo.
