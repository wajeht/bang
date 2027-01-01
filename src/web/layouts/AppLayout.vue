<script setup lang="ts">
import { Moon, Search, Sun } from '@lucide/vue';
import { useEventListener } from '@vueuse/core';
import { useRoute, useRouter } from 'vue-router';
import AppLogo from '@/components/AppLogo.vue';
import ScrollToTop from '@/components/ScrollToTop.vue';
import { Button } from '@/components/ui/button';
import { useLogin, useSite } from '@/composables/useLogin.ts';
import { useLoginDialog } from '@/composables/useLoginDialog.ts';
import { useTheme } from '@/composables/useTheme.ts';
import LoginDialog from '@/pages/login/LoginDialog.vue';
import { sections } from './links.ts';
import UserMenu from './UserMenu.vue';

const route = useRoute();
const router = useRouter();
const site = useSite();
const { account } = useLogin();
const { open: loginOpen } = useLoginDialog();
const { isDark, toggle } = useTheme();
const isActive = (to: string) => route.path === to || route.path.startsWith(to + '/');

useEventListener('keydown', (event) => {
    if (!(event.metaKey || event.ctrlKey) || event.key !== 'k' || route.path === '/') return;
    event.preventDefault();
    void router.push('/');
});
</script>
<template>
    <div class="flex min-h-dvh flex-col">
        <header class="bg-background/90 sticky top-0 z-40 border-b backdrop-blur">
            <div class="frame flex h-14 items-center gap-1">
                <RouterLink
                    v-if="site?.showSearch"
                    to="/"
                    class="mr-4 flex items-center gap-1.5 text-lg font-semibold"
                    ><AppLogo class="size-5" />{{ site.name }}</RouterLink
                >
                <nav v-if="account" aria-label="Main" class="flex gap-1 max-md:hidden">
                    <RouterLink
                        v-for="{ to, label } in sections"
                        :key="to"
                        :to="to"
                        class="text-muted-foreground hover:text-foreground rounded-md px-3 py-2 text-sm font-medium"
                        :class="{ 'bg-muted text-foreground!': isActive(to) }"
                        >{{ label }}</RouterLink
                    >
                </nav>
                <nav v-else aria-label="Main" class="flex gap-1">
                    <RouterLink
                        v-if="site?.showAbout"
                        to="/about"
                        class="text-muted-foreground hover:text-foreground rounded-md px-3 py-2 text-sm font-medium"
                        active-class="bg-muted text-foreground!"
                        >About</RouterLink
                    >
                </nav>
                <div class="ml-auto flex items-center gap-1">
                    <template v-if="account">
                        <Button as-child variant="ghost" size="icon"
                            ><RouterLink to="/search" aria-label="Search everything"
                                ><Search /></RouterLink
                        ></Button>
                        <UserMenu :account="account" />
                    </template>
                    <template v-else>
                        <Button
                            variant="ghost"
                            size="icon"
                            :aria-label="isDark ? 'Use light mode' : 'Use dark mode'"
                            @click="toggle"
                            ><Sun v-if="isDark" /><Moon v-else
                        /></Button>
                        <Button @click="loginOpen = true">Log in</Button>
                        <LoginDialog />
                    </template>
                </div>
            </div>
        </header>
        <!-- Leaves room for the tab bar on phones. -->
        <main class="frame flex flex-1 flex-col py-6" :class="{ 'max-md:pb-28': account }">
            <RouterView />
        </main>
        <footer
            v-if="site?.showFooter"
            class="text-muted-foreground text-sm"
            :class="{ 'max-md:hidden': account }"
        >
            <nav
                aria-label="Footer"
                class="frame flex flex-wrap justify-center gap-x-6 gap-y-2 py-5"
            >
                <span
                    >Made by
                    <a href="https://github.com/wajeht" target="_blank" rel="noreferrer"
                        >@wajeht</a
                    ></span
                >
                <a href="https://github.com/wajeht/bang" target="_blank" rel="noreferrer">GitHub</a>
                <RouterLink to="/privacy-policy">Privacy</RouterLink>
                <RouterLink to="/terms-of-service">Terms</RouterLink>
            </nav>
        </footer>
        <nav
            v-if="account"
            aria-label="Main"
            class="bg-background fixed inset-x-0 bottom-0 z-40 flex border-t pb-[env(safe-area-inset-bottom)] md:hidden"
        >
            <RouterLink
                v-for="{ to, label, icon } in sections"
                :key="to"
                :to="to"
                class="text-muted-foreground flex flex-1 flex-col items-center gap-1 py-2 text-[0.7rem] font-medium"
                :class="{ 'text-foreground!': isActive(to) }"
                ><component :is="icon" class="size-5" />{{ label }}</RouterLink
            >
        </nav>
        <ScrollToTop />
    </div>
</template>
