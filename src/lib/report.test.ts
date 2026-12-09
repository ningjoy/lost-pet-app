import { beforeEach, describe, expect, test, vi } from 'vitest';
import { markReportFound } from './report';

const db = vi.hoisted(() => ({ update: vi.fn(), eq: vi.fn() }));

vi.mock('./supabase', () => ({
  supabase: {
    from: () => ({
      update: (values: unknown) => {
        db.update(values);
        return { eq: db.eq };
      },
    }),
  },
}));

describe('markReportFound', () => {
  beforeEach(() => vi.clearAllMocks());

  test('closes the report with a found status and a closed time', async () => {
    db.eq.mockResolvedValue({ error: null });
    await markReportFound('r1');
    expect(db.update).toHaveBeenCalledWith({
      status: 'found',
      closed_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
    });
    expect(db.eq).toHaveBeenCalledWith('id', 'r1');
  });

  test('throws when the database refuses', async () => {
    db.eq.mockResolvedValue({ error: { code: '42501' } });
    await expect(markReportFound('r1')).rejects.toBeTruthy();
  });
});
