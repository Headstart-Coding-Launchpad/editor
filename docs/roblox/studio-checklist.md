# LaunchPad panel: Studio checklist

For `public/roblox/LaunchPad.lua`. The data it shares with the website is in
`docs/architecture/roblox-panel.md`; how to install it is in [install.html](../../public/roblox/install.html). Run this
in real Studio before children use it, with the website rules deployed and a tutor page open on a
Roblox lesson.

## Install and join

- [ ] Put the file in the Plugins Folder, restart Studio: a LaunchPad button, panel on the left.
- [ ] Note every pop-up Studio shows (internet, script adding).
- [ ] A made-up code says "That code isn't today's". With Wi-Fi off it says it can't reach LaunchPad.
- [ ] Join with today's code: you appear on the tutor's screen.
- [ ] Close and reopen Studio: code and name are filled in; Join gives the same row, not a second one.

## In class

- [ ] Build the start adds only the lesson folder. One Undo removes it; Redo brings it back.
- [ ] In a new Baseplate, a start with its own spawn leaves one spawn pad; Undo brings the default back.
- [ ] The sign's canvas size, the spawn's Duration and smooth surfaces are set on what was built.
- [ ] ••• then Build the start again: one folder, and Undo brings the old one back.
- [ ] Ticks, I've done it, Not finished yet, ✋ Help, I'm on it and Helped all show on both sides.
- [ ] Multiple choice: one tap says "Checking…", then the mark. After a miss another tap works; after
      "Correct!" none does.
- [ ] Short answer: Enter makes a new line; the tutor sees the words about 2 seconds after typing stops;
      Submit Answer; after a miss, changing the words brings the button back.
- [ ] A hint arriving while the child types in a short answer leaves the cursor where it was.
- [ ] A written hint tops the task within a few seconds and the tutor's window says "On their panel
      since"; Got it puts it away on both sides.
- [ ] Stuck? See a hint opens and shuts. A text slide shows its words.
- [ ] The introduction slide shows the lesson's title, level and description.
- [ ] The tutor awards a badge (the child's window, then Select for two): within a few seconds the
      "Coding moment" card slides in under the top bar, stays about 3 seconds and goes. Typing in a
      short answer carries on. Leave and join again: it does not come back.
- [ ] ••• then 🎖️ Coding moments lists it; when the tutor revokes it, it goes.
- [ ] The coding moments slide shows the child's own, then the class by badge with names; an award made
      while it is up appears.
- [ ] Set PANEL_VERSION to 1.1 in a copy: the "panel is old" screen shows after Join, its address can be
      selected and copied, and Carry on for now goes to the lesson.
- [ ] Tutor moves task, Pauses, unpauses: the panel follows within a few seconds.
- [ ] Press Play and Stop: no red text from LaunchPad, and the panel carries on. The Play checks are below.
- [ ] Wi-Fi off, tick a step, Wi-Fi on: banner shows, then the tick arrives.
- [ ] Leave the class open for over an hour: it still updates (sign-in renewal).
- [ ] Tutor removes the child: Join screen, and the row does not come back.
- [ ] End Session: "Class finished".

## Check my work and scripts (1.3)

- [ ] A task with a `check` says **Check my work**, not "I've done it"; press it before typing: the hint,
      amber, above the card. Change the script: the card goes blue.
- [ ] Leave a bracket off: "Line 5 has a typo…", with the right line. Put it right: "Correct!", the typed
      step ticks itself, and the button says ✓ Done.
- [ ] A script with unsaved edits is read as it is on screen, not as it was.
- [ ] Object checks: add a part, resize one with the handles, move one, change its colour, tick Anchored.
- [ ] Studio asks for no new permission; the script editor does not stutter while typing.
- [ ] The tutor's window shows the script about 2 s after typing stops, and follows the open tab. Open a
      script outside the lesson's folder: the tutor sees only "another script".
- [ ] A new task, then back: still "Correct!". Rejoin: the same.

## Point at a line (1.4)

- [ ] The tutor clicks a line: within a few seconds "Your tutor says: look here" tops the task with the right
      line, Show me is the only filled button, and the tutor's window says "On their panel".
- [ ] Show me, with the script shut, open and behind another tab: it comes to the front, scrolled to the
      line, with the cursor at its end and **nothing selected**. Type a letter: only that letter is added.
      Press Ctrl+Z: it goes.
- [ ] The same on a line with an emoji or an accent, and on a blank line.
- [ ] Studio asks for no new permission. Any red text in Output from LaunchPad?
- [ ] Add a line above: the card's number goes up, and so does the mark in the tutor's window.
- [ ] Change the line: a moment after the typing stops, "You changed that line", then it goes.
- [ ] Got it, Stop pointing, another line and the next task each put the card away.
- [ ] 👉 and 👍 are drawn.

## During Play (none of this can be checked outside Studio)

- [ ] Press Play (F5) on a Roblox task: the panel is not black. It shows the task, its steps and ticks, and
      "Press Stop to check your work." with no Help, Check my work or Show me.
- [ ] Have the tutor point at a line while the child is playing: the card appears in Play. Stop pointing:
      it goes. This shows the saved setting crosses into Play and the editing copy runs on.
- [ ] Only the fallback "You're playing. Press Stop to get back to your steps." means the setting does
      not cross over. An empty or black panel means Studio will not draw it there: note which.
- [ ] The same with Play Here and Run (F8), and in both the client and server views. No pop-up, no red text.
- [ ] Stop: the editing panel is as it was, and the child is still one row on the tutor's screen.
- [ ] With two Studio windows open, Play in one may show the other's task: note it.

## Look

- [ ] At 1366 x 768 the big button is visible without scrolling on a three-step task.
- [ ] The top bar fits "✋ Help requested" at the panel's narrowest; ✋, 💡, ✅, ▸ and ▾ are drawn.
- [ ] Titles are in Montserrat and words in Quicksand (not Roblox's usual font); bold is purple, inline
      code has a pale purple back and code boxes are coloured. No `<b>` or `<font` shows as text.
- [ ] A card's purple title bar sits flat on its white part, with round outer corners.
- [ ] Long bullets wrap under their own words, not under the dot.
- [ ] Long steps and code wrap; nothing is cut off; Studio's dark theme looks fine.
