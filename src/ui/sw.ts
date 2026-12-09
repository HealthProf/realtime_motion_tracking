// Offline support: registers the service worker in production builds.
export function registerServiceWorker(onUpdate: () => void): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register(`sw.js?v=${__APP_VERSION__}`).catch(() => undefined);
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) onUpdate(); });
}
