"use client";

import { useState, Fragment, useEffect } from "react";
import { useChat } from "@ai-sdk/react";
import { RefreshCcwIcon, CopyIcon } from "lucide-react";
import {
  Message,
  MessageContent,
  MessageResponse,
  MessageActions,
  MessageAction,
} from "@/components/ai-elements/message";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import {
  PromptInput,
  PromptInputTextarea,
  PromptInputSubmit,
  type PromptInputMessage,
} from "@/components/ai-elements/prompt-input";
import { ThemeSwitcher } from "@/components/theming/themecontroller";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MCPManager, type MCPServer } from "@/components/mcp-manager";
import { MCPAppFrame } from "@/components/mcp-app-frame";
import { useMCPAppHtml } from "@/hooks/use-mcp-app-html";
import { isToolUIPart } from "ai";
import {
  Tool,
  ToolHeader,
  ToolContent,
  ToolInput,
  ToolOutput,
} from "@/components/ai-elements/tool";

interface McpAppData {
  url: string;
  token: string;
  resourceUri: string;
  toolName: string;
}

function extractMcpAppData(output: unknown): McpAppData | null {
  if (!output || typeof output !== "object") return null;
  const sc = (output as Record<string, unknown>)
    ?.structuredContent as Record<string, unknown> | null;
  if (!sc || typeof sc !== "object") return null;
  const meta = sc.__mcp_app as McpAppData | null;
  if (meta?.resourceUri?.startsWith("ui://")) return meta;
  return null;
}

function ToolMCPAppOutput({
  toolName,
  toolArgs,
  output,
  appData,
  theme,
}: {
  toolName: string;
  toolArgs: unknown;
  output: unknown;
  appData: McpAppData;
  theme: "light" | "dark";
}) {
  const { html, resourceMeta, error } = useMCPAppHtml(appData.resourceUri, appData.url, appData.token);

  if (error) {
    return <ToolOutput output={output} errorText={error} />;
  }

  if (!html) {
    return <p className="text-xs text-muted-foreground">Loading MCP App...</p>;
  }

  return (
    <MCPAppFrame
      html={html}
      toolName={toolName}
      toolArgs={toolArgs as Record<string, unknown>}
      toolResult={output}
      serverUrl={appData.url}
      serverToken={appData.token}
      resourceMeta={resourceMeta}
      theme={theme}
    />
  );
}

const BYOK_STORAGE_KEY = "mcp-chat:byok";
const DEFAULT_BASE_URL = "https://integrate.api.nvidia.com/v1";
const DEFAULT_MODEL = "openai/gpt-oss-120b";

interface ByokConfig {
  apiKey: string;
  baseURL: string;
  model: string;
}

export default function Home() {
  const [input, setInput] = useState("");
  const [mcpServers, setMcpServers] = useState<MCPServer[]>([]);
  const [theme, setTheme] = useState<"light" | "dark">("dark");
  const [byok, setByok] = useState<ByokConfig | null>(null);
  const [byokOpen, setByokOpen] = useState(false);
  const [byokKey, setByokKey] = useState("");
  const [byokBaseUrl, setByokBaseUrl] = useState(DEFAULT_BASE_URL);
  const [byokModel, setByokModel] = useState(DEFAULT_MODEL);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(BYOK_STORAGE_KEY);
      const saved = raw ? (JSON.parse(raw) as ByokConfig) : null;
      if (saved?.apiKey) {
        setByok(saved);
        setByokKey(saved.apiKey);
        setByokBaseUrl(saved.baseURL || DEFAULT_BASE_URL);
        setByokModel(saved.model || DEFAULT_MODEL);
        return;
      }
    } catch {
      // fall through to the prompt
    }
    setByokOpen(true);
  }, []);

  const saveByok = () => {
    const config: ByokConfig = {
      apiKey: byokKey.trim(),
      baseURL: byokBaseUrl.trim() || DEFAULT_BASE_URL,
      model: byokModel.trim() || DEFAULT_MODEL,
    };
    if (!config.apiKey) return;
    localStorage.setItem(BYOK_STORAGE_KEY, JSON.stringify(config));
    setByok(config);
    setByokOpen(false);
  };

  const removeByok = () => {
    localStorage.removeItem(BYOK_STORAGE_KEY);
    setByok(null);
    setByokKey("");
    setByokOpen(true);
  };

  const { messages, sendMessage, status, regenerate } = useChat();

  useEffect(() => {
    const saved = localStorage.getItem("theme");
    setTheme(saved === "light" ? "light" : "dark");
    const observer = new MutationObserver(() => {
      const t = document.documentElement.getAttribute("data-theme");
      setTheme(t === "light" ? "light" : "dark");
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);

  // Patch fetch to include mcpServers with every request
  useEffect(() => {
    const originalFetch = window.fetch;
    (window as any).fetch = async (
      resource: string | Request,
      config?: RequestInit
    ) => {
      // Only patch our /api/chat endpoint
      if (
        (typeof resource === "string" && resource.includes("/api/chat")) ||
        (resource instanceof Request && resource.url.includes("/api/chat"))
      ) {
        const body = config?.body
          ? typeof config.body === "string"
            ? JSON.parse(config.body)
            : config.body
          : {};

        config = {
          ...config,
          body: JSON.stringify({ ...body, mcpServers, byok }),
        };
      }
      return originalFetch(resource, config);
    };

    return () => {
      (window as any).fetch = originalFetch;
    };
  }, [mcpServers, byok]);

  const handleSubmit = (message: PromptInputMessage) => {
    if (!byok) {
      setByokOpen(true);
      return;
    }
    if (message.text.trim()) {
      sendMessage({ text: message.text });
      setInput("");
    }
  };

  return (
    <div className="flex flex-col h-screen w-full max-w-3xl mx-auto p-4">
      <div className="flex items-center justify-between mb-4">
        <MCPManager onChange={setMcpServers} />
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setByokOpen(true)}>
            API key
          </Button>
          <ThemeSwitcher />
        </div>
      </div>
      <Dialog
        open={byokOpen}
        onOpenChange={(open) => {
          if (open || byok) setByokOpen(open);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add your API key</DialogTitle>
            <DialogDescription>
              Chat runs on your own key. It is stored only in this browser
              and sent with each request. Any OpenAI-compatible endpoint
              works.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <label htmlFor="byok-key" className="text-sm font-medium">
                API key
              </label>
              <Input
                id="byok-key"
                type="password"
                autoComplete="off"
                placeholder="nvapi-... or sk-..."
                value={byokKey}
                onChange={(e) => setByokKey(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="byok-base-url" className="text-sm font-medium">
                Base URL
              </label>
              <Input
                id="byok-base-url"
                type="url"
                autoComplete="off"
                placeholder={DEFAULT_BASE_URL}
                value={byokBaseUrl}
                onChange={(e) => setByokBaseUrl(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="byok-model" className="text-sm font-medium">
                Model
              </label>
              <Input
                id="byok-model"
                type="text"
                autoComplete="off"
                placeholder={DEFAULT_MODEL}
                value={byokModel}
                onChange={(e) => setByokModel(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            {byok && (
              <Button variant="destructive" onClick={removeByok}>
                Remove key
              </Button>
            )}
            <Button onClick={saveByok} disabled={!byokKey.trim()}>
              Save and open chat
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Conversation className="flex-1">
        <ConversationContent>
          {messages.map((message, messageIndex) => (
            <Fragment key={message.id}>
              {message.parts.map((part, i) => {
                const isLast = messageIndex === messages.length - 1;

                if (part.type === "text") {
                  return (
                    <Fragment key={`${message.id}-${i}`}>
                      <Message from={message.role}>
                        <MessageContent>
                          <MessageResponse>{part.text}</MessageResponse>
                        </MessageContent>
                      </Message>
                      {message.role === "assistant" && isLast && (
                        <MessageActions>
                          <MessageAction onClick={() => regenerate()} label="Retry">
                            <RefreshCcwIcon className="size-3" />
                          </MessageAction>
                          <MessageAction
                            onClick={() => navigator.clipboard.writeText(part.text)}
                            label="Copy"
                          >
                            <CopyIcon className="size-3" />
                          </MessageAction>
                        </MessageActions>
                      )}
                    </Fragment>
                  );
                }

                if (isToolUIPart(part)) {
                  const toolName = "toolName" in part ? part.toolName : "";
                  const appData =
                    part.state === "output-available"
                      ? extractMcpAppData(part.output)
                      : null;

                  return (
                    <Tool key={`${message.id}-${i}`} defaultOpen={true}>
                      {part.type === "dynamic-tool" ? (
                        <ToolHeader
                          type="dynamic-tool"
                          state={part.state}
                          toolName={toolName}
                        />
                      ) : (
                        <ToolHeader
                          type={part.type}
                          state={part.state}
                        />
                      )}
                      <ToolContent>
                        <ToolInput input={part.input} />
                        {appData ? (
                          <ToolMCPAppOutput
                            toolName={toolName}
                            toolArgs={part.input}
                            output={part.output}
                            appData={appData}
                            theme={theme}
                          />
                        ) : (
                          <ToolOutput
                            output={"output" in part ? part.output : undefined}
                            errorText={"errorText" in part ? part.errorText : undefined}
                          />
                        )}
                      </ToolContent>
                    </Tool>
                  );
                }

                return null;
              })}
            </Fragment>
          ))}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      <PromptInput
        onSubmit={handleSubmit}
        className="mt-4 w-full relative"
      >
        <PromptInputTextarea
          value={input}
          placeholder="Type your message..."
          onChange={(e) => setInput(e.currentTarget.value)}
          className="pr-12"
        />
        <PromptInputSubmit
          status={status === "streaming" ? "streaming" : "ready"}
          disabled={!input.trim() || !byok}
          className="absolute bottom-1 right-1"
        />
      </PromptInput>
    </div>
  );
}