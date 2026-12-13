export type LlmProvider = 'openai' | 'anthropic';

export type LlmConfig = {
  provider: LlmProvider | null;
  apiKey: string | null;
};

export type ContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

export type Message = {
  role: 'system' | 'user' | 'assistant';
  content: string | ContentPart[];
};

/** A base64-encoded image ready to hand to a vision model. */
export type GarmentImage = { base64: string; mediaType: string };

const OPENAI_URL = 'https://api.openai.com/v1/chat/completions';
const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
const OPENAI_MODEL = 'gpt-4o-mini';
const ANTHROPIC_MODEL = 'claude-3-5-sonnet-latest';
const OPENAI_IMAGE_MODEL = 'dall-e-3';
const MAX_TOKENS = 700;
const CHAT_TOKENS = 1400;
const DETECT_TOKENS = 900;
const IMAGE_GEN_TOKENS = 1024;

let cached: LlmConfig | null = null;

function readConfig(): LlmConfig {
  const provider = (process.env.EXPO_PUBLIC_LLM_PROVIDER ?? '').trim().toLowerCase();
  const openaiKey = process.env.EXPO_PUBLIC_OPENAI_API_KEY ?? '';
  const anthropicKey = process.env.EXPO_PUBLIC_ANTHROPIC_API_KEY ?? '';

  if (provider === 'openai' && openaiKey) return { provider: 'openai', apiKey: openaiKey };
  if (provider === 'anthropic' && anthropicKey) return { provider: 'anthropic', apiKey: anthropicKey };
  return { provider: null, apiKey: null };
}

function config(): LlmConfig {
  if (!cached) cached = readConfig();
  return cached;
}

/** True when the user has dropped an API key in `.env` and picked a provider. */
export function isLlmConfigured(): boolean {
  const c = config();
  return c.provider !== null && Boolean(c.apiKey);
}

async function postJson(url: string, body: Record<string, unknown>, headers: Record<string, string>): Promise<unknown> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${url} failed with status ${res.status}`);
  return res.json();
}

type CompleteArgs = {
  messages: Message[];
  maxTokens: number;
  jsonMode?: boolean;
  system?: string;
};

function toOpenAiContent(content: string | ContentPart[]): string | Array<Record<string, unknown>> {
  if (typeof content === 'string') return content;
  return content.map((p) => (p.type === 'text' ? { type: 'text', text: p.text } : { type: 'image_url', image_url: p.image_url }));
}

function toAnthropicContent(content: string | ContentPart[]): Array<Record<string, unknown>> {
  if (typeof content === 'string') return [{ type: 'text', text: content }];
  const blocks: Array<Record<string, unknown>> = [];
  for (const part of content) {
    if (part.type === 'text') {
      blocks.push({ type: 'text', text: part.text });
      continue;
    }
    const parsed = /^data:([^;]+);base64,(.*)$/.exec(part.image_url.url);
    if (parsed) {
      blocks.push({ type: 'image', source: { type: 'base64', mediaType: parsed[1], data: parsed[2] } });
    }
  }
  return blocks;
}

async function complete({ messages, maxTokens, jsonMode, system }: CompleteArgs): Promise<string> {
  const c = config();
  if (!c.provider || !c.apiKey) throw new Error('LLM is not configured');

  if (c.provider === 'openai') {
    const body: Record<string, unknown> = {
      model: OPENAI_MODEL,
      max_tokens: maxTokens,
      messages: messages.map((m) => ({ role: m.role, content: toOpenAiContent(m.content) })),
    };
    if (jsonMode) body.response_format = { type: 'json_object' };

    const data = (await postJson(OPENAI_URL, body, { Authorization: `Bearer ${c.apiKey}` })) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== 'string') throw new Error('Unexpected OpenAI response shape');
    return content;
  }

  const systemMessage = messages.find((m) => m.role === 'system');
  const rest = messages.filter((m) => m.role !== 'system');
  const anthropicMessages = rest.map((m) => ({
    role: (m.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
    content: toAnthropicContent(m.content),
  }));

  const body: Record<string, unknown> = { max_tokens: maxTokens, messages: anthropicMessages };
  if (systemMessage) {
    body.system = typeof systemMessage.content === 'string' ? systemMessage.content : toAnthropicContent(systemMessage.content).join('\n');
  } else if (system) {
    body.system = system;
  }
  if (jsonMode) body.system = `${String(body.system ?? '')} Always answer with a single JSON object.`.trim();

  const data = (await postJson(
    ANTHROPIC_URL,
    body,
    { 'x-api-key': c.apiKey, 'anthropic-version': '2023-06-01' },
  )) as { content?: Array<{ type?: string; text?: string }> };

  const text = (data?.content ?? [])
    .filter((b) => b?.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text as string)
    .join('\n');
  if (!text) throw new Error('Unexpected Anthropic response shape');
  return text;
}

/** Pulls the first JSON object out of a model reply, tolerating markdown fences. */
export function parseJsonObject(raw: string): Record<string, unknown> | null {
  let text = raw.trim();
  const fence = /```(?:json)?/i.exec(text);
  if (fence?.[0]) text = text.slice((fence.index ?? 0) + fence[0].length).trim();

  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  const slice = start >= 0 && end > start ? text.slice(start, end + 1) : text;

  try {
    const parsed = JSON.parse(slice) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
    return null;
  } catch {
    return null;
  }
}

const STYLIST_SYSTEM =
  'You are the AI stylist inside WearWise, a personal wardrobe app. ' +
  'You recommend outfits from a user wardrobe. Always reply with a single JSON object.';

const PERSONAL_STYLIST_SYSTEM =
  'You are the personal AI fashion stylist inside WearWise. ' +
  'You give friendly, personalised style advice. Keep answers short and practical.';

/** Asks the configured LLM for one wardrobe-based outfit. JSON only. */
export async function askLlm(prompt: string): Promise<string> {
  return complete({ messages: [{ role: 'user', content: prompt }], maxTokens: MAX_TOKENS, jsonMode: true, system: STYLIST_SYSTEM });
}

/** Free-form conversation with the personal stylist. */
export async function askLlmChat(messages: Message[]): Promise<string> {
  const history = messages.filter((m) => m.role !== 'system');
  const body: Message[] = [{ role: 'system', content: PERSONAL_STYLIST_SYSTEM }, ...history];
  return complete({ messages: body, maxTokens: CHAT_TOKENS });
}

/** Vision: looks at a clothing photo and describes the garment. JSON only. */
export async function askLlmVision(image: GarmentImage, prompt: string): Promise<string> {
  const content: ContentPart[] = [
    { type: 'text', text: prompt },
    { type: 'image_url', image_url: { url: `data:${image.mediaType};base64,${image.base64}` } },
  ];
  return complete({
    messages: [{ role: 'user', content }],
    maxTokens: DETECT_TOKENS,
    jsonMode: true,
    system:
      'You are the AI wardrobe assistant inside WearWise. ' +
      'You identify garments in photos. Always answer with a single JSON object.',
  });
}

/** Generates a virtual-try-on image with OpenAI's image model. Returns a data URL. */
export async function generateOutfitImage(options: { image: GarmentImage; prompt: string }): Promise<string> {
  const c = config();
  if (c.provider !== 'openai' || !c.apiKey) {
    throw new Error('Image generation is only available with the OpenAI provider and key.');
  }

  const data = (await postJson(
    'https://api.openai.com/v1/images/generations',
    {
      model: OPENAI_IMAGE_MODEL,
      prompt: options.prompt,
      image: [{ type: 'image_url', image_url: { url: `data:${options.image.mediaType};base64,${options.image.base64}` } }],
      n: 1,
      size: '1024x1024',
    },
    { Authorization: `Bearer ${c.apiKey}` },
  )) as { data?: Array<{ b64_json?: string; url?: string }> };

  const b64 = data?.data?.[0]?.b64_json;
  if (typeof b64 !== 'string') throw new Error('Unexpected image generation response shape');
  return `data:image/png;base64,${b64}`;
}
