# mcp-chat

A small chat app for MCP servers. It connects to MCP servers you add in the
browser, loads their tools into the model, and renders MCP Apps (the
`ui://` interactive tool results) inline in the transcript.

Opening `/` redirects to `/chat`. There is no account and no server-side
key by default: chat runs on a key you enter in the browser.

## How it works

1. You add MCP servers (URL plus optional bearer token) in the MCP manager.
   They are saved in `localStorage`.
2. When you send a message, the server connects to each MCP server, merges
   its tools, and streams the reply back. Tool calls can run up to 20 steps.
3. If a tool result carries a `ui://` resource, the app fetches that
   resource, stamps the tool output with where it came from, and renders
   the app HTML in a sandboxed iframe with the Scira-style bridge
   (`tool:result` / `tool:call` messages).

## API key (BYOK)

Chat uses an OpenAI-compatible endpoint with a key you provide:

- On first visit, a dialog asks for your API key. You can also set the
  base URL and model. Defaults are NVIDIA NIM
  (`https://integrate.api.nvidia.com/v1`, `openai/gpt-oss-120b`).
- The values are stored in `localStorage` under `mcp-chat:byok` and sent
  with each `/api/chat` request. Nothing is stored server-side.
- Use the **API key** button in the header to change or remove the key.
- For local dev you can skip the prompt by setting `NIM_API_KEY` in
  `.env.local` (see `.env.example`). The browser key wins when both exist.

Any OpenAI-compatible provider works. Point the base URL at OpenAI,
OpenRouter, a local server, or anything else that speaks the API.

## Getting started

```bash
pnpm install
pnpm dev
```

Open http://localhost:3000. You land on `/chat`, add your API key, add an
MCP server if you want tools, and send a message.

## Scripts

| Command | What it does |
|---|---|
| `pnpm dev` | Dev server |
| `pnpm build` | Production build |
| `pnpm start` | Serve the production build |
| `pnpm lint` | ESLint |

## Stack

Next.js 16 (App Router), React 19, the AI SDK (`ai`, `@ai-sdk/mcp`,
`@ai-sdk/openai-compatible`), Tailwind CSS v4, shadcn/ui components, and
AI Elements for the message UI. Tool results are virtualized with Virtua.

## Layout

- `app/chat/page.tsx` — the chat UI, BYOK prompt, and request plumbing
- `app/api/chat/route.ts` — connects MCP servers, merges tools, streams
- `app/api/chat/models.ts` — per-request OpenAI-compatible model factory
- `app/api/mcp/apps/bridge/route.ts` — postMessage bridge for MCP Apps
- `app/api/mcp-resource/route.ts` — fetches `ui://` resources
- `components/mcp-manager.tsx` — add/remove MCP servers (localStorage)
- `components/mcp-app-frame.tsx` — sandboxed MCP App renderer
- `hooks/use-mcp-app-html.ts` — loads MCP App HTML for a tool result
