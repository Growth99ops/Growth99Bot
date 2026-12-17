// Growth99 customization: a login's own name (a Bitwarden item's), so two logins of one site can be told apart by the
// people who read the Vault and by the bots that are asked for one by name.

export interface NamedLogin {
  site: string;
  username: string;
  name?: string;
}

const NAME_SHOWN_MAX = 80;

const plain = (text: string) => text.replace(/[\p{Cc}\s]+/gu, " ").trim();
const same = (a: string, b: string) => plain(a).toLowerCase() === plain(b).toLowerCase();

/** The name as a bot reads it; undefined when it says nothing the site and username do not. */
export function spokenName(login: NamedLogin): string | undefined {
  const name = plain(login.name ?? "").slice(0, NAME_SHOWN_MAX);
  return name && !same(name, login.username) && !same(name, login.site) && !name.toLowerCase().endsWith(`.${login.site.toLowerCase()}`) ? name : undefined;
}

/** `label`, with the login's name in front when it has one worth saying. */
export function withSpokenName(label: string, login: NamedLogin): string {
  const name = spokenName(login);
  return name ? `${JSON.stringify(name)}: ${label}` : label;
}

/** How a bot may ask for this login: its username, its name, or both. Empty for one it cannot ask for. */
export function askFor(login: NamedLogin): string {
  const name = spokenName(login);
  const username = login.username.trim();
  if (!name) return username;
  return username ? `${username} (named ${JSON.stringify(name)})` : JSON.stringify(name);
}

/** The logins `wanted` names: by whole username, else by name, else by the part of an email username before the @. */
export function loginsNamed<T extends NamedLogin>(logins: readonly T[], wanted: string): T[] {
  const asked = wanted.trim().replace(/^["'“”]+|["'“”]+$/gu, "");
  if (!plain(asked)) return [];
  const tests: Array<(login: T) => boolean> = [
    (login) => same(login.username, asked),
    (login) => same(login.name ?? "", asked),
    (login) => login.username.includes("@") && same(login.username.slice(0, login.username.lastIndexOf("@")), asked),
  ];
  for (const test of tests) {
    const found = logins.filter(test);
    if (found.length) return found;
  }
  return [];
}

/** Follows upstream's list of saved logins in a bot's prompt. */
export function namedLoginPrompt(logins: readonly NamedLogin[]): string {
  if (!logins.length) return "";
  return " When the person says which login to use, give fill_login that username or name. If it is not in this list, still open the site's login page and call fill_login with it: the list is read again then.";
}

/** The Vault row's title: the login's name, else its site. */
export function loginTitle(login: NamedLogin): string {
  return plain(login.name ?? "") || login.site;
}

/** The line under the title: what the title does not already say. */
export function loginSubtitle(login: NamedLogin): string {
  const title = loginTitle(login);
  return [login.username, login.site].filter((part) => part && !same(part, title)).join(" · ");
}
