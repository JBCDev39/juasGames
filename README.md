# Mind Games

A phone game with three modes: **Trivia** (48,000+ questions), **Would You Rather**, and **Truth or Dare**. You can play solo or pass-and-play with 2 people on one phone. It's an installable web app (PWA) that works offline once installed.

## Put it on your phone (GitHub Pages)
1. Create a new repository on GitHub (for example `mind-games`).
2. Upload **everything in this folder** (keep the `data/` and `icons/` folders as they are).
3. Repo **Settings → Pages → Branch: `main` / root → Save**.
4. After about a minute, open `https://<your-user>.github.io/mind-games/` in Chrome on your phone.
5. Chrome menu (⋮) → **Add to Home screen / Install app**.

Open it once while online. It then downloads all the questions in the background so it works offline.

## Updating
When you change any file:
1. In `sw.js`, bump `VERSION` (for example `mg-v3` → `mg-v4`).
2. In `app.js`, change `CHANGES.v` and the list of what's new.

Phones download the new version in the background and show a **"New version ready → Update"** card. After updating, a "What's new" card shows once (the same flow as JuasDex).

## Content files
- `data/trivia/*.json`: trivia questions, one file per category. Format: `{"q": question, "o": [options], "a": index of the correct option}`
- `data/wyr.json`: Would You Rather packs (11 packs). Format: `["option A", "option B"]`
- `data/tod.json`: Truth or Dare categories (8), each with `truth` and `dare` lists

To add your own questions, just add lines to these files.

## Credits / license
The trivia questions come from [OpenTriviaQA](https://github.com/uberspot/OpenTriviaQA) and are licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). They have been cleaned, deduplicated and recategorized for this app. The modified trivia data is shared under the same license.
