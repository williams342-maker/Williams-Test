import { OpenAI } from 'openai';
import { NextResponse } from 'next/server';
import { chatRequestSchema, validateChatRequest } from '@/lib/schemas/chat';

export async function POST(req: Request) {
  try {
    const body = await req.json();

    if (!validateChatRequest(body)) {
      return NextResponse.json(
        {
          error: 'Request body must match the JSON schema.',
          schema: chatRequestSchema,
        },
        { status: 400 }
      );
    }

    // Support optional image generation mode
    const mode = (body.mode as string | undefined) ?? 'html';

    if (mode === 'image') {
      // Try OpenAI Images API; if unavailable or fails, return a nicer SVG fallback
      if (!process.env.OPENAI_API_KEY) {
        const dataUrl = createFallbackSvg(body.prompt);
        return NextResponse.json({ image: dataUrl });
      }

      try {
        const imgResp = await fetch('https://api.openai.com/v1/images/generations', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
          },
          body: JSON.stringify({
            model: 'gpt-image-1',
            prompt: body.prompt,
            size: '1024x1024',
          }),
        });

        const imgJson = await imgResp.json();
        const b64 = imgJson?.data?.[0]?.b64_json;
        if (b64 && typeof b64 === 'string') {
          return NextResponse.json({ image: `data:image/png;base64,${b64}` });
        }

        console.error('OpenAI image response did not include b64_json', imgJson);
        throw new Error('No image returned from OpenAI');
      } catch (err) {
        console.error('Image generation failed, returning SVG fallback', err);
        const dataUrl = createFallbackSvg(body.prompt);
        return NextResponse.json({ image: dataUrl });
      }
    }

    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content:
            'You are a web developer. Return ONLY valid HTML code with Tailwind CSS classes. No explanations, no markdown blocks.',
        },
        { role: 'user', content: body.prompt },
      ],
    });

    const generatedCode = response.choices?.[0]?.message?.content ?? '';

    return NextResponse.json({ generatedCode });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'AI failed to respond' }, { status: 500 });
  }
}

function createFallbackSvg(prompt: string) {
  const lines = wrapText(prompt.trim(), 26).slice(0, 8);
  const textContent = lines
    .map((line, index) => {
      const dy = index === 0 ? '0' : '1.3em';
      return `<tspan x="50%" dy="${dy}">${escapeXml(line)}</tspan>`;
    })
    .join('');

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024" role="img" aria-label="Image fallback for prompt">` +
    '<defs>' +
    '<linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">' +
    '<stop offset="0%" stop-color="#0f172a"/>' +
    '<stop offset="100%" stop-color="#334155"/>' +
    '</linearGradient>' +
    '</defs>' +
    '<rect width="100%" height="100%" fill="url(#bg)"/>' +
    '<rect x="72" y="72" width="880" height="880" rx="48" fill="rgba(15, 23, 42, 0.88)" stroke="rgba(148, 163, 184, 0.18)" stroke-width="2"/>' +
    '<text x="50%" y="48%" text-anchor="middle" font-family="Inter, system-ui, sans-serif" font-size="42" font-weight="700" fill="#e2e8f0" letter-spacing="0.02em">' +
    textContent +
    '</text>' +
    '</svg>';

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function wrapText(text: string, maxChars: number) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if ((current + ' ' + word).trim().length <= maxChars) {
      current = (current + ' ' + word).trim();
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }

  if (current) lines.push(current);
  return lines;
}

function escapeXml(s: unknown) {
  const str = String(s ?? '');
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll("'", '&apos;')
    .replaceAll('"', '&quot;');
}
