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
   `growth99/server/client-allow.ts`, which upstream's `CLIENT_ALLOW` (`server/request-auth.ts`) includes.
5. **Data goes in `<data dir>/growth99/`** (for example `~/.openmausbot/growth99/`), never in upstream's files.
6. **UI text is plain English in the component**, not in `src/locales/`. Upstream changes its locale files often,
   and adding keys there would cause merge conflicts.
7. **Build on upstream's mechanisms instead of replacing them.** Example: department access writes each bot's
   existing `visibility` field, so every upstream access check keeps working without being edited.
8. Upstream's own guidance still applies: [AGENTS.md](../AGENTS.md) (comment style), [DESIGN.md](../DESIGN.md) (UI) and
   [docs/verification/README.md](../docs/verification/README.md) (never test against live data).

## Features

### Organizations

On a self-hosted server, open the organization name at the top of the navigation and choose **New organization**.
Server admins can create, rename and manage organizations. Enter existing members' sign-in emails, one per line.
An @domain rule includes every signed-in member at that domain. An empty list gives access only to server admins.
Organization membership does not grant sign-in access or override department and bot restrictions.

Existing bots and usage belong to Growth99. Creating the first additional organization snapshots the server's
current member allowlist for Growth99 unless its membership was already configured. Review domain rules before
onboarding people who should have access only to a new organization. Select **Manage organization** to change the
active list. Server admins have access to all organizations. Switching applies to the current session and refreshes
its browser tabs.

The active organization scopes bot lists and creation, conversations, usage charts and CSV exports. AI provider
accounts, subscription limits, server budget, sign-in settings and provider configuration remain server-wide.
This is a shared server, not separate infrastructure. Keep the server data directory backed up as a unit, including
`growth99/organizations.json`. It records organization membership, session choices and bot ownership, including
deleted bot IDs for historical reports. Use a single server writer for this file.

### Organization members and departments

With multiple organizations enabled, Settings → People shows the selected organization's members.
Server admins can expand **Server sign-in and invitations** to invite an address before adding it to an organization.
Membership is independent in each organization. An organization admin uses **Manage people** in the organization
menu to assign existing roles to members. Only server admins can grant or remove organization admin access.
This role manages organization membership only. It grants no server settings access.

Growth99 retains the original department list and access policy. Each other organization has its own department
files under `growth99/organizations/<id>/`. Department names already attached to its bots are registered on startup.
Empty departments and existing access policies stay in Growth99. Department admins and viewers are scoped to the
selected organization. A domain rule still covers every matching sign-in until a server admin changes the rule.

### Department access (roles)

Admins open **Settings → People → Who sees each department** (the department access card). There they:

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
- **add bots** with **New bot** in the bot list's **+** menu (desktop), where admins find upstream's own New bot: a blank bot (name, and the department when they
  administer more than one), a one-bot template from the library, or a GitHub link to a template. The bot goes into
  their department and gets the department's audience from the start. They cannot set its settings, its audience,
  whom it reports to, a preset, or the server's New bot defaults; another department is refused;
- **keep their department's Vault** (Settings → Vault): the names of saved secrets and the sites of saved logins kept to
  their departments' bots, narrowed to those bots, with **Add secret**, **Add login**, **Change** and **Delete**. They add
  an item for one or more of their departments' bots (never every bot), and change or delete only an item kept to their
  own departments' bots alone: one also given to another department's bots or to every bot says an admin changes it. A
  saved value, username, password or 2FA key is never shown again, only replaced. Never anything from 1Password or
  Bitwarden; never a member's own entry (see "Members' own Vault entries"). Saving a login whose site and username another
  department already has is refused, and so is changing a key an MCP server uses. Each change is a
  `department-vault.*` row in Settings → Activity.

Limits, on purpose:

- A template that makes group chats, has a team lead (Chief of Staff), connects shared apps or adds preset bots is
  refused ("Ask an admin to add it"); the library list shows only its one-bot templates. A folder on the server cannot
  be imported.
- Bitwarden, 1Password, Vault items given to every bot or to another department, AI account limits (`/api/plan-usage`), Settings → Spending and
  upstream's own New bot, Team library and Import stay admins'.
- New bot sits in the desktop bot list's + menu; phones do not show it.
- Every check reads `department-access.json` on each request; while it is damaged nobody is a department admin.

| Method and path | Who | Answer |
| --- | --- | --- |
| `GET /api/growth99/me` | everyone | adds `departmentAdmin: [names]` (`""` is General; empty for admins) |
| `GET /api/growth99/usage/insights?from&to&tz` | admins (whole server), department admins (their departments) | upstream's insights shape |
| `GET /api/growth99/usage/all-time`, `GET /api/growth99/usage/accounts` | same scoping | as before |
| `GET /api/growth99/usage/limits-summary` | everyone signed in | each provider's limits across its accounts, no account named (see "Limits left") |
| `POST /api/bots` | department admins too | `{ name, title?, description?, modelSelection?, requireAvailableModel?, look fields, section? }` |
| `GET /api/growth99/department-bots/templates` | admins, department admins | the library catalog, one-bot templates only |
| `POST /api/growth99/department-bots/import` | admins, department admins | `{ department, library \| url \| files, preview? }` → `201 { bots, routines, … }` |
| `GET /api/growth99/department-vault` | department admins | `{ departments, bots, secrets: [{ id, name, bots, editable }], logins: [{ id, site, bots, editable, hasTotp }] }` |
| `POST /api/growth99/department-vault/secrets` | department admins | `{ name, value, bots: [ids] }` → `201` with the list |
| `PATCH`/`DELETE /api/growth99/department-vault/secrets/<id>` | department admins, own items | `{ name?, value?, bots? }` → `200` with the list |
| `POST /api/growth99/department-vault/logins` | department admins | `{ site, username, password, totp?, bots: [ids] }` → `201` with the list |
| `PATCH`/`DELETE /api/growth99/department-vault/logins/<id>` | department admins, own items | `{ site?, username?, password?, totp?, bots? }` → `200` with the list |

Code: `growth99/server/department-admins/` (`scope.ts` who administers what, `hooks.ts` the call from upstream's create
route, `bot-create.ts` the body it allows, `bot-routes.ts` templates and import, `vault.ts`), `growth99/server/usage/`
(`access.ts`, `insights.ts`), `growth99/src/sidebar/DepartmentNewBot.tsx`, `growth99/src/DepartmentVault.tsx`.

### Look and feel (Growth99 design, Version 6)

The whole app follows the Growth99 design canvas "Growth99 OpenBot revamp", **Version 6** pages (dark and light), on
desktop (768px and wider). Phones keep upstream's layout with the Growth99 colours.

- **Theme** (`growth99/src/theme/growth99-theme.css`, loaded after upstream's `styles.css` from `src/main.tsx`):
  restyles upstream's default skins, **Midnight** (dark) and **Daylight** (light), through upstream's CSS variables
  (`--color-*`, `--radius-*`, `--font-sans`). Neutrals are V6's green-tinted greys, the accent is teal (`#3FB8AA` dark,
  `#0E6B66` light, accent text `#0A5450`), and light cards get V6's two-layer shadow. Upstream's other skins are
  untouched. The file is the only owner of the tokens; screens read them:
  - fonts, bundled (no Google Fonts request): **Instrument Sans** for the UI (`--font-sans`) and **Bricolage Grotesque**
    for titles and big numbers (`--g99-font-display`), from `@fontsource-variable/*` in `package.json`;
  - extra tokens: `--g99-subtle`, `--g99-accent-tint`, `--g99-accent-hover`, `--g99-warning-fill`, `--g99-warning-tint`,
    `--g99-warning-ink`, `--g99-danger-tint`, `--g99-card-border`, `--g99-shadow-card`, `--g99-shadow-pop`,
    `--g99-shadow-primary`, `--g99-hero` (the hero gradient), `--g99-glass*`, `--g99-scrim`, `--identity-lime`, and the
    shell's `--g99-nav-width` (240px) and `--g99-topbar-height` (68px);
  - shared recipes for every screen: `.g99-btn` (`data-kind="primary" | "warning" | "danger" | "ghost"`), `.g99-seg`,
    `.g99-badge`, `.g99-pill`, `.g99-tag`, `.g99-kbd`, `.g99-toggle`, `.g99-card` with `.g99-card-head`, `.g99-meter`
    (`data-tone` from `limits-left.ts`), `.g99-plate` (a provider mark, `growth99/src/shell/ProviderTile.tsx`),
    `.g99-field`, `.g99-tip` (tooltip from `data-tip`);
  - every bot without a picture is the robot on a circle tinted 16% with its identity colour (`Growth99Robot.tsx`).
  - scrollbars are upstream's slim 8px pill in Chrome and Edge. The theme never sets `scrollbar-color` or
    `scrollbar-width` there (both inherit and switch the pill off, so Windows draws its 15px bar); Firefox gets its thin
    scrollbar in the skin's colour. `stylesheets.test.ts` checks this.
- **Per-screen stylesheets** (`growth99/src/theme/screens/*.css`, imported by the theme): `shell` (nav, top bar, bot
  list, notifications, the + menu and palette additions), `inbox-home` (Home, Inbox, menus, dialogs, sign-in),
  `automations`, `team-apps-usage`, `settings`, `bot-panel`. They target upstream's `data-look` and other `data-*`
  attributes, never Tailwind class names.
- **The shell** (`growth99/src/rail`, `growth99/src/shell`, `growth99/src/sidebar`):
  - the 240px workspace nav: the brand row (custom title, server address), Home, Bots, Inbox (count), Automations
    (how many stopped), Team, then Apps, Usage, **Connect** (kept, though V6 leaves it out) and Settings; the
    "Spent in 30 days" card with a line of each day (admins: the server, department admins: their departments, from
    upstream's insights or `/api/growth99/usage/insights`; members see no card); the "AI limits left" card (everyone
    signed in: admins from the Usage page's reads, `/api/plan-usage` and `/api/growth99/usage/limits`; members,
    department admins and viewers from `/api/growth99/usage/limits-summary`, which names no account), one row per
    connected provider with what is left across its accounts (see "Limits left": a pool's windows are averaged, the
    tightest is the row) and, on hover or focus, its details beside the nav: every window across the accounts with what
    is left and when it resets, how many of its accounts can run, and for admins each account by its Settings name with
    what is left of its tightest window and, when it has more than one, every window ("5-hour 92% · Weekly 75%"). A long
    account name is cut with "…" (the full name on hover), so the numbers stay inside the box (Escape closes them). The card's title opens Usage for admins and department
    admins; members' rows show their details only. They are
    drawn in the page's `<body>` at a fixed place (`growth99/src/shell/floating-tip.ts`), because the nav scrolls and
    a scrolling box clips whatever sticks out of it; the account row (name, role) with upstream's account menu, and
    the theme switch;
  - **Collapse menu** (the button at the end of the brand row) folds the nav to a 72px icon rail and **Expand menu**
    brings it back. Folded, each item names itself in a tooltip beside the nav on hover or keyboard focus, counts are
    small badges on the icons, the spend card is one icon that names the total, and the limits card keeps a provider
    mark and what is left per row, with the same details on hover. The choice is kept per browser
    (`localStorage` `growth99.nav.collapsed`, `growth99/src/shell/nav-collapse.ts`) and marks
    `<html data-g99-nav="collapsed">`, which sets `--g99-nav-width` to 72px, so the top bar, the bot list, Home, Inbox,
    Settings, Usage and Templates follow. Desktop only; phones keep upstream's drawer;
  - the 68px top bar, drawn by the nav over the main column (no upstream line added): search opens upstream's command
    palette (Ctrl K); "N need you" (Inbox asks, fixes and stopped automations) opens the Inbox; "N working" opens Home;
    the bell opens the notifications popover; **New bot** opens upstream's own + menu (New bot, group chat,
    department, templates, Import, department admins' New bot), now hanging under the top bar;
  - the notifications popover over upstream's notification feed: All / Needs you (questions, approvals, sign-ins,
    secrets, failures) / Updates, Mark all as read, Open inbox, Notification settings, and **Full feed** for upstream's
    panel (pin, per-bot filter, clear, 500 entries) when the Notification feed setting is on. It is drawn in the page's
    `<body>` under the bell, so it opens over Home, Inbox, Usage and every other page;
  - the command palette gets an Automations group (matching routines), Actions (New bot, Check AI limits for admins,
    Inbox, Automations), a result count and key hints (`growth99/src/shell/PaletteExtras.tsx`);
  - the bot list (288px): "Bots", **Find a bot** (upstream's command palette) and a + (upstream's menu), then All /
    Needs you / **Working** as pills; rows with a 30px face, a status dot on it (teal while the bot works, amber while it
    needs you), the time or a teal dot for unread messages, and the chosen or hovered row on the raised colour.
    Department headers are quiet; their collapse arrow, ⋯ and Share show on hover or focus (the arrow stays while the
    department is folded). Only the chat shows it: Team and Apps are pages of their own
    without it (`growth99/src/shell/full-page.ts`), as Automations, Home, Inbox and Usage already were.
- **Opening the app** lands on Home on desktop, fresh or returning. An address with a query or hash (a chat link,
  `?desktop-settings=…`, a connect or pairing request) opens what it asks for instead, and phones keep upstream's bot
  list (`growth99/src/screens/inbox-home/landing.ts`).
- **Pages** (`growth99/src/screens/inbox-home/`):
  - Home: the hero (date, greeting, what is working and waiting, the quick ask, suggestions: run the stopped
    automations again, what finished today, which limits are low), the bots working now, the stat strip (needs you,
    runs today with finished and failed, Inbox, spent today, each with a line of its last 7 days: runs that did not
    finish, runs, Inbox lines and spend; no line while every day is zero), Needs you, Latest from your bots, Today (today's
    scheduled runs from the automations calendar model) and AI limits (admins);
  - Inbox: one card, the list (All / Needs you / Finished, Done kept) on the left and the chosen line on the right: a
    stopped automation shows its last 24 runs, when it stopped finishing and how to get it running (its fix, Run
    again, Open Automations); a result shows what the bot said with Open chat and Done; a question opens upstream's own
    reading view in the right-hand side, and choosing any other line closes it. A result read here stays in its place
    in the list until you leave the Inbox (the server files it under Done at once), so the lines never jump;
  - Sign in: the form on the left (email first, the pairing code one link away) and the hero aside on the right. The
    aside is the same for everyone and names nothing on the server, because nobody has signed in yet.
    A browser that is already signed in can still use a pairing link made on its own server: it signs in once more.
- Every upstream file touched is a one-line hook listed in [CUSTOMIZATIONS.md](CUSTOMIZATIONS.md).

Known differences from the design (kept because closing them would drop an upstream feature or needs real data):
- The nav keeps Connect, the account menu keeps Skill Burgers and upstream's other rows (branded rows still for the
  super admin only), and the bot list keeps upstream's collapse and the department ⋯ menu (shown on hover). Unread is
  no longer a filter, as in the design; unread bots keep their teal dot.
- No invented numbers: providers that share no remaining usage (Grok Build, Continue with ChatGPT) show a link to their
  own page; there is no "runs out around" projection, no per-key monthly budget and no "step N of about M".
- Notifications: no Snooze (upstream's feed has none); limit-pool moves are not notifications yet.
- Inbox: no inline reply and no "closest model at $0.01 a turn" suggestion; Change model is in Automations.
- Settings follow Version 6; see "Settings (Version 6)" below for what it draws and what it keeps.
- Chat: the model button shows the real model (in Advanced mode it stays in the composer), department headers keep
  upstream's collapse and ⋯ menu, and the call button stays in the composer. In Advanced mode, thread lists, Tools and
  the account row move to the tabs bar and the rail.
- Automations: now Version 6, see "Automations (Version 6)" below.
  (`--color-*`, `--radius-*`, `--font-sans`: Inter). Upstream's other skins are untouched. Every text colour clears
  4.5:1 on its surface; a few shades differ slightly from the design for that.
- **Per-screen stylesheets** (`growth99/src/theme/screens/*.css`, imported by the theme): `inbox-home`, `automations`,
  `team-apps-usage`, `settings`. They target upstream's `data-look` and other `data-*` attributes, never Tailwind
  class names.
- **Components** (`growth99/src/rail`, `growth99/src/sidebar`, `growth99/src/screens/<area>/`):
  - the left rail (Home, Bots, Inbox, Automate, Team, Apps, Usage, Connect (apps and MCP servers); theme, Settings, account; no Help link to upstream), each opening
    upstream's own page or panel; Home and Usage are Growth99 pages built on upstream's data;
  - the bot list header (Bots, search by name, role or department, All / Needs you / Unread / Working filters);
  - the chat screens (Version 6, see "Chat and bot screens" below), the Published apps header, the Version 1
    automation rows, the Inbox page header with quick ask, Settings as a page beside the rail.
- Settings: People keeps upstream's invite-link and refresh buttons and has no per-person device count; You and your
  bots keeps the About me text box and "Your name on this server"; Appearance keeps upstream's extra layout and pinned
  settings below Threads; AI folds its extra settings (routing, images) under "More AI settings".
- Settings wording (`growth99/src/screens/settings/SettingsWording.tsx`) shows the design's English labels; other
  languages keep upstream's text.
- Chat: department headers keep upstream's collapse and ⋯ menu. In Advanced mode, thread lists, Tools and the account
  row move to the tabs bar and the rail.
- Automations calendar: blocks follow the real schedules; dragging a block's edge to resize is not available there.

After an upstream merge, open each page in both themes. If upstream renames a variable, a `data-look` value or an
attribute, update the stylesheet: the page only falls back to upstream's look, nothing breaks.

### Settings (Version 6)

Settings follows the design canvas's **Version 6** Settings pages (Settings, SetDevices, SetImport, SetData, SetPeople,
SetFeatures, SetAI, SetYou, SetDesktops, SetGeneral, SetAppearance, Vault) in dark and light, on desktop. It is still
upstream's Settings: every page, row, fold and action is upstream's, restyled through its `data-*` markers in
`growth99/src/theme/screens/settings.css`, with a few Growth99 parts drawn into the pages
(`growth99/src/screens/settings/`, mounted from `SettingsBesideRail.tsx`).

- **Frame.** Settings sits on the frame right of the workspace nav and under the top bar (`--g99-nav-width`, default
  240px, and `--g99-topbar-height`, default 68px, which the shell may set). The Version 6 colours are set on the
  settings sheet itself (`[data-settings-sheet]`), so Settings reads them even where the app-wide skin is older. The
  nav card and the page column scroll as one; a newly opened page starts at its top.
- **Nav card** (`NavCounts.tsx`): titled Settings, its search, then the pages grouped as This server (Overview, Devices,
  Import & export, Data, People, Features), Bots and AI (AI, You and your bots, Desktops & browser, Vault, Spending) and
  This browser (General, Appearance). Devices, People, AI ("5 ready") and Vault show counts read from what Settings
  already reads. Pages Version 6 leaves out stay after the groups (Your account, and Storage, Installations or Plan where
  upstream shows them); Privacy is drawn inside General instead (`GeneralPrivacy.tsx`) and still opens from search.
- **Page header** (`PageCrumb.tsx`): the page's icon in a 46px accent tile, "Settings › Page" and the 28px title; the
  design's one-line intro on AI, People, Vault, You and your bots, Desktops, General and Appearance (English only, from
  `SettingsWording.tsx`). Actions sit beside the title through upstream's own header action.
- **Overview** (`OverviewCards.tsx`): the server's hero (its address, Running, the version and upstream's update action
  for the super admin only, and "Up for N days" once the server answers `GET /api/growth99/settings/overview`), four
  tiles (Devices with how many are online, AI providers ready or needing attention, People and admins, Vault items with
  2-step), Health (the bots' sandbox for the super admin, automations waiting on you, storage, Back up now which opens
  Import & export) and Address and sign-in (the domain with Change, which goes to upstream's address setting, and how
  people sign in). Upstream's Updates, In the sidebar and address groups stay below; At a glance is replaced by the tiles.
- **People** (`PeopleCards.tsx`): Copy invite link beside the title, an Invite someone card and Members as a table:
  initial, name (your own) or a masked address (`l•••@example.com`, the full address on hover), You, a role menu
  (Admin / User), devices, last seen, this month's spend and an actions menu (Invite link, Remove). It reads and saves
  the sign-in lists exactly as upstream's People section does, with upstream's helpers; on a server whose people a
  portal manages, upstream's section shows instead. Department access is drawn as **Who sees each department** (see
  "Department access" above): New role in its title row, a lettered tile per department with its bots and who it is
  given to, then Members see, Roles, Department group chats and Access levels.
- **AI** (`AiProviders.tsx`): Check again and Add a provider beside the title. Upstream's provider list is drawn as
  **Connected** (each provider's own mark from upstream's provider icons on a neutral plate, a status pill, how it signs
  in or its pool, what is left of its tightest limit across its accounts ("72% of gemini · weekly left across 5
  accounts", with "1 of 5 at limit" in the pill), read from the Usage page's limit reads, and Manage) and **Add a provider** tiles with See N more. Manage and Set up open upstream's own
  folds in place, where the Pool accounts switch and members' accounts are as before.
- **Vault**: Search the Vault (filters the list) and Add to Vault beside the title, a strip of counts (items saved,
  with 2-step sign-in, used by a bot), "Saved logins and keys" with All / Logins / Keys and their counts, and a table
  (Name with "Value hidden", Type, Used by, Last used, Change and Delete), then the encrypted-values note (worded for
  saved logins, since bots do receive key values). Members' Your Vault, the department Vault, Bitwarden, 1Password and
  the AI and app keys stay as before (the last three under "More: password managers and keys").
- **Every page** has the design's one-line intro under its title (`PageIntro.tsx`) and its wording (`SettingsWording.tsx`).
- **Features**: "In chats" and "Across the app" cards, an icon tile on each row.
- **General**: the shorter titles, Send key and "If you send while a bot is working" as segmented choices on the right,
  icon tiles on the notification rows.
- **Desktops & browser**: the browser row with its Ready pill, "Proxy", the Early tag on the warning tint, the desktops as
  three tiles.
- **Devices**: a strip of counts, Computers as a table (Device, Last seen, Status) with All / Online / Away and "Show N
  more", dashed empty boxes for phones and servers.
- **Import & export**: "Import" and "Export" cards, the backup import as a dashed box.
- **Data**: Export CSV beside the title, the storage total with its bar and legend and Clear attachments, "Keep or
  delete", and Activity's filters in its title row (`DataExport.tsx`).
- **You and your bots**: the photo on the left with the name and address beside it, Choose photo under it.
- **Appearance**: Theme as three picture cards (Light, Dark, Follow system) that press upstream's own choice
  (`ThemeCards.tsx`), "Use each bot's color for my messages", "Browser tab title", and Your themes last.
- **Other pages** keep their rows and get the Version 6 rows, switches (40×24), segmented choices, selects, status pills
  ("Ready", "Not set up", "Needs attention" with the warning Set up), the Online pill, merged cards and empty states.

Kept although Version 6 does not draw them: Features → Department group chats; Appearance → Tab icon, Chat text size (a
menu, not the design's choice), Sidebar color, Reset look and the extra layout settings; You and your bots → About me,
New bots, Limits, Early and "Your name on this server" (the Name field saves it for non-owners); General → the
notification permission row, Privacy and all seven Close-unused choices; Desktops → browser profiles and desktop details;
Devices → the server's own card and Add a device in the header; Import & export → Move from another bot app and From
your AI apps; the AI page's Backup model, its "More AI settings" fold and Other services' descriptions; Data → Activity's
footnote and its fourth column; every upstream page outside the design.

Drawn differently, because nothing upstream holds the data: the Vault's "shown in chats" count (left out), a key's
"Webhook" type (Login or Key only), its ⋯ menu (Change and Delete stay buttons); "Rules for every bot" as numbered rules
with switches and "Add a fact" (upstream's text box stays); Appearance's Accent color and Spacing (no setting); Data's
Backups, event-log and memory storage (only attachments are measured) and the event-log limits as menus (number boxes
stay); Import & export's .zip drop zone, export choices, size estimate and Recent exports.

Not built, on purpose or open:

- The AI page's "When an account hits its limit: Wait / Next account / Backup AI" choice and Defaults card. Upstream
  keeps these as separate settings (continue after a limit, the backup model, and each provider's Pool accounts switch,
  which never rotates sign-ins of one Claude, ChatGPT, Grok or Antigravity plan); merging them into one choice needs the
  owner's decision. They stay as upstream draws them.
- Per-key monthly budgets ("$50 monthly budget") do not exist; upstream has one monthly spend limit (Settings →
  Spending).
- Overview's Restart, automatic backups ("Last backup today at 3:00 AM") and "Install updates automatically" need new
  server work and the owner's approval; Back up now opens Import & export, where Export full backup is.
- "Add a provider" is drawn inside the Connected card, not as its own card below a Defaults card.

The overview route is `GET /api/growth99/settings/overview` (admins) → `{ startedAt }`, in
`growth99/server/settings/overview.ts`; it is registered in `installGrowth99` with
`deps.routes.push(createSettingsOverviewRoutes())`. Until then the hero leaves "Up for" out.
### Chat and bot screens (Version 6)
The chat, the bot's screen, the model menu, the bot's profile, a new chat and deleting a bot follow the design canvas's
**Version 6** pages (V6Main, V6ChatPanel, V6PanelScreen, V6PanelRoutines, V6PanelData, V6ModelPicker, V6BotProfile,
V6NewChat, V6DeleteBot), dark and light, from tablet width up. Phones and upstream's other skins keep upstream's screens.
Colours, fonts and shadows come from the theme's variables (`--color-*`, `--g99-accent-tint`, `--g99-warning-tint`,
`--g99-font-display`, `--g99-shadow-*`), each with a fallback so the screens read right before the theme sets them.
- **Chat card**: one rounded card. Its 62px header has the bot on its 36px identity plate with the status dot, its name
  and what it is doing, then icons with tooltips: **Show the bot's screen** (tinted while it is open), **Call** (the
  composer's own call button), **Open profile** and **More** (upstream's bot menu). Thread tabs sit in the row under it,
  22px apart, the open one underlined in the accent, then + for a new thread (upstream's bot button in that row is left
  out: Open profile does the same). The chat's own controls (pins, share, live call) stay; without thread tabs they end
  the header row.
- **Conversation**: full width, a date line between hairlines, your messages in the accent-tint bubble with the time
  under them, each bot message as plain text (at most 680px) beside its 34px face under its name and time, the bot's
  steps ("Worked for …") and work summary as quiet lines under its face, and cards that wait for you on the warning tint.
- **Composer**: the field on its own line, then attach, the **model** (plain text) and **Skills** (an icon that types
  the "/" opening upstream's skills and commands), then the context, voice and send buttons. This is upstream's Advanced composer, used
  in Simple mode too on these skins (`growth99/src/chat/v6-layout.ts`), so the model chip is in the composer in every
  mode and the header no longer shows it (viewers, who have no composer, keep it in the header). With the bot's screen
  open the header drops Call and the composer drops the model and Skills.
- **Bot's screen**: a 400px card beside the chat with the bot's face and "<name>'s screen" over underlined tabs: Screen,
  **Routines** (now in Simple mode too, `growth99/src/chat/panel-tabs.ts`; Simple mode keeps this tab strip instead of upstream's heading and links), Browser, Data, and Files or Phone where
  upstream shows them. Where the bot works is a list of radio rows.
- **Model menu** (`growth99/src/chat/ModelPickerPanes.tsx`): connected providers as tabs on the left with how much each
  has left (upstream's limits) and a provider mark, the chosen provider's models as radio rows with a one-line note and
  a tag (`model-catalog.ts`, matched on the model id; unknown models show their name alone), the model in use first,
  "Use <bot>'s own model … Reset" when the thread has its own pick, Reasoning as a segmented control (Auto and upstream's
  levels), Add a provider and Manage providers. The account pool line (Pool of N accounts, Pick one account / Use the
  whole pool) and upstream's usage bars sit at its foot. It takes upstream's menu data and actions unchanged, so picks,
  the admin-pick-sets-the-bot rule, sign-ins, favourites and hidden models (the eye on a row; "Hidden models" at the foot
  of the list brings one back, per browser) work as before. Its columns scroll without a scrollbar.
  **Add a backup AI** (Bot settings and the bot profile) opens the same two panes.
- **Bot profile** (`growth99/src/screens/team-apps-usage/Growth99BotProfile.tsx`): a page on the frame with a
  breadcrumb, an identity-tinted hero (status, department, lead, model, where it works; Message, Pause, Settings,
  More), **its week in numbers** (turns this week and how many finished, average turn against last week, handoffs in
  from other bots and from whom most, spend in 30 days and its share), tabs to upstream's Instructions, Skills, Routines,
  Memory and Activity pages, then numbered standing instructions, recent activity (opens the thread), Model with
  upstream's backups, Skills, What it can use and Works with. More holds All settings and upstream's bot menu (rename,
  move, archive, delete).
- **New chat**: an empty chat asks "What should your bots work on?", offers **Best bot for the job** (the team's Chief of
  Staff routes it; or pick a bot by name) and a card per active bot with what it is for. Picking types "@Name " into the
  composer; nothing is sent until Send.
- **Deleting a bot** (`growth99/src/chat/DeleteBotDialog.tsx`): what is lost (threads, routines, memory notes and
  learned skills), **Archive it instead** (upstream's archive with its Undo notice; never the last active bot or the
  place's own bot; a Chief of Staff keeps upstream's archive-instead), and typing the bot's name to confirm.
The numbers come from `GET /api/growth99/bots/<id>/stats` (`growth99/server/bots/stats.ts`), read from upstream's usage
ledger with the Usage page's access: admins for every bot; department admins for their departments' bots once the route
is in their `CLIENT_ALLOW` row; everyone else is refused and the profile leaves the numbers out.
Known differences from the design: the Screen view keeps upstream's live screen above where the bot works, and the
radio rows show upstream's short note only where upstream has one; the bot's screen has no Open full screen button in
its header (upstream's own full-screen control stays in the view); the Browser view keeps upstream's browser (no
"What it's doing" list yet); the composer's placeholder is upstream's; the model menu shows no price per turn (no source
for it); the profile's numbers have no sparklines; "step N of about M" is not shown (no estimate exists).

### Product name and people's names

- The app says **Growth99 Bot** wherever upstream says MausBot or OpenMausBot: the tab, the installed app, every
  translated string (rewritten in `t()`, so upstream's locale files stay untouched) and server-written text. Links and
  identifiers keep upstream's name, and so do the license and attribution files. A bot's own name is the bot's data:
  rename the default bot in its settings if it is still called MausBot.
- **Sign-in code emails.** Without a mail server of its own, the server asks upstream's account service
  (`accounts.openmausbot.com`) to send each code, which mails it from `noreply@openmausbot.com` with upstream's words; that
  cannot be changed from here. To send codes from your own address, set `OMB_SIGNIN_SMTP_URL` and `OMB_SIGNIN_SMTP_FROM`
  (for example `Growth99 Bot <signin@growth99.com>`) in the server's `.env` and restart it (`deploy/.env.example`,
  "signing in" in `docs/self-hosting.md`). Those emails say "Your Growth99 Bot sign-in code"
  (`growth99/server/people/sign-in-mail.ts`).
- Upstream keeps one profile on a self-hosted server, the owner's, and sent it to everyone, so every signed-in person
  saw the owner's name. Each person now gets their own name (Settings → Your name on this server, else one made from
  their address) and address; the owner keeps the full profile. For them, the Name field in Settings → Your account (You
  and your bots) saves that own name and shows it at once, and their chat messages carry it. The owner is the session
  without an address (the server's own machine, or a device paired with the owner's token), or the address saved in the
  profile; upstream also took the only admin for the owner, so an admin invited by email showed and sent messages under
  the owner's name. Code: `growth99/shared/product-name.ts`, `growth99/server/people/own-profile.ts`.
- Upstream (v0.1.206) gives each member of a self-hosted server their own About me and photo (Settings → You and your
  bots, saved with `PUT /api/me`; a bot reads them in that member's own conversations), but only when the server's
  profile holds an address, and it still takes a lone admin for the owner. Here everyone who signed in with an address
  other than the profile's gets their own, also when the profile has none and for admins invited by email: upstream's
  `selfHosted.member` check is widened by `hasOwnProfile`. Their own profile shows the name they chose, else one made
  from their address.

### Upstream's branding: the super admin only

The **super admin** is the person who runs the server: the owner on its own machine, or an admin session paired with
the owner's token, which has no email address. Admins invited by email and members are not. Only the super admin sees
upstream's own branding; everyone else uses the app without it. Nothing is removed for the super admin.

- Account menu: Help Center, What's new, Send feedback, Check for updates, About and Announcements (Keyboard shortcuts
  stay for everyone).
- Upstream's notices and pop-ups: What's new slides, the Cloud offer, Star on GitHub, Product Hunt, release cards.
- Settings: the server's version, updates and Bots' sandbox (with upstream's install command), and This app's Updates and
  Help blocks (Help Center, feedback, About). Language and notifications stay for everyone.
- `GET /api/growth99/me` answers `superAdmin`; the app marks `<html data-g99-super-admin>` for the stylesheet.
- Bots' own messages and file paths (`/data/.openmausbot/…`) are the bots' data and are not changed.
- Code: `growth99/server/people/super-admin.ts`, `growth99/src/branding/super-admin-only.tsx`,
  `growth99/src/theme/screens/settings.css`.

### Connected tools for members

Members open **Connect** and see which apps are connected and which can be, without whose account each one is (the
account names and ids are replaced). Connecting or removing an app stays an admin's, as upstream has it, because
connected apps are shared by every bot; a member who presses Connect reads "An admin connects apps for everyone here.
Ask an admin to connect this one." Code: `growth99/server/connected-tools/member-view.ts`.

**Apps → MCP servers** works the same way: members and department admins see the shared MCP servers, on or off, by name
and, for a remote one, its site only. No command, arguments, address path, header or variable names, since those can
hold a key, and no bot's own server, whose bot they may not see. Before, upstream refused them the list and the panel
stayed on "Loading MCP servers…". Adding, changing and removing a server stay admins'. Code:
`growth99/server/connected-tools/mcp-member-view.ts`.

**Signing in to an MCP server from a chat.** When a bot adds a shared MCP server that needs a sign-in (Basecamp, Linear,
any OAuth server), it shows a **Sign in** card in the chat. Upstream let only admins press it, so members and department
admins read "Only an admin of this installation can sign in to …". Now anyone signed in with an email address can sign
in from a card in a chat they can see. The sign-in is the server's, so every bot that uses that MCP server then uses it,
as when an admin signs in. Still refused: viewers (the view-only gate), people who signed in with a pairing code (no
address to tie the sign-in to), and a Team Cloud, which keeps upstream's rule (each person signs in to their own
servers). The same people can press **Sign in** on a shared server in **Apps → MCP servers** (for example Cloudflare);
before, that answered "forbidden: this session lacks the admin scope". They can also press **Test** and **Try again** on a
server reached by URL, so its row shows whether it connects and which tools it has instead of that error. A command-line
server's test starts a program on the server, so it stays admins' and a member reads "An admin tests this server,
because testing it starts a program on the server." Turning a server on stays admins': after a member's sign-in or test
a server that is off stays off until an admin turns it on. Adding, changing, removing and signing out a server stay
admins'. The page the browser shows after the provider's sign-in still says "return to OpenMausBot". Code:
`growth99/server/connected-tools/mcp-card-sign-in.ts`, `mcp-panel-gate.ts`, `growth99/src/mcp-member-sign-in.ts`, test `mcp-card-sign-in.e2e.test.ts` (a real server with a stand-in OAuth
provider, both ways in; set `G99_E2E_FORCE=1` on Windows).

### Webhook automations for members

Upstream lets members create, pause, run, edit and delete scheduled automations of the bots they see, but keeps webhook
automations ("When another app calls it") admins': a member opening one read "forbidden: this session lacks the admin
scope". On a self-hosted server, anyone who can see a webhook's bot (or room) may now create, pause, resume, run, edit and
delete it, and copy or replace its address. A webhook on a bot they cannot see (a department not given to them) is answered
as one that does not exist, and so is moving one onto such a bot. Viewers stay refused by the view-only gate; a Team Cloud
keeps upstream's rule. App-event automations are unavailable on a self-hosted server (upstream), so nothing changes there.
Code: `growth99/server/automations/member-webhooks.ts`, test `member-webhooks.test.ts`.

### Vault items for chosen organizations

With more than one organization, **Settings → Vault** asks server admins, when adding or changing a saved login or
secret, **Which organizations can use it**: Every organization (the default, and every item saved before) or only the
ones ticked. A bot in another organization cannot use the item, even when the item is given to every bot: it cannot
fill the login, read the secret, see it in its prompt or use it as an MCP server's key. A kept item shows "Growth99 only"
(the organizations' names) beside its name. An organization added later gets only the items left on Every organization.

- Saved in `<data dir>/growth99/vault-organizations.json` (mode 600): item ids and organization ids only. It fails closed:
  while the file is damaged no bot can use a saved login or secret, and changes are refused until it is fixed. Each change
  is a `vault-organizations.update` row in Settings → Activity.
- `GET /api/growth99/vault-organizations` → `{ organizations, items: { <item id>: [organization ids] }, error }`; `PUT`
  with `{ "id": "<item id>", "organizations": [ids] | null }` (admins). Members' own secrets, Bitwarden and 1Password
  items are not covered.
- Off on a My Cloud or Team Cloud. Code: `growth99/server/vault-organizations/scope.ts`, `growth99/shared/vault-scope.ts`
  (the check upstream's `loginUsableBy` calls), `growth99/src/VaultOrganizations.tsx`.

### Connectors: Google Analytics, Search Console, Merchant Center, BigQuery, Cloudflare

Admins open **Connect** (Apps). Under the Google card, and under Marketing or Developer tools, there is a card for each
of these hosted MCP servers. Each card lists its accounts. **Connect** adds the first one. **Add another account** asks
for a name (the clinic or brand) and signs it in. **Connect again** restores an expired sign-in, and **Remove** deletes
an account. Each account is an ordinary URL MCP server named after it (`google-analytics`,
`google-analytics-smile-dental`, `search-console-g99`), so bots see which account each tool belongs to. Choose
which bots use each account in Bot settings, as for any MCP server. The accounts also show in Apps → MCP servers.

| Card | Endpoint | Google scope |
| --- | --- | --- |
| Google Analytics | `https://analyticsdata.googleapis.com/mcp/v1` | `analytics.readonly` |
| Google Search Console | `https://searchconsole.googleapis.com/mcp` | `webmasters.readonly` |
| Google Merchant Center | `https://merchantapi.googleapis.com/mcp` | `content` |
| Google BigQuery | `https://bigquery.googleapis.com/mcp` | `bigquery` |
| Cloudflare | `https://mcp.cloudflare.com/mcp` | none (Cloudflare's own sign-in) |

- **Google needs a Google app (client ID and secret), entered once.** Google signs in only apps registered with it. The
  Google connectors use the app saved on the Google card. Without one, the first Google card's **Set up** takes a client
  ID and secret, and every other Google connector reuses them. In Google Cloud, create an OAuth client of the
  "Web application" type and add the redirect URI the card shows (the Google card's, `http://127.0.0.1:<port>/mcp-oauth/callback`).
  In that project, turn on each product's API (Google Analytics Data API, Search Console API, Merchant API, BigQuery API).
  On a server reached from another computer, the browser ends on a page that does not load after sign-in. Paste that
  page's address into the card, as on the Google card.
- **Cloudflare** registers itself when you connect (dynamic client registration), so it needs no app.
- Google Ads, Tag Manager, YouTube Analytics, Display & Video 360 and Business Profile have no Google-hosted MCP server
  yet (checked 2026-12-18). For paid media, use AdPlug's cards (Google Ads, LinkedIn Ads, Merchant Center, Meta) or
  BigQuery with the Google Ads export.
- A sign-in is checked by listing the server's tools. A server that answers no tools stays off.
- Admins only: members and department admins do not see these cards. The server refuses them all three actions.

Code: `growth99/shared/connectors.ts` (the catalog and account names), `growth99/server/connectors/google-app.ts`
(which Google app signs in), `growth99/src/connectors/Growth99Connectors.tsx` (the cards), `growth99/src/connectors/logos.ts`
(the brand marks: Google Analytics, Search Console and BigQuery from Simple Icons 16.31.0, CC0, as upstream's own;
Cloudflare's is upstream's. Merchant Center has no free-licensed mark, so its card shows a shopping bag in Google blue).

### Members' own Vault entries

On a self-hosted server each member (signed in with an email address) keeps their own secrets: keys, tokens, passwords.
This is upstream's per-person Vault, which a Team Cloud already has, turned on for self-hosted members.

- **Settings → Vault** shows a member **Your Vault**: their own secrets, with Add secret, Change and Delete, and which
  bots may use each (every bot they use, or some of the bots they see). A saved value is never shown again.
- **In chat**, when a bot asks a member for a secret (the "Save securely" card), the member types it in and it is kept
  as their own secret, given to that bot, with upstream's delivery (a private file for 24 hours, or a reference for the
  bot's own tools). A member answers only a card the bot showed for that member's own message; a card asked for someone
  else's message still says only that person can enter it. Before, every member read "Only a workspace admin can enter
  this secret."
- **Who uses them**: a bot uses a member's own secret only in a turn that answers that member's own message (upstream's
  run owner). The next time the bot asks for the same name in that member's turn, it gets it without a card. Another
  person's turns, routines, webhooks and API calls never get it.
- **Who sees them**: only that member. Other members, department admins, admins and the super admin never see their
  names or values, and the member never sees theirs: Settings → Vault and `GET /api/vault` list a member's own alone,
  and an admin's Vault lists the server's secrets alone (upstream's Team Cloud rule: names of members' own entries are
  not shown to admins either). Members never see the server's secrets, saved logins, Bitwarden or 1Password.
- People who signed in with a pairing code have no address to keep entries under: Your Vault says so, and the server
  refuses them. Viewers cannot add or change anything (the view-only gate). Admins keep upstream's Vault unchanged; an
  admin who answers a secret card still saves a secret for the whole server.
- Saved logins stay admins' (upstream keeps logins for the whole server only).

Limits, on purpose or open:

- Conversations on a self-hosted server are shared by everyone who sees the bot. The value never goes into chat, but a
  bot that misbehaves could repeat it, and the 24-hour file sits in the bot's own folder, which the bot's later turns for
  other people can also read until it is deleted. Keep restricted secrets to bots in a department only the right people
  see.
- A member removed from the sign-in list keeps their entries on disk (encrypted, unreadable to anyone else); nothing
  deletes them yet. Their secrets were saved under their address, so signing in again with it gets them back.
- Saved in upstream's members' secrets file beside the Vault (`person` is a hash of the address, as on a Team Cloud).

| Method and path | Who | Answer |
| --- | --- | --- |
| `GET /api/growth99/my-vault` | everyone | `{ available, reason?, secrets: [{ id, name, bots, source, … }] }` (names only) |
| `POST /api/growth99/my-vault/secrets` | members with an email | `{ name, value, bots? }` → `201 { secret }` |
| `PATCH /api/growth99/my-vault/secrets/<id>` | the entry's own member | `{ name?, value?, bots? }` → `200 { secret }`; anyone else's id is `404` |
| `DELETE /api/growth99/my-vault/secrets/<id>` | the entry's own member | `200`; anyone else's id is `404` |

Code: `growth99/server/member-vault/` (`person.ts` whose entries a session keeps, `readers.ts` upstream's Vault readers
for members, `secret-cards.ts` members answering their own cards, `routes.ts`), `growth99/src/MemberVault.tsx`. Test:
`member-vault.e2e.test.ts` (a real server with the fake engine; set `G99_E2E_FORCE=1` on Windows).

### Custom title

Admins set the browser tab's title in **Settings → Appearance → Look → Title** (for example "Growth99 Bots"). Everyone
on the server sees it the next time they open the app; empty goes back to the default ("MausBot"). An unread count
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

### Bitwarden: item names and which bots may use each

Settings → Vault shows each Bitwarden item by **its name in Bitwarden**, with the username and site under it, so ten
logins of google.com can be told apart. Search finds names too.

- **Which bots.** **Change** on a Bitwarden login or secret opens **Who can use it**: all bots, or only the ones picked.
  A bot left out cannot fill the login, does not see it in its prompt, and cannot read it by name, by a `bw://` reference
  or through an MCP server whose key it is. A bot that shares a browser profile with a bot left out cannot use the login
  either (upstream's rule: both would be signed in). Items stay read-only here; Bitwarden itself is never changed.
- **Items nobody chose bots for** are open to every bot, as upstream has it, so nothing stops working when this arrives.
  **More: password managers and keys → Bitwarden → Items you have not chosen bots for** closes them all instead: then a
  new item is used by no bot until an admin picks one.
- **Picking the right login.** A bot's prompt lists each login with its name when the name adds something (a name that is
  only the username or the site is left out). A person can name a login by username, by its Bitwarden name, or by the part
  of an email before the @; only whole matches count, and when more than one fits, the bot is told which and asks.
- **2-Step Verification.** A login with a 2FA key types the code itself after the password. Google moves its address to
  the 2-Step page before it takes the filled password box away; that box is now waited past (up to 10 seconds) instead
  of being read as Google asking for the password again (`growth99/server/bitwarden/outgoing-step.ts`).
- **Just added in Bitwarden?** The list is read again every 10 minutes, and each time a bot fills a login (at most once
  every 5 seconds). The bot is told to try `fill_login` even when the login is not in its list.
- It is off on a Team Cloud, where Bitwarden items stay as upstream has them.
- Bitwarden Secrets Manager and 1Password are unchanged (1Password has its own choice per vault and item).
- Saved in `<data dir>/growth99/bitwarden-access.json` (mode 600): item ids and bot ids only. It fails closed: while the
  file is damaged no bot can use a Bitwarden item, and changes are refused until it is fixed. Each change is a
  `bitwarden-access.*` row in Settings → Activity.
- `GET /api/growth99/bitwarden/access` → `{ unset: "all" | "none", error }`; `PUT` with `{ "id": "<Vault row id>", "bots":
  "all" | [ids] }` or `{ "unset": "all" | "none" }` (admins).
- Code: `growth99/server/bitwarden/access.ts`, `growth99/shared/login-names.ts`, `growth99/src/BitwardenAccess.tsx`.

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
  reading upstream's list. Do not loosen this. For a signed-out account, upstream weighs the bot's own backup list
  (`signedOutChosen`); the pool's accounts are added after it there too, from the account the thread is on.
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
of each account, without its address, CLI paths or install details, so the cards group them by engine instead
(`growth99/src/member-account-group.ts`): Claude, Antigravity, and Codex as ChatGPT; pay-per-use keys and custom
endpoints are left out. Adding an account answers members with that same copy (`growth99/server/accounts/member-answers.ts`;
upstream answers with the admin's). A ChatGPT account's copy keeps how it signs in (`authentication.method` alone,
`growth99/shared/member-copy.ts`), so a member gets the right sign-in steps (Continue with ChatGPT or a device code). A
member's Antigravity sign-in shows upstream's Google sign-in panel, with the box for the pasted code, and keeps it when
the account list is read again (coming back from the Google tab reads it) (`growth99/src/member-sign-in.ts`).

### Removing an account that bots use

Upstream refuses to remove an account while a bot, a backup or the new-bot default uses it. When another signed-in
account of the same provider exists, an admin's **Remove** now moves all of them to that account first (each keeps its
model), then the account is removed. With no other signed-in account of that provider, upstream's refusal stands.

Upstream removes only added accounts (`antigravity-<id>`, `claude-<id>`, `chatgpt-<id>`); each provider's first account
(the built-in `antigravity` or `claude`) stays, and on Claude and Antigravity its menu offered only Rename (upstream's
Hide sat in the card's Advanced fold). A built-in Claude or Antigravity account that is **not signed in** now offers
**Hide this account** in its own menu: upstream's Hide (`PATCH /api/instances/<id>` with `{ "hidden": true }`, sent with
`?moveBots=1`), so its bots move to another signed-in account first, as Remove does. It leaves Settings and every model
list; **Unhide** under More providers brings it back. ChatGPT's built-in rows keep upstream's Hide unchanged. Moving
and hiding stay admins' (upstream's `CLIENT_ALLOW` has no instance PATCH or DELETE for members).

**Hide unused** (Settings → AI, beside Check again) hides at once every provider or account that is not set up or is
signed out, and that no bot or backup AI uses. It lists them first and never removes anything; the server still refuses
one in use (a thread or the new-bot default), and that one stays.

Code: `growth99/server/accounts/move-off-account.ts`, `growth99/src/pool/account-removal.ts`,
`growth99/src/screens/settings/HideUnusedProviders.tsx`.

### Whole pool or one account

In the chat's model menu, a pooled provider is **one entry**, the shared pool, not a row per account: in the Version 6
panes one tab "Antigravity (Google) · Pool of 4 accounts" with how the server moves between them, in upstream's Simple
list and Advanced rail one provider. The pool is named as the provider, never as the account in use: the pane title, the
model chip, "Use <bot>'s model" and the bot profile's Model card say "Antigravity (Google)", and the menu's foot says
"Pool of 4 accounts · another stands in if the one in use is signed out" (admins see the accounts on hover). The entry
stands for the account in use while it is signed in, else the first signed-in account, so a signed-out account never
makes the pool read "Sign in". Admins can press **Pick one account**: every account shows under its own name, and the
bot stays on the one picked, with no pool moves, until **Use the whole pool**. Saved per bot as `pinned` in
`account-pool.json`; `PUT /api/growth99/account-pool` with `{ "pin": { "botId": "…", "pinned": true } }`. Members
and department admins have **Pick one account** too, in the model menu and in a failed turn's Switch model: their menu
lists every account, and the one they pick is for their own chat only (members never change a shared bot), so when the
account in use reaches its limit they can move their chat to another account by hand. That list is kept per browser
(`localStorage` `growth99.pool.ownPicks`) until **Use the whole pool**. Nothing moves by itself at a limit.

The same-plan rule is unchanged: a pool of Antigravity (or Claude, ChatGPT, Grok) sign-ins only stands in while the one
in use is signed out. When that account reaches its usage limit the chat says so; the pool does not move by itself to
another sign-in of the same plan. To keep going, pick another provider in the failed turn's Switch model
(members can, for their chat), give the bot a backup AI of another provider, or turn on **Also use other providers**
(Usage → AI accounts and limits), which moves a limited thread to another provider's default model by itself.
Code: `usePooledPicker`, `usePoolNames`, `poolLine`, `poolEntry` and `poolEntryWords` in
`growth99/src/pool/AccountPool.tsx`; the provider names in `growth99/src/pool/provider-label.ts`.

### Model picks in chat

- For admins and the owner, a model picked in a chat's model menu also becomes the bot's model, as asking the bot
  does, so every new chat starts on it. A member's pick stays with that chat: members never change a shared bot.
- A thread keeps the model picked for it while that engine's last status check is unfinished. Antigravity's checks
  often run long, and upstream then moved the thread back to the bot's model for good ("This thread's model … isn't
  available"). If the pick really cannot run, the turn now shows the engine's own error.
- Code: `growth99/src/model-pick.ts`, `growth99/server/models/trust-picked-engine.ts`.

### Automations (Version 6)

The Automations page follows the Growth99 design canvas, **Version 6** pages (V6Automations, V6AutomationsCalendar,
V6AutomationDetail, V6NewAutomation, dark and light), on desktop under Midnight and Daylight. Phones and other skins
keep upstream's page.

- **Header**: "Automations", how many jobs there are and how many need you, the department menu (when there is more
  than one department), List / Calendar and New automation.
- **List**: one card with "Find an automation", a Show menu (All kinds, Scheduled, Webhooks, Needs attention, each with
  its count), a bot menu, the count and Pause all / Resume all (with Undo, on upstream's pause memory). Rows sit in
  **Needs you**, **Running fine**, **Paused** (and **Finished** for a one-time automation whose time passed); each group
  folds, and Running fine shows four rows and "Show N more" once it has seven or more. A row shows the bot in a warning
  ring while it needs you, its schedule, its last run in plain words ("Didn't finish 4 times", "Finished today, 6:10 PM",
  "Paused on December 1"), its one fix ("Run again", "Check usage", "Answer", "Sign in", "Edit", "Reconnect": upstream's
  own fix actions), its switch and More.
- **Run all again** (new): beside Needs you, runs again, one after another, every listed automation whose fix is Run
  again. It uses upstream's Run now; nothing new on the server.
- **One automation** (new card, replaces upstream's panel on desktop): opening a row narrows the list to the name and
  the last run and shows a 420px card: the bot, "Needs you" with why, the fix, Edit and Pause (Run now when nothing needs
  you); Schedule, Next run, **Model** with Change (pick a model for this automation or "the bot's model", which is
  upstream's `modelSelection` and keeps "Automations follow the bot's model" working), **Tells you** (the chat with
  the bot, or your brief for a routine that delivers to the brief); the **last 10 runs as a strip** with how many
  finished, each run with its time, result and **how long it took** (start to finish), "See all runs"; What it does;
  Open the chat with the bot; Delete. A webhook keeps upstream's address, calls, secret and Replace address; an app event
  keeps upstream's events. Upstream's own panel stays mounted (hidden) so it still marks failures as seen.
- **Calendar**: one card, the week (or a day) on 40px hours, opening on 8 AM and scrolling to the rest of the day;
  today's column tinted; a past block whose scheduled run did not finish is in the danger colour; schedules due at the
  same minute share one block ("3 daily checks", with a menu). A schedule that runs more often than hourly is left off
  the grid with a note ("… also runs every 10 minutes, all week. It's left off the grid so it stays readable."). The
  month and the bots to drag onto a time stay one button away (Month and bots). Clicking an empty slot, dragging a
  block, the reset markers and calls work as upstream's calendar.
- **New automation**: "What should happen?", three ideas to start from, **Who does it** with a **suggested bot** (new:
  a bot whose connected apps or MCP servers the words name, "Suggested, because it already works with Zoho Desk", else
  one whose name or job shares two of the words), a **preview** (new) "Here's what will be set up" (Runs, First run,
  Tells you) read from the words in the browser, and Create automation. Create sends the words to the bot exactly as
  upstream's box does; the bot still sets the real schedule, so the preview shows only for clear phrases (every
  weekday / day / Monday at a time, every N minutes or hours, the 1st of the month at a time, today or tomorrow at a time,
  a webhook) and says nothing otherwise. "Set the schedule myself" opens upstream's choice of editors.

Limits:
- The page carries its own copy of the V6 colours (`--g99-auto-*` in `automations.css`) until the shared theme has
  them. Titles use `--g99-font-display` when the theme defines it (Bricolage Grotesque), else the app's font.
- "Paused on <date>" reads the routine's last change, which is usually the pause.
- A run's duration is blank while it runs or when it never started.

Code: `growth99/src/screens/automations/` (`Growth99AutomationsTop.tsx` header and card slot, `AutomationRows.tsx` the
list, `AutomationSide.tsx` the card, `RunStrip.tsx`, `Growth99Calendar.tsx` with `calendar-model.ts`,
`NewAutomationParts.tsx` with `schedule-preview.ts` and `suggest-bot.ts`, `automation-row-model.ts` the wording,
`parts.tsx`), `growth99/src/theme/screens/automations.css`.

### Automations follow the bot's model

Upstream lets an automation (routine) keep a model of its own, and a run's conversation keeps the model it started on,
whatever the bot later moves to. Automations made while a bot was on one model (for example Antigravity
`gemini-3.8-flash`) then kept running there after the bot moved, and failed every run once that model or account was
gone ("Unknown model ID: gemini-3.8-flash"). Now:

- **When a bot's model changes** (chat's model menu, Bot settings, anything that changes the bot's model), its
  automations whose own model was the bot's old model follow the bot: their own model is cleared, which upstream reads
  as "uses the bot's model", so they follow every later change too. Their run conversations still on the old model follow
  as well. An automation set to a different model than the bot keeps it.
- **An automation whose model can no longer run** runs on the bot's model and follows it from then on: its account was
  removed, or its engine no longer offers the model. This is checked on server start, every 10 minutes, when the bot's
  model changes, and right before each run's turn (scheduled, manual and webhook runs; a run's conversation pinned to a
  gone model moves to the bot's model with a notice in it).
- **A model that is only limited stays.** A usage limit or no credit is not "gone": upstream's limit takeover and the
  account pool handle that.
- "No longer offered" is judged only for Antigravity, which refuses any id outside the list it gave, and only once that
  list was read from Antigravity. Claude, Codex and most other engines run ids their list does not show, so there only a
  removed account counts.
- Each move is a log line (`[growth99] automation … now follows its bot's model …`) and an `automation.model.follow` row
  in Settings → Activity (actor: the server). Nothing new is saved: the routine's own `modelSelection` is cleared.
- Code: `growth99/server/automations/follow-bot-model.ts`, `growth99/server/models/offered.ts`.

### Team, Apps, Templates and What's new (Version 6)

These pages follow the design's Version 6 pages, dark and light, from 768px wide. Their colours are the design's own
(`--g99v-*` in `growth99/src/theme/screens/team-apps-usage.css`), so they match whatever the global theme says; upstream
parts inside them read upstream's colour names, which take the design's values there.

- **Team**: Find a bot (filters the map), **New department** (upstream's own create dialog) and **New bot** (the
  template library) beside the title; upstream's Coordination and screens buttons stay there too. Then the "You" card
  with how many bots are working, need you and are idle, a line down to the departments, and the departments two to a
  row: a tinted header (letter tile, name, "N bots", a status bar, "1 working, 3 need you, 6 idle", **Message**, which
  tags it in the message bar, and for admins its ⋯ menu: edit, instructions, memory, share, delete), its bots in two
  columns (34px face, a status dot that bobs while it works, a "Lead" tag on its chief, what it is on, in the warning
  colour while it needs you) and "+ Add a bot to <department>" (upstream's add or remove bots). The footer has the
  legend ("No dot means idle"), upstream's message bar and a **Show screens** switch (upstream's own). Bots without a
  department are the "General" card; who hands work to whom stays in upstream's list under the map. The whole page
  scrolls, as the design does: the board grows with its departments, and the message bar stays in its last row.
- **Bot quick card**: pressing a bot opens a card beside its row and marks the row (tint and accent ring): its
  department, Working / Needs you / Idle (or Paused), what it is on (the thread's title, its latest step and when it
  started; no "step N of M", nothing estimates it), its model, **Message**, **Profile** and, for admins, **Pause** /
  **Resume** (upstream's `/api/paused`). Escape or a click elsewhere closes it.
- **Apps**: "On this computer · Only you can open these" with **All / Sites / Tools** (a saved app whose page declared
  data, state or connected apps is a tool; one that only shows is a site), each card's description and maker, and the
  Published card with "How publishing works". Upstream's cards, menus and actions are unchanged.
- **Templates** (upstream's Team library, opened by New bot): the design's "New bot" page with the category chips,
  template cards (description, "Try", what it works with, Add) and **Describe a bot** (closes Templates and opens your
  main bot to describe it in a chat). Community and organization templates stay below. Department admins keep New bot
  in the + menu with one-bot templates only (`DepartmentNewBot.tsx`).
- **What's new** (super admin only, as before): every update on one timeline card, its date on the left, "Version
  0.1.187" titles and Check for updates.

Code: `growth99/src/screens/team-apps-usage/Growth99TeamMap.tsx`, `TeamBotCard.tsx`, `Growth99AppsHeader.tsx`,
`growth99/src/screens/templates/TemplatesExtras.tsx` (mounted beside the Usage page's host), and
`growth99/src/screens/inbox-home/AnnouncementsHead.tsx`. The Version 1 rules for Templates (`automations.css`) and
What's new (`inbox-home.css`) are outranked by the Version 6 ones and can be removed by those files' owners. The
shell may set `--g99-nav-width` and `--g99-topbar-height` to place Usage and Templates beside its nav and under its top
bar (76px and 0 until it does).

### Usage page

**Usage** follows the design's Version 6 page "Usage and limits", in this order:

- A headline strip: what the period spent and how it compares with the same number of days before ("282% more than the
  30 days before"), the **Monthly budget** with what is left (only when the licence has budgets and a limit is set; it
  opens Settings → Spending), and **AI limits** (how many providers are low, with what is left and when it resets).
- **Spend**: the period's total with its daily bars (hourly for Today, monthly past 120 days; pointing at a bar shows its
  day, spend and turns, and the busiest one is marked), turns, the average a day and the busiest day. **Spend / Tokens**
  beside the heading switches every number between dollars and tokens.
- A strip of headline numbers: cost per turn (up or down from before), tool calls and "N failed", what caching saved
  (input tokens read from the cache, and the share of input that was), and the average turn (faster or slower).
- **Spend by bot** as a table (Bot, Turns, Per turn, a trend line of its daily spend, a bar, Spend; top 5, "See all N"
  and what the others spent together) and **Spend by provider**.
- **When work happens** (turns by weekday and hour, Monday first, with the busiest hour) and **Tokens by type** (cache
  reads, fresh input, output).
- **Limits left** (see below), **Bots waiting on a limit**, then **Alerts and budget** (the monthly limit, when set).
  The breakdown table, the runs list, spend by person, the monthly spend limit and prices stay in Settings → Spending.

The header has **Spend / Limits** (jumps down the page), the period menu (with **All time**: the total and the monthly
chart, as upstream's insights stop at a year) and **Export CSV** (per period, at most a year, upstream's limit). That is
the admins' page; a department admin sees Spend for their departments only (see "What department admins can do").
`GET /api/growth99/usage/insights?from&to&tz&bots=a,b` adds `{ bots: { <id>: [{ start, costUsd, tokens }] } }`, each
named bot's spend per day (at most 50 bots), for the trend lines, with the same access as the rest of the answer.

Not drawn from the design, on purpose: "On pace for $612" (no spend projection), "runs out around 9:40 PM" (the AI
limits cell shows what is left and when it resets), dollars saved by caching (nothing prices it; tokens and a share
show instead), "Tell me when a provider is running low" and "Switch to the backup AI automatically" (no such settings;
limit takeover keeps refusing same-plan switching).

Code: `growth99/src/screens/team-apps-usage/Growth99UsagePage.tsx`, `UsageSpend.tsx` and `usage-spend.ts` (Spend),
`UsageExtras.tsx` (the headline strip, When work happens, Tokens by type, Alerts and budget), `LimitCards.tsx` and
`RingGauge.tsx` (Limits left), `WaitingOnLimit.tsx`, `AccountLimits.tsx`, `limits-left.ts`,
`growth99/server/usage/insights.ts`.

#### Limits left

**Limits left** has a card per connected provider, the one with the least left first and at full width. Each card shows
the provider's mark (the app's own provider icons), its plan or "Pool of N accounts", a pill (Healthy, Running low, or
"1 of 4 at limit" while some of its accounts are at their limit; red only when every account is, or when the combined
number is 5% or less), a ring with what is **left** across its accounts, a bar per account named as in Settings → AI
(or per limit window for a single account), when that window resets ("Resets at 5:30 AM, in 9h 20m") and the bots that
use it. A pool also lists every combined window beside its ring ("Gemini · 5-hour 96% left, resets Tue 12:43 AM",
"Gemini · Weekly 72% left, resets Sun 5:43 PM"), and each account's bar has a line with all of its windows ("5-hour 99% ·
Weekly 93%"), so the 5-hour and weekly limits both show, not only the tightest.

A provider with several accounts is summed up per window (`growth99/shared/limits-combined.ts`, one helper for the
Usage page, the nav, Home and Settings → AI, and the server's members' summary): what each account has left of that
window, added up and divided by the accounts that report it, so 4 accounts at 100, 100, 100 and 0 leave 75%. The window
with the least left is the headline. Its reset is the soonest among the accounts at their limit in it (5% or less
left), else the soonest among all. An account that shares no limits (signed in, but its read failed) counts as an account
and is left out of the averages. The bars keep each account's own tightest window, so the one at 0 still shows.

Accounts are named as in Settings → AI (the account's name there), else by the address it signed in with, else
"Account 1", "Account 2" in Settings' order. **Details** opens every account's own tile: each limit window ("5-hour · 98% left · resets 2:30 PM", "Weekly · 6% left · resets Thu 9:00
AM"), what the account used in the period (`GET /api/growth99/usage/accounts?from&to`, admins) and how many bots use it.
Bars and rings are coloured by what is left (plenty; getting low at 25% or less; out at 5% or less), and each account
is read aloud as "Claude usage: 5-hour 98% left, Weekly 6% left". When a provider is getting low, a banner says so with
"Add a … account" (Settings → AI). Plan sign-ins group by provider; each pay-per-use key is its own card under its
Settings name. **Refresh** reads every provider again; **Manage providers** opens Settings → AI; "Also use other
providers" (the account pool) sits under the cards.

Not built from the design, on purpose: request counts ("3,445 of 9,000 requests left"), a run-out time, per-key
monthly budgets and budget alerts (no provider reports them and upstream has one monthly spend limit), Cursor's request
numbers (Cursor does not share them; its card links to Cursor's dashboard) and "Use the backup now" / "Move all to
backup" (a bot moves to its backup through upstream's limit takeover, which must keep refusing same-plan rotation; a
waiting bot's **Open** goes to its chat, where upstream offers the ways on).

How each provider's limits are read:

- **Claude, ChatGPT and Codex, OpenCode**: upstream's `/api/plan-usage`, unchanged (Claude reads the same sign-in
  Claude Code keeps: `.credentials.json` in its config folder, or the macOS Keychain; Claude on the Agent SDK still
  spawns the installed `claude` and keeps it there). Nothing here refreshes or writes a sign-in. When Claude's saved
  sign-in has expired the account says "Sign in again in Settings → AI → Claude to see its limits."
  A Claude signed in with a token from the server's environment (`CLAUDE_CODE_OAUTH_TOKEN`) reports no plan usage at
  all. Its card says so in plain words, not as a failure ("Limits not shown"), and Settings → AI says the same: to see
  limits, add a Claude account in Settings → AI → Claude and sign it in (added accounts never inherit that variable), or
  remove `CLAUDE_CODE_OAUTH_TOKEN` from the server's environment, restart the server and sign in to the first Claude
  account there. Nothing reads or writes the token.
- **Antigravity**: Google's own CLI, `agy usage --json` (1.5.25, "Show account quota usage"), one run per account,
  every enabled account including added `antigravity-<id>` ones. It runs exactly as the driver starts `agy` for that
  account: the same runtime, the same per-account profile and environment, the bot box, a wait for a sign-out in
  progress, and the driver's process tracking. `usage` takes no profile flag, but `agy`'s root takes
  `--gemini_dir=<profile> --app_data_dir=antigravity-acp`, so it reads the account's own sign-in, the one its turns
  use. This server never reads or reuses a Google token (upstream stopped that in v0.1.193; keep it that way). Each
  group becomes its own lines ("Gemini · Weekly · 93% left"); a reset time of 1970 means untouched, so full with no
  reset. Answers are kept 5 minutes per account (`?refresh=1` reads again), each run is stopped after 15 s, and two
  accounts are read at a time. While the server is short of memory, or turns wait for room, no `agy` is started: the
  last answer stands, or the account says to try Refresh in a few minutes, so the bots get that memory. A signed-out account, the Classic runtime, a slow or failed run each give a plain line
  on that account ("Couldn't read Antigravity's limits. Try Refresh."), never a broken page. An account whose config
  sets `usageMeter: false` is not read. `GET /api/growth99/usage/limits[?refresh=1]` (admins, upstream's
  `PlanProviderRow` shape: each group in `models`); the page reads it beside `/api/plan-usage`, so a slow CLI never
  holds the other providers. Verification fixtures set `OMB_TEST_AGY_USAGE_FILE` (a JSON file of each account's
  `agy usage --json` answer, by account id) instead of starting `agy` (`agy-fixture.ts`).
- **Everyone's summary**: `GET /api/growth99/usage/limits-summary` (everyone signed in, viewers too) answers
  `{ fetchedAt, providers: [{ driverKind, accounts, reporting, atLimit, windows: [{ section, label, left, resetsAt,
  accounts, atLimit }] }] }`: each provider's combined windows and account counts, never an account's name, address,
  id or plan. It reads what the admins' reads keep (plan usage 45 seconds, Antigravity 5 minutes per account, a read in
  flight shared), takes no `?refresh=1`, and starts no `agy` of its own while those are fresh. Pay-per-use keys and
  custom endpoints have no plan limits and are left out (`growth99/server/usage/limits-summary.ts`).
- **Grok** (SuperGrok): upstream's `/api/plan-usage`, which asks Grok's own CLI for its weekly limit. It answers later
  than the others, so the first read shows "Reading limits…" and the page reads again when it is in.
- **Grok Build** and **ChatGPT signed in with Continue with ChatGPT**: their providers give no remaining usage to apps;
  the account says so with a link to Cursor's dashboard or ChatGPT's Usage page, as upstream does. Nothing is scraped.

Code: `growth99/server/usage/agy-usage.ts` (parsing, JSON and the tab-separated text form), `agy-runner.ts` (starting
`agy`), `limits.ts` (cache, timeouts, the route). Upstream's `server/drivers/antigravity.ts` exports
`nativeSignOutDone` and `trackNative` for it.

### Usage since the beginning

The Usage page's period menu has **All time**: every turn since the first one recorded, by month once the range is
longer than 120 days. Upstream's ledger (`<data dir>/usage/YYYY-MM.jsonl`) was never pruned; only its insights were
capped at a year. Export CSV stays per period (at most a year, upstream's limit).
`GET /api/growth99/usage/all-time?tz=…` (admins). Code: `growth99/server/usage/all-time.ts`.

### Usage loads fast

- **One read for everyone.** The nav's spend and limits cards, Home, Settings → AI and the Usage page share each server
  read (`growth99/src/shared-read.ts`): a read in flight is shared, and the last answer shows at once while a newer one
  is read. The Usage page opens on the 30 days the nav already read, so its Spend shows without waiting; switching to a
  period shown before is instant, and a new period dims the old numbers until it arrives.
- **One summary per ledger state.** The server keeps each usage summary (upstream's `/api/usage/insights`, Growth99's
  scoped insights, All time and per-account use) while the month files it read are unchanged, for 60 seconds at most
  and 24 answers in all (`growth99/server/usage/insights-memo.ts`). All time keeps its answer 30 seconds through new
  turns. Growth99's answers are shared by everyone who reads the same rows (every admin, or department admins of the
  same departments and bots), so one new turn is summed up once, not once per open app; upstream's insights stay per reader.
- **Half the work per summary.** Local days and hours are read once per quarter hour (`local-clock.ts`).
- **Fewer live reads.** After turns start or end the page reads again 5 seconds later for Today, 15 for 30 days, 30 for
  90 days and a minute for All time; Last month never changes, and a hidden page waits until it is shown.

Measured on a fixture with 315,000 turns over 7 months (1,500 a day, 210 MB of ledger), opening Usage from the nav:
Spend showed after about 770 ms before and about 20 ms after; the page's opening requests took 1,170 ms on the server
before and 21 ms after; going back to a period already seen took 750 ms (30 days) or 2,200 ms (90 days) before, and
under 15 ms after. Right after a new turn, 30 days takes about 240 ms on the server (was 360) and 90 days 620 ms (was
1,070).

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

The bot profile (the chat header's Profile button) has a **Model** card: the bot's model with Change, and upstream's
backup list to add, reorder or remove the AIs it moves to at a usage limit. Change, or a click on the model row, opens
the model menu right there (upstream's `ModelPicker` for the bot's own model), not Bot settings. The **Settings** icon opens
upstream's full Bot settings in the same panel; the panel then keeps opening on Settings in that browser until
**Profile** (in the panel's header) is pressed.

**Grok Build can be a backup.** An AI can take over only when it has every tool the bot's main AI has. Grok Build may control
"This computer" only for a bot at Full access (it cannot ask a person first), and upstream read that as not having the
tool, so it refused Grok Build behind every other AI. It now counts as having it. The Full access rule itself is unchanged:
below Full access a turn on Grok Build never gets This computer. Another Grok Build sign-in still never carries a usage
limit. Chat-only AIs (the API key ones, such as Grok's API) still cannot back up a bot that works in files; the menu says
why above their models. Code: `growth99/shared/recovery-tools.ts`, `growth99/src/chat/BackupModelList.tsx`.

### Switching between sign-ins of the same plan: not built, on purpose

See Account pool above. Upstream moves a conversation to another AI, a pay-per-use key, or (with the pool) another
account the providers allow. It refuses to rotate sign-ins of one Claude, ChatGPT, Grok or Antigravity subscription to get past a
limit. Do not add it.

### Meetings on this server (free)

Bots can join Google Meet and Microsoft Teams meetings, write down what is said with speaker names, answer @notes
questions in the meeting chat and post a **Meeting notes** card with the transcript. Upstream needs a paid cloud computer
(Boat) for this. Here the server does it itself: no outside service, no key, no cost per meeting, and the audio never
leaves the server.

- **Use it**: ask a bot "join this client's meeting and take notes: <link>, the client is Smile Dental". People in the
  meeting see **"Smile Dental - Growth99 (notes)"**, a different name for every client. Without a client it uses the
  bot's own name, as upstream does.
- **Somebody in the meeting has to let it in.** It joins as a guest, because a signed-in Google account always shows
  that account's own name. It waits up to 10 minutes. A meeting that does not let guests ask to join refuses it.
- The first thing it does inside is post a line in the meeting chat saying it takes notes. Nothing is captured before
  that line is posted, and "@notes stop" makes it leave.
- **Several at once**: 6 meetings by default. `G99_MEETINGS_AT_ONCE` (1 to 30) changes it. A meeting is refused, with the
  reason in the chat, when the server is at that limit or has under 900 MB of memory free. Plan for about 1 GB of memory
  per meeting, plus about 1 GB for the speech model they share (estimates: measure on your server).
- **Busy server**: transcription waits in one queue and switches to a quicker model while more than 6 pieces wait. When a
  meeting ends the bot waits up to 2 minutes for the rest of its words. Anything later than that is lost.
- English only. No Zoom, and no Jitsi here (Chrome's own sandbox is off in most containers, so the server opens only
  Google's and Microsoft's pages).
- Restarting the container ends the meetings running in it. Update the server when no meeting is on.
- The short audio pieces sent for transcription stay in `<data dir>/growth99/meetings-work/` for a day, then they are
  deleted. The transcript stays with upstream's meeting records.
- It needs the programs in the Docker image (`G99_MEETINGS_DIR`). Elsewhere, or with `G99_OWN_MEETINGS=0`, upstream's
  rules apply (a Boat key). When both are there, this server is used.

Code: `growth99/server/meetings/` (`own-server.ts` runs the meetings, `transcriber.ts` the shared speech-to-text,
`whisper-worker.ts` its Python), `growth99/shared/meeting-name.ts` (the client's name).
`growth99/testing/pretend-meetings.ts` runs two pretend client meetings at once inside the image, with no network, on every
pull request that touches them. It does not prove that Google lets the bot into a real meeting: try that by hand.

### Using bots from your own application (Bot API)

Nothing to add here: upstream already has a per-bot HTTP API, documented in [docs/bot-api.md](../docs/bot-api.md).
An admin turns it on in **Bot settings → Advanced: Access → Bot API → Let apps talk to this bot**, copies the key, and
calls:

```sh
curl -X POST "https://<your server>/hooks/api/bots/<botId>/messages" \
  -H "Authorization: Bearer <key>" -H "Content-Type: application/json" \
  -d '{"message": "Hello"}'
```

## Testing

```sh
pnpm exec vitest run growth99          # unit and end-to-end tests of the customizations
pnpm exec tsc -p tsconfig.server.json  # server typecheck (includes growth99/server)
pnpm exec tsc -b                       # app typecheck (includes growth99/src)
pnpm exec oxlint --deny-warnings growth99
```

Upstream's own tests run with upstream's product name (`growth99/testing/upstream-names.ts`), so the rename never
breaks them; the app and Growth99's tests use Growth99 Bot. Some upstream tests fail on Windows on upstream's code too
(paths, cloud, Codex, git); compare against `main` before blaming a change.

`department-access.e2e.test.ts` starts a real server in a temporary folder, with an admin and two members, and
checks what each one sees.

## Taking upstream changes

See [UPSTREAM-SYNC.md](UPSTREAM-SYNC.md).

## Self-hosted workspace size

Set `G99_MAX_WORKSPACE_BOTS` to an integer from 100 through 300 and restart the server to change the workspace limit. Upstream's own `OMB_MAX_WORKSPACE_BOTS` does the same and wins when both are set. An unset or invalid value keeps the default of 100. Cloud homes always use 100. The limit includes archived bots and all organizations. Lowering the limit preserves existing bots and blocks new ones until the count falls below the limit. This setting controls inventory size only. Validate CPU, memory, worker concurrency, storage and provider quotas separately before scheduling sustained workloads.
