# UI Style Guide

Use this guide before adding or changing UI elements. It documents the design language that already exists in the app, where to reuse existing primitives, and how to keep classroom, builder, and admin surfaces feeling like one product.

## Design Goals

Head Start Coding should feel friendly, clear, and work-focused. The visual system is intentionally bright enough for students, but structured enough for teachers and admins working quickly during a live class.

- On tutor, Admin and Builder screens, keep primary workflows dense and scannable. Student screens are calm and follow [PRODUCT.md](PRODUCT.md). Avoid marketing-page layouts inside app surfaces.
- Prefer existing shared components and global classes before adding new styling.
- Use the brand purple for structure and navigation, and the brand amber for primary forward actions.
- Make code, lesson content, and live status the visual priority. Decoration should not compete with the workspace.
- Keep interaction states visible: hover, active, disabled, focus, loading, success, warning, and error.

## Current Theme

The global theme lives in [src/index.css](../src/index.css). New UI should use these CSS custom properties instead of hardcoded equivalents.

| Token | Use |
|---|---|
| `--colour-primary` | Brand purple; headers, selected tabs, secondary commands, key outlines |
| `--colour-primary-dark` | Purple hover/gradient depth |
| `--colour-secondary` | Brand amber; main forward action |
| `--colour-secondary-dark` | Amber hover/gradient depth |
| `--colour-action` / `-light` / `-dark` | Darker amber for filled buttons with white text (`btn-primary`, `btn-paused`); brand amber is only 2:1 against white |
| `--colour-text` | Default body text |
| `--colour-text-on-primary` | Text on purple surfaces |
| `--colour-text-on-secondary` | Text on amber surfaces |
| `--font-title` | Product names, page titles, compact headings |
| `--font-body` | UI labels, body text, controls |
| `--font-code` | Code, file names, generated IDs, URLs |
| `--ui-radius` | Standard 8px radius for buttons, panels, tabs, modals |
| `--ui-radius-sm` | Compact 6px radius for inputs and small controls |
| `--ui-border` | Default light border |
| `--ui-border-strong` | Stronger purple-tinted border |
| `--ui-surface` | White surface |
| `--ui-surface-soft` | Subtle page or panel tint |
| `--ui-surface-tint` | Purple-tinted selected/hover surface |
| `--ui-shadow` | Elevated overlays and modals |
| `--ui-shadow-soft` | Hover and low-elevation surfaces |
| `--ui-focus` | Accessible focus ring |
| `--ui-motion` | Default transition timing |

### Neutral ramp

| Token | Use |
|---|---|
| `--colour-muted` | Muted body/label text |
| `--colour-muted-soft` | Secondary muted text, placeholders, empty states |
| `--colour-ink-strong` | Emphasised dark text on light surfaces |
| `--ui-border-neutral` | Default grey divider or border |
| `--ui-border-neutral-strong` | Stronger grey border |
| `--ui-surface-neutral` | Subtle grey surface |
| `--ui-surface-neutral-sunk` | Recessed grey surface |

These hold the values the app was already typing by hand, so adopting them changes nothing on screen.

**Open decision:** `--ui-border` (purple-tinted `#e6e0f0`) and `--ui-border-neutral` (grey `#e5e7eb`) currently do the same job in different places, which is why panels do not always read as one product. Unifying them is a design decision rather than a refactor and has not been made.

### Status families

| Token | Use |
|---|---|
| `--colour-success` / `-edge` / `-text` / `-bg` | Pass, online, complete |
| `--colour-error` / `-edge` / `-text` / `-bg` | Fail, offline, destructive |
| `--colour-warning` / `-edge` / `-text` / `-bg` | Waiting, paused, attention needed |
| `--colour-info` / `-edge` / `-text` / `-bg` | Neutral preview and information states |

**Green and red are reserved for verdicts.** If an element is not reporting an outcome — pass/fail, online/offline, destructive — it must not use the success or error families. Decorative colour is fine, and should be drawn from anywhere but these two: multiple-choice quiz options are deliberately colour-coded by position, in blue, violet, cyan and pink, precisely so that a bright board can never be confused with a judged one. The palette they replaced took two of its four entries from the verdict families and used the same palette for the selected fill, which made a selected answer pixel-identical to a wrong one.

## Design Rules For Children

Agreed by Ryan on 25 Oct 2026 (Hub #214, #222). These rules are for anything a student sees, and for the tutor's live views. They are built from adult standards (WCAG 2.2, Apple and Android target sizes), scaled up, because research on children's UI is thin. Treat the numbers as house rules, not findings. When you touch a screen, move it towards these rules. Don't restyle whole areas in one sweep.

Tokens for the rules live in `:root` in [src/index.css](../src/index.css) (the "Design rules tokens" block).

| # | Rule | Token(s) |
|---|---|---|
| 1 | Spacing is a multiple of 4px, usually 8px. | `--space-1` … `--space-6` (4, 8, 12, 16, 24, 32) |
| 2 | Page gutter is at least 16px on phones and 24px on desktop. No card ever touches the window edge. | `--page-gutter`, `--page-gutter-wide` |
| 3 | Type scale: 0.875 / 1 / 1.25 / 1.5 / 2rem. Student body text is never below 1rem, and is 1.125rem for ages 7-9. | `--text-sm` … `--text-2xl`, `--text-student` |
| 4 | Use the existing families (`--font-title`, `--font-body`, `--font-code`) at two weights, 400 and 700. Body line height is 1.5. | |
| 5 | Contrast: text 4.5:1, large text and icons 3:1, the Show it big screen 7:1. Check dark-on-colour pairs as well as black on white. | |
| 6 | Use colour tokens, never hex values: one primary, one accent, four status families and a neutral ramp. No black tiles: a tile behind art is a deep tint of the primary, and a tile behind a glyph is the light tint. | `--ui-art-tile`, `--ui-surface-tint` |
| 7 | Status never relies on colour alone: always colour, an icon and a word. | status families |
| 8 | Targets are at least 44×44px, 56px for main student actions at ages 7-9, with 8px between neighbours. A row of targets shrinks to fit before it wraps out of sight. | `--target-min`, `--target-student` |
| 9 | One primary button per screen, radius 12px, a bold 1rem label, and visible pressed and focus states (3px ring). | `--radius-button`, `--focus-ring` |
| 10 | Cards have a 16px radius, 16-24px padding, one shadow level and one border colour. No cards inside cards. | `--radius-card`, `--ui-shadow-soft` |
| 11 | One icon set, sized on a 24px grid. Under-12s always get a word with the icon. | |
| 12 | Art sits behind or beside the UI, never under controls. Controls sit on a solid tinted surface. | |
| 13 | Motion is 150-250ms and eases out. Nothing loops on a working screen. Honour `prefers-reduced-motion` (see [motion-system.md](architecture/motion-system.md)). | `--motion-fast` |
| 14 | Copy for ages 7-9 uses sentences under 12 words. Buttons start with a verb ("Run code"). Jargon gets a tooltip. | |
| 15 | Confirm only destructive actions, in plain words, with the safe choice as the default. | |

The first fixes under these rules were the Station zoo review (Hub #213, 25 Oct 2026):
- The animal tray keeps one row at 1024px.
- Goal cards keep clear of the window edge.
- Glyph tiles are light, and art tiles are a deep purple, not black.
- The sort card says how many animals are in the wrong home, so its count matches the tray.

## Typography

- Use `var(--font-title)` only for product branding, major page titles, and compact panel headings.
- Use `var(--font-body)` for labels, body copy, buttons, table text, and form controls.
- Use `var(--font-code)` for code snippets, file names, generated IDs, URLs, task IDs, and fixed-width output.
- Keep headings proportional to their container. Small panels and cards should not use hero-sized type.
- Do not use negative letter spacing. Existing all-caps micro-labels use small positive letter spacing for table headers and badges.

## Layout

The app has three main UI modes:

| Surface | Pattern |
|---|---|
| Classroom | Full-height workspace with top bar, navigation, task content, editor/preview, and teacher live panels |
| Builder | Dense tool surface with panes, task editor sections, tabs, preview panels, and modals |
| Admin | Centered management shell with header, tab navigation, tables, forms, filters, and empty states |

General layout rules:

- Use full-height flex layouts for app workspaces.
- Use constrained centered content for admin pages (`maxWidth` around 1100px is the existing pattern).
- Use 8px to 16px gaps inside panels and toolbars; use 24px to 32px page padding for admin-level surfaces.
- Cards are for repeated items, selected choices, modal content, and framed tools. Do not nest decorative cards inside cards.
- Keep fixed-format controls stable with explicit width, height, min-width, or grid constraints so labels and hover states do not shift layout.
- Prefer responsive wrapping over overflow for action rows.

## Reusable UI Primitives

Check for these before creating a new element.

| Need | Reuse |
|---|---|
| Route or panel loading state | `LoadingScreen` in [src/app/components/LoadingScreen.jsx](../src/app/components/LoadingScreen.jsx) |
| Notification strip | `Banner` in [src/shared/Banner.jsx](../src/shared/Banner.jsx) |
| Admin section, table, cell, message, badge | [src/admin/AdminUi.jsx](../src/admin/AdminUi.jsx) |
| Code editor | `CodeEditor` in [src/shared/CodeEditor.jsx](../src/shared/CodeEditor.jsx) |
| Markdown editing/preview | `MarkdownFieldEditor` in [src/shared/MarkdownFieldEditor.jsx](../src/shared/MarkdownFieldEditor.jsx) |
| Split panes | `SplitPane` in [src/shared/SplitPane.jsx](../src/shared/SplitPane.jsx) |
| Asset browsing or picking | `AssetBrowser` in [src/shared](../src/shared) |
| Builder field wrappers and code tabs | `Field`, `CodeWorkspaceTabs`, `Modal` in [src/builder/components/task-editor/TaskEditorFields.jsx](../src/builder/components/task-editor/TaskEditorFields.jsx) |
| Teacher code tabs | `TeacherCodeTabs` in [src/app/components/TeacherCodeTabs.jsx](../src/app/components/TeacherCodeTabs.jsx) |
| Presence state | `PresenceBadge` in [src/app/components/PresenceBadge.jsx](../src/app/components/PresenceBadge.jsx) |
| Student editor header | `StudentEditorHeader` in [src/app/components/StudentEditorHeader.jsx](../src/app/components/StudentEditorHeader.jsx) |

If a new primitive is useful in more than one surface, put it in `src/shared/`. If it is admin-only, keep it in `src/admin/AdminUi.jsx`. If it is builder-only, place it near the builder editor modules and use the existing `te-` class namespace.

## Buttons

Global button behaviour is defined in [src/index.css](../src/index.css). Use these classes consistently:

| Class | Use |
|---|---|
| `btn-primary` | Main forward action on the current surface, such as Run, Start, Save, Create, Publish |
| `btn-secondary` | Important secondary action, especially purple actions in teacher/admin surfaces |
| `btn-ghost` | Low-emphasis action on purple or other dark coloured bars only. It is white text on a white wash, so it disappears on a light surface; the exception is inside a `.ui-popover` (always white), where `index.css` gives it dark, full-width, left-aligned rows (the phone bar's menu styles its own) |
| `btn-ghost-outline` | Low-emphasis action on white/light surfaces |
| `btn-danger` | Destructive or irreversible action, and Stop while something runs |
| `btn-success` | A completed outcome on the button itself, such as Saved |
| `btn-paused` | Existing animated paused-session state |

Guidelines:

- Every interactive command should be a real `button` unless it navigates to another route.
- Keep labels action-oriented: `Save`, `Run`, `Reset`, `Delete`, `Publish`.
- Use `disabled` for unavailable actions and keep the reason visible nearby when it is not obvious.
- Keep destructive actions red and separated from routine actions when possible.
- Do not create one-off button colours for normal commands.
- The `btn-*` classes set background and text colour with `!important`, so an inline `background` or `color` on them is silently ignored. To change a button's colour with its state, switch the class (for example `btn-primary` to `btn-danger`). For a selected option in a toggle group, set `aria-pressed`: `btn-ghost` and `btn-ghost-outline` style the pressed state.
- A button whose own class sets its full look (for example `te-secondary-btn`) should not also carry `btn-ghost`.

## Forms

Global `input`, `textarea`, and `select` styles already set borders, radius, focus ring, fonts, and select affordances.

- Use labels for every input. The builder's `Field` helper is the preferred local pattern.
- Use `te-input` and `te-select` inside builder task editor surfaces.
- Use `adminUiStyles.filterInput` for admin filters.
- Use `var(--font-code)` for file paths, lesson IDs, raw YAML/JSON, URLs, and code-like values.
- Use inline validation messages near the field, with red for blocking errors and muted text for helper copy.
- For binary settings, use checkboxes or toggles. For mutually exclusive modes, use tabs, radio cards, or segmented controls.

## Tabs And Segmented Controls

Use `.ui-tabs` and `.ui-tab` for tab-like switching. Use `.ui-tabs--editor` when the tabs attach to an editor or workspace panel.

- Set `role="tablist"` on the container and `role="tab"` plus `aria-selected` on tab buttons.
- Use `is-active` where state is managed by class names.
- Keep tab labels short. If labels are code-specific, add `ui-tab--code`.
- Use tabs for changing views within the same context, not for destructive commands.

## Panels, Popovers, And Modals

- Use `.ui-popover` for dropdown menus, floating send menus, and short contextual pickers.
- Use `.ui-collapsible` and `.ui-collapsible__header` for reusable collapsible panels.
- Builder-style full modals should reuse `.te-modal-backdrop`, `.te-modal`, `.te-modal__header`, `.te-modal__title`, and `.te-modal__body`.
- Generic modals put `className="ui-modal-backdrop"` plus `role="dialog"` and `aria-modal="true"` on the full-screen overlay; the class (not the role) applies the global modal styling: translucent backdrop, rounded card, purple first-child header, white Close button. Never put the class on the card itself, and never rely on `role="dialog"` for styling: windows, popovers, toasts and bubbles carry the role too and must keep their own white fill.
- Provide a labelled close button with `aria-label` or `title`.
- Keep modal headers purple when using the global dialog pattern, and reserve large modals for editor-like workflows.

## Tables, Lists, And Empty States

Admin tables should use `AdminTable`, `AdminCell`, `AdminMessage`, `AdminBadge`, and `AdminLessonIdPill` from [src/admin/AdminUi.jsx](../src/admin/AdminUi.jsx).

- Table headers use uppercase muted text with compact padding.
- Keep row actions compact and aligned to the right or in the final cell.
- Use `AdminMessage` for loading, empty, muted, and error states.
- Repeated classroom/student items should use compact cards only when each item has independent status or actions.

## Status, Feedback, And Notifications

Reuse existing status elements:

- `.status-dot`, `.status-dot--success`, `.status-dot--error`, `.status-dot--idle` for compact status.
- `.presence-badge` variants for student connection state.
- `.live-dot` for teacher live broadcast state.
- `CheckFeedbackBanner` for student check results.
- `TaskCheckResults` for builder check results.
- `TeacherPreviewBanner`, `TeacherSandboxBanner`, and `StudentStatusBanners` for live-session workflow state.

Recommendations:

- Use green only for success/pass/online.
- Use red only for error/fail/offline/destructive.
- Use amber for waiting, paused, sandbox warning, or "attention needed".
- Use blue for neutral preview/info states.
- Keep feedback text short and close to the thing it describes.

## The Logo

The Head Start Coding - LaunchPad logo (option F, Ryan 3 Dec 2026) is one component, `src/shared/brand/Logo.jsx`; never type the name as a text wordmark.

- `tone="purple"` on the purple bars and cards, `tone="light"` on white or grey pages (the loading screen, an ended share link).
- Bars use `compact="auto"`: the full logo on a PC, the compact one (company disc, divider, rocket) below 1180px, phone included. `TopBar` also goes compact while the full logo would cut the lesson title or the controls, and its one-row bar (student, tutor, presentation) shows the rocket alone (`compact="rocket"`) below 900px.
- A staff area's name goes after a divider with `LogoWithArea` ("Admin", "Lesson Builder", "Account").
- Its screen-reader name is `LOGO_NAME`, "Head Start Coding - LaunchPad"; tests find it with `getByRole('img', { name: LOGO_NAME })`.
- The tab icon is the F rocket (`src/assets/brand/rocket-icon.svg`, linked from `index.html`); a nudge adds a red dot (`nudgeAlert.js`).
- Use the artwork unaltered; add a size with `height`, never by editing the paths or pictures.

## Icons And Visual Affordances

The app currently uses inline SVGs in places such as `TaskEditorFields.jsx` and domain visuals in Scratch/Electronics. There is no icon library dependency in `package.json`.

- Do not add an icon dependency without confirmation.
- When adding a local icon, prefer an inline SVG helper next to the component if it is domain-specific.
- Use familiar symbols for compact actions where existing code already does so, and always provide `title` or `aria-label` for icon-only buttons.
- Do not use decorative images, gradients, or blobs in dense app surfaces.

## CSS Organization

Current CSS class namespaces:

| Prefix | Scope |
|---|---|
| `btn-` | Global button variants |
| `ui-` | Global primitives: tabs, popovers, collapsibles |
| `hsc-` | Branded shared app elements, currently loading |
| `sv-` | Student view extracted components |
| `act-` | Hosted activities (`src/activities/`): Binary bit tiles, the on-screen keyboard, the Mouse stage. Controls are at least 44px and honour `prefers-reduced-motion` |
| `te-` | Task editor and builder-style editor components |
| `teacher-` | Teacher view/session components |
| `presence-` | Student presence badges |

Guidelines:

- Put reusable app-wide classes in `src/index.css` with the `ui-` or component namespace.
- Keep local one-off layout styles inside the component only when they are not reusable.
- If a style starts being copied across files, promote it to a shared class or component.
- Avoid `!important` in new CSS unless overriding a legacy global rule. Existing globals use it heavily, so new shared styles should be tested in context.
- Prefer CSS variables over repeating hex values.

## Accessibility

- Use semantic HTML: `button`, `nav`, `main`, `section`, `table`, `label`, `input`, `select`.
- Add `aria-live="polite"` for loading or async status updates, following `LoadingScreen`.
- Dialogs need `role="dialog"` and `aria-modal="true"`.
- Tab controls need `role="tablist"`, `role="tab"`, and `aria-selected`.
- Icon-only controls need an accessible name.
- Maintain visible focus states through the global `--ui-focus` ring.
- Do not rely on colour alone; pair status colours with text, icons, dots, or labels.

## How To Add A UI Element

1. Identify the surface: classroom, builder, admin, shared, or lesson module.
2. Search for an existing component or class that already matches the need.
3. Reuse global tokens and button/tab/form primitives before adding CSS.
4. Place new shared primitives in `src/shared/`, admin primitives in `src/admin/AdminUi.jsx`, and builder-specific primitives near `src/builder/components/`.
5. Use the correct namespace for any new CSS.
6. Include all interaction states: default, hover, active/current, focus, disabled, loading, empty, success, warning, and error as relevant.
7. Check responsive behaviour at narrow widths; action rows should wrap cleanly and text should not overlap.
8. Add or update tests when behaviour changes.
9. Run `npm run docs:check` when docs or source files change, and `npm test` before handing work back.

## Recommendations

These are the current opportunities for consistency based on the existing UI:

- Promote repeated inline admin/button sizing styles into `AdminUi.jsx` helpers as admin panels continue to grow.
- Prefer `LoadingScreen` for all lazy route and panel loading states; avoid plain text loading messages.
- Use `.ui-tabs` for every tab/segmented control instead of local tab styling.
- Reuse `Banner` or existing workflow banners instead of creating new notification strips.
- Consolidate modal shells over time. Builder modals and generic `.ui-modal-backdrop` modals are both established; new modals should pick one intentionally.
- Keep future builder controls inside the `te-` namespace and reuse `Field`, `CodeWorkspaceTabs`, `te-input`, and `te-select`.
- Consider extracting a shared `Field` primitive if labelled field layouts are needed outside the builder.
