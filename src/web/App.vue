<script setup lang="ts">
import { useQuery } from '@tanstack/vue-query';
import { useOnline } from '@vueuse/core';
import { provide, watch, watchEffect } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import 'vue-sonner/style.css';
import ConfirmDialog from './components/ConfirmDialog.vue';
import { Button } from './components/ui/button';
import { Toaster } from './components/ui/sonner';
import { TooltipProvider } from './components/ui/tooltip';
import { confirmKey, createConfirm } from './composables/useConfirm.ts';
import { askLogin } from './composables/useLoginDialog.ts';
import { useTheme } from './composables/useTheme.ts';
import { loginQuery } from './queries.ts';

provide(confirmKey, createConfirm());

const route = useRoute();
const router = useRouter();
const online = useOnline();
const { isDark } = useTheme();
const { data: login, isError, refetch } = useQuery(loginQuery);

watchEffect(() => {
    document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', isDark.value ? '#0a0a0a' : '#ffffff');
});

// The login ended while the app was open.
watch(login, (now) => {
    if (now && !now.user && route.meta.needsLogin) {
        void router.replace(askLogin(route.fullPath));
    }
});

async function retry() {
    await refetch();
    await router.replace(location.pathname + location.search + location.hash);
}
</script>
<template>
    <div
        v-if="!online"
        role="status"
        class="bg-primary text-primary-foreground px-4 py-2 text-center text-sm"
    >
        You’re offline. Reconnect to keep using Bang.
    </div>
    <!-- The router waits for the login, so without it there is no page yet. -->
    <main
        v-if="isError && !route.matched.length"
        class="grid min-h-dvh place-content-center gap-4 p-6 text-center"
    >
        <h1 class="text-xl font-semibold">Bang can’t be reached</h1>
        <p class="text-muted-foreground">Check your connection, then try again.</p>
        <Button class="mx-auto" @click="retry">Try again</Button>
    </main>
    <TooltipProvider :delay-duration="300"><RouterView /></TooltipProvider>
    <ConfirmDialog />
    <Toaster position="top-center" :theme="isDark ? 'dark' : 'light'" />
</template>
