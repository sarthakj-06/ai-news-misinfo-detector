import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from '../app/App';
import '../i18n';

vi.mock('../lib/api', () => ({
  api: {
    post: vi.fn().mockRejectedValue(new Error('No session')),
    get: vi.fn().mockRejectedValue(new Error('Unauthenticated')),
  },
  setAccessToken: vi.fn(),
  getAccessToken: vi.fn().mockReturnValue(null),
}));

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

function Wrapper({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>{children}</BrowserRouter>
    </QueryClientProvider>
  );
}

describe('App', () => {
  it('renders the landing page with app name', async () => {
    render(
      <Wrapper>
        <App />
      </Wrapper>,
    );
    expect(await screen.findByRole('heading', { name: 'Verity AI' })).toBeTruthy();
  });

  it('renders the tagline', async () => {
    render(
      <Wrapper>
        <App />
      </Wrapper>,
    );
    expect(await screen.findByText(/Understand the claim/i)).toBeTruthy();
  });
});
