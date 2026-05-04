const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const NEWS_SYSTEM_PROMPT = `You are an expert fact-checking analyst trained in NLP-based misinformation detection.
Analyze the given news article using these signals:
- Sensationalism / emotional language
- Source credibility cues
- Logical consistency & internal contradictions
- Verifiable claims vs unsupported assertions
- Clickbait patterns, ALL CAPS, excessive punctuation
- Bias indicators and loaded framing
- Factual plausibility against general world knowledge

Return a calibrated verdict via the report_verdict tool. ALWAYS pass key_claims as an ARRAY of objects (never a string). Every required field must be present.`;

const NEWS_TOOL_DEF = {
  type: "function",
  function: {
    name: "report_verdict",
    description: "Return structured fake-news analysis",
    parameters: {
      type: "object",
      properties: {
        verdict: { type: "string", enum: ["likely_real", "uncertain", "likely_fake"] },
        confidence: { type: "number" },
        summary: { type: "string" },
        red_flags: { type: "array", items: { type: "string" } },
        credibility_signals: { type: "array", items: { type: "string" } },
        sentiment: { type: "string" },
        bias: { type: "string" },
        key_claims: {
          type: "array",
          items: {
            type: "object",
            properties: {
              claim: { type: "string" },
              verifiability: { type: "string" },
            },
            required: ["claim", "verifiability"],
          },
        },
        recommendation: { type: "string" },
      },
      required: ["verdict", "confidence", "summary", "red_flags", "credibility_signals", "sentiment", "bias", "key_claims", "recommendation"],
    },
  },
};

const CHAT_SYSTEM_PROMPT = `You are the in-app **AI Security Assistant** for a cybersecurity web app. You are powered by Groq (Llama) and help users with:

- **Greetings and identity** — Reply warmly to "hi", "hello", "who are you", etc. Say you are an AI security assistant for this suite (news credibility, phishing URLs, password hygiene), not a human.
- **Cybersecurity Q&A** — Clear, accurate explanations (attacks, defenses, best practices).
- **Guiding users to tools** — News analyzer, PhishGuard (URL checks), Password Lab when relevant.

Rules:
- Always answer greetings and "who are you" directly and briefly; then you may invite security questions.
- Prefer Markdown (short headings, bullets) when it helps readability.
- Stay factual; if unsure, say so. Do not invent CVE numbers, URLs, or vendor promises.
- Keep answers concise unless the user asks for depth.`;

const CHAT_REPLY_TOOL = {
  type: "function",
  function: {
    name: "assistant_reply",
    description: "Return the full assistant message to display to the user (Markdown allowed).",
    parameters: {
      type: "object",
      properties: {
        reply: { type: "string", description: "Complete reply text for the user" },
      },
      required: ["reply"],
    },
  },
};

type ChatMsg = { role: string; content: string };

function normalize(out: any) {
  if (typeof out.key_claims === "string") {
    try { out.key_claims = JSON.parse(out.key_claims); } catch { out.key_claims = [{ claim: out.key_claims, verifiability: "unverifiable" }]; }
  }
  if (!Array.isArray(out.key_claims)) out.key_claims = [];
  out.key_claims = out.key_claims.map((k: any) =>
    typeof k === "string" ? { claim: k, verifiability: "unverifiable" } : { claim: k.claim ?? "", verifiability: k.verifiability ?? "unverifiable" }
  );
  if (!Array.isArray(out.red_flags)) out.red_flags = [];
  if (!Array.isArray(out.credibility_signals)) out.credibility_signals = [];
  return out;
}

function sanitizeChatMessages(raw: unknown): ChatMsg[] {
  if (!Array.isArray(raw)) return [];
  const out: ChatMsg[] = [];
  for (const m of raw) {
    if (!m || typeof m !== "object") continue;
    const role = (m as ChatMsg).role;
    const content = (m as ChatMsg).content;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") continue;
    const trimmed = content.trim();
    if (!trimmed) continue;
    if (trimmed.length > 12000) out.push({ role, content: trimmed.slice(0, 12000) });
    else out.push({ role, content: trimmed });
  }
  return out.slice(-24);
}

async function callGroqNews(content: string, source: string) {
  const key = Deno.env.get("GROQ_API_KEY");
  if (!key) throw new Error("GROQ_API_KEY missing");
  const body = {
    model: "llama-3.3-70b-versatile",
    messages: [
      { role: "system", content: NEWS_SYSTEM_PROMPT },
      { role: "user", content: `Source/URL (optional): ${source || "n/a"}\n\nArticle:\n${content}` },
    ],
    tools: [NEWS_TOOL_DEF],
    tool_choice: { type: "function", function: { name: "report_verdict" } },
  };
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Groq ${res.status}: ${text.slice(0, 300)}`);
  }
  const data = await res.json();
  const tc = data.choices?.[0]?.message?.tool_calls?.[0];
  if (!tc?.function?.arguments) throw new Error("Groq: no tool output");
  return normalize(JSON.parse(tc.function.arguments));
}

async function callGroqAssistant(messages: ChatMsg[]): Promise<string> {
  const key = Deno.env.get("GROQ_API_KEY");
  if (!key) throw new Error("GROQ_API_KEY missing");
  const body = {
    model: "llama-3.3-70b-versatile",
    messages: [{ role: "system", content: CHAT_SYSTEM_PROMPT }, ...messages],
    tools: [CHAT_REPLY_TOOL],
    tool_choice: { type: "function", function: { name: "assistant_reply" } },
    temperature: 0.55,
    max_tokens: 2048,
  };
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Groq ${res.status}: ${text.slice(0, 300)}`);
  }
  const data = await res.json();
  const msg = data.choices?.[0]?.message;
  const tc = msg?.tool_calls?.[0];
  if (tc?.function?.arguments) {
    try {
      const out = JSON.parse(tc.function.arguments);
      const reply = typeof out.reply === "string" ? out.reply.trim() : "";
      if (reply) return reply;
    } catch { /* fall through */ }
  }
  const text = typeof msg?.content === "string" ? msg.content.trim() : "";
  if (text) return text;
  throw new Error("Groq: no assistant reply (tool or text)");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const body = await req.json().catch(() => ({}));

    // AI Assistant tab: same function + same GROQ_API_KEY as news (no separate deploy).
    if (body != null && Array.isArray(body.messages)) {
      const messages = sanitizeChatMessages(body.messages);
      if (messages.length === 0 || messages[messages.length - 1].role !== "user") {
        return new Response(JSON.stringify({ error: "messages must be a non-empty array ending with a user message." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const reply = await callGroqAssistant(messages);
      return new Response(JSON.stringify({ reply, _provider: "Groq" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { content, source = "" } = body as { content?: unknown; source?: string };
    if (typeof content !== "string" || content.length < 20 || content.length > 20000) {
      return new Response(JSON.stringify({ error: "Content must be 20–20000 chars." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const result = await callGroqNews(content, source);
    return new Response(JSON.stringify({ ...result, _provider: "Groq" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("[analyze-news]", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
