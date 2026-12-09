import { setTimeout as pause } from "node:timers/promises";
import { HttpError } from "../validation.js";

function failed() { return new HttpError(503, "Cake analysis is temporarily unavailable. Please try again later."); }

export function providerConfig(env = process.env) {
  const provider = env.CAKE_VISION_PROVIDER;
  const model = env.CAKE_VISION_MODEL;
  const key = provider === "gemini" ? env.GEMINI_API_KEY : env.OPENAI_API_KEY;
  if (!["openai", "gemini"].includes(provider) || !key || !/^[a-z0-9_.-]{1,100}$/i.test(model || "")) return null;
  return { provider, model, key, inputRate: Number(env.CAKE_INPUT_USD_PER_MILLION?.trim() || NaN),
    outputRate: Number(env.CAKE_OUTPUT_USD_PER_MILLION?.trim() || NaN) };
}

function request(config, prompt, images, schema) {
  const encoded = images.map(bytes => bytes.toString("base64"));
  if (config.provider === "gemini") {
    return {
      url: "https://generativelanguage.googleapis.com/v1beta/models/" + config.model + ":generateContent",
      headers: { "x-goog-api-key": config.key },
      body: { contents: [{ role: "user", parts: [{ text: prompt },
        ...encoded.map(data => ({ inlineData: { mimeType: "image/jpeg", data } }))] }],
        generationConfig: { responseMimeType: "application/json", responseJsonSchema: schema, maxOutputTokens: 16000 } }
    };
  }
  return {
    url: "https://api.openai.com/v1/responses",
    headers: { Authorization: "Bearer " + config.key },
    body: { model: config.model, store: false, max_output_tokens: 16000,
      input: [{ role: "user", content: [{ type: "input_text", text: prompt },
        ...encoded.map(data => ({ type: "input_image", image_url: "data:image/jpeg;base64," + data, detail: "high" }))] }],
      text: { format: { type: "json_schema", name: "cake_inventory", strict: true, schema } } }
  };
}

export function visionClient(config, fetcher = fetch) {
  if (!config) throw failed();
  const { model, provider, inputRate, outputRate } = config;
  const usage = { provider, model, calls: 0, input: 0, output: 0, costUsd: null };
  const deadline = Date.now() + 95000;
  async function ask(prompt, images, schema) {
    const { url, headers, body } = request(config, prompt, images, schema);
    for (let attempt = 0; attempt < 2; attempt++) {
      const remaining = deadline - Date.now();
      if (remaining < 500 || usage.calls >= 16) throw failed();
      usage.calls++;
      try {
        const response = await fetcher(url, { method: "POST", headers: { ...headers, "Content-Type": "application/json" },
          redirect: "error", signal: AbortSignal.timeout(Math.min(remaining, 30000)), body: JSON.stringify(body) });
        if (!attempt && [429, 502, 503, 504].includes(response.status)) {
          await pause(650);
          continue;
        }
        if (!response.ok) throw failed();
        const data = await response.json();
        const candidate = data.candidates?.[0];
        const gemini = provider === "gemini";
        const input = gemini ? data.usageMetadata?.promptTokenCount : data.usage?.input_tokens;
        const output = gemini ? data.usageMetadata?.totalTokenCount - input : data.usage?.output_tokens;
        if (Number.isSafeInteger(input) && Number.isSafeInteger(output)) {
          usage.input += input;
          usage.output += output;
          if ([inputRate, outputRate].every(rate => Number.isFinite(rate) && rate >= 0))
            usage.costUsd = (usage.input * inputRate + usage.output * outputRate) / 1e6;
        }
        usage.revision = data.modelVersion || data.model || model;
        if (gemini ? candidate?.finishReason !== "STOP" : data.status !== "completed") throw failed();
        const text = gemini ? candidate.content.parts.filter(part => !part.thought).map(part => part.text).join("") :
          data.output.flatMap(item => item.content || []).find(part => part.type === "output_text")?.text;
        return JSON.parse(text);
      } catch (error) {
        if (attempt || !["TimeoutError", "TypeError"].includes(error.name)) throw failed();
        await pause(500);
      }
    }
    throw failed();
  }
  return { ask, usage };
}
