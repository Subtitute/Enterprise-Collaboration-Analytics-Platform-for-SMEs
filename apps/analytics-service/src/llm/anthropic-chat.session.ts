import Anthropic from '@anthropic-ai/sdk';
import { LlmSession, LlmToolCall, LlmTurn, SessionInput } from './llm.types';

const MAX_OUTPUT_TOKENS = 16000;

/**
 * 11/12/2026: phien hoi-dap voi Claude qua SDK chinh thuc @anthropic-ai/sdk (khong goi REST tay).
 * - effort 'low': cau tra loi ngan, do tre thap (moi vong co tran thoi gian rieng cua ChatbotAgentService).
 * - fallbacks 'default' (beta server-side-fallback-2026-07-01): neu bo loc an toan cua model tu choi
 *   nham, API tu chay lai cung yeu cau tren model du phong do Anthropic chon; neu ca chuoi van tu choi
 *   (stop_reason 'refusal') thi nem loi de ChatbotAgentService chuyen sang nha cung cap ke tiep.
 * - Model nay luon suy luan (thinking) - `response.content` duoc day NGUYEN VAN vao lich su (khoi
 *   thinking phai gui lai dung thu tu), chi doc khoi 'text' lam cau tra loi.
 * - tool_choice chi dung 'auto'/'none' (model moi khong nhan 'any'/'tool').
 */
export class AnthropicChatSession implements LlmSession {
  readonly provider = 'claude';
  private readonly client: Anthropic;
  private readonly messages: Anthropic.Beta.BetaMessageParam[];

  constructor(
    apiKey: string,
    private readonly model: string,
    private readonly input: SessionInput,
  ) {
    // maxRetries 0: viec thu lai/du phong do ChatbotAgentService quyet dinh, khong de SDK keo dai thoi gian.
    this.client = new Anthropic({ apiKey, maxRetries: 0 });
    this.messages = [
      ...input.history.map((message): Anthropic.Beta.BetaMessageParam => ({ role: message.role, content: message.content })),
      { role: 'user', content: input.question },
    ];
  }

  async next(allowTools: boolean, timeoutMs: number): Promise<LlmTurn> {
    const hasTools = this.input.tools.length > 0;
    const response = await this.client.beta.messages.create(
      {
        model: this.model,
        max_tokens: MAX_OUTPUT_TOKENS,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'low' },
        ...(this.input.systemPrompt ? { system: this.input.systemPrompt } : {}),
        messages: this.messages,
        ...(hasTools
          ? {
              tools: this.input.tools.map((tool) => ({
                name: tool.name,
                description: tool.description,
                input_schema: tool.parameters,
              })),
              tool_choice: { type: allowTools ? ('auto' as const) : ('none' as const) },
            }
          : {}),
      },
      { timeout: timeoutMs },
    );

    if (response.stop_reason === 'refusal') {
      throw new Error(`Claude tu choi tra loi (refusal${response.stop_details?.category ? `: ${response.stop_details.category}` : ''})`);
    }
    this.messages.push({ role: 'assistant', content: response.content });

    const toolCalls: LlmToolCall[] = response.content
      .filter((block): block is Anthropic.Beta.BetaToolUseBlock => block.type === 'tool_use')
      .map((block) => ({ id: block.id, name: block.name, args: (block.input ?? {}) as Record<string, unknown> }));
    const text = response.content
      .filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === 'text')
      .map((block) => block.text)
      .join('')
      .trim();
    return { text, toolCalls };
  }

  addToolResults(results: { call: LlmToolCall; output: string }[]): void {
    this.messages.push({
      role: 'user',
      content: results.map(({ call, output }) => ({ type: 'tool_result' as const, tool_use_id: call.id, content: output })),
    });
  }
}
