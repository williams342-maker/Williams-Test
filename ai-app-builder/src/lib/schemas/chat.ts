export const chatRequestSchema = {
  type: 'object',
  properties: {
    prompt: { type: 'string', minLength: 1 },
    mode: { type: 'string', enum: ['html', 'image'] },
  },
  required: ['prompt'],
  additionalProperties: false,
} as const;

type ChatRequest = {
  prompt: string;
  mode?: 'html' | 'image';
};

export function validateChatRequest(body: unknown): body is ChatRequest {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return false;
  }

  const candidate = body as Record<string, unknown>;

  // Only allow prompt and optional mode, no other keys
  const keys = Object.keys(candidate);
  if (keys.length === 0 || keys.length > 2) return false;
  if (!('prompt' in candidate)) return false;

  if (typeof candidate.prompt !== 'string') return false;
  if (candidate.prompt.trim().length === 0) return false;

  if ('mode' in candidate) {
    if (typeof candidate.mode !== 'string') return false;
    if (!['html', 'image'].includes(String(candidate.mode))) return false;
  }

  return true;
}
