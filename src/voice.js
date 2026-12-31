// Reads story captions aloud with the voices built into the browser. Some browsers make these voices online.
const synth = self.speechSynthesis;
let voice = null, on = true, now = null;
try { on = localStorage.getItem("voice") !== "off"; } catch { /* private window: keep the default */ }

function choose() {
  const all = synth?.getVoices().filter((v) => /^en/i.test(v.lang)) || [];
  // Prefer a voice that runs on the device, then a natural-sounding one, then the browser's own default.
  voice = all.sort((a, b) => score(b) - score(a))[0] || null;
}
const score = (v) => v.localService * 4 + /natural|enhanced|premium|samantha|daniel|google/i.test(v.name) * 2 + v.default;
export function ready(changed) { if (!synth) return; choose(); synth.addEventListener?.("voiceschanged", () => { choose(); changed(); }); }
export const has = () => !!voice;
export const isOn = () => on && has();
export function turn(to) { on = to; if (!on) hush(); try { localStorage.setItem("voice", on ? "on" : "off"); } catch { /* not remembered */ } }
export const speaking = () => !!now;
export function hush() { now = null; synth?.cancel(); }
export function say(text, speed = 1) {
  hush();
  if (!isOn() || !text) return;
  const u = Object.assign(new SpeechSynthesisUtterance(text.replace(/(\d)–(\d)/g, "$1 to $2")), { voice, lang: voice.lang, rate: Math.max(0.7, Math.min(1.8, speed)) });
  // Never let a voice that fails to start or finish hold the film up.
  const limit = 4000 + (text.length * 110) / u.rate, done = () => { if (now === u) now = null; };
  now = u; u.onend = u.onerror = done; setTimeout(done, limit);
  synth.speak(u);
}
