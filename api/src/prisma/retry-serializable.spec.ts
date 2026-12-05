import {
  isSerializableConflict,
  retrySerializable,
} from './retry-serializable';

describe('retrySerializable', () => {
  it('recognizes only Prisma P2034 errors', () => {
    expect(isSerializableConflict({ code: 'P2034' })).toBe(true);
    expect(isSerializableConflict(new Error('P2034'))).toBe(false);
    expect(isSerializableConflict(null)).toBe(false);
    expect(isSerializableConflict({ code: 'P2002' })).toBe(false);
  });

  it('retries a serialization conflict and returns the later result', async () => {
    let calls = 0;
    const result = await retrySerializable(
      async () => {
        calls += 1;
        if (calls < 3) throw { code: 'P2034' };
        return 'ok';
      },
      { attempts: 4, baseDelayMs: 0 },
    );

    expect(result).toBe('ok');
    expect(calls).toBe(3);
  });

  it('does not retry other errors', async () => {
    let calls = 0;
    await expect(
      retrySerializable(
        async () => {
          calls += 1;
          throw new Error('boom');
        },
        { attempts: 4, baseDelayMs: 0 },
      ),
    ).rejects.toThrow('boom');
    expect(calls).toBe(1);
  });

  it('rethrows the last conflict after the attempt budget', async () => {
    let calls = 0;
    await expect(
      retrySerializable(
        async () => {
          calls += 1;
          throw { code: 'P2034' };
        },
        { attempts: 2, baseDelayMs: 0 },
      ),
    ).rejects.toEqual({ code: 'P2034' });
    expect(calls).toBe(2);
  });
});
