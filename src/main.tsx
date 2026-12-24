import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import App from './App.tsx';
import { CursorGoldTrail } from './components/CursorGoldTrail.tsx';
import { CustomCursor } from './components/CustomCursor.tsx';
import { SoundProvider } from './sound/SoundProvider.tsx';
import { TableConnectionProvider } from './lib/TableConnectionProvider.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <MotionConfig reducedMotion="user">
        <TableConnectionProvider>
          <SoundProvider>
            <App />
            <CursorGoldTrail />
            <CustomCursor />
          </SoundProvider>
        </TableConnectionProvider>
      </MotionConfig>
    </BrowserRouter>
  </StrictMode>
);
