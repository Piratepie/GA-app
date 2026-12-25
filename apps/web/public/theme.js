// Chooses light or dark before the first pixel, so that a dark page does not flash white. It is a file
// of its own because the content security policy forbids scripts inside index.html. The app takes over
// in src/lib/theme.ts, which follows the same rule.
(() => {
  let choice = null;
  try {
    choice = localStorage.getItem('theme');
  } catch {
    // Storage is blocked: follow the device
  }
  const isDeviceDark = matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = choice === 'dark' || (choice !== 'light' && isDeviceDark);
  document.documentElement.classList.toggle('dark', isDark);
})();
