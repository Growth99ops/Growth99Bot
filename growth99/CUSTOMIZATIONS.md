# Upstream files that Growth99 changes

Every upstream file this fork edits, and why. Keep each edit a hook marked with `growth99:`. When an upstream
merge conflicts, these are the only places to look. After the merge, check that each hook below is still there
(`git grep -n "growth99"`).

| File | Hook | Why |
| --- | --- | --- |
| `server/index.ts` | `import { installGrowth99 } …` appended to the end of the last import line (the `thread-presence.ts` one); `/* growth99: … */ installGrowth99({ … });` at the start of the `ROUTES.push(createDataRoutes({` line. Both share existing lines on purpose: upstream's `scripts/testing/file-size-ratchet.test.ts` forbids `server/index.ts` from growing by even one line. | Registers every Growth99 server feature: routes, store listeners. The call passes the store, the routes table, the data folder, `signInAllowList`, `broadcast`/`publicGroupState`/`audienceChanged` (tell open apps that who sees a bot changed) and `appendAdminAction` (Settings → Activity). If upstream renames one of these, rename it in the call. |
| `src/components/settings/pages/DataPages.tsx` | One `import { DepartmentAccessCard } …`; one JSX line under the Members group in `PeoplePage`. | Shows Settings → People → Department access to admins on a self-hosted server. |
| `server/request-auth.ts` | One `CLIENT_ALLOW` entry at the end of the list: `GET /api/growth99/branding`. | Lets members read the custom title. Every other Growth99 route stays admin-only. |
| `src/main.tsx` | One `import "../growth99/src/theme/growth99-theme.css"` right after `import "./styles.css"`; one `import { bootstrapCustomTitle } …`; `bootstrapBrand()` becomes `bootstrapBrand().then(() => bootstrapCustomTitle())` in the start-up `Promise.all`. | Loads the Growth99 look after upstream's styles, and applies the custom title after upstream's brand, so both are the last word. |
| `src/components/settings/pages/AppPages.tsx` | One `import { TitleSettingRow } …`; one JSX line after `ColorUserBubblesRow` in `AppearancePage`. | Shows Settings → Appearance → Look → Title to admins on a server. |
| `src/components/settings/SettingsWindow.tsx` | One `import { SettingsBesideRail } …` after the `SettingsStates` import; `{/* growth99: … */}<SettingsBesideRail />` right after the `<span id="app-settings-title" …>` line. | On desktop Settings shows as a page beside the Growth99 rail, so the rail's places close it (`growth99/src/screens/settings/SettingsBesideRail.tsx`). |
| `src/components/TriggersPage.tsx` | The import line imports `AutomationRows, Growth99AutomationsTop` from `../../growth99/src/screens/automations`; `{/* growth99: … */}<Growth99AutomationsTop … />` first inside `<div className="relative flex min-h-0 flex-1">`; `{/* growth99: … */}<AutomationRows automations={all} … />` after the `<LimitWarnings … />` line. | The Version 1 header, calendar (38px hours, strips, merged blocks) and automation rows, over upstream's real routines and actions. They render only under the Midnight/Daylight skins; CSS hides upstream's list and calendar on desktop. |
| `src/components/automations/NewAutomation.tsx` | One import line for `NewAutomationBotPicker, NewAutomationHint`; `{/* growth99: … */}<NewAutomationHint />` before the `<textarea>`; `{/* growth99: … */}<NewAutomationBotPicker … />` after `</Select>`. | The Version 1 hint line and the bot picker with avatars. |
| `src/components/ChatView.tsx` | `import { Growth99ChatHead } …` appended to the `HeaderThreadTabs` import line; `{simpleHead && !inForkPanel && !isPlaceId(bot.id) && <Growth99ChatHead bot={bot} />}` inserted on the existing `BotActivityPicker` line. No line added (file-size ratchet). | The chat card's bot header from the design: avatar, name, status line, Context % chip, Profile button (`growth99/src/screens/team-apps-usage/Growth99ChatHead.tsx`). |
| `src/components/published-apps/PublishedAppsPage.tsx` | `import { Growth99AppsHeader } …` appended to the `store-select` import line; `{/* growth99: … */}<Growth99AppsHeader />` after the page's `<h1>`. | The design's subtitle and "Ask a bot to build one" button. |
| `tsconfig.server.json` | `"growth99/server"` in `include`. | Typechecks the server customizations and their tests. |
| `tsconfig.json` | `"growth99/src"` in `include`. | Typechecks the UI customizations. |
| `vite.config.ts` | `"growth99/**/*.test.ts"` in the test `include` list. | Runs the customizations' tests with `vitest`. |
| `AGENTS.md` | A "Growth99 fork" section at the end. | Points coding agents at `growth99/README.md` first. |
| `CLAUDE.md` (new file at the root; upstream has none) | Imports `AGENTS.md` and `growth99/README.md`. | Claude Code reads `CLAUDE.md`, not `AGENTS.md`. If upstream adds its own root `CLAUDE.md`, keep theirs and add the `growth99/README.md` line. |

No other upstream file is changed. The Dockerfile copies the whole repository (`COPY . .`), and the server bundle
follows imports, so `growth99/` is in the image without any Docker change.
