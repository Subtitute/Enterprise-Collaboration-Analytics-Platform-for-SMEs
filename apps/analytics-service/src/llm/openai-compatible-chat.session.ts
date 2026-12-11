import { LlmSession, LlmToolCall, LlmTurn, SessionInput } from './llm.types';
import { postJsonWithTimeout } from './post-json.util';

// Model suy luan (gpt-oss, gpt-5...) tinh ca reasoning token vao gioi han dau ra - de du cho ca suy luan lan cau tra loi.
const MAX_OUTPUT_TOKENS = 2048;

interface OpenAiToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

interface OpenAiResponse {
  choices?: { message?: { content?: string | null; tool_calls?: OpenAiToolCall[] } }[];
}

/**
 * 11/12/2026: cau hinh 1 nha cung cap dung REST chat-completions kieu OpenAI. Groq va OpenAI khac nhau
 * o URL va vai tham so: model GPT-5 cua OpenAI chi nhan `max_completion_tokens` va khong nhan
 * `temperature` khac mac dinh; Groq van dung `max_tokens` + `temperature`.
 */
export interface OpenAiCompatibleOptions {
  provider: string;
  url: string;
  apiKey: string;
  model: string;
  extraBody: Record<string, unknown>;
}

export const GROQ_EXTRA_BODY = { temperature: 0.3, max_tokens: MAX_OUTPUT_TOKENS, reasoning_effort: 'low' };
export const OPENAI_EXTRA_BODY = { max_completion_tokens: MAX_OUTPUT_TOKENS, reasoning_effort: 'low' };

function parseArguments(raw: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(raw || '{}');
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/**
 * 24/10/2026: phien function-calling voi Groq (REST tuong thich OpenAI chat-completions).
 * 11/12/2026: tong quat hoa thanh phien "tuong thich OpenAI" dung chung cho Groq va ChatGPT (OpenAI) -
 * chi khac URL/model/tham so (OpenAiCompatibleOptions). Chi gui lai {role, content, tool_calls} cua tin
 * nhan assistant (bo truong `reasoning` rieng cua Groq); moi tool_call_id deu PHAI co 1 tin nhan role
 * 'tool' tuong ung (xem ChatbotAgentService).
 */
export class OpenAiCompatibleChatSession implements LlmSession {
  readonly provider: string;
  private readonly messages: Record<string, unknown>[];

  constructor(
    private readonly options: OpenAiCompatibleOptions,
    private readonly input: SessionInput,
  ) {
    this.provider = options.provider;
    this.messages = [
      ...(input.systemPrompt ? [{ role: 'system', content: input.systemPrompt }] : []),
      ...input.history.map((message) => ({ role: message.role, content: message.content })),
      { role: 'user', content: input.question },
    ];
  }

  async next(allowTools: boolean, timeoutMs: number): Promise<LlmTurn> {
    const hasTools = this.input.tools.length > 0;
    const data = await postJsonWithTimeout<OpenAiResponse>(
      this.options.url,
      {
        model: this.options.model,
        messages: this.messages,
        ...(hasTools
          ? {
              tools: this.input.tools.map((tool) => ({ type: 'function', function: tool })),
              tool_choice: allowTools ? 'auto' : 'none',
            }
          : {}),
        ...this.options.extraBody,
      },
      { Authorization: `Bearer ${this.options.apiKey}` },
      timeoutMs,
      this.provider,
    );

    const message = data.choices?.[0]?.message;
    if (!message) throw new Error(`${this.provider} tra ve phan hoi khong co message`);
    const rawCalls = message.tool_calls ?? [];
    this.messages.push({
      role: 'assistant',
      content: message.content ?? '',
      ...(rawCalls.length > 0 ? { tool_calls: rawCalls } : {}),
    });

    const toolCalls: LlmToolCall[] = rawCalls.map((call) => ({
      id: call.id,
      name: call.function.name,
      args: parseArguments(call.function.arguments),
    }));
    return { text: (message.content ?? '').trim(), toolCalls };
  }

  addToolResults(results: { call: LlmToolCall; output: string }[]): void {
    for (const { call, output } of results) {
      this.messages.push({ role: 'tool', tool_call_id: call.id, content: output });
    }
  }
}
