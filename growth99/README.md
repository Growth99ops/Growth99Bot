# Growth99 customizations

This repository is a fork of [milind-soni/OpenMausBot](https://github.com/milind-soni/OpenMausBot) ("upstream").
Everything Growth99 adds lives in this `growth99/` folder. Upstream files change only where a feature must be
plugged in, and each such place is a short hook marked with a `growth99:` comment and listed in
[CUSTOMIZATIONS.md](CUSTOMIZATIONS.md). This keeps upstream merges small and predictable.

**Coding agents and developers: read this file before changing anything in this repository.**

## Rules

1. **New code goes in `growth99/`.** Server code in `growth99/server/`, UI code in `growth99/src/`, tests next to
   the code they test (`*.test.ts`, `*.e2e.test.ts`).
2. **Touch upstream files only to add a hook.** A hook is one import plus one call or one JSX line, marked with a
   `// growth99:` (or `{/* growth99: … */}`) comment. Put the logic in `growth99/`, never in the upstream file.
3. **List every upstream file you touch in [CUSTOMIZATIONS.md](CUSTOMIZATIONS.md)**, in the same commit, with what the
   hook does. That list is the checklist for every upstream merge.
4. **Server features register in `growth99/server/index.ts`** (`installGrowth99`). `server/index.ts` calls it once;
   do not add more lines there. New routes go under `/api/growth99/…`. They are admin-only unless you add them to
   upstream's `CLIENT_ALLOW` (`server/request-auth.ts`), which is an upstream edit and needs a CUSTOMIZATIONS.md row.
5. **Data goes in `<data dir>/growth99/`** (for example `~/.openmausbot/growth99/`), never in upstream's files.
6. **UI text is plain English in the component**, not in `src/locales/`. Upstream changes its locale files often,
   and adding keys there would cause merge conflicts.
7. **Build on upstream's mechanisms instead of replacing them.** Example: department access writes each bot's
   existing `visibility` field, so every upstream access check keeps working without being edited.
8. Upstream's own guidance still applies: [AGENTS.md](../AGENTS.md) (comment style), [DESIGN.md](../DESIGN.md) (UI) and
   [docs/verification/README.md](../docs/verification/README.md) (never test against live data).

## Features

### Department access (roles)

Admins open **Settings → People → Department access**. There they:

- create **roles**: a name and a list of people (email addresses, or `@domain` for everyone at a domain);
- give each **department** (sidebar section; "General" is the bots with no department) to one or more roles.
- give a department to **people directly** (an address or `@domain`), with or without roles;
- add people to a department as **Member** (uses its bots) or **Department admin** (also manages its people: they
  see Department access with only their departments, and add or remove its people and admins; they also see its usage,
  add bots to it and see its Vault, see "What department admins can do" below; roles and everything else stay admins');
- choose what **members see**: **Only their departments** (a department nobody was added to is admins only, so a member
  sees no bots until added somewhere) or **Every department not restricted** (upstream's behaviour, the default);
- turn **department group chats** off, for every department (and "Everyone") or one department at a time. The
  all-departments switch is also in **Settings → Features → Department group chats**.

Choosing **Only chosen roles and people** changes nothing until a role or person is picked, so a department is never
hidden by accident. A role member who is not on the server's sign-in list shows "not invited": they cannot sign in, so
the role does nothing for them until they are invited in People. What the policy says about a deleted department is
forgotten, so a new department with that name starts open. Group chats that are turned off are hidden in the sidebar
(their messages are kept); with all of them off, the server also refuses to create one. Every app re-reads the setting when its
sidebar opens, when its window comes back into focus and every two minutes, and keeps the last answer when the server
is slow, so a slow first load never shows hidden group chats again.

The bots in a department given to roles are visible only to the people in those roles, and to admins. Departments
left on **Everyone** behave exactly as upstream. Example: the DevOps department given to the DevOps role, and the
Infra department to the Infra role; DevOps people never see Infra's bots, and the reverse.

How it works:

- The policy is saved in `<data dir>/growth99/department-access.json` (mode 600).
- `growth99/server/department-access/service.ts` turns it into each bot's upstream `visibility` field
  (`{ people: [...] }`). Upstream then hides those bots from everyone else in the bot list, threads, live updates,
  search, rooms, routines, webhooks and files, and stops bots with different audiences from handing work to each
  other or sharing a room. See "Who can see a bot" in [docs/self-hosting.md](../docs/self-hosting.md).
- It reacts to store changes. A new bot, a bot moved between departments, a renamed department, or a role whose
  members change are all applied at once.
- Before restricting a bot, it records the bot's previous visibility. Setting the department back to **Everyone**
  restores what each bot had.
- It fails closed. A role deleted from a department leaves it admins only, never everyone. A damaged policy file
  leaves every bot as it is and refuses edits until the file is fixed.
- Each change is a row in **Settings → Activity** (`department-access.*`).
- It is off on a Team Cloud, which has its own per-person sharing.

Limits:

- A bot in a restricted department ignores its own **Bot settings → Who can see it**. The department wins, and the
  next sync puts it back.
- Admins (`signIn.admins`, `OMB_SIGNIN_EMAILS`) always see every bot. Give department-only people the **member**
  role in Settings → People.
- People who signed in with a pairing code have no email address, so they only see departments left on Everyone.
- A newly created bot can show for a moment to everyone before the restriction lands, usually milliseconds. Its
  conversation is still empty at that point.

HTTP API (admin session, or the owner on the server's own machine):

| Method and path | Body | Answer |
| --- | --- | --- |
| `GET /api/growth99/department-access` | | `{ roles, departments: [{ name, roles \| null, bots }], people, error }` |
| `POST /api/growth99/department-access/roles` | `{ name, members? }` | `201 { value: role, roles, departments }` |
| `PATCH /api/growth99/department-access/roles/<id>` | `{ name?, members? }` | `200 { value: role, … }` |
| `DELETE /api/growth99/department-access/roles/<id>` | | `200` |
| `PUT /api/growth99/department-access/departments` | `{ department, roles?: [ids] \| null, people?: [entries] }` | `200`; `roles: null` means Everyone |
| `PUT /api/growth99/department-access/group-chats` | `{ all: bool }` or `{ department, hidden: bool }` | `200` |
| `PUT /api/growth99/department-access/viewers` | `{ email, scope: "global" \| "departments" \| null }` | `200`; see Access levels |

Code: `growth99/server/department-access/` (`policy.ts` is the pure logic, `service.ts` applies it, `routes.ts` is
the HTTP API, `viewer-gate.ts` refuses viewers' writes) and `growth99/src/DepartmentAccessCard.tsx` with
`growth99/src/AccessLevels.tsx` (the settings card).

### What department admins can do

A department admin stays a member on the server (their session never gets the admin scope). On top of managing their
departments' people, they:

- **see Usage** for their departments only: the headline numbers, the daily (or monthly) chart and spend by provider
  count only turns of bots in their departments now, plus deleted bots' turns booked there. No Export CSV and no AI
  account limits (those stay admins'). Plain members see "Usage is for admins and department admins.";
- **add bots** with **New bot** at the top of the bot list (desktop): a blank bot (name, and the department when they
  administer more than one), a one-bot template from the library, or a GitHub link to a template. The bot goes into
  their department and gets the department's audience from the start. They cannot set its settings, its audience,
  whom it reports to, a preset, or the server's New bot defaults; another department is refused;
- **see their department's Vault** (Settings → Vault): the names of saved secrets and the sites of saved logins kept to
  their departments' bots, narrowed to those bots. Never a value, username or 2FA key; never anything from 1Password or
  Bitwarden; never an entry given to every bot.

Limits, on purpose:

- A template that makes group chats, has a team lead (Chief of Staff), connects shared apps or adds preset bots is
  refused ("Ask an admin to add it"); the library list shows only its one-bot templates. A folder on the server cannot
  be imported.
- Bitwarden, 1Password, adding or changing Vault items, AI account limits (`/api/plan-usage`), Settings → Spending and
  upstream's own New bot, Team library and Import stay admins'.
- New bot sits in the desktop bot list header; phones do not show it.
- Every check reads `department-access.json` on each request; while it is damaged nobody is a department admin.

| Method and path | Who | Answer |
| --- | --- | --- |
| `GET /api/growth99/me` | everyone | adds `departmentAdmin: [names]` (`""` is General; empty for admins) |
| `GET /api/growth99/usage/insights?from&to&tz` | admins (whole server), department admins (their departments) | upstream's insights shape |
| `GET /api/growth99/usage/all-time`, `GET /api/growth99/usage/accounts` | same scoping | as before |
| `POST /api/bots` | department admins too | `{ name, title?, description?, modelSelection?, requireAvailableModel?, look fields, section? }` |
| `GET /api/growth99/department-bots/templates` | admins, department admins | the library catalog, one-bot templates only |
| `POST /api/growth99/department-bots/import` | admins, department admins | `{ department, library \| url \| files, preview? }` → `201 { bots, routines, … }` |
| `GET /api/growth99/department-vault` | department admins | `{ departments, secrets: [{ id, name, bots }], logins: [{ id, site, bots, hasTotp }] }` |

Code: `growth99/server/department-admins/` (`scope.ts` who administers what, `hooks.ts` the call from upstream's create
route, `bot-create.ts` the body it allows, `bot-routes.ts` templates and import, `vault.ts`), `growth99/server/usage/`
(`access.ts`, `insights.ts`), `growth99/src/sidebar/DepartmentNewBot.tsx`, `growth99/src/DepartmentVault.tsx`.

### Look and feel (Growth99 design, Version 1)

The whole app follows the Growth99 design canvas "Growth99 OpenBot revamp", **Version 1** pages (dark and light), on
desktop (768px and wider). Phones keep upstream's layout with the Growth99 colours.

- **Theme** (`growth99/src/theme/growth99-theme.css`, loaded after upstream's `styles.css` from `src/main.tsx`):
  restyles upstream's default skins, **Midnight** (dark) and **Daylight** (light), through upstream's CSS variables
  (`--color-*`, `--radius-*`, `--font-sans`: Inter). Upstream's other skins are untouched. Every text colour clears
  4.5:1 on its surface; a few shades differ slightly from the design for that.
- **Per-screen stylesheets** (`growth99/src/theme/screens/*.css`, imported by the theme): `inbox-home`, `automations`,
  `team-apps-usage`, `settings`. They target upstream's `data-look` and other `data-*` attributes, never Tailwind
  class names.
- **Components** (`growth99/src/rail`, `growth99/src/sidebar`, `growth99/src/screens/<area>/`):
  - the left rail (see "Places, addresses and Search" below);
  - the bot list header (workspace name, search, All / Unread / Needs you filters);
  - the chat card's header (avatar, name, status line, Context %, Profile), the Published apps header, the Version 1
    automation rows, Settings as a page beside the rail.
- Every upstream file touched is a one-line hook listed in [CUSTOMIZATIONS.md](CUSTOMIZATIONS.md).

Known differences from the design (kept because closing them would drop an upstream feature or needs real data):
- Settings: People keeps upstream's invite-link and refresh buttons and has no per-person device count; You and your
  bots keeps the About me text box and "Your name on this server"; Appearance keeps upstream's extra layout and pinned
  settings below Threads; AI folds its extra settings (routing, images) under "More AI settings".
- Settings wording (`growth99/src/screens/settings/SettingsWording.tsx`) shows the design's English labels; other
  languages keep upstream's text.
- Chat: the model button shows the real model (in Advanced mode it stays in the composer), department headers keep
  upstream's collapse and ⋯ menu, and the call button stays in the composer. In Advanced mode, thread lists, Tools and
  the account row move to the tabs bar and the rail.
- Automations calendar: blocks follow the real schedules; dragging a block's edge to resize is not available there.

After an upstream merge, open each page in both themes. If upstream renames a variable, a `data-look` value or an
attribute, update the stylesheet: the page only falls back to upstream's look, nothing breaks.

### Product name and people's names

- The app says **OpenBot** wherever upstream says MausBot or OpenMausBot (the sign-in page, the tab's default title,
  About): the tab, the installed app, every
  translated string (rewritten in `t()`, so upstream's locale files stay untouched) and server-written text. Links and
  identifiers keep upstream's name, and so do the license and attribution files. A bot's own name is the bot's data:
  rename the default bot in its settings if it is still called MausBot.
- Upstream keeps one profile on a self-hosted server, the owner's, and sent it to everyone, so every signed-in person
  saw the owner's name. Each person now gets their own name (Settings → Your name on this server, else one made from
  their address) and address; the owner keeps the full profile. For them, the Name field in Settings → You and your
  bots saves that own name and shows it at once. Code: `growth99/shared/product-name.ts`,
  `growth99/server/people/own-profile.ts`.

### Places, addresses and Search

The app has five places, in the rail on desktop and in a bar along the bottom of a phone: **Home**, **Bots**,
**Automations**, **People** and **Settings**. Help (search, keyboard shortcuts, help center), the theme and the account
menu sit small at the bottom of the rail. Inbox lands on Home; Bot map is under Bots; Usage and My apps are under
Settings. People is the People page (`growth99/src/screens/people/PeoplePage.tsx`).

Every place has an address, so Back and Forward work, a refresh keeps the place and a link can be shared:
`/home`, `/bots`, `/bots/<bot id>`, `/bots/map`, `/automations`, `/people`, `/settings`, `/settings/<section>` (Simple
mode's `account`, `tools`, `usage`, `logins`, or any of upstream's pages in Advanced mode) and `/settings/my-apps`. `/`
opens Home. The store stays the source of truth: an address is turned into
upstream's own actions (`select`, `showChat`, `showRoutines`, `showTeamMap`, `showPublishedApps`, `toggleAppSettings`),
and the address follows what is on screen. On phones upstream's own Back steps inside the app, so the address is kept
current but not stacked. The desktop app keeps `/home` for its start page, so Home is `/` there. Upstream's server
answers every path with the app (`serveStatic`'s fallback), so nothing on the server changed.

**Search** (Ctrl K, the bot list's search field, Help → Search everything) takes the place of upstream's palette. It
finds places, bots (by name, job line, description, department and the names and instructions of their automations,
so "zoho", "ticket" or "support" find the bot that does that work), group chats, automations, people and message text
(upstream's `/api/search`).

Text checks: `growth99/src/vocabulary.test.ts` keeps the words of §6.7 (thread, routine, token, provider…) out of
Growth99's text outside Advanced mode, with a per-file count for text not reworded yet that may only go down;
`growth99/src/letter-joins.test.ts` fails on text that reads as one word ("PeopleMembers"), including text drawn by CSS
`content`, which must carry an alternative (`/ " …"`, or `/ ""` when it repeats the element's own text).

Code: `growth99/src/routing/` (`routes.ts` the addresses, `use-url-sync.ts`, `navigate.ts`, `GlobalSearch.tsx`,
`search-model.ts`, `PhoneNav.tsx`), `growth99/src/rail/`.

### Home and the one Needs you list

**Home** greets the person by the time of day and their first name ("Good evening, Lalit"), then shows:

- **Needs you (N)**: every question a bot asked, every approval it waits for, and every fix only a person can make,
  each as one plain sentence with one action. **Answer** and **Review** open the answer right under the item (the
  chat's own question or approval card, or a text box for a question asked in a chat), so it is answered without
  leaving Home; a fix opens where it is fixed (the automation, AI sign-in, Usage or Connect). The counts by kind are
  labelled and add up to N. With nothing waiting: "Nothing needs you. All bots are working or ready."
- **Your bots**: a card per bot with its name and one status sentence; a tap opens its chat.
- **Updates from your bots**: upstream's inbox news (what bots finished or told the person), with Done and Mark all as
  read.

There is one inbox: on desktop, anything that opens upstream's inbox (its sidebar row, a notification, the rail) opens
Home instead, on the line it asked for. Phones keep upstream's inbox sheet.

Every place that shows a Needs you number reads it from one source, so they always agree:
`GET /api/growth99/needs-you` (any signed-in person) answers `{ total, items: [{ id, kind: "answer" | "approval" |
"fix", title, detail?, botId?, threadId?, automationId?, at? }], parts: { answers, approvals, fixes } }`. It is built
from upstream's own answers for that person (`GET /api/inbox` and `GET /api/needs-you`, read through the routes table
so their visibility rules apply) plus the automations, of bots the person may see, that are on and whose newest result
is a failure that will not clear itself (an AI model that is not available, a signed-out account, no credit, out of
time: at once; anything else: after two failures in a row). The app's `useNeedsYou()` (`growth99/src/needs-you/`)
reads it again whenever a bot, an automation, a run, an AI account or the inbox changes, when the window comes back,
and every minute; an item answered on Home leaves every count at once. Another Growth99 feature adds items with
`addNeedsYouSource()` (`growth99/server/needs-you/routes.ts`).

Code: `growth99/server/needs-you/`, `growth99/shared/needs-you.ts`, `growth99/src/needs-you/`,
`growth99/src/screens/inbox-home/` (`Growth99Home.tsx`, `NeedsYouList.tsx`, `Updates.tsx`).

### Bots and the chat (Simple mode)

- **One status per bot** (`growth99/src/screens/team-apps-usage/bot-status.ts`, `statusOf` / `useBotStatus` /
  `useStatusOf`): Ready, Working, Waiting for you, Failed or Paused, always with its word and one sentence ("Working on
  TED scan — step 19, started 7 min ago", "Failed — usage limit reached"). A bot whose AI account is out of usage, whose
  last step failed or that stopped responding is Failed, never green. The bot list, the chat header, Home, the Bot map
  and the bot profile all read it.
- **The chat header**: the bot's name, its status sentence, Stop while it works, and **Details** (the model, with the
  reason when it cannot be changed, how much of its memory the chat uses, the steps, its computer and files, its
  folder). **Conversations** is one searchable list of the bot's chats (archived ones under a filter) with New chat;
  **Runs** lists its automations' runs. While it works, one line says "Working… step 19, started 7 min ago" with Show
  steps. Upstream's thread tabs, model pill, Context % and Steps card stay in Advanced mode.
- **The transcript in Simple mode** shows no internals: attached-file tags, long hashes, `SOUL.md` and `<details>` become
  plain words, and a bare server path becomes a link named after its file (links and code stay as written); a bot message repeated right after itself shows once; an old greeting uses the
  bot's current name. Advanced mode shows the raw text.
- **The bot list**: **New bot** and **Share** (invite people) buttons; search finds a bot by its name, job, department
  or the names of its automations ("zoho" finds the bot that runs the Zoho tickets automation); **Needs you** keeps
  exactly the bots the one Needs you list names, with its count. Departments left empty by a search are hidden.
- **New bot asks first**: every New bot opens a form (what it should do, a name suggested from that, a department).
  Nothing is made until Create bot.
- **Bot map** (upstream's Team map) shows each bot's status in words, whole names, no empty departments ("No bots yet
  in …"), and its zoom at the top right. **My apps** is upstream's Published apps, with "Nothing published yet" first.
- Dates read "Today, 6:10 PM", "Yesterday, 2:11 AM", "Dec 1, 2:10 AM" (`growth99/src/format/when.ts`).
- Words: Skill Burger is "Steps", the composer's + is "Attach" and Live call is labelled, the composer asks "Ask
  <bot>…" (`growth99/shared/plain-words.ts`, applied in `t()` with the product name).
### Automations: one fix, one time zone

- **Paused — needs fix.** When an automation's run fails for a reason only a person can fix, the server pauses it with
  upstream's own pause (so it stops failing every time, and its next time goes away) and keeps why in
  `<data dir>/growth99/automation-health.json` (mode 600): a model that isn't available, a signed-out AI, or no credit
  or a used-up usage limit (`growth99/shared/automation-failure.ts`). A failure that usually passes (a busy provider,
  the network, a restart) leaves it on: it tries again at its next time. The row says "Paused — needs fix", the reason,
  "See full error", and one button: **Pick a working model** (sets this automation's own model), **Sign in again**
  (Settings → AI) or **Add credit** (Usage). Once fixed it offers **Resume**. Never Run now as a fix. Each paused
  automation is one item in Needs you (same id as the failed-automation items, so it is listed once), and Home's
  button for it is the same fix. `GET /api/growth99/automation-health` (admins) answers `{ timeZone, paused }`.
- **One time zone.** A schedule's "09:00" is the server's clock (a container usually runs in UTC), while its next time
  is an instant. Every automation time (rows, side panel, calendar, chat lines) is shown on the viewer's clock, with
  "All times India time" (the viewer's zone). That was the "Every day at 12:00 AM, next 5:30 AM" mismatch: no double
  conversion, a server-clock time shown as if it were the viewer's. Times typed in upstream's editors are still the
  server's clock; the editor says so. Setting the server's `TZ` to the team's zone would make both the same, but moves
  when existing automations run, so it is the owner's call.
- **List**: sort by most urgent, name, next time or last result; the banner and the Needs you tab count from the one
  Needs you list. **Calendar**: each entry shows its time and name (full on hover or focus); a dragged entry moves only
  after "Move “X” to every day at 9:00 AM India time?"; **Add at a time** does what dragging a bot in does.
- **New automation** names the bot chosen for the person ("Last used: X").
- **Chat history** shows an automation as one read-only line ("Automation ran — Done ✓ — View run"); its Pause, Edit
  and Undo live on the Automations page.

Code: `growth99/server/automation-health/`, `growth99/src/screens/automations/`.

### Custom title

Admins set the browser tab's title in **Settings → Appearance → Look → Title** (for example "Growth99 Bots"). Everyone
on the server sees it the next time they open the app; empty goes back to the default ("OpenBot"). An unread count
still shows in front of it. It changes the tab only: the name of an installed web app comes from a fixed file, and the
name inside the app's own text is unchanged.

- Saved in `<data dir>/growth99/branding.json`. A missing or damaged file falls back to the default.
- `GET /api/growth99/branding` (any signed-in person) and `PUT /api/growth99/branding` with `{ "title": "…" | null }`
  (admins). Each change is a `branding.title.update` row in Settings → Activity.
- Code: `growth99/server/branding/branding.ts`, `growth99/src/custom-title.ts` (applied at start, after upstream's
  brand) and `growth99/src/TitleSettingRow.tsx`.

### Tab icon

Admins upload the browser tab's icon in **Settings → Appearance → Look → Tab icon**, under Title. Pictures become a
64px square PNG in the browser before upload; SVG and ICO files keep their own file. Reset goes back to the default.

- Saved in `<data dir>/growth99/branding.json` beside the title (`favicon`, a `data:image/…` URI, at most 200,000
  characters). `PUT /api/growth99/branding` takes `{ "favicon": "data:image/…" | null }`; each change is a
  `branding.favicon.update` row in Settings → Activity.
- Applied after upstream's brand, and cached in each browser, so a returning visitor's sign-in page shows it too. A
  browser that never signed in shows the default until it does (the sign-in page cannot read the server's setting).
- The installed web app's icon comes from the fixed `manifest.webmanifest` and does not change.
- Code: `growth99/server/branding/branding.ts`, `growth99/src/custom-title.ts`, `growth99/src/FaviconSettingRow.tsx`.

### Bitwarden: why it shows fewer logins

Upstream lists every item `bw list items` returns, personal and shared, with no folder or collection filter. A login
appears when it has a password; a secure note or custom field appears as a secret. When the count is lower than
expected (often 0), **Settings → Vault → Bitwarden** now shows what Bitwarden actually returned: item counts by type,
shared vs own, logins whose password is hidden, and each organization with the account's membership status. It names
the usual causes: an organization membership accepted but never **confirmed** by an admin (Bitwarden shares nothing
until then), no collection access, collections set to "Can view, except passwords", or items shared with another
account.

- Counts only: no item name, field or value is kept. The organization list is read from Bitwarden when an admin opens
  the panel, and only while the same account is still connected.
- `GET /api/growth99/bitwarden/diagnosis` (admins). Code: `growth99/server/bitwarden/diagnosis.ts`,
  `growth99/src/BitwardenDiagnosis.tsx`.

### Account pool (per provider)

Admins turn on **Pool accounts** on a provider's accounts card in **Settings → AI** (shown once it has two or more
accounts). Every bot on any of that provider's accounts then uses the pool, with nothing to set per bot: it stays on
one account until that account reaches its limit, then moves to the next account in the listed order that can run, and
moves back once the first account's limit resets. The chat's model menu says so: "Pool of 4 accounts · ted@… in use".
**Usage → AI accounts and limits** shows every account's limits and a Pool chip on pooled ones, plus **Also use other
providers** (when every account of a pooled provider is limited, try other providers on their default model).

- The pool works from the account the thread is really on, so a thread moved to Antigravity in a bot whose default is
  Claude gets Antigravity backups. It keeps the model and its thinking level when the next account offers it.
- Upstream's limit takeover still decides which account may take over: it skips accounts that are not ready, limited,
  signed out or missing the bot's tools. Each change is an `account-pool.update` row in Settings → Activity.
- What the pool will not do, on purpose: rotate between several sign-ins to the **same Claude, ChatGPT, Grok or
  Antigravity plan** at a usage limit. Upstream refuses that (`limitBackupAllowed` in `server/limit-failover.ts`, the
  provider list in `shared/limit-backup.ts`) because it breaks those providers' terms and can get the accounts closed;
  the pool goes through the same check, so those accounts only stand in while the one in use is signed out, or when
  they are pay-per-use API keys (never for Antigravity, which has no keys). The switch says this on those providers,
  reading upstream's list. Do not loosen this.
- Saved in `<data dir>/growth99/account-pool.json` (`providers` per driver kind, e.g. `"antigravityAgent": true`;
  `enabled` is the older pool-everything switch and still counts for providers with no entry). `GET`/`PUT
  /api/growth99/account-pool` with `{ "providers": { "<driver>": bool } }` or `{ "otherProviders": bool }` (admins).
  Every app reads the settings from `/api/growth99/me`.
- Code: `growth99/server/account-pool/pool.ts`, `growth99/src/pool/AccountPool.tsx`.

### Members' own AI accounts

Members open **Settings → AI** and add an account to a provider (Claude, ChatGPT, Antigravity); everyone on the server
can then use it, and it can be pooled. Only admins remove, sign out or rename an account: the server refuses members
(`CLIENT_ALLOW` lets them create accounts and sign in only accounts added after setup, never the built-in ones), and a
member cannot sign in over an account that is already signed in (`growth99/server/member-accounts.ts`). Upstream's own
rules still apply: Claude and ChatGPT sign-ins finish in a browser on the server's computer. Members get a read-only copy
of each account, without its address or sign-in method, so the cards group them by engine instead
(`growth99/src/member-account-group.ts`): Claude, Antigravity, and Codex as ChatGPT; pay-per-use keys and custom
endpoints are left out.

### Removing an account that bots use

Upstream refuses to remove an account while a bot, a backup or the new-bot default uses it. When another signed-in
account of the same provider exists, an admin's **Remove** now moves all of them to that account first (each keeps its
model), then the account is removed. With no other signed-in account of that provider, upstream's refusal stands.
Code: `growth99/server/accounts/move-off-account.ts`, `growth99/src/pool/account-removal.ts`.

### Whole pool or one account

In the chat's model menu, a pooled provider shows as "Pool of 4 accounts · ted@… in use" (the bot uses the whole pool).
Admins can press **Pick one account**: every account shows, and the bot stays on the one picked, with no pool moves,
until **Use the whole pool**. Saved per bot as `pinned` in `account-pool.json`; `PUT /api/growth99/account-pool` with
`{ "pin": { "botId": "…", "pinned": true } }`.

### Model picks in chat

- For admins and the owner, a model picked in a chat's model menu also becomes the bot's model, as asking the bot
  does, so every new chat starts on it. A member's pick stays with that chat: members never change a shared bot.
- A thread keeps the model picked for it while that engine's last status check is unfinished. Antigravity's checks
  often run long, and upstream then moved the thread back to the bot's model for good ("This thread's model … isn't
  available"). If the pick really cannot run, the turn now shows the engine's own error.
- Code: `growth99/src/model-pick.ts`, `growth99/server/models/trust-picked-engine.ts`.

### Usage page

**Usage** shows, in this order: upstream's Settings → Spending charts (overview, turns, cost per turn, cache hit rate,
turn time, when work happened, tokens by type, spend by person), then **AI accounts and limits**, then bots that hit a
limit. The breakdown table and the runs list stay in Settings → Spending. AI accounts has one row per provider with a
connected account (signed in, or reporting limits; an installed AI nobody signed in to is left out). Plan sign-ins
group by provider; each pay-per-use key is its own row under its Settings name. Opening a row shows each account's
limit windows (where the provider shares them: Claude, ChatGPT, Grok, OpenCode; Antigravity shares none) and, for every account,
what it used in the period (`GET /api/growth99/usage/accounts?from&to`, admins). Headline tiles sit above the charts. **All time** shows the total and the monthly chart (upstream's insights
stop at a year). That is the admins' page; a department admin sees the headline tiles, the daily chart and spend by
provider for their departments only (see "What department admins can do"). Code:
`growth99/src/screens/team-apps-usage/Growth99UsagePage.tsx`, `SpendingDetail.tsx`, `AccountLimits.tsx`.

### Usage since the beginning

The Usage page's period menu has **All time**: every turn since the first one recorded, by month once the range is
longer than 120 days. Upstream's ledger (`<data dir>/usage/YYYY-MM.jsonl`) was never pruned; only its insights were
capped at a year. Export CSV stays per period (at most a year, upstream's limit).
`GET /api/growth99/usage/all-time?tz=…` (admins). Code: `growth99/server/usage/all-time.ts`.

### Access levels: member, department viewer, global viewer

In **Settings → People → Department access → Access levels**, each signed-in user (not admins) gets one level:

| Level | Sees | Can |
| --- | --- | --- |
| Member | the departments their roles give them (and departments left on Everyone) | chat, run automations, everything upstream lets a member do |
| Department viewer | the same as a member | look only: bots, chats, files, usage |
| Global viewer | every department, restricted or not | look only |
| Admin (People → Make admin) | everything | everything |

- A viewer's writes are refused on the server (`growth99/server/department-access/viewer-gate.ts`, first in the routes
  table), except marking things read and signing out. Their app hides the message box (`/api/growth99/me`).
- A global viewer is added to every restricted department's audience, so they see those bots without a role.
- Bots that someone restricted by hand in Bot settings → Who can see it, outside department access, are not widened.
- Viewers must be able to sign in: invite them as User first. People who sign in through an `@domain` entry can be
  made viewers by typing their address.
- Saved in `department-access.json` (`viewers`). `PUT /api/growth99/department-access/viewers` with
  `{ "email": "…", "scope": "global" | "departments" | null }`; each change is a `department-access.viewer.update` row.

### Bot profile: model, backups and Settings

The bot profile (the chat header's Profile button) has a **Model and backups** card: the bot's model with Change model,
and upstream's backup list to add, reorder or remove the AIs it moves to at a usage limit. A **Settings** button opens
upstream's full Bot settings in the same panel; the panel then keeps opening on Settings in that browser until
**Profile** (in the panel's header) is pressed.

### Switching between sign-ins of the same plan: not built, on purpose

See Account pool above. Upstream moves a conversation to another AI, a pay-per-use key, or (with the pool) another
account the providers allow. It refuses to rotate sign-ins of one Claude, ChatGPT, Grok or Antigravity subscription to get past a
limit. Do not add it.

### Using bots from your own application (Bot API)

Nothing to add here: upstream already has a per-bot HTTP API, documented in [docs/bot-api.md](../docs/bot-api.md).
An admin turns it on in **Bot settings → Advanced: Access → Bot API → Let apps talk to this bot**, copies the key, and
calls:

```sh
curl -X POST "https://<your server>/hooks/api/bots/<botId>/messages" \
  -H "Authorization: Bearer <key>" -H "Content-Type: application/json" \
  -d '{"message": "Hello"}'
```

### People page

**People** (`growth99/src/screens/people/PeoplePage.tsx`, its own place in the app) is one table: Person | Departments |
Can do. The owner comes first and is locked ("All departments · Manage"), then admins, then everyone else, each with
one control per department: View, Use bots, Manage, or Remove from department. It only shows what is already stored
(the sign-in lists and `department-access.json`): a department admin of a department reads as Manage there, a person
added to it as Use bots, a view-only person as View. Nothing is saved by opening the page or picking what a cell
already says; an edit sends the same calls the raw controls send (`people-model.ts` plans them, and its test proves an
edit and its undo give back the stored policy). "View" is per person on the server, so choosing it (or leaving it)
asks first when it changes the person's other departments. Add person takes an email, Can do and departments; Remove
asks first. "Members see only bots in their own departments." is stated at the top, with the switch beside it. Roles,
access levels and group chats stay under Advanced mode (the page shows the raw card there, and so does Settings →
People). `GET /api/growth99/department-access` also answers `owner` (the profile's address, else the first admin).

### Settings in Simple mode

With Advanced mode off, Settings has four sections and the Advanced switch: **Account** (name, the time zone times
are shown in, sign out), **Connected tools** (each tool's state, and Connect a tool, which opens upstream's catalog; a
disabled button says why beside it), **Usage** (the one usage screen: spend, replies and cost per reply, the daily
chart and spend by provider; tokens and cache stay Advanced's; loading always ends in numbers or Try again) and
**Saved logins & keys** (upstream's Vault; each row shows the site, a hint of the username, when it was saved and
where from, and Delete is in More behind a confirmation). Every other page is not rendered until Advanced is on; a
link to one shows "This setting is part of Advanced mode" with a button. Other skins keep upstream's Settings.
`chooseSimpleSection("tools")` (`growth99/src/screens/settings/simple-sections.ts`) opens a section before Settings
opens, for links. Promotional messages are off unless an admin turns them on: a choice saved in `config.json` is sent
as saved (`growth99/server/settings/promotions-default.ts`).

## Testing

```sh
pnpm exec vitest run growth99          # unit and end-to-end tests of the customizations
pnpm exec tsc -p tsconfig.server.json  # server typecheck (includes growth99/server)
pnpm exec tsc -b                       # app typecheck (includes growth99/src)
pnpm exec oxlint --deny-warnings growth99
```

Upstream's own tests run with upstream's product name (`growth99/testing/upstream-names.ts`), so the rename never
breaks them; the app and Growth99's tests use OpenBot. Some upstream tests fail on Windows on upstream's code too
(paths, cloud, Codex, git); compare against `main` before blaming a change.

`department-access.e2e.test.ts` starts a real server in a temporary folder, with an admin and two members, and
checks what each one sees.

## Taking upstream changes

See [UPSTREAM-SYNC.md](UPSTREAM-SYNC.md).
