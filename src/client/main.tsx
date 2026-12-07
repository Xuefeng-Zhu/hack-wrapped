import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-500-italic.css';
import '@fontsource/cormorant-garamond/latin-600.css';
import '@fontsource/roboto/latin-400.css';
import '@fontsource/roboto/latin-700.css';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('The app root is missing.');
createRoot(root).render(<App />);
