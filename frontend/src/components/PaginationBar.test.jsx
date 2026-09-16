import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PaginationBar from './PaginationBar.jsx';

describe('PaginationBar', () => {
  it('renders nothing when there is only one page', () => {
    const { container } = render(
      <PaginationBar currentPage={1} totalPages={1} onPageChange={vi.fn()} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('renders page numbers and navigation controls', () => {
    render(
      <PaginationBar currentPage={1} totalPages={3} onPageChange={vi.fn()} />
    );
    expect(screen.getByRole('button', { name: 'First page' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Page 1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Page 2' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Page 3' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Last page' })).toBeInTheDocument();
  });

  it('disables First and Prev on the first page', () => {
    render(
      <PaginationBar currentPage={1} totalPages={5} onPageChange={vi.fn()} />
    );
    expect(screen.getByRole('button', { name: 'First page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Last page' })).toBeEnabled();
  });

  it('disables Next and Last on the last page', () => {
    render(
      <PaginationBar currentPage={5} totalPages={5} onPageChange={vi.fn()} />
    );
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Last page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'First page' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeEnabled();
  });

  it('calls onPageChange with the clicked page number', async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(
      <PaginationBar currentPage={1} totalPages={3} onPageChange={onPageChange} />
    );
    await user.click(screen.getByRole('button', { name: 'Page 2' }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it('calls onPageChange with 1 when First is clicked', async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(
      <PaginationBar currentPage={3} totalPages={5} onPageChange={onPageChange} />
    );
    await user.click(screen.getByRole('button', { name: 'First page' }));
    expect(onPageChange).toHaveBeenCalledWith(1);
  });

  it('calls onPageChange with totalPages when Last is clicked', async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(
      <PaginationBar currentPage={1} totalPages={5} onPageChange={onPageChange} />
    );
    await user.click(screen.getByRole('button', { name: 'Last page' }));
    expect(onPageChange).toHaveBeenCalledWith(5);
  });

  it('calls onPageChange with currentPage - 1 when Prev is clicked', async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(
      <PaginationBar currentPage={3} totalPages={5} onPageChange={onPageChange} />
    );
    await user.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it('calls onPageChange with currentPage + 1 when Next is clicked', async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(
      <PaginationBar currentPage={3} totalPages={5} onPageChange={onPageChange} />
    );
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onPageChange).toHaveBeenCalledWith(4);
  });

  it('shows an ellipsis and the last page when there are many pages', () => {
    render(
      <PaginationBar currentPage={1} totalPages={10} onPageChange={vi.fn()} />
    );
    expect(screen.getByText('…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Page 10' })).toBeInTheDocument();
  });

  it('does not show an ellipsis when pages fit within the window', () => {
    render(
      <PaginationBar currentPage={1} totalPages={5} onPageChange={vi.fn()} />
    );
    expect(screen.queryByText('…')).not.toBeInTheDocument();
  });
});