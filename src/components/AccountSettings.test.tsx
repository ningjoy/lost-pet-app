import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AccountSettings from './AccountSettings';

const { maybeSingle, update, selectAfterUpdate } = vi.hoisted(() => ({
  maybeSingle: vi.fn(),
  update: vi.fn(),
  selectAfterUpdate: vi.fn(),
}));

vi.mock('../lib/supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle }) }),
      update: (values: unknown) => {
        update(values);
        return { eq: () => ({ select: selectAfterUpdate }) };
      },
    }),
  },
}));
vi.mock('../lib/auth-context', () => ({
  useAuth: () => ({ session: { user: { id: 'u1' } }, loading: false }),
}));

function renderPage() {
  render(
    <MemoryRouter>
      <AccountSettings />
    </MemoryRouter>,
  );
}

describe('AccountSettings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    maybeSingle.mockResolvedValue({
      data: { display_name: 'Alice' },
      error: null,
    });
    selectAfterUpdate.mockResolvedValue({ data: [{ id: 'u1' }], error: null });
  });
  afterEach(cleanup);

  it('shows the saved display name and a link to the home location', async () => {
    renderPage();
    const input = (await screen.findByLabelText(
      'Display name',
    )) as HTMLInputElement;
    expect(input.value).toBe('Alice');
    const link = screen.getByRole('link', {
      name: 'Home location and alert radius',
    });
    expect(link.getAttribute('href')).toBe('/profile');
  });

  it('saves the trimmed name', async () => {
    renderPage();
    const input = await screen.findByLabelText('Display name');
    fireEvent.change(input, { target: { value: '  Alicia  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved')).toBeTruthy();
    expect(update).toHaveBeenCalledWith({ display_name: 'Alicia' });
  });

  it('says so when the save fails', async () => {
    selectAfterUpdate.mockResolvedValue({ data: [], error: null });
    renderPage();
    await screen.findByLabelText('Display name');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Could not save',
    );
  });

  it('offers a retry when the name cannot be loaded', async () => {
    maybeSingle
      .mockResolvedValueOnce({ data: null, error: { message: 'offline' } })
      .mockResolvedValueOnce({ data: { display_name: 'Alice' }, error: null });
    renderPage();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Could not load your account.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByLabelText('Display name')).toBeTruthy();
  });
});
