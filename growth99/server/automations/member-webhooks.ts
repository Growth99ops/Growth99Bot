// Growth99 customization: who may change a webhook automation. Upstream lets members list webhooks but keeps creating,
// pausing, running, editing, deleting and reading the address admins', so a member opening one reads "forbidden: this
// session lacks the admin scope". On a self-hosted server anyone who can see the webhook's bot (or room) may now do all
// of that, as they already may with scheduled automations. Upstream's webhook routes refuse a webhook whose bot or room
// the caller cannot see, and viewers stay refused by the view-only gate.

let membersMayChange = false;

/** Off on a Team Cloud, which keeps upstream's rule. */
export function letMembersChangeWebhooks(on: boolean): void {
  membersMayChange = on;
}

/** Whether the webhook rows of CLIENT_ALLOW are on (server/request-auth.ts). */
export function membersChangeWebhooks(): boolean {
  return membersMayChange;
}
