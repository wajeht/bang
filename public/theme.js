// Runs before the page is drawn, so a dark page never flashes white.
const theme = localStorage.getItem('vueuse-color-scheme') ?? 'auto';
const prefersDark = matchMedia('(prefers-color-scheme: dark)').matches;
document.documentElement.classList.toggle(
    'dark',
    theme === 'dark' || (theme === 'auto' && prefersDark),
);
