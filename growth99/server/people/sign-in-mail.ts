import type { MailMessage } from "../../../server/sign-in-mail.ts";
import { growth99Branded } from "../../shared/product-name.ts";

export function growth99SignInMail(message: MailMessage): MailMessage {
  return { ...message, subject: growth99Branded(message.subject), text: growth99Branded(message.text) };
}
