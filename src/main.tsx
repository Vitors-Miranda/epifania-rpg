import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import App from './App.tsx';
import { CustomCursor } from './components/CustomCursor.tsx';
import { SoundProvider } from './sound/SoundProvider.tsx';
import { TableConnectionProvider } from './lib/TableConnectionProvider.tsx';
import './index.css';

// Limpa a flag orfa do antigo rastro dourado do cursor.
try {
  window.localStorage.removeItem('argus_cursor_trail');
} catch {
  // armazenamento indisponivel: ignorar
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <MotionConfig reducedMotion="user">
        <TableConnectionProvider>
          <SoundProvider>
            <App />
            <CustomCursor />
          </SoundProvider>
        </TableConnectionProvider>
      </MotionConfig>
    </BrowserRouter>
  </StrictMode>
);
