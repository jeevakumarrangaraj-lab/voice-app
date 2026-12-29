import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AuthGate } from './components/AuthGate.tsx';
import { ClientReviewPage } from './components/ClientReviewPage.tsx';
import './index.css';

const reviewMatch = window.location.pathname.match(/^\/review\/([A-Za-z0-9_-]{12,48})\/?$/);

createRoot(document.getElementById('root')!).render(
  <AuthGate>
    {(onSignOut) =>
      reviewMatch ? (
        <ClientReviewPage reviewId={reviewMatch[1]} />
      ) : (
        <App onSignOut={onSignOut} />
      )
    }
  </AuthGate>
);
