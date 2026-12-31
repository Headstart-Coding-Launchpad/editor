# Stream Deck

A tutor's Stream Deck (15 keys) shows a live class, or a lesson being recorded, and presses the
buttons LaunchPad already has. Ryan approved the key layout on 31 December 2026. It adds nothing to
the classroom: every key calls the function a button on screen calls.

**Built so far:** LaunchPad's side (`src/app/deck/`), the linking screen, the database rules (**not
live yet**) and a pretend deck for testing. **Not built:** the real Elgato plugin, recording a live
class. A Mute key would be the plugin's own business; LaunchPad does not know about his microphone.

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

- while a lesson is being recorded in any tab of this browser (the count stays). The strip holds a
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
| `rec` | `{ state }`, `off` or `on` (a lesson is being recorded) | `{ state, since }`, or `{ state: 'paused', ms }` |
| `last` | the answer to the last press: `{ id, ok, say }` | same |

Class only: `state`, `next` and `back` (task numbers, left out when there is nowhere to go),
`counts` (`here`, `done`, `away`, `needs`, `badges`, `hasCheck`), `needs` `{ ref, name }`, `badge`
`{ ref, title, name }`, `countdownEndsAt`, `live` (`off`, `on`, `child`, `noWindow`), `asking`
(`mustSee`). Recording only: `line`, `then` (`line`, `task`, `end`: what the big key does), `take`,
`cuts`, `canPause`, `busy`, `obs`. Every time is server time, so the deck runs its own clocks.

## The commands (`commands/{id}`)

`{ from, tab, do, seen?, at }`, written once by the deck, taken away by the tab it names. `seen` is
the face the press was meant for; if that has changed, nothing happens. A press more than 3 seconds
old answers TOO LATE.

| `do` | `seen` | Same as |
|------|--------|---------|
| `task.next`, `task.back` | task number; `4 mustSee` to go past a must-see task | moving the class; the presentation window's Next and Prev while it is live |
| `needs.next` | | (shows the next child on the key) |
| `badges.open`, `badges.close`, `badges.award`, `badges.notNow` | the badge's `ref` | Award in Badge suggestions; Not now only skips it on the deck |
| `countdown.start` (2 minutes), `countdown.add` (1 minute), `countdown.clear` | | Class countdown |
| `live.start`, `live.stop` | | the presentation window's Go Live and Stop Live |
| `nudge` | | Nudge students who are away |
| `rec.start`, `rec.pause`, `rec.resume`, `rec.stop`, `go` | | the recording strip's buttons |
| `line.next`, `line.back` | `task:line` | the strip's Next line and back |
| `task.next` (recording) | `task:line` | the filmed lesson's own Next |
| `restart` | task number | Restart task |

Two presses in a row are safe: Next task turns green for a second before it works, and a new badge
cannot be awarded in its first second. Ending the class is not a command. An award from the deck
heeds Announce being unticked for that suggestion on screen.

Every press is answered in `last`, unless its tab goes first: STOP ends the recording and its entry
with it. So a deck waiting for an answer from a tab that is no longer there stops waiting and says
nothing. The presentation window says at once that it heard a press and answers when it has finished
(up to 10 seconds), so slow wifi is never taken for a window that is not open.

## Linking

The deck writes `deckPairing/{code}` (`XXXX-XXXX`, no I, O, 0 or 1; `{ deckUid, createdAt }`), good for
5 minutes, and shows it. The tutor types it into the Stream Deck card at the top of Admin → Accounts
(`src/admin/StreamDeckCard.jsx`, `linking.js`). In one write LaunchPad sets `ownerUid` on the code and
adds `paired/{deckUid}`: the rules refuse both for a code that is wrong, taken or has run out. The deck
reads whose it is, deletes the code and listens to its own `paired/{deckUid}`; when that goes (Unlink)
it shows a new code. The linked card also has "First names on keys" (`names`). Unlink removes every
deck of that tutor.

## Trying it

`npm run test:class -- deck.class` links the pretend deck, then runs a class and a recording from it
(`dev/pretend-deck/`, served by the dev server only; `docs/TESTING.md`). `faces.js` there is the
approved layout as a pure function, for the plugin to start from.
