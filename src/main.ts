import './ui/style.css';
import { mount } from './ui/app';

// La page publiée est un fragment sans <head> à nous : on s'assure que le téléphone
// n'applique ni zoom ni mise à l'échelle de son cru.
try {
  if (!document.querySelector('meta[name="viewport"]')) {
    const m = document.createElement('meta');
    m.name = 'viewport';
    m.content = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
    document.head.appendChild(m);
  }
} catch { /* sans importance */ }

mount(document.getElementById('app')!);
