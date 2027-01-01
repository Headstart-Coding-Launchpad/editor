# Stream Deck

A tutor's Stream Deck (15 keys) shows a live class, or a lesson being recorded, and presses the
buttons LaunchPad already has. Ryan approved the key layout on 31 December 2026. It adds nothing to
the classroom: every key calls the function a button on screen calls.

**Built so far:** LaunchPad's side (`src/app/deck/`), the linking screen, the database rules (**not
live yet**), the plugin (`stream-deck/`, **not yet tried on a real deck**) and a pretend deck for
testing. A Mute key for Meet is not ours: two keys are left free for his own.

## How it fits together

```text
tutor view / recording strip  --summary-->  decks/{tutorUid}/tabs/{tabId}  -->  deck
        same button handlers  <--command--  decks/{tutorUid}/commands/{id} <--  deck
```

- A deck is its own anonymous sign-in. The tutor links it: `decks/{tutorUid}/paired/{deckUid}`.
- **No deck linked means nothing is written and nothing more is loaded.** `DeckLink` listens to
  `paired` and `names`, and only for an admin account (other tutors come later).
- Each open class or recording is one entry under `tabs`. The deck follows the one with the newest
  `usedAt` (when he last clicked into it). No entry: the keys say OPEN LAUNCHPAD.
- The presentation window has no entry. The tutor view asks it inside the browser
  (`presentationLink.js`), because only that window has the work a Go Live shows. A presentation
  window with the tutor view closed therefore counts as no class.

## Names

First names only, "Maya 2" for a second Maya; the rules refuse a second word. A name is on `needs`
and `badge` and nowhere else, and never:

- while a lesson or a class is being recorded in any tab of this browser (the count stays). The strip holds a
  browser lock while it is open, so a window closed without Stop gives the names back after a minute or
  two (a reload is back well before that). **OBS may still be recording then:** LaunchPad cannot tell
- when `decks/{tutorUid}/names` is `false`
- after the class ends or the tab goes: the page deletes its entry, and Firebase does if the page
  cannot (`onDisconnect`, set before the first write)
- once everybody has been gone for 10 minutes

## The summary (`tabs/{tabId}`)

| Field | Class | Recording |
|-------|-------|-----------|
| `kind`, `usedAt` | `class` | `recording` |
| `task` | `{ number, of, startedAt?, endsAt? }` (times when the task has minutes) | `{ number, of, kind }` |
| `rec` | `{ state }`, `off` or `on` (a lesson is being recorded). With OBS linked, the class's own, as beside, and `obs`, `canPause` ([below](#recording-the-class)) | `{ state, since }`, or `{ state: 'paused', ms }` |
| `last` | the answer to the last press: `{ id, ok, say }` | same |

Class only: `state`, `next` and `back` (task numbers, left out when there is nowhere to go),
`counts` (`here`, `done`, `away`, `needs`, `badges`, `hasCheck`), `needs` `{ ref, name }`, `badge`
`{ ref, title, name }`, `countdownEndsAt`, `live` (`off`, `on`, `child`, `noWindow`), `asking`
(`mustSee`). Recording only: `line`, `then` (`line`, `task`, `end`: what the big key does), `take`,
`cuts`, `canPause`, `busy`, `obs`. Every time is server time, so the deck runs its own clocks.

### Recording the class

Only with OBS linked ([class-recording.md](class-recording.md)). `obs` is `on`, or `problem` (CHECK
OBS). Paused, `rec` says why without a new field: with `since` he paused it himself (the key flashes after
two minutes), without it is their go, and with `canPause` false a child's work is up and no press starts
it.

## The commands (`commands/{id}`)

`{ from, tab, do, seen?, at }`, written once by the deck, taken away by the tab it names. `seen` is
the face the press was meant for; if that has changed, nothing happens. A press more than 3 seconds
old answers TOO LATE. The deck stamps `at` as it sends, so it does not send at all a press it cannot
get there within 3 seconds of the finger.

| `do` | `seen` | Same as |
|------|--------|---------|
| `task.next`, `task.back` | task number; `4 mustSee` to go past a must-see task | moving the class; the presentation window's Next and Prev while it is live |
| `needs.next` | | (shows the next child on the key) |
| `badges.open`, `badges.close`, `badges.award`, `badges.notNow` | the badge's `ref` | Award in Badge suggestions; Not now only skips it on the deck |
| `countdown.start` (2 minutes), `countdown.add` (1 minute), `countdown.clear` | | Class countdown |
| `live.start`, `live.stop` | | the presentation window's Go Live and Stop Live |
| `nudge` | | Nudge students who are away |
| `rec.start`, `rec.pause`, `rec.resume`, `rec.stop`, `go` | | the recording strip's buttons; in a class (no `rec.stop`) Start Session or Record, Pause, Record again or Record demo, Your go |
| `line.next`, `line.back` | `task:line` | the strip's Next line and back |
| `task.next` (recording) | `task:line` | the filmed lesson's own Next |
| `restart` | task number | Restart task |

Two presses in a row are safe: Next task turns green for a second before it works, and a new badge
cannot be awarded in its first second. Ending the class is not a command. An award from the deck
heeds Announce being unticked for that suggestion on screen.

Every press is answered in `last`, unless its tab goes first: STOP ends the recording and its entry
with it. So a deck waiting for an answer from a tab that is no longer there stops waiting and says
nothing. The presentation window says at once that it heard a press and answers when it has finished
(up to 10 seconds), so slow wifi is never taken for a window that is not open. The deck says NO ANSWER
only after 15 seconds, longer than all of that.

## Linking

The deck writes `deckPairing/{code}` (`XXXX-XXXX`, no I, O, 0 or 1; `{ deckUid, createdAt }`), good for
5 minutes, and shows it. The tutor types it into the Stream Deck card at the top of Admin → Accounts
(`src/admin/StreamDeckCard.jsx`, `linking.js`). In one write LaunchPad sets `ownerUid` on the code and
adds `paired/{deckUid}`: the rules refuse both for a code that is wrong, taken or has run out. The deck
reads whose it is (and looks once more before giving up a code that is running out), deletes the code and listens to its own `paired/{deckUid}`; when that goes (Unlink)
it clears its keys and shows a new code. The linked card also has "First names on keys" (`names`). Unlink removes every
deck of that tutor.

## The plugin (`stream-deck/`)

Built with Elgato's official kit, with a `package.json` of its own: the web app gets no new packages.

- **Every key is an action of its own** in Stream Deck's list (`src/keys.js`): Task, Done, Needs you, Go
  Live, Recording: stop and so on. He drags each to any key, on any size of deck, in any profile or
  folder, and leaves out what he does not want. Nothing depends on where a key is, but for the link code
  and OPEN LAUNCHPAD: those show on the middle key if it is one of ours, or else on the first that is.
- **A key does what its name says, on any profile.** A class key works on the live class and a
  recording key on the lesson being recorded, each on the one of its kind he clicked into last, so he
  can keep a class profile and a recording profile and switch between them himself. A key is dark when
  nothing of its kind is open. If that leaves every key he can see dark, the key that shows messages
  says NO CLASS OPEN or NO RECORDING OPEN.
- **Keys that change together** look at what LaunchPad says, not at each other. The Badges key shows
  whose badge it is once pressed, and only then do Award badge and Badge: not now light up, wherever
  they are. Without an Award badge key the deck can only look at badges. Countdown is one key (start,
  add a minute, hold to clear), so is Record / Pause / Carry on, and Next line turns into Next task and
  THE END by itself.
- **A dark key has its name on it in the app's window**, not on the deck, so he can see what he is moving.
- **No profiles are bundled.** A profile file can only be exported from Elgato's app, and its format is
  not documented, so none is made by hand: he lays the keys out once. Exported from his app, those profiles
  can then be packaged with the plugin. Keys 2 and 3 of the bottom row are free in both.
- **It talks to Firebase only:** the sign-in service and the Realtime Database, over HTTPS (`database.js`).
  A press that has not arrived in 3 seconds is dropped, never saved up.
- **What it keeps:** its anonymous sign-in's refresh token and the tutor's uid, in Elgato's global
  settings. No password. Names are in memory only and never in its log.
- **When the line drops** the keys stay as they are for 10 seconds, then clear and say CAN'T REACH
  LAUNCHPAD until it is back. A line that dies in silence is noticed within 45 seconds; waking the PC
  checks at once. No internet never unlinks it.
- If Firebase ever forgets the sign-in (old anonymous users cleaned up), the deck shows a new code
  while LaunchPad still says Linked: press Unlink there, then type the code.

**Making a new version:** raise `Version` in the manifest. In `stream-deck/`, with
`VITE_FIREBASE_API_KEY` and `VITE_FIREBASE_DATABASE_URL` set as for the website's build, run
`npm run release`. It leaves `dist/com.headstartcoding.launchpad.streamDeckPlugin`: double-click to
install or update. Plain `npm run build` makes the emulators' version for the tests, in `build/`, which
is never packaged.

**Setting up a deck** (needs the rules and the branch live, and Stream Deck 7.1 or later):

1. Double-click the `.streamDeckPlugin` file and press Install.
2. In the Stream Deck app, make two profiles (say Class and Recording) and drag the keys under
   LaunchPad onto each. The approved layout, matching keys in the same positions:

   Class:

   | | | | | |
   |---|---|---|---|---|
   | Task | Done | Needs you | Badges | Class recording: pause, record |
   | Countdown | Nudge | Go Live | Award badge | Class recording: start, your go |
   | Back task | *his own* | *his own* | Badge: not now | Next task |

   The two class recording keys came later (version 1.1, 31 December 2026): Ryan approved the keys, not
   their places. The second is always the next press: START class, YOUR GO, GO LIVE, or RECORD.

   Recording (each name starts "Recording:"):

   | | | | | |
   |---|---|---|---|---|
   | time | task | line | take | OBS problem |
   | stop | | restart task | | your go |
   | record, pause | *his own* | *his own* | back line | next line |
3. The middle key shows a code, on whichever profile is up. In LaunchPad, open Admin → Accounts, type it into the Stream Deck card
   and press Link. The deck says OPEN LAUNCHPAD until a class or a recording is open.

## Trying it

`npm run test:class -- deck.class` links a deck, then runs a class and a recording from it, with the
pretend deck (`dev/pretend-deck/`, served by the dev server only) or, with `DECK=plugin`, the plugin
itself (`docs/TESTING.md`). Both run the same `stream-deck/src/`.
