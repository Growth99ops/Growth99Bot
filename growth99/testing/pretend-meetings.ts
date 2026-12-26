// Two pretend client meetings at once, run inside the Docker image with no network: the real meeting manager, meeting bot,
// Chrome, sound channels and Whisper. Only the call page is a stand-in, with the attributes the bot reads on a Meet page.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createBotEngine } from "../../server/meetings/engine.ts";
import { createMeetings, type MeetingRecord } from "../../server/meetings/manager.ts";
import { ownServerMeetings } from "../server/meetings/own-server.ts";
import { meetingBotName } from "../shared/meeting-name.ts";

const CLIENTS = [
  { client: "Smile Dental", code: "aaa-bbbb-ccc", speaker: "Alice", says: "Please send the new website design before Friday. We also need more photos of the clinic.", hears: ["website", "friday"], never: ["invoice", "budget"] },
  { client: "Glow Medspa", code: "ddd-eeee-fff", speaker: "Robert", says: "The monthly budget is too high for us. Can you explain the last invoice to our manager?", hears: ["budget", "invoice"], never: ["website", "friday"], newForm: true },
];

const page = (speaker: string, audio: string, newForm = false) => `<!doctype html><title>Pretend meeting</title><body>
<div id="before">${newForm
  ? `<button onclick="this.nextElementSibling.hidden = false; this.remove()">Continue without microphone and camera</button><div hidden><input placeholder="Enter your name"><button id="ask">Ask to join</button></div>`
  : `<input type="text" aria-label="Your name"><button id="ask">Ask to join</button>`}</div>
<script>
const speaker = ${JSON.stringify(speaker)};
document.getElementById("ask").onclick = () => {
  window.shownAs = document.querySelector("input").value;
  document.getElementById("before").remove();
  document.body.insertAdjacentHTML("beforeend", '<p id="lobby">Asking to be let in</p>');
  setTimeout(inCall, 2000);
};
function inCall() {
  document.getElementById("lobby").remove();
  document.body.insertAdjacentHTML("beforeend", '<button aria-label="Leave call">Leave</button><button aria-label="Chat with everyone">Chat</button>'
    + '<div data-participant-id="1"><span class="notranslate"></span></div><div data-participant-id="2"><span class="notranslate"></span></div><textarea></textarea><div id="lines"></div>');
  const names = document.querySelectorAll(".notranslate");
  names[0].textContent = window.shownAs; names[1].textContent = speaker;
  const box = document.querySelector("textarea");
  box.onkeydown = (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const line = document.createElement("div");
    line.dataset.messageId = "m1"; line.dataset.senderName = "You"; line.textContent = box.value; box.value = "";
    document.getElementById("lines").append(line);
    fetch("/said", { method: "POST", body: line.textContent });
    setTimeout(speak, 3000);
  };
}
function speak() {
  const tile = document.querySelector('[data-participant-id="2"]');
  const audio = new Audio(${JSON.stringify(audio)});
  audio.onended = () => { tile.classList.remove("Oaajhc"); setTimeout(() => { document.body.innerHTML = "<p>The call has ended</p>"; }, 4000); };
  tile.classList.add("Oaajhc");
  audio.play();
}
</script>`;

const work = mkdtempSync(join(tmpdir(), "pretend-meetings-"));
for (const { code, says } of CLIENTS) {
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-f", "lavfi", "-i", `flite=text='${says.replace(/[',:]/g, "")}':voice=slt`, "-ar", "48000", join(work, `${code}.wav`)]);
}
const consents: string[] = [];
const server = createServer((req, res) => {
  const path = new URL(req.url ?? "/", "http://local").pathname;
  if (path === "/said") {
    req.setEncoding("utf8").on("data", (text: string) => consents.push(text)).on("end", () => res.end());
    return;
  }
  const client = CLIENTS.find(({ code }) => path.startsWith(`/${code}`));
  if (!client) return void res.writeHead(404).end();
  if (path.endsWith(".wav")) return void res.writeHead(200, { "content-type": "audio/wav" }).end(readFileSync(join(work, `${client.code}.wav`)));
  res.writeHead(200, { "content-type": "text/html" }).end(page(client.speaker, `/${client.code}.wav`, client.newForm));
});
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

const own = ownServerMeetings(work, console.log);
if (!own.here) throw new Error("This image cannot run meetings: G99_MEETINGS_DIR or its programs are missing.");
const engine = createBotEngine();
const shownNames: string[] = [];
const meetings = createMeetings({
  dataDir: work,
  engine: { ...engine, join: (computer, start) => { shownNames.push(start.name); return engine.join(computer, { ...start, url: origin + new URL(start.url).pathname }); } },
  speech: () => own.speech()!,
  computerFor: async (record) => own.computerFor(record)!,
  computer: (id) => own.computer(id)!,
  touch() {},
  card: { show: () => null, update() {} },
  say: (record, line) => console.log(`${record.botName}: ${line.reason} ${line.detail ?? ""}`),
  followUp: async () => {},
  log: console.log,
});

const started = Date.now();
const records = CLIENTS.map(({ client, code }) => meetings.join({
  botId: "bot", botName: meetingBotName("Meeting notes", client), threadId: code, owner: "bot", link: `https://meet.google.com/${code}`,
}).record);
const over = (record: MeetingRecord) => record.phase === "ended";
while (!records.every(over) && Date.now() - started < 4 * 60_000) await new Promise((resolve) => setTimeout(resolve, 500));

const wrong: string[] = [];
CLIENTS.forEach((client, i) => {
  const record = records[i]!;
  const lines = meetings.lines(record.id).filter((line) => !line.chat);
  const heard = lines.map((line) => line.text).join(" ");
  console.log(`${client.client}: ${record.phase} (${record.endReason ?? "still running"} ${record.endDetail ?? ""}), attendees ${record.attendees.join(", ")}\n  ${lines.map((line) => `${line.speaker}: ${line.text}`).join("\n  ")}`);
  if (record.endReason !== "meeting_ended") {
    wrong.push(`${client.client} ended as ${record.endReason}`);
    try { console.log(readFileSync(join(work, "growth99/meetings-work/.mausbot-meet", record.id, "stdout.log"), "utf8").slice(-2_000)); } catch {}
    try { console.log(readFileSync(join(work, "growth99/meetings-work/.mausbot-meet", record.id, "bot.log"), "utf8").slice(-2_000)); } catch {}
  }
  if (!shownNames.includes(`${client.client} - Growth99 (notes)`)) wrong.push(`${client.client} was not shown under its own name`);
  if (!consents.some((line) => line.includes(`${client.client} - Growth99 (notes)`))) wrong.push(`${client.client} got no note-taking notice`);
  for (const word of client.hears) if (!heard.toLowerCase().includes(word)) wrong.push(`${client.client}: "${word}" was not heard`);
  for (const word of client.never) if (heard.toLowerCase().includes(word)) wrong.push(`${client.client} heard the other meeting: "${word}"`);
  if (!lines.some((line) => line.speaker === client.speaker)) wrong.push(`${client.client}: ${client.speaker} was not named`);
});
console.log(wrong.length ? `FAILED\n${wrong.join("\n")}` : `Both meetings passed in ${Math.round((Date.now() - started) / 1000)} s`);
process.exit(wrong.length ? 1 : 0);
