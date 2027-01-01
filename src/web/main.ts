import { VueQueryPlugin } from '@tanstack/vue-query';
import { createApp } from 'vue';
import App from './App.vue';
import { queryClient } from './queries.ts';
import { router } from './router.ts';
import './tailwind.css';

// After a deploy, the files of the version that is still open are gone.
addEventListener('vite:preloadError', () => location.reload());

createApp(App).use(router).use(VueQueryPlugin, { queryClient }).mount('#app');
