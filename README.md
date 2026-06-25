# laith code

Small web projects, each runnable straight from the browser — no build step.

## 🌉 Bridge — dialect interpreter (`dialect-interpreter/`)
A real-time, two-way voice interpreter for high-stakes moments — a clinic visit,
an emergency room, a legal or immigration interview, a benefits appointment.

Each person picks their language **and dialect** (e.g. Levantine vs. Egyptian
Arabic, Mexican vs. Argentine Spanish). Tap the nearest microphone, speak one
sentence, and it's transcribed, translated, shown on screen, and read aloud for
the other person. Built for getting it right under pressure: low-confidence
speech and messages containing **numbers** are flagged to confirm, each line has
replay/slower playback, you can swap languages, and the transcript exports to a
text file. Right-to-left scripts render correctly.

**Plans:** new users get a 7-day free trial of everything; after that the free
tier covers 5 interpretations a day on the public translation engine.
**Bridge Pro — $20/month** unlocks unlimited interpretations and the
dialect-faithful AI engine (powered by your own Claude API key, stored only in
your browser and sent straight to Anthropic). Voice input needs Chrome or Edge
and an internet connection; where speech recognition isn't available you can type
each line instead. Installable as a PWA.

> **Wiring up real billing:** the paywall and entitlement logic ship ready to go,
> but checkout is a placeholder. Paste your Stripe Payment Link into `CHECKOUT_URL`
> in `app.js` and set it to redirect to `…/?subscribed=1` on success. Client-side
> gating is convenient but bypassable — for real revenue protection, verify the
> subscription server-side (Stripe webhook) and proxy the AI engine through your
> own backend instead of the user's key.

**Run locally:** open `dialect-interpreter/index.html` (or serve the folder).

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

## 🧾 Keepsake — receipt & warranty tracker (`receipt-warranty-tracker/`)
Log what you buy, attach a photo of the receipt, and never miss a warranty or
return window again.

For each item you record the store, category, price, purchase date, warranty
length, and an optional return window. The app computes each warranty's end date
and shows a colour-coded status — **active**, **expiring soon** (within 30 days),
or **expired** — plus a live summary of items tracked, active warranties, what's
about to lapse, and total spent. Search, filter by status, and sort by soonest
expiry, recency, name, or price. Receipt photos are downscaled and stored inline;
tap a thumbnail to view it full size.

Everything lives in your browser's local storage — **nothing is uploaded**. Use
the export/import buttons to back up your data to a JSON file or move it to
another device.

**Run locally:** open `receipt-warranty-tracker/index.html`.

## 💈 Fade & Co. (`index.html`, `app.js`, `styles.css`)
A barbershop landing page with a working appointment-booking flow. Pick a
service, barber, date, and time — bookings are saved in your browser.

**Run it:** open `index.html`.
