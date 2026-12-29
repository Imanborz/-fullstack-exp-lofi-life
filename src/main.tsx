import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { QuranAudioProvider } from './contexts/QuranAudioContext'
import { RecitationProvider } from './contexts/RecitationContext'
import { SoundProvider } from './contexts/SoundContext'
import { TranslationProvider } from './contexts/TranslationContext'
import './index.css'
import { ErrorBoundary } from './components/ErrorBoundary'

window.addEventListener('vite:preloadError', () => {
  try {
    if (!sessionStorage.getItem('chunk-reload-once')) {
      sessionStorage.setItem('chunk-reload-once', '1');
      window.location.reload();
    }
  } catch { /* noop */ }
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
    <TranslationProvider>
      <RecitationProvider>
        <SoundProvider>
          <QuranAudioProvider>
            <App />
          </QuranAudioProvider>
        </SoundProvider>
      </RecitationProvider>
    </TranslationProvider>
    </ErrorBoundary>
  </React.StrictMode>,
)
