import { createRoot } from 'react-dom/client';
import App from './App';
import '@fontsource-variable/montserrat/wght.css';
import '@fontsource-variable/montserrat/wght-italic.css';
import './styles/app.css';

createRoot(document.getElementById('root')!).render(<App />);
