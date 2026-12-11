import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import './styles/tokens.css';
import './styles/workbench.css';
import './styles/catalog.css';
import './styles/list.css';
import './styles/desktop-shell.css';
import App from './App';

createRoot(document.getElementById('root')).render(<App />);
