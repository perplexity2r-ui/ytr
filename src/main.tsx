import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { applyNativeTheme } from './lib/native';
import './styles/global.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

void applyNativeTheme();

// Настройка «меньше анимаций» из профиля
try {
  const stored = JSON.parse(window.localStorage.getItem('aniheart:settings') ?? '{}');
  if (stored?.reduceMotion) document.documentElement.classList.add('reduce-motion');
} catch {
  /* нет сохранённых настроек */
}

// PWA: офлайн-оболочка и мгновенный запуск с домашнего экрана
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* офлайн-режим недоступен — приложение продолжает работать */
    });
  });
}
