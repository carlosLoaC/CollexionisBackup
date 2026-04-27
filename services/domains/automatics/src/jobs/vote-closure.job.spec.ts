import { VoteClosureJob } from './vote-closure.job';

describe('VoteClosureJob', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('uses modern lifecycle endpoint and returns normalized counters', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      status: 200,
      ok: true,
      json: async () => ({ communityToSystem: 2, systemToExpert: 1, expertClosedRejected: 1 }),
      text: async () => '',
    } as any);

    const job = new VoteClosureJob();
    await expect(job.run(5, 2, 30, 40)).resolves.toEqual({
      escalated: 2,
      communityToSystem: 2,
      systemToExpert: 1,
      expertClosedRejected: 1,
    });
  });

  it('falls back to legacy endpoint when modern endpoints return 404', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({ status: 404, ok: false, text: async () => 'nf1' } as any)
      .mockResolvedValueOnce({ status: 404, ok: false, text: async () => 'nf2' } as any)
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: async () => ({ escalated: 3 }),
        text: async () => '',
      } as any);

    const job = new VoteClosureJob();
    await expect(job.run(10, 3)).resolves.toEqual({
      escalated: 3,
      communityToSystem: 3,
      systemToExpert: 0,
      expertClosedRejected: 0,
    });
  });

  it('throws when governance responds with non-ok status', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      status: 500,
      ok: false,
      text: async () => 'internal-error',
    } as any);

    const job = new VoteClosureJob();
    await expect(job.run()).rejects.toThrow('Governance reconcile-lifecycle failed: 500');
  });
});
