# Eglise application UI guidelines

**Status:** Approved baseline for the Phase 1 frontend prototype and subsequent application work.

## Intent

Eglise should feel calm, grounded, and trustworthy without becoming beige or visually flat. Calm comes from clear hierarchy, generous breathing room, and limited simultaneous emphasis—not from removing colour.

The public stakeholder site is editorial. The application shares its warmth and considered tone, but is a practical administration workspace: it prioritises legibility, data entry, feedback, and quick scanning.

## Product constraints

- **Editorial minimalism:** Use calm hierarchy, purposeful whitespace, restrained colour, and a small number of clearly grouped actions. Minimalism must make work easier to scan; it must never hide essential context, validation, or recovery actions.
- **Desktop workspace baseline:** At viewport widths of 960px and below, show the desktop-required notice instead of application workflows. At 961px and above, restore the existing workspace without clearing in-progress work. Keep the notice readable on ordinary phones and tablets.
- **Unreliable-network baseline:** Assume some staff will work with slow, intermittent, or expensive connections. Keep pages and assets lightweight, avoid unnecessary remote dependencies and large media, make loading and retry states clear, and never make animation or a permanently available connection the only way to complete or understand a task.

## Foundations

### Colour tokens

Use semantic tokens rather than applying brand colours directly to arbitrary UI elements.

| Token            | Value     | Use                                                                           |
| ---------------- | --------- | ----------------------------------------------------------------------------- |
| `canvas`         | `#F7F3EA` | Main application background.                                                  |
| `surface`        | `#EEE8DA` | Quiet grouped areas and selected low-emphasis surfaces.                       |
| `surface-raised` | `#FBF9F2` | Forms, menus, dialogs, and table surfaces.                                    |
| `text-primary`   | `#24271F` | Primary text and icons.                                                       |
| `text-secondary` | `#62695A` | Supporting text and metadata.                                                 |
| `border`         | `#D7D0BF` | Dividers and default component borders.                                       |
| `primary`        | `#31543B` | Primary actions, active navigation, and key selection.                        |
| `primary-hover`  | `#203C2A` | Hover and pressed primary actions.                                            |
| `accent-warm`    | `#B86345` | Human warmth, important non-error emphasis, and carefully limited highlights. |
| `warning`        | `#C89132` | Pending decisions and caution states.                                         |
| `info`           | `#3F6275` | Informational states and neutral guidance.                                    |
| `success`        | `#5D7B49` | Confirmed and successful outcomes.                                            |
| `danger`         | `#A84535` | Errors and destructive actions.                                               |

Use `primary`, `warning`, `info`, `success`, and `danger` for meaning, not decoration. Never rely on colour alone to convey a status; pair it with a label, icon, or concise text. Keep body text on `canvas` or `surface-raised` in `text-primary` or another tested accessible colour.

### Typography

Use the existing system-first type stack so the prototype does not depend on remote font delivery:

```css
--font-ui: "Avenir Next", Avenir, "Segoe UI", sans-serif;
--font-display:
  "Iowan Old Style", "Palatino Linotype", "Book Antiqua", Georgia, serif;
```

- **Target UI font:** Avenir Next. Use it for navigation, forms, tables, buttons, feedback, and all data-bearing surfaces. Avenir, Segoe UI, and the system sans-serif are intentional fallbacks.
- Monetary amounts use the Mid-Week service report’s display typeface at regular weight (400). Apply the shared `.money-value` style to totals, line items, and amount inputs across roles.
- **Target display font:** Iowan Old Style. Use it for page titles, occasional section headings, KPI figures, and monetary amounts. Palatino, Book Antiqua, and Georgia are intentional fallbacks.
- Do not use the display face for labels, controls, dense lists, or data tables.
- Default body size is 16px (`--text-base`) with a comfortable line height.
- Standardised type scale tokens in `app.css`:
  - `--text-xs` (`12px`): secondary metadata, table column captions, and compact badges.
  - `--text-sm` (`14px`): compact data table body cells, compact toolbar inputs, and `EgliseSelect` triggers/options.
  - `--text-base` (`16px`): standard body copy and full-page form controls.
  - `--text-lg` (`18px`): panel/card subheadings.
  - `--text-xl` (`22px`): section titles.
  - `--text-kpi` (`28px`): KPI summary figures in `--font-display`.
- Compact data tables use `padding: 9px 14px`, `font-size: var(--text-sm)` on body rows, single-line ellipsis truncation on desktop, and a `13px 16px` toolbar strip separated by `1px solid #e6e0d2`.
- Use clear weight and size changes before adding extra colour or letter spacing. Avoid all-caps for paragraphs and primary actions.
- Use balanced wrapping (`text-wrap: pretty`) for ordinary reading copy. Dense controls, navigation, table cells, breadcrumbs, and compact pilot context use `text-wrap-style: auto`; keep existing single-line ellipsis patterns intact.

### Layout, shape, and motion

- Use an 8px spacing rhythm. Common gaps: 8, 16, 24, 32, and 48px.
- Reserve the document’s vertical scrollbar space so headings, forms, and tables stay aligned when a page grows or shrinks.
- Use 8px radius for controls and 12px for panels/dialogs. Avoid oversized rounded cards.
- Prefer borders and restrained surface changes over heavy shadows. If a shadow is needed, keep it soft and reserved for menus and dialogs.
- Keep desktop administration dense enough to scan; keep touch targets at least 44px tall or wide on phone/tablet interfaces.
- Respect `prefers-reduced-motion`. Animation is optional feedback, never the only way to understand a state change.

### Background illustration

The application may use a temporary, very faint line illustration behind the admin shell: a church silhouette combined with leaves and open hands. It should give the product a gentle pastoral character while remaining secondary to the work surface.

- Use a single-colour vector treatment based on `primary` or `accent-warm`, at low opacity (normally 4–8%). It should remain visible at a glance without competing with text or controls.
- Place it in the shell background or a broad empty page area—not behind dense forms, tables, menus, dialogs, validation messages, or primary actions.
- It must be decorative: no essential information, no interactive behaviour, and no accessibility dependency. Hide it from assistive technology.
- Keep the artwork responsive and cropped deliberately rather than stretching it. Remove or further reduce it on narrow screens when it interferes with content.
- This is a temporary brand motif. The church’s approved emblem will replace it later; isolate the artwork behind a single token or asset reference so that swap is straightforward.

## Admin shell

The admin shell is a Phase 1 deliverable.

- The active workspace is **People & Membership**.
- Attendance, Reports, Welfare, Bible Study, Care School, Resources, and Announcements can be visible as muted future areas to demonstrate the intended information architecture.
- Group sidebar areas with quiet, non-interactive labels: Essentials; Care & formation; Communication & resources. Hide those labels in the collapsed rail without reserving their vertical space.
- A muted area is intentionally unavailable in the pilot: show its icon and name with restrained contrast, keep it non-navigable, and expose a concise assistive description such as “Not part of this pilot”. Do not add visible status copy to every row.
- Do not add fake charts, dummy completion percentages, inactive forms, or decorative dashboard metrics to future areas.
- Do not make a muted area look like an access failure. It is intentional product scope, not a permissions error.

## Component rules

### Buttons

- Use one obvious primary action per view. It uses `primary` with light text; hover and pressed states use `primary-hover`.
- Secondary actions are quiet: outlined or text buttons with a clear hover/focus treatment.
- Reusable button components own their `primary`, `secondary`, and `danger` variants through semantic tokens. A route may control a button's placement or width, but must not define a reusable button's core colour, border, or interaction states.
- Destructive actions use `danger` only when the action is genuinely destructive; require confirmation when the consequence is material.
- Label actions with verbs: “Add person”, “Review import”, “Save membership record”. Avoid vague labels such as “Submit” or “Continue” when a clearer verb exists.
- A disabled button explains why it is unavailable when that reason is not already clear nearby.

### Inputs, text areas, selects, and dropdowns

- Every field has a persistent visible label. Placeholder text is an example or hint, never the only label.
- Use 16px input text, a minimum 44px control height, visible focus rings, and high-contrast text.
- Use the warm accent for focused fields and native selection controls. Keep invalid fields in
  the danger colour and let forced-colour modes use the system highlight.
- Text areas are fixed-size controls. Do not offer a resize handle; set their intended height for the workflow and let longer entered text scroll within the field.
- The desktop People directory filter panel is the approved dense exception: it may use 14px labels
  and controls with a 40px minimum height. At 960px and below, it returns to 16px and 44px.
  Reserve the 2px control border in both default and focus states so focus does not move adjacent
  content.
- Show help text before an error when it prevents a likely mistake; put the specific error directly beneath the affected field.
- Preserve entered values after validation errors. Never clear a form as feedback.
- Selects and custom dropdowns must support keyboard operation, Escape to close, a visible selected value, and a focus return path. Use the shared `EgliseSelect` for dropdowns and `EgliseDatePicker` for calendar fields on mobile and desktop; do not substitute browser-native selects or date inputs. Floating dropdowns must stay clear of persistent navigation.
- Date fields use the shared `EgliseDatePicker`: an editable `DD/MM/YYYY` text input paired with an app-native calendar. Its month and year headings open internal month and decade-year grids; do not use native date inputs or select controls inside this pattern. Keep local format/date validation visible, support keyboard and outside-close behaviour, return focus after a date selection, and disable dates after today unless a future-date workflow is explicitly approved.
- For sensitive fields such as date of birth, explain the purpose and surface only the minimum necessary information. Ordinary people views must not reveal DOB.

### Tables, directory lists, and search

- Optimise for scanability: stable columns, clear headings, generous row height, and a distinct hover/focus state.
- On desktop, distribute the visible columns evenly across the table. Keep row actions inside the
  column they describe so an empty action track never distorts the data grid. On phones, preserve
  the labelled stacked table pattern instead of forcing desktop column widths into a narrow view.
- On desktop, the People directory may use approximately 8px vertical table-cell padding and a
  document-scrolling sticky table header. Do not create a nested directory scroll area for this.
- Keep the People directory practical rather than card-heavy. On narrow screens, change to a labelled stacked list instead of forcing a horizontally cramped table.
- Give the Welfare register, completed Attendance events, Reports event list, and desktop Feedback inbox one bordered surface per table. Put pagination inside the surface with a single divider above it. For a row that opens an event or conversation, use a keyboard-focusable subject link. Its hit area can cover the row when the row has no other controls.
- On a desktop register with available height, keep its pagination footer directly below the final visible row. Let tall tables scroll inside their surface with the footer outside that scroll area. Retain normal document flow on phones and short viewports unless the register is explicitly designed as a bounded workspace.
- Use normal weight for row titles. For rows that open a detail view, hover deepens and underlines the title while the row surface stays steady. Keep a visible keyboard focus indicator and give independent row actions their own accessible icon buttons.
- Fit the desktop Welfare, Reports, and Feedback registers to the viewport when there is room. Keep period filters, controls and pagination outside the scrolling table body. Use opaque column headings inside the scroll container and let the full page scroll on phones and short windows.
- Show empty, loading, no-results, and error states with one plain explanation and a relevant next action. Let the empty Feedback inbox fill the remaining workspace space.
- On phones, give pagination the full register width. Keep 44px controls and group the page number and record range in a compact summary.
- Possible duplicates are a review state, not an automatic merge. Shared phone numbers are valid and must not be represented as errors.

### Status, badges, and validation

- Use short, plain-language labels: “Member”, “Needs review”, “Import ready”.
- A badge supplements context; it does not replace an explanation where the decision has consequences.
- Keep warning, error, success, and information treatment consistent: icon, label, concise message, then an action where appropriate.

### Toasts, banners, dialogs, and confirmations

- Use a toast for a completed, low-risk action that does not require a decision, for example “Person saved”. It must not be the only confirmation of an important outcome.
- Use an inline validation message for form errors and an in-context banner for a persistent condition, such as the shared-pilot-account limitation.
- Use a dialog only for a decision that interrupts the current task: destructive changes, import confirmation, or leaving unsaved work. Give it a specific title, consequence, and clear cancel/confirm actions.
- Do not use toasts for errors that require user action; keep those visible until resolved.

### Settings pages

- Settings are a page canvas, not a collection of oversized cards. A category starts with its own
  eyebrow, heading, and concise explanation; use spacing to separate its settings groups, adding a
  divider only when the content would otherwise be difficult to scan.
- Do not wrap a whole settings category in a panel merely to create visual grouping. Reserve raised
  surfaces for a form result, a role guide, a table empty state, or another locally grouped detail.
- Keep reference information that affects a choice visible beside that choice. Do not collapse a
  role guide, policy summary, or comparable decision aid unless the page would otherwise become
  impractical to scan.
- Make settings content wide enough for its task. Data and filters may use the normal workspace
  width; reading-only account copy should retain a readable text measure.

### Navigation and responsive behaviour

- Navigation must show the current workspace and make the active state clear without colour alone.
- In the sidebar, use a small `accent-warm` dot plus modest type weight for the active item; do not turn ordinary navigation into a card or filled row.
- At desktop widths, the sidebar is 248px expanded and 72px collapsed. At 960px and below, remove the desktop rail completely; never leave it beside a narrow workspace.
- Feedback has its own page at `/feedback`. Link to its inbox from the desktop sidebar, mobile top bar, and drawer. Selecting a desktop inbox row opens its conversation in a right-hand drawer. Return readers to the same inbox filter and page when they close it. On phones, give the conversation the full workspace width. Keep new feedback on a dedicated compose view. Show the unread-thread count above zero, cap the visible badge at 9+, and expose the full count to assistive technology.
- At 960px and below, the top bar identifies the church and workspace. Put the single Feedback link at the top right. Give the bottom bar equal slots for Home, Settings (when permitted), and Menu in that order. Mark Menu active when the current page belongs to a destination reached through the Menu drawer so the active location remains clear. Do not add a shell-level Back action: forms keep their step-specific Back controls and explicit Cancel destination, breadcrumbs retain in-workspace context, and browser history remains browser-controlled.
- Menu opens a full-width bottom drawer with the church name, Navigate, and close control on one line. Keep the grouped destinations and one labelled Feedback row in the scrollable area, with Log out pinned above the safe area. Drawer links need a 48px touch target. At 380px and wider, short links can share a row. People & Membership and links whose text would wrap in half a row span the full row.
- Support backdrop click, Escape, reduced motion, focus return, scroll locking, and closing above 960px. Keep quick navigation mounted for focus return and reserve its safe-area height so forms remain unobscured.
- Treat 960px as the responsive composition breakpoint. When the shell becomes mobile, route layouts, tables, forms, and actions must also change into their mobile composition rather than waiting for a narrower viewport.
- On phone widths, use flat, divider-led record lists and locally grouped form sections before introducing stacked card grids. Primary actions span the available width when they conclude a task; keep safe-area insets clear for sticky chrome and sheets.
- Use breadcrumbs for in-workspace navigation beyond the primary sidebar. Place a compact single-line quiet inline trail flush with the page title using linked ancestors and muted chevron separators on desktop, with a subtle left arrow for a single parent. On phones at 960px and below, collapse multi-level trails to a single 44px touch-friendly back link to the immediate parent so long names stay legible. Underline links on hover and give keyboard focus a visible outline. Use the page title for the current location.
- The People workflow is desktop-friendly and must remain usable on smaller screens. Prioritise readable forms, review states, and search over trying to reproduce a full desktop table on a phone.
- Keep primary actions reachable on small screens without covering content. Long, full-page workflows can pin their action row above mobile navigation. Keep the primary action wider than accompanying actions and let long labels wrap the row. Return the row to normal document flow while the keyboard or a field picker is in use, and on short viewports. Keep actions in the document flow for compact inline forms.
- Use at least 44px for standalone controls in the mobile composition. Give frequently repeated actions a visible tap target near their content, and let users reveal secondary filters as needed.

## Accessibility baseline

- Meet WCAG AA contrast for text and interactive controls.
- All interactive elements need keyboard access and a clearly visible focus indicator.
- Use semantic HTML first; add ARIA only when native semantics do not express the interaction.
- Error, success, and pending states must be understandable with screen readers and without colour vision.
- Test the People entry and import-review paths at desktop and narrow mobile widths before calling a frontend slice complete.

## Definition of done for any in-app component

A component is not ready until it has:

1. An intentional default, hover, focus, disabled, loading, error, and success/complete state where applicable.
2. Clear copy and a semantic role appropriate to the interaction.
3. Keyboard and narrow-screen behaviour verified.
4. Token-based colour, spacing, typography, and border treatment.
5. No invented data or ambiguous placeholder interaction in stakeholder-facing views.

## Change control

Treat this document as the source of truth for in-app UI. Update it before introducing a new component pattern, colour role, type treatment, or interaction convention that would affect more than one screen.

## Attendance and welfare workflow additions

- Attendance calendar filters use Monday-start weeks, calendar months, and calendar years. Summary attendance means distinct people, including open events; label event status and keep manual headcounts separate.
- When the selected date differs from today, put a text shortcut to the current date or period immediately after Previous and Next. Underline it on hover and keep keyboard focus visible.
- Group event count and attendance under the selected period. Put open events first so staff can resume attendance entry. Keep completed events in a separate, paginated register for reference.
- Welfare uses three category links for recurring support, emergency assistance, and contributions. Show amounts for the selected category alongside its register. Recurring support separates paid, outstanding (due but unpaid), and upcoming amounts. Contributions show money received. Use a category-specific add action and choose the payment date when recording an individual payment.
- Align Welfare date and status columns across categories, including when the recurring payment action is absent.
- In Reports, paginate the on-screen events and the compact attendee table on each read-only report page. Summary totals and the downloadable PDF cover the entire selected period. Preserve the parent period and page when returning through the breadcrumb.
- Keep Welfare search and payment filters together. Show notes and full payment or schedule information in the details drawer. On phones keep field labels with their values and leave room for the current row and its actions.
- Inline person creation stays in the current workflow, with a visible duplicate review and single-column mobile form. Do not stack dialogs. Phone numbers are required for all new or edited person records.
- The shared date picker may explicitly allow future dates for support schedules and reporting period selection; historical payment dates remain bounded by today.
- Keep the current screen visible while in-app navigation loads. Show the thin progress indicator for slower transitions on all viewport sizes. After the route changes, use a brief, interruptible entrance fade on the page content. Respect reduced motion.
- These workflows use the existing in-memory prototype data model. Welfare records reset on reload and must not be presented as durable accounting records.
