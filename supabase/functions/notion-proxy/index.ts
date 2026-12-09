// Optional Supabase Edge Function CORS proxy for Notion API requests from Web clients.
// Deploy via: supabase functions deploy notion-proxy

const NOTION_API_BASE = 'https://api.notion.com/v1';
const NOTION_API_VERSION = '2022-06-28';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
};

const ALLOWED_METHODS = new Set(['GET', 'POST', 'PATCH', 'DELETE']);

const denoRuntime = (
  globalThis as unknown as {
    Deno?: { serve: (handler: (req: Request) => Response | Promise<Response>) => void };
  }
).Deno;

denoRuntime?.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  try {
    const { endpoint, method, token, body } = await req.json();
    if (!endpoint || !token || typeof endpoint !== 'string') {
      return new Response(
        JSON.stringify({ message: 'Missing endpoint or token.' }),
        {
          status: 400,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
        }
      );
    }

    const safeMethod =
      typeof method === 'string' && ALLOWED_METHODS.has(method.toUpperCase())
        ? method.toUpperCase()
        : 'GET';

    const upstream = await fetch(`${NOTION_API_BASE}${endpoint}`, {
      method: safeMethod,
      headers: {
        Authorization: `Bearer ${token}`,
        'Notion-Version': NOTION_API_VERSION,
        'Content-Type': 'application/json',
      },
      body:
        body && (safeMethod === 'POST' || safeMethod === 'PATCH')
          ? JSON.stringify(body)
          : undefined,
    });

    const text = await upstream.text();
    return new Response(text, {
      status: upstream.status,
      headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({
        message: err instanceof Error ? err.message : 'Proxy error',
      }),
      {
        status: 500,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      }
    );
  }
});
