import { VueQueryPlugin } from '@tanstack/vue-query';
import { createApp } from 'vue';
import App from './App.vue';
import { router } from './router.ts';
import './tailwind.css';

createApp(App)
    .use(router)
    .use(VueQueryPlugin, {
        queryClientConfig: { defaultOptions: { queries: { retry: false } } },
    })
    .mount('#app');
