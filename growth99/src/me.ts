// Growth99 customization: what the app learns about the signed-in person at start (`/api/growth99/me`).
let admin = false;
let ownsProfile = true;

export function setSignedInAdmin(value: boolean): void {
  admin = value;
}

/** Whether the server's one profile (name, address, picture, About me) is this person's: the owner's, or a Team Cloud's own. */
export function setOwnsProfile(value: boolean): void {
  ownsProfile = value;
}

export function signedInOwnsProfile(): boolean {
  return ownsProfile;
}

/** Whether the signed-in person may change bots and server settings (an admin, or the owner on this machine). */
export function signedInAdmin(): boolean {
  return admin;
}
