/* Web Worker: runs a small vision-language model (SmolVLM) fully on-device
   with transformers.js + WebGPU. No server, no API key — the photo never
   leaves the phone. The model is downloaded once and cached by the browser. */

import {
  AutoProcessor,
  AutoModelForVision2Seq,
  TextStreamer,
  load_image,
} from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3";

const MODEL_ID = "HuggingFaceTB/SmolVLM-256M-Instruct";

let processor = null;
let model = null;
let loadingPromise = null;

function loadModel() {
  if (loadingPromise) return loadingPromise;
  loadingPromise = (async () => {
    processor = await AutoProcessor.from_pretrained(MODEL_ID);
    model = await AutoModelForVision2Seq.from_pretrained(MODEL_ID, {
      // Quantized for phones — far less memory than full precision.
      dtype: {
        embed_tokens: "fp16",
        vision_encoder: "fp16",
        decoder_model_merged: "q4",
      },
      device: "webgpu",
      progress_callback: (p) => {
        if (p.status === "progress") {
          self.postMessage({
            type: "progress",
            file: p.file,
            loaded: p.loaded,
            total: p.total,
          });
        }
      },
    });
  })();
  return loadingPromise;
}

self.addEventListener("message", async (e) => {
  const { type } = e.data;
  try {
    if (type === "run") {
      const { imageUrl, prompt } = e.data;

      if (!model) self.postMessage({ type: "downloading" });
      await loadModel();
      self.postMessage({ type: "generating" });

      const image = await load_image(imageUrl);
      const messages = [
        { role: "user", content: [{ type: "image" }, { type: "text", text: prompt }] },
      ];
      const text = processor.apply_chat_template(messages, { add_generation_prompt: true });
      const inputs = await processor(text, [image], { do_image_splitting: false });

      const streamer = new TextStreamer(processor.tokenizer, {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: (t) => self.postMessage({ type: "token", text: t }),
      });

      await model.generate({
        ...inputs,
        max_new_tokens: 512,
        do_sample: false,
        repetition_penalty: 1.1,
        streamer,
      });

      self.postMessage({ type: "done" });
    }
  } catch (err) {
    self.postMessage({ type: "error", message: err && err.message ? err.message : String(err) });
  }
});
