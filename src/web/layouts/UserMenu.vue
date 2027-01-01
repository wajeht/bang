<script setup lang="ts">
import { BookOpen, CircleUser, Crown, Info, List, LogOut, Moon, Settings, Sun } from '@lucide/vue';
import { computed } from 'vue';
import { isNavigationFailure, NavigationFailureType, useRouter } from 'vue-router';
import { toast } from 'vue-sonner';
import { api, readResponse } from '@/api.ts';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useSite } from '@/composables/useLogin.ts';
import { useTheme } from '@/composables/useTheme.ts';
import { forgetLogin } from '@/queries.ts';
import type { Account } from '@/types.ts';

const props = defineProps<{ account: Account }>();
const router = useRouter();
const site = useSite();
const { isDark, toggle } = useTheme();
const links = computed(() => [
    ...(props.account.isAdmin ? [{ to: '/admin', label: 'Admin', icon: Crown }] : []),
    { to: '/settings', label: 'Settings', icon: Settings },
    { to: '/bangs', label: 'Built-in bangs', icon: List },
    { to: '/api-docs', label: 'API docs', icon: BookOpen },
    ...(site.value?.showAbout ? [{ to: '/about', label: 'About', icon: Info }] : []),
]);

async function logOut() {
    // Someone with unsaved changes may want to stay.
    const failure = await router.push('/');
    if (isNavigationFailure(failure, NavigationFailureType.aborted)) return;
    await readResponse(api.auth.logout.$post());
    forgetLogin();
    toast.success('You’re logged out. See you soon!');
}
</script>
<template>
    <DropdownMenu>
        <DropdownMenuTrigger as-child>
            <Button variant="ghost" :aria-label="`Menu of ${account.username}`"
                ><span class="max-w-32 truncate max-sm:hidden">{{ account.username }}</span
                ><CircleUser
            /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" class="min-w-48">
            <DropdownMenuItem v-for="{ to, label, icon } in links" :key="to" as-child>
                <RouterLink :to="to"><component :is="icon" />{{ label }}</RouterLink>
            </DropdownMenuItem>
            <DropdownMenuItem @select="toggle">
                <Sun v-if="isDark" /><Moon v-else />{{ isDark ? 'Light mode' : 'Dark mode' }}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem @select="logOut"><LogOut />Log out</DropdownMenuItem>
        </DropdownMenuContent>
    </DropdownMenu>
</template>
