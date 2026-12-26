/** faster-whisper in one process for every meeting: a JSON line in ({id, b64, fast}), a JSON line out ({id, words} or {id, error}).
 * Word times are in milliseconds from the start of the audio. */
export const WHISPER_WORKER = String.raw`
import base64, io, json, os, sys
from faster_whisper import WhisperModel
root, main, quick = sys.argv[1], sys.argv[2], sys.argv[3]
threads = int(sys.argv[4])
loaded = {}
def model(name):
    if name not in loaded:
        loaded[name] = WhisperModel(os.path.join(root, name), device="cpu", compute_type="int8", cpu_threads=threads, local_files_only=True)
    return loaded[name]
model(main)
for line in sys.stdin:
    if not line.strip():
        continue
    job = json.loads(line)
    try:
        segments, _ = model(quick if job.get("fast") else main).transcribe(
            io.BytesIO(base64.b64decode(job["b64"])), language="en", beam_size=1, condition_on_previous_text=False, word_timestamps=True)
        words = [{"w": w.word.strip(), "s": round(w.start * 1000), "e": round(w.end * 1000)} for s in segments for w in (s.words or []) if w.word.strip()]
        print(json.dumps({"id": job["id"], "words": words}), flush=True)
    except Exception as error:
        print(json.dumps({"id": job["id"], "error": str(error)[:300]}), flush=True)
`;
