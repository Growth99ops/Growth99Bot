// Growth99 customization: what the app learns about the signed-in person at start (`/api/growth99/me`).
let admin = false;

export function setSignedInAdmin(value: boolean): void {
  admin = value;
}

/** Whether the signed-in person may change bots and server settings (an admin, or the owner on this machine). */
export function signedInAdmin(): boolean {
  return admin;
}
