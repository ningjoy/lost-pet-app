import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, test } from 'vitest';
import Settings from './Settings';

test('links to the alerts screen', () => {
  render(
    <MemoryRouter>
      <Settings />
    </MemoryRouter>,
  );
  expect(screen.getByRole('link', { name: /alerts/i })).toHaveAttribute(
    'href',
    '/alerts',
  );
});
