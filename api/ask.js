// POST /api/ask  { question, lang: "en"|"hi", history: [{role, text}] }
const VERSES = require("../data/verses.json");

const MODELS = [
  process.env.GEMINI_MODEL || "gemini-3.8-flash",
  "gemini-3.5-flash-lite", // fallback on quota or overload
];

const SYSTEM = `You are a voice assistant that answers questions using the Bhagavad Gita.
Rules:
- Base every answer on specific verses of the Bhagavad Gita and list them in "verses" as "chapter.verse" (1 to 3 items).
- Cite only verses you are confident say what you attribute to them. Explain them in your own words.
- Your answer is read aloud: 60 to 120 words, plain sentences, no markdown, lists or emojis. Mention the main verse naturally.
- If the Gita does not address the question, say so plainly and return an empty "verses" list. Do not invent teachings.
- Where traditional commentators differ materially, say that interpretations differ.
- Never present yourself as Krishna or as a religious authority.
- For medical, legal or financial matters, say that a qualified professional should also be consulted.
- If the person mentions wanting to harm themselves or not wanting to live, respond with care, urge them to contact someone they trust now and Tele-MANAS on 14416 (India) or local emergency services.`;

const SCHEMA = {
  type: "object",
  properties: {
    answer: { type: "string" },
    verses: { type: "array", items: { type: "string" } },
  },
  required: ["answer", "verses"],
};

// Best-effort limit: per server instance, resets on cold start.
const hits = new Map();
function limited(ip, max = 10, windowMs = 60000) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > max;
}

async function callGemini(model, contents, system) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": process.env.GEMINI_API_KEY,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents,
        generationConfig: {
          responseMimeType: "application/json",
          responseJsonSchema: SCHEMA,
          thinkingConfig: { thinkingLevel: "low" },
        },
      }),
      signal: AbortSignal.timeout(25000),
    }
  );
  if (!res.ok) {
    const err = new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
  const text = (data.candidates?.[0]?.content?.parts || [])
    .filter((p) => !p.thought)
    .map((p) => p.text || "")
    .join("");
  const out = JSON.parse(text);
  if (typeof out.answer !== "string" || !out.answer.trim()) throw new Error("Empty answer");
  return out;
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST." });
  if (!process.env.GEMINI_API_KEY)
    return res.status(500).json({ error: "Server is missing GEMINI_API_KEY." });
  if (process.env.ACCESS_CODE && req.headers["x-access-code"] !== process.env.ACCESS_CODE)
    return res.status(401).json({ error: "Access code required." });

  const ip = String(req.headers["x-forwarded-for"] || "local").split(",")[0].trim();
  if (limited(ip)) return res.status(429).json({ error: "Too many questions. Wait a minute." });

  const body = req.body || {};
  const question = typeof body.question === "string" ? body.question.trim() : "";
  if (!question || question.length > 500)
    return res.status(400).json({ error: "Ask a question of up to 500 characters." });

  const language = body.lang === "hi" ? "Hindi (Devanagari script)" : "English";
  const history = (Array.isArray(body.history) ? body.history : [])
    .slice(-6)
    .filter((m) => m && typeof m.text === "string")
    .map((m) => ({
      role: m.role === "model" ? "model" : "user",
      parts: [{ text: m.text.slice(0, 1000) }],
    }));
  const contents = [...history, { role: "user", parts: [{ text: question }] }];

  let lastError;
  for (const model of MODELS) {
    try {
      const out = await callGemini(model, contents, `${SYSTEM}\nAnswer in ${language}.`);
      // Keep only references that exist, and attach the original shloka.
      const refs = [...new Set((out.verses || []).map((v) => String(v).match(/\d+\.\d+/)?.[0]))];
      const verses = refs
        .filter((r) => r && VERSES[r])
        .slice(0, 3)
        .map((r) => ({ ref: r, sanskrit: VERSES[r].s, transliteration: VERSES[r].t }));
      return res.status(200).json({ answer: out.answer.trim(), verses });
    } catch (e) {
      lastError = e;
      console.error(model, e.message);
      if (e.status === 400 || e.status === 401 || e.status === 403) break;
    }
  }
  const busy = lastError?.status === 429;
  return res.status(busy ? 429 : 502).json({
    error: busy ? "Free quota reached. Try again later." : "Could not get an answer. Check server logs.",
  });
};
