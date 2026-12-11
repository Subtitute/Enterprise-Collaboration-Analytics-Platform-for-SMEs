// 11/12/2026: unit test client nhung van ban qua ml-service (embedding.service.ts) - mock global fetch,
// khong goi ml-service that. Khoa lai: gui bi mat noi bo, chia lo 16 doan, phan loai loi cap dich vu
// (indexer dua vao do de tam dung ca vong), nho ma model.
import { INTERNAL_SHARED_SECRET_HEADER } from '@app/common-dto';
import { EmbeddingError, EmbeddingService } from './embedding.service';

const MODEL = 'multilingual-e5-small-int8';

function buildService(url: string | undefined = 'http://ml-service:8000') {
  const config = { get: jest.fn((key: string) => (key === 'ml.url' ? url : 'secret-test')) };
  return new EmbeddingService(config as never);
}

function mockFetch(...responses: { status: number; body: unknown }[]) {
  const fetchMock = jest.fn();
  for (const r of responses) {
    fetchMock.mockResolvedValueOnce({
      ok: r.status >= 200 && r.status < 300,
      status: r.status,
      json: () => Promise.resolve(r.body),
      text: () => Promise.resolve(JSON.stringify(r.body)),
    });
  }
  global.fetch = fetchMock as never;
  return fetchMock;
}

const okBody = (n: number, model = MODEL) => ({ model, dimensions: 2, vectors: Array.from({ length: n }, () => [3, 4]) });

async function captureError(promise: Promise<unknown>): Promise<EmbeddingError> {
  try {
    await promise;
  } catch (err) {
    return err as EmbeddingError;
  }
  throw new Error('expected rejection');
}

describe('EmbeddingService', () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('isEnabled theo ML_SERVICE_URL', () => {
    expect(buildService().isEnabled()).toBe(true);
    expect(buildService('').isEnabled()).toBe(false);
  });

  it('embedQuery: gui kind=query + bi mat noi bo, tra vector da chuan hoa L2', async () => {
    const fetchMock = mockFetch({ status: 200, body: okBody(1) });
    const vector = await buildService().embedQuery('nghi phep');
    expect(vector).toEqual([0.6, 0.8]);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit & { headers: Record<string, string> }];
    expect(url).toBe('http://ml-service:8000/api/v1/internal/embeddings');
    expect(JSON.parse(init.body as string)).toEqual({ texts: ['nghi phep'], kind: 'query' });
    expect(init.headers[INTERNAL_SHARED_SECRET_HEADER]).toBe('secret-test');
  });

  it('embedDocuments: chia lo 16 doan, tra kem ma model', async () => {
    const fetchMock = mockFetch({ status: 200, body: okBody(16) }, { status: 200, body: okBody(4) });
    const result = await buildService().embedDocuments(Array.from({ length: 20 }, (_, i) => `doan ${i}`));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.model).toBe(MODEL);
    expect(result.vectors).toHaveLength(20);
  });

  it('model doi giua 2 lo -> loi cap dich vu (khong ghi vector tron 2 model)', async () => {
    mockFetch({ status: 200, body: okBody(16) }, { status: 200, body: okBody(4, 'model-moi') });
    const err = await captureError(buildService().embedDocuments(Array.from({ length: 20 }, () => 'x')));
    expect(err.serviceLevel).toBe(true);
  });

  it('currentModel: nho ket qua, khong goi lai trong 5 phut', async () => {
    const fetchMock = mockFetch({ status: 200, body: { model: MODEL, dimensions: 384 } });
    const service = buildService();
    expect(await service.currentModel()).toBe(MODEL);
    expect(await service.currentModel()).toBe(MODEL);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    [503, true],
    [401, true],
    [422, false],
  ])('HTTP %i -> serviceLevel=%s', async (status, serviceLevel) => {
    mockFetch({ status, body: { detail: 'loi' } });
    const err = await captureError(buildService().embedQuery('x'));
    expect(err).toBeInstanceOf(EmbeddingError);
    expect(err.serviceLevel).toBe(serviceLevel);
  });

  it('mat mang/timeout -> loi cap dich vu', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('ECONNREFUSED')) as never;
    const err = await captureError(buildService().currentModel());
    expect(err.serviceLevel).toBe(true);
  });

  it('so vector khong khop -> nem loi', async () => {
    mockFetch({ status: 200, body: okBody(1) });
    await expect(buildService().embedDocuments(['a', 'b'])).rejects.toThrow('khong hop le');
  });
});
