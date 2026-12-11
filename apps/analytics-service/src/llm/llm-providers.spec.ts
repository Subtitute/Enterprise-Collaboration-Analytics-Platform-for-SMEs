import { ConfigService } from '@nestjs/config';
import { buildLlmProviders, completeWithFallback } from './llm-providers';

const createMock = jest.fn();
jest.mock('@anthropic-ai/sdk', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({ beta: { messages: { create: createMock } } })),
}));

/** 11/12/2026: danh sach nha cung cap theo LLM_PROVIDER_ORDER + phien Claude (SDK gia lap) + ChatGPT. */
describe('llm-providers', () => {
  let config: Record<string, string | undefined>;
  let fetchMock: jest.Mock;
  const configService = () => ({ get: jest.fn((key: string) => config[key]) }) as unknown as ConfigService;
  const input = { systemPrompt: 'He thong', tools: [], history: [], question: 'Cau hoi?' };

  beforeEach(() => {
    createMock.mockReset();
    config = { 'anthropic.apiKey': 'a', 'gemini.apiKey': 'g', 'groq.apiKey': 'q', 'openai.apiKey': 'o' };
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it('thu tu mac dinh claude, gemini, groq, openai; bo qua nha cung cap thieu khoa va ten la', () => {
    expect(buildLlmProviders(configService(), 'chat').map((p) => p.name)).toEqual(['claude', 'gemini', 'groq', 'openai']);
    config['llm.providerOrder'] = ' OpenAI, khongco , gemini,openai';
    config['gemini.apiKey'] = undefined;
    expect(buildLlmProviders(configService(), 'chat').map((p) => p.name)).toEqual(['openai']);
  });

  it('Gemini: chat dung model lite, phan tich dung model chinh', async () => {
    config = { 'gemini.apiKey': 'g', 'chatbot.geminiModel': 'lite-model', 'gemini.model': 'main-model' };
    fetchMock.mockResolvedValue({ status: 200, text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }) });

    await buildLlmProviders(configService(), 'chat')[0].createSession(input).next(false, 1000);
    await buildLlmProviders(configService(), 'analysis')[0].createSession(input).next(false, 1000);

    expect(fetchMock.mock.calls[0][0]).toContain('/models/lite-model:generateContent');
    expect(fetchMock.mock.calls[1][0]).toContain('/models/main-model:generateContent');
  });

  it('ChatGPT: goi api.openai.com voi max_completion_tokens, khong gui temperature', async () => {
    config = { 'openai.apiKey': 'o', 'openai.model': 'gpt-x' };
    fetchMock.mockResolvedValue({ status: 200, text: async () => JSON.stringify({ choices: [{ message: { content: 'xin chao' } }] }) });

    const turn = await buildLlmProviders(configService(), 'chat')[0].createSession(input).next(true, 1000);

    const [url, init] = fetchMock.mock.calls[0];
    const body = JSON.parse((init as RequestInit).body as string);
    expect(url).toBe('https://api.openai.com/v1/chat/completions');
    expect(body).toMatchObject({ model: 'gpt-x', max_completion_tokens: 2048, reasoning_effort: 'low' });
    expect(body.temperature).toBeUndefined();
    expect(body.messages[0]).toEqual({ role: 'system', content: 'He thong' });
    expect(turn.text).toBe('xin chao');
  });

  it('Claude: SDK voi fallback phia server, effort thap, tool_choice none o vong cuoi; tra lai nguyen van content', async () => {
    config = { 'anthropic.apiKey': 'a' };
    const tools = [{ name: 'get_kpi', description: 'KPI', parameters: { type: 'object' as const, properties: {} } }];
    const toolUse = { type: 'tool_use', id: 'toolu_1', name: 'get_kpi', input: { range: '7d' } };
    createMock
      .mockResolvedValueOnce({ stop_reason: 'tool_use', content: [{ type: 'thinking', thinking: '', signature: 's' }, toolUse] })
      .mockResolvedValueOnce({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'Ket qua.' }] });
    const session = buildLlmProviders(configService(), 'chat')[0].createSession({ ...input, tools });

    const first = await session.next(true, 5000);
    session.addToolResults([{ call: first.toolCalls[0], output: '{"value":1}' }]);
    const second = await session.next(false, 5000);

    expect(first.toolCalls).toEqual([{ id: 'toolu_1', name: 'get_kpi', args: { range: '7d' } }]);
    expect(second.text).toBe('Ket qua.');
    const [params, options] = createMock.mock.calls[1];
    expect(params).toMatchObject({
      model: 'claude-opus-5-5',
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low' },
      system: 'He thong',
      tool_choice: { type: 'none' },
      tools: [{ name: 'get_kpi', description: 'KPI', input_schema: { type: 'object', properties: {} } }],
    });
    expect(options).toEqual({ timeout: 5000 });
    expect(params.messages[1]).toEqual({ role: 'assistant', content: [{ type: 'thinking', thinking: '', signature: 's' }, toolUse] });
    expect(params.messages[2]).toEqual({ role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_1', content: '{"value":1}' }] });
  });

  it('Claude tu choi (refusal) -> nem loi de chuyen nha cung cap', async () => {
    config = { 'anthropic.apiKey': 'a' };
    createMock.mockResolvedValueOnce({ stop_reason: 'refusal', stop_details: { category: 'cyber' }, content: [] });

    await expect(buildLlmProviders(configService(), 'chat')[0].createSession(input).next(false, 1000)).rejects.toThrow('refusal: cyber');
  });

  it('completeWithFallback: nha cung cap loi hoac parse loi thi thu nha cung cap ke tiep', async () => {
    config = { 'anthropic.apiKey': 'a', 'groq.apiKey': 'q', 'llm.providerOrder': 'claude,groq' };
    createMock.mockRejectedValueOnce(new Error('het han ngach'));
    fetchMock.mockResolvedValue({ status: 200, text: async () => JSON.stringify({ choices: [{ message: { content: '42' } }] }) });

    const result = await completeWithFallback(buildLlmProviders(configService(), 'analysis'), 'p', 1000, (text) => Number(text));

    expect(result).toEqual({ provider: 'groq', value: 42 });
    await expect(completeWithFallback([], 'p', 1000, (text) => text)).rejects.toThrow('chua cau hinh khoa');
  });
});
