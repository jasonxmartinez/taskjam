# Todojam

A personal, Todoist-style task manager. Local-first, no subscription.

**Status:** runs in the browser and as a Mac app. Todoist import is not built yet.

## What works now

- Quick add (press `Q`): `#Project`, `#Parent/Sub` (or `#"Name with spaces"`), `/Section`, `p1`-`p4`, `@label`, natural dates and times (`tue 7pm`, `tom`, `fri`), `{deadline}`, `every mon`, durations (`30m`, `1h30m`, `for 2 hours`). Unknown projects and sections are created. Click a highlighted chip to turn it back into plain text. Projects, subprojects, sections, priorities and labels autocomplete by prefix as you type (`#sch` offers School, Schedules): ↑/↓ to choose, Tab to pick. The `?` button lists all shortcuts.
- Inbox, Today (with Overdue), Projects with custom-named sections and one level of subprojects.
- Project views have a "Sort by" pill under the description: Manual (default, drag to reorder), Due date, Deadline or Priority, saved per project. Only tasks sort; sections and subprojects keep their order, and subtasks sort under their parent. Tasks outside any section sit under an "Unorganized" heading once the project has sections or subprojects.
- "+ Add task" at the end of Inbox, the Today group, a project's top list, each section and each subproject opens a field in place (not the popup). The task goes there (Today: due today, in Inbox) unless the text says otherwise: it reads dates, `#project`, `p1`-`p4` and the rest like Quick add. Enter saves and keeps an empty field open; Escape, or Enter on an empty field, closes it; clicking away closes it only when empty. One field is open at a time. `Q` and the sidebar Add task still open the popup.
- Window: the Mac app window can be as small as 440 × 560px.
- Sidebar: 240px with a collapse button in windows 1000px and wider (your choice is remembered). Below 1000px it is always the 88px icon rail, with no expand button; widening the window again restores your choice.
- New project page: the sidebar `+`, the collapsed rail `+`, Add project in All projects, a project's `+` and New subproject all open one page in the main area (name, color, optional parent). Enter creates and opens the project; Escape or Cancel goes back.
- Subtasks (one level) with every task field.
- Drag and drop: drag a task near the top or bottom of another row to move it there (a 2px line shows where), or onto the middle of a task to make it a subtask (the line moves in under that task's subtasks, with Undo afterwards). One level only: a task with subtasks can't become a subtask. Drag a subtask between top-level tasks to make it a task again. Works in Today (its own saved order, separate from the project's; dragging never changes a due date), every list in a project view (reordering needs Sort by Manual; other sorts can still move a task to another section or under a task) and Subtasks in Task detail (reorder only). Completed tasks can't be dragged. Escape cancels. Tasks can still be dropped on a project in the sidebar (a subtask dropped there becomes a task) or on the Calendar.
- Task timer: play/pause, auto-stop on complete, editable h:mm:ss, one running at a time.
- Calendar: 3/4/5-day view (opens on 3); in windows under 640px wide it shows one day with a Monday-to-Sunday week strip to pick the day, and hides the 3/4/5 switch. The rest of the app also fits down to 440px: 20px content padding, task details wrapping, and dialogs and menus kept 12px from the window edges.
- Calendar (all widths): drag to reschedule, drag a task's bottom edge to change its duration (15-minute steps), click a slot to add.
- Calendar completion circles: every task block and All day task has a round checkbox left of its title. Clicking it completes the task (it leaves the Calendar, with an Undo message) without opening, dragging or resizing it. Short blocks show the circle and title on one line.
- Reminders: 10 minutes before every timed task by default (editable per task and in Settings); date-only tasks remind at 9:00 AM. Each reminder fires once.
- Stats: completed today/this week/this month against your goals (5 a day, 30 a week by default), streak, a 28-day chart, and completions and tracked time by project.
- Google Calendar events (Mac app): read-only, from every calendar you have turned on, shown in the Calendar view with a hide/show checkbox. Setup: [docs/google-calendar-setup.md](docs/google-calendar-setup.md).
- Data is saved in local storage for now (the WebView's, in the Mac app).

## Run it

```sh
npm install
npm run dev     # http://localhost:5173
npm test        # parser + data model tests
npm run build
```

## Mac app (Tauri)

**Install:** download [Todojam.dmg](https://github.com/jasonxmartinez/taskjam/releases/download/latest-mac/Todojam.dmg), drag Todojam to Applications, open it, then System Settings > Privacy & Security > Open Anyway (first launch only). Every push to `main` builds a new version (`.github/workflows/mac-build.yml`), and the app shows "Update now" in the sidebar when one is out (also Settings > Check for updates). Updates are signed with a key stored in the `TAURI_SIGNING_PRIVATE_KEY` repo secret; its public half is in `tauri.conf.json`.

To build it yourself instead:

Needs Rust ([rustup.rs](https://rustup.rs)) and Xcode command line tools (`xcode-select --install`).

```sh
npm run app:dev     # run the app with hot reload
npm run app:build   # builds Todojam.app and a .dmg in src-tauri/target/release/bundle
```

- Menu bar icon with Quick add / Open / Quit. The running task timer shows next to the icon.
- Global shortcut **Cmd+Shift+Space** opens a small quick-add window from any app.
- Closing the window keeps Todojam running in the menu bar so reminders still fire. Quit from the menu bar icon.
- Settings > Launch at login keeps it running after restarts.

## Layout

- `src/model/` data types, pure state transitions (`db.ts`), storage
- `src/parser/quickAdd.ts` natural-language parser, `src/parser/autocomplete.ts` quick-add suggestions
- `src/ui/` views and components
- `src/calendar/`, `src/reminders/` calendar layout and reminder scheduling
- `src/stats/`, `src/google/` stats and Google Calendar events
- `src-tauri/` Mac app shell (Rust), including `src/google.rs` for Google sign-in and fetching
