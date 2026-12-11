import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AnthropicChatSession } from './anthropic-chat.session';
import { GeminiChatSession } from './gemini-chat.session';
import { LlmSession, SessionInput } from './llm.types';
import { GROQ_EXTRA_BODY, OPENAI_EXTRA_BODY, OpenAiCompatibleChatSession } from './openai-compatible-chat.session';

/**
 * 11/12/2026: danh sach nha cung cap LLM theo thu tu uu tien LLM_PROVIDER_ORDER (.env), bo qua nha cung
 * cap chua co khoa. Nguoi dung tu dua khoa Claude/Gemini/Groq/ChatGPT cua minh vao; thieu het khoa thi
 * Chat bot tat va phan tich nen dung van ban theo quy tac (khong goi LLM). Het han ngach/loi o nha cung
 * cap nay thi tu chuyen sang nha cung cap ke tiep.
 * - 'chat': Chat bot nhieu vong goi tool, can model phan hoi nhanh (Gemini ban lite).
 * - 'analysis': tom tat phan tich nen 1 luot, khong can nhanh.
 */
export type LlmPurpose = 'chat' | 'analysis';

export interface LlmProvider {
  name: string;
  createSession(input: SessionInput): LlmSession;
}

export const DEFAULT_PROVIDER_ORDER = 'claude,gemini,groq,openai';

function createProvider(config: ConfigService, name: string, purpose: LlmPurpose): LlmProvider | null {
  switch (name) {
    case 'claude': {
      const apiKey = config.get<string>('anthropic.apiKey');
      const model = config.get<string>('anthropic.model') ?? 'claude-opus-5-5';
      return apiKey ? { name, createSession: (input) => new AnthropicChatSession(apiKey, model, input) } : null;
    }
    case 'gemini': {
      const apiKey = config.get<string>('gemini.apiKey');
      const model =
        purpose === 'chat'
          ? (config.get<string>('chatbot.geminiModel') ?? 'gemini-flash-lite-latest')
          : (config.get<string>('gemini.model') ?? 'gemini-flash-latest');
      return apiKey ? { name, createSession: (input) => new GeminiChatSession(apiKey, model, input) } : null;
    }
    case 'groq': {
      const apiKey = config.get<string>('groq.apiKey');
      const model = config.get<string>('groq.model') ?? 'openai/gpt-oss-120b';
      const url = 'https://api.groq.com/openai/v1/chat/completions';
      return apiKey
        ? { name, createSession: (input) => new OpenAiCompatibleChatSession({ provider: name, url, apiKey, model, extraBody: GROQ_EXTRA_BODY }, input) }
        : null;
    }
    case 'openai': {
      const apiKey = config.get<string>('openai.apiKey');
      const model = config.get<string>('openai.model') ?? 'gpt-5-mini';
      const url = 'https://api.openai.com/v1/chat/completions';
      return apiKey
        ? { name, createSession: (input) => new OpenAiCompatibleChatSession({ provider: name, url, apiKey, model, extraBody: OPENAI_EXTRA_BODY }, input) }
        : null;
    }
    default:
      return null;
  }
}

export function buildLlmProviders(config: ConfigService, purpose: LlmPurpose): LlmProvider[] {
  const order = (config.get<string>('llm.providerOrder') || DEFAULT_PROVIDER_ORDER)
    .split(',')
    .map((name) => name.trim().toLowerCase())
    .filter(Boolean);
  return [...new Set(order)]
    .map((name) => createProvider(config, name, purpose))
    .filter((provider): provider is LlmProvider => provider !== null);
}

/**
 * Hoi 1 luot (khong tool) lan luot tung nha cung cap; `parse` nem loi khi noi dung khong dung dinh dang
 * -> cung coi la that bai va thu nha cung cap ke tiep.
 */
const logger = new Logger('LlmProviders');

export async function completeWithFallback<T>(
  providers: LlmProvider[],
  prompt: string,
  timeoutMs: number,
  parse: (text: string) => T,
): Promise<{ provider: string; value: T }> {
  const errors: string[] = [];
  for (const provider of providers) {
    try {
      const session = provider.createSession({ systemPrompt: '', tools: [], history: [], question: prompt });
      const turn = await session.next(false, timeoutMs);
      return { provider: provider.name, value: parse(turn.text) };
    } catch (err) {
      errors.push(`${provider.name}: ${(err as Error).message}`);
      // 11/12/2026: ghi lai moi lan chuyen sang nha cung cap du phong (truoc day chi biet khi tat ca deu loi).
      logger.warn(`LLM ${provider.name} loi, chuyen sang nha cung cap ke tiep: ${(err as Error).message}`);
    }
  }
  throw new Error(`Khong nha cung cap LLM nao tra loi duoc - ${errors.join(' | ') || 'chua cau hinh khoa'}`);
}
