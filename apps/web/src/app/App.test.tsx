import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from '../app/App';
import '../i18n';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

function Wrapper({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>{children}</BrowserRouter>
    </QueryClientProvider>
  );
}

describe('App', () => {
  it('renders the landing page with app name', () => {
    render(
      <Wrapper>
        <App />
      </Wrapper>,
    );
    expect(screen.getByText('Verity AI')).toBeTruthy();
  });

  it('renders the tagline', () => {
    render(
      <Wrapper>
        <App />
      </Wrapper>,
    );
    expect(
      screen.getByText(/Understand the claim/i),
    ).toBeTruthy();
  });
});
