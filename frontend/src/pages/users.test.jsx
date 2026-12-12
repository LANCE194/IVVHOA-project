import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const me = { id: 'u-admin', username: 'president', email: 'admin@ivgva.local', role: 'admin' };
const users = [
  { id: 'u-admin', username: 'president', email: 'admin@ivgva.local', role: 'admin', full_name: 'President', is_active: 1 },
  { id: 'u-sec', username: 'secretary', email: 'secretary@ivgva.local', role: 'secretary', full_name: 'Secretary', is_active: 1 }
];
const resetUserPassword = vi.fn(async () => ({}));

vi.mock('../api/client.js', () => ({
  api: {
    listUsers: async () => ({ users }),
    listMembers: async () => ({ members: [] }),
    getSettings: async () => ({ settings: {} }),
    resetUserPassword: (...a) => resetUserPassword(...a)
  },
  saveBlob: () => {}
}));
vi.mock('../context/AuthContext.jsx', () => ({ useAuth: () => ({ user: me }) }));

const { default: Users } = await import('./users.jsx');

describe('User Accounts: Reset password', () => {
  it('is offered on your own row too, and lets you choose the new password', async () => {
    render(<Users />);
    const buttons = await screen.findAllByRole('button', { name: 'Reset password' });
    expect(buttons).toHaveLength(2); // president (you) and secretary
    fireEvent.click(buttons[0]);
    fireEvent.change(screen.getByLabelText('NEW PASSWORD'), { target: { value: 'BrandNew2026' } });
    fireEvent.change(screen.getByLabelText('CONFIRM NEW PASSWORD'), { target: { value: 'BrandNew2026' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save password' }));
    await waitFor(() => expect(resetUserPassword).toHaveBeenCalledWith('u-admin', 'BrandNew2026'));
    expect(await screen.findByText(/Your password was reset/)).toBeTruthy();
  });

  it('stops when the two passwords differ', async () => {
    resetUserPassword.mockClear();
    render(<Users />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Reset password' }))[0]);
    fireEvent.change(screen.getByLabelText('NEW PASSWORD'), { target: { value: 'BrandNew2026' } });
    fireEvent.change(screen.getByLabelText('CONFIRM NEW PASSWORD'), { target: { value: 'Different2026' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save password' }));
    expect(await screen.findByText('New passwords do not match.')).toBeTruthy();
    expect(resetUserPassword).not.toHaveBeenCalled();
  });
});
