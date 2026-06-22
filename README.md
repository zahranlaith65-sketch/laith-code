# laith code

Two small web projects, each runnable straight from the browser — no build step.

## 📚 Homework Helper (`homework-explainer/`)
Snap a photo of a kid's homework question and get a simple, parent-friendly
explanation: what it's asking, the key idea, and the answer to check against.

The AI runs **entirely on the device** — a small vision model (SmolVLM via
[transformers.js](https://github.com/huggingface/transformers.js) + WebGPU).
No account, no API key, and the photo never leaves the phone. The model is
downloaded once on first use, then works offline. Because the model is small,
answers are simpler than a cloud AI and can be wrong on tricky math.

Installable as an app (PWA) on iPhone, Android, and Huawei — open the link on
your phone and tap **Add to Home Screen**. Requires a recent device with WebGPU.

**Live app:** https://zahranlaith65-sketch.github.io/laith-code/homework-explainer/

**Run locally:** open `homework-explainer/index.html`.

## 💈 Fade & Co. (`index.html`, `app.js`, `styles.css`)
A barbershop landing page with a working appointment-booking flow. Pick a
service, barber, date, and time — bookings are saved in your browser.

**Run it:** open `index.html`.
