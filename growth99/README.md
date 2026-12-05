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
- **add bots** with **New bot** in the bot list's **+** menu (desktop), where admins find upstream's own New bot: a blank bot (name, and the department when they
  administer more than one), a one-bot template from the library, or a GitHub link to a template. The bot goes into
  their department and gets the department's audience from the start. They cannot set its settings, its audience,
  whom it reports to, a preset, or the server's New bot defaults; another department is refused;
- **see their department's Vault** (Settings → Vault): the names of saved secrets and the sites of saved logins kept to
  their departments' bots, narrowed to those bots. Never a value, username or 2FA key; never anything from 1Password or
  Bitwarden; never an entry given to every bot; never a member's own entry (see "Members' own Vault entries").

Limits, on purpose:

- A template that makes group chats, has a team lead (Chief of Staff), connects shared apps or adds preset bots is
  refused ("Ask an admin to add it"); the library list shows only its one-bot templates. A folder on the server cannot
  be imported.
- Bitwarden, 1Password, adding or changing Vault items, AI account limits (`/api/plan-usage`), Settings → Spending and
  upstream's own New bot, Team library and Import stay admins'.
- New bot sits in the desktop bot list's + menu; phones do not show it.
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
  - the left rail (Home, Bots, Inbox, Automate, Team, Apps, Usage, Connect (apps and MCP servers); theme, Settings, account; no Help link to upstream), each opening
    upstream's own page or panel; Home and Usage are Growth99 pages built on upstream's data;
  - the bot list header (workspace name, search, All / Unread / Needs you filters);
  - the chat screens (Version 6, see "Chat and bot screens" below), the Published apps header, the Version 1
    automation rows, the Inbox page header with quick ask, Settings as a page beside the rail.
- Every upstream file touched is a one-line hook listed in [CUSTOMIZATIONS.md](CUSTOMIZATIONS.md).

Known differences from the design (kept because closing them would drop an upstream feature or needs real data):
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

### Chat and bot screens (Version 6)

The chat, the bot's screen, the model menu, the bot's profile, a new chat and deleting a bot follow the design canvas's
**Version 6** pages (V6Main, V6ChatPanel, V6PanelScreen, V6PanelRoutines, V6PanelData, V6ModelPicker, V6BotProfile,
V6NewChat, V6DeleteBot), dark and light, from tablet width up. Phones and upstream's other skins keep upstream's screens.
Colours, fonts and shadows come from the theme's variables (`--color-*`, `--g99-accent-tint`, `--g99-warning-tint`,
`--g99-font-display`, `--g99-shadow-*`), each with a fallback so the screens read right before the theme sets them.

- **Chat card**: one rounded card. Its header has the bot on its identity plate (a spinning ring while it works), its
  name and what it is doing, **where it works** (opens the bot's screen on Screen), **Show the bot's screen**, **Start a
  call** (the composer's own call button) and **Profile**. Thread tabs and the chat's own controls (new thread, pins,
  share, live call) sit in the row under it; without thread tabs, those controls end the header row.
- **Conversation**: a date line between hairlines, your messages in the accent bubble with the time under them, each bot
  message as plain text beside its face under its name and time, the bot's steps and work summary as chips under its
  face, and cards that wait for you on the warning tint.
- **Composer**: the field on its own line, then attach, the **model chip** and **Skills** (types the "/" that opens
  upstream's skills and commands), then the context, voice and send buttons. This is upstream's Advanced composer, used
  in Simple mode too on these skins (`growth99/src/chat/v6-layout.ts`), so the model chip is in the composer in every
  mode and the header no longer shows it (viewers, who have no composer, keep it in the header). With the bot's screen
  open the header turns compact (screen and profile as icons) and the composer drops its chips.
- **Bot's screen**: a 400px card beside the chat with the bot's face and "<name>'s screen" over underlined tabs: Screen,
  **Routines** (now in Simple mode too, `growth99/src/chat/panel-tabs.ts`), Browser, Data, and Files or Phone where
  upstream shows them. Where the bot works is a list of radio rows.
- **Model menu** (`growth99/src/chat/ModelPickerPanes.tsx`): connected providers as tabs on the left with how much each
  has left (upstream's limits) and a provider mark, the chosen provider's models as radio rows with a one-line note and
  a tag (`model-catalog.ts`, matched on the model id; unknown models show their name alone), the model in use first,
  "Use <bot>'s own model … Reset" when the thread has its own pick, Reasoning as a segmented control (Auto and upstream's
  levels), Add a provider and Manage providers. The account pool line (Pool of N accounts, Pick one account / Use the
  whole pool) and upstream's usage bars sit at its foot. It takes upstream's menu data and actions unchanged, so picks,
  the admin-pick-sets-the-bot rule, sign-ins and favourites work as before.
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
- Upstream keeps one profile on a self-hosted server, the owner's, and sent it to everyone, so every signed-in person
  saw the owner's name. Each person now gets their own name (Settings → Your name on this server, else one made from
  their address) and address; the owner keeps the full profile. For them, the Name field in Settings → You and your
  bots saves that own name and shows it at once. Code: `growth99/shared/product-name.ts`,
  `growth99/server/people/own-profile.ts`.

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

### Usage page

**Usage** shows, in this order: upstream's Settings → Spending charts (overview, turns, cost per turn, cache hit rate,
turn time, when work happened, tokens by type, spend by person), then **AI accounts and limits**, then bots that hit a
limit. The breakdown table and the runs list stay in Settings → Spending. AI accounts has one row per provider with a
connected account (signed in, or reporting limits; an installed AI nobody signed in to is left out). Plan sign-ins
group by provider; each pay-per-use key is its own row under its Settings name. Opening a row shows each account and,
for every account, what it used in the period (`GET /api/growth99/usage/accounts?from&to`, admins). Headline tiles sit
above the charts. **All time** shows the total and the monthly chart (upstream's insights stop at a year). That is the
admins' page; a department admin sees the headline tiles, the daily chart and spend by provider for their departments
only (see "What department admins can do"). Code: `growth99/src/screens/team-apps-usage/Growth99UsagePage.tsx`,
`SpendingDetail.tsx`, `AccountLimits.tsx`, `limits-left.ts`.

#### Limits left

Each account shows what is **left** of every limit window, not what was used: "5-hour · 98% left · resets 2:30 PM",
"Weekly · 6% left · resets Thu 9:00 AM", each with a bar coloured by what is left (plenty; getting low at 25% or less;
out at 5% or less). Within a provider the account with the least left comes first, and each account is read aloud as
"Claude usage: 5-hour 98% left, Weekly 6% left". Under the headline tiles, **Limits** shows the tightest window of
each provider. Refresh reads every provider again.

How each provider's limits are read:

- **Claude, ChatGPT and Codex, OpenCode**: upstream's `/api/plan-usage`, unchanged (Claude reads the same sign-in
  Claude Code keeps: `.credentials.json` in its config folder, or the macOS Keychain; Claude on the Agent SDK still
  spawns the installed `claude` and keeps it there). Nothing here refreshes or writes a sign-in. When Claude's saved
  sign-in has expired the account says "Sign in again in Settings → AI → Claude to see its limits."
- **Antigravity**: Google's own CLI, `agy usage --json` (1.5.25, "Show account quota usage"), one run per account,
  every enabled account including added `antigravity-<id>` ones. It runs exactly as the driver starts `agy` for that
  account: the same runtime, the same per-account profile and environment, the bot box, a wait for a sign-out in
  progress, and the driver's process tracking. `usage` takes no profile flag, but `agy`'s root takes
  `--gemini_dir=<profile> --app_data_dir=antigravity-acp`, so it reads the account's own sign-in, the one its turns
  use. This server never reads or reuses a Google token (upstream stopped that in v0.1.193; keep it that way). Each
  group becomes its own lines ("Gemini · Weekly · 93% left"); a reset time of 1970 means untouched, so full with no
  reset. Answers are kept 5 minutes per account (`?refresh=1` reads again), each run is stopped after 15 s, and two
  accounts are read at a time. A signed-out account, the Classic runtime, a slow or failed run each give a plain line
  on that account ("Couldn't read Antigravity's limits. Try Refresh."), never a broken page. An account whose config
  sets `usageMeter: false` is not read. `GET /api/growth99/usage/limits[?refresh=1]` (admins, upstream's
  `PlanProviderRow` shape: each group in `models`); the page reads it beside `/api/plan-usage`, so a slow CLI never
  holds the other providers.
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
backup list to add, reorder or remove the AIs it moves to at a usage limit. The **Settings** icon opens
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
