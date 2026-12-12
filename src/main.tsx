import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'react-hot-toast'
import App from './App'
import './styles/index.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 30_000,
    },
  },
})

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
        {/* The drawn cursor is off: the system pointer is what people expect.
            src/components/Cursor.tsx is still here — render it again to bring
            it back. Nothing else depends on it; the tilt surfaces have their
            own hover rules in index.css. */}
        {/*
          Toasts match the product's surfaces: the same hairline-and-shadow
          card, the same radius, the same type size. A default-styled toast
          is the one element that gives away a design system nobody finished.
        */}
        <Toaster
          position="top-right"
          gutter={10}
          toastOptions={{
            duration: 4000,
            style: {
              fontSize: '13px',
              fontWeight: 500,
              color: '#0f172a',
              background: '#ffffff',
              borderRadius: '0.875rem',
              padding: '0.75rem 1rem',
              maxWidth: '24rem',
              boxShadow:
                '0 0 0 1px rgb(15 23 42 / 0.07), '
                + '0 4px 8px -4px rgb(15 23 42 / 0.06), '
                + '0 16px 32px -8px rgb(15 23 42 / 0.12)',
            },
            success: { iconTheme: { primary: '#059669', secondary: '#fff' } },
            error: { iconTheme: { primary: '#ef4444', secondary: '#fff' } },
            loading: { iconTheme: { primary: '#0891b2', secondary: '#fff' } },
          }}
        />
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
)
