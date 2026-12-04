try {
  if (localStorage.getItem('tracehandoff-theme') === 'light') document.documentElement.dataset.theme = 'light';
} catch {
  // Continue with the default theme when storage is unavailable.
}
