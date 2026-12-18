# Bird Livestock Management

An offline-first Android app for small and medium poultry and bird keepers: chickens, ducks, quails, geese, turkeys, pigeons and any custom species. It keeps records of flocks and individual birds, daily feeding and care, health, breeding, egg production, incubation, stock, money and tasks.

No account, no backend, no cloud, no paid or AI APIs, no analytics. All data stays on the device. The Android build does not request the INTERNET permission.

## Stack

- React 19 + TypeScript, Vite 8, Tailwind CSS 4
- react-router (HashRouter, so routes work from Capacitor's local server), lucide-react icons
- Capacitor 8: `@capacitor/app` (Android back button), `@capacitor/splash-screen`, `@capacitor/filesystem` + `@capacitor/share` (CSV/JSON export), `@capacitor/local-notifications` (reminders), core `SystemBars`
- IndexedDB for records, localStorage for settings
- Charts are hand-written SVG. No chart, state, form or UI library, and no TanStack.

Capacitor 8 is used on purpose: Capacitor 9's CLI needs Node 24+, and 8 is the line the other apps in this project were built and tested with.

## Run and build

```bash
npm install
npm run dev            # browser preview at http://localhost:5173
npm test               # 23 unit tests (Vitest): population, stock, eggs, hatch rate, money, schedules, validation, IndexedDB store, backup
npm run lint
npm run build          # type-check + production bundle in dist/
npm run android:sync   # build, then copy into the Android project
npm run android:open   # open in Android Studio
```

In Android Studio: wait for Gradle sync, then **Run** on a phone or emulator, or **Build > Generate Signed App Bundle / APK** for Google Play. Needs JDK 21 and Android SDK 36 (Capacitor 8 defaults: minSdk 24, target/compile 36).

Whenever you change web code, run `npm run android:sync` again before building in Android Studio.

To regenerate icons and splash screens after editing `resources/*.svg`: render them to PNG (same names), then `npx @capacitor/assets generate --android`.

### End-to-end test

```bash
npm run build && npx vite preview --port 4173 &
node scripts/smoke-test.mjs http://localhost:4173/ ./screenshots
```

71 checks in a phone-sized Chrome window (needs `playwright-core` and Chrome at `/usr/bin/google-chrome`, or set `CHROME`): onboarding and seeded presets, group validation, sale with linked income, over-removal refused, transfer between groups, registering a bird out of a head count, duplicate bird IDs, comma decimals, weight/status/move history, inventory purchase with linked expense, stock-overuse confirmation, stock count correction, one-tap scheduled feeding with stock deduction, several feedings a day, eaten > given refused, care checklist, weekly task completion, calendar, health records (vet notice, own suspicion vs vet diagnosis, isolation, vaccination reminder), eggs (usable count, selected ≤ usable, same-day double-count warning, lay rate), breeding group, zero-hatch batch, candling, hatch into a group with 62.5 % hatch rate, IDR without decimals, duplicate expense warning, separate USD totals, net cash flow vs profit, dashboard totals, archive and death keep history, CSV and JSON export, invalid backup refused, reset and restore with safety copy, persistence after reload, dark theme, layouts at 320 and 768 px, offline use, and that no request ever leaves the app.

## Features

Bottom navigation: **Dashboard, Livestock, Activities, Production, More**. More holds Health, Breeding, Incubation, Inventory, Finances, Reports, Knowledge Library and Settings.

- **Dashboard**: active birds (by sex), species, groups and breeding counts; quick actions (add bird, record feeding, record eggs, health record, add expense, daily activity); today's feedings, care checklist, eggs and incubation; upcoming and overdue tasks; low-stock and health alerts.
- **Livestock**: groups (flocks) counted by number, and individually registered birds. Every change is an event (acquired, hatched, sold, died, culled, moved, transferred, corrected, archived), so the population is always the sum of its history and nothing is overwritten. A bird can be registered out of a group's head count without double counting. Sold, deceased, culled and archived birds keep their full history. Archived groups keep their records; deleting a group that has history unlinks it instead of losing data.
- **Activities**: Today (scheduled feeding slots with one-tap "done", customisable daily care checklist, tasks), Feeding (records and recurring schedules, linked to feed stock), Tasks (one-off and recurring, overdue flags, completion log) and Calendar (day, week, month). Several feedings a day are kept separately.
- **Production**: egg records per group, bird or breeding group: total, broken, damaged, rejected, usable (calculated), selected for hatching. Daily/weekly/monthly trends, per-source breakdown and lay rate.
- **Health**: observations, treatments, vaccinations and isolation records for a group or bird, with symptoms, birds affected, follow-up date and an optional reminder.
- **Breeding**: breeding groups (registered males/females plus unregistered counts) and breeding records.
- **Incubation**: batches with species-specific, editable incubation periods (chicken 21, duck 28, quail 18, goose 30, turkey 28, pigeon 18 days), expected hatch date, day counter, temperature/humidity readings, turning, candling (removes eggs), notes, and hatch result. Hatchlings can be added to a group.
- **Inventory**: feed, medicine (record only), supplies and equipment; opening stock, purchases (optionally creating one linked expense), usage, counts/corrections, low-stock level, average purchase cost. Feeding records draw from it.
- **Finances**: income and expenses with categories, payment methods and currencies; monthly cash-flow chart; category breakdown; duplicate warning.
- **Reports**: date range and group filter; population, eggs, feed, health, incubation and money summaries; printable summary; CSV exports (birds, events, feedings, health, eggs, incubation, inventory, stock moves, finance, tasks); JSON backup and restore.
- **Knowledge Library**: 12 searchable articles (husbandry, housing, feeding, drinking water, hygiene, breeding, egg handling, incubation, health observation, biosecurity, waste, responsible management). General education, not veterinary advice.
- **Settings**: farm name, currency (IDR default), weight and liquid units, species and breeds, feed types, care checklist, reminders, theme (system/light/dark), export/import, reset.

## Calculations

| Value | Formula |
|---|---|
| Group population | sum of all its population events + its live registered birds |
| Usable eggs | total − broken − damaged − rejected (never below 0); eggs selected for hatching must come from usable eggs |
| Lay rate (hen-day) | eggs ÷ (laying females × days) × 100, over records where the laying females present that day were entered. The denominator is females actually laying, not males, young or retired birds; the form pre-fills the group's current female count and it can be edited |
| Hatch rate | hatched ÷ eggs incubated × 100 (eggs removed at candling are shown separately; a zero-hatch batch is valid and shows 0 %) |
| Stock on hand | sum of stock movements, unit-converted (g↔kg, ml↔L) |
| Net cash flow | recorded income − recorded expenses, per currency. It is labelled as cash flow, not profit: it leaves out depreciation, unpaid work, own-use eggs and birds, and stock value |

Money is stored in minor units and summed exactly. Records in another currency are never converted or mixed: they are reported separately.

## Safety stance (health)

- The app records; it does not diagnose and never suggests medicines, doses or treatments.
- Every health record says whether a named condition is the keeper's **own suspicion** or a **veterinarian's diagnosis**, and the record shows "not a veterinary diagnosis" for suspicions.
- Serious signs (respiratory symptoms, sudden deaths, swelling, nervous signs, and so on) show a "contact a veterinarian" notice; the Health screen repeats it for severe symptoms, unusual deaths and suspected contagious disease, and the Biosecurity article notes that some diseases must be reported to the authorities.
- Medicine and vaccine fields are free text "as prescribed / as on the label"; there is no built-in vaccination schedule, because programmes depend on country, disease pressure and the product.

## Reminders

Local notifications for tasks and feeding schedules, scheduled for the next 30 days (up to 60 at a time) and refreshed whenever data changes. They are inexact (Android may delay them by a few minutes), so the app does not need the restricted exact-alarm permission. If the user denies notification permission, everything still works: reminders simply appear inside the app (Today, Tasks, Dashboard). Tapping a notification opens the related screen.

## Data

| Where | What |
|---|---|
| IndexedDB `bird-livestock`, one store per collection | species, breeds, groups, birds, events, feedTypes, feedings, schedules, scheduleDone, careLogs, tasks, taskLogs, health, breedingGroups, breedingRecords, eggs, batches, batchLogs, items, stock, money |
| IndexedDB store `snapshots` | up to 5 safety copies taken automatically before a restore or reset |
| IndexedDB store `meta` | schema version |
| localStorage `bird-livestock:settings` | farm name, currency, units, theme, checklist, reminder settings, onboarding flag |

- Loaded once at start-up, then each action is written through in a single IndexedDB transaction (linked records, such as a sale and its income or a purchase and its expense, are saved together). If a write fails, a banner and toast appear. If IndexedDB is unavailable, a localStorage fallback keeps the app usable.
- Derived values (population, stock, usable eggs, hatch rate, totals) are always calculated, never stored, so they cannot drift.
- Every record from storage or a backup goes through `sanitizeData()`: invalid or duplicate records and broken references are skipped and counted, never crashed on.
- Backups are versioned JSON (`app`, `version`, `exportedAt`, `settings`, `data`). Invalid JSON, another app's file, a newer version, or a file with no readable records is refused with a clear message.
- Stock cannot go negative without an explicit confirmation; counts cannot drop below zero; deleting an event that would make a count negative is refused.

## Structure

```
src/
  App.tsx                 routes, bottom navigation, Android back button, theme, reminder sync
  components/             ui.tsx, charts.tsx, bits.tsx (shared form pieces), QuickSheets.tsx, History.tsx, Onboarding.tsx
  content/library.ts      knowledge library
  lib/
    types.ts, constants.ts  data model, presets (species, breeds, feeds, checklist, categories, currencies)
    db.ts                 IndexedDB, transactions, safety snapshots, fallback
    store.ts              in-memory state + write-through actions, settings
    validate.ts           sanitizing, backup format
    population.ts         head counts from events
    production.ts         eggs, lay rate, incubation, hatch rate
    inventory.ts          stock, unit conversion, average cost
    money.ts              formatting, totals per currency, cash flow
    schedule.ts           recurrence, feeding slots, task states
    notifications.ts      local notifications
    csv.ts, share.ts, guards.ts, format.ts, date.ts, num.ts
  pages/                  one file per screen
  test/                   unit tests
scripts/smoke-test.mjs    end-to-end test
resources/                icon and splash sources
android/                  Capacitor Android project (synced)
```

## Android

- appId `com.birdlivestock.app`, label "Bird Livestock". Change the appId in `capacitor.config.ts` (and re-run `npx cap sync`) if you publish under your own domain; it cannot change after the first Play Store upload.
- INTERNET and SCHEDULE_EXACT_ALARM permissions removed. POST_NOTIFICATIONS (asked only when the user turns reminders on), WAKE_LOCK and RECEIVE_BOOT_COMPLETED come from the notifications plugin. Storage permissions only on Android 10 and older, for saving exports to Documents.
- `windowSoftInputMode="adjustResize"`, edge-to-edge with safe-area padding, status bar icons follow the theme.
- Android back button closes open sheets and dialogs first, then goes back, then returns to Dashboard, then exits.
- Android Auto Backup is left on, so the WebView's IndexedDB is included in the user's device backup. Users can also export a JSON backup.
- Adaptive icon, monochrome-friendly notification icon (`ic_stat_notify`) and light/dark splash are included.
- An APK was not built in the development environment (Android SDK downloads were blocked there); the `android/` project is synced and ready to open in Android Studio.
