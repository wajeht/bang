<script setup lang="ts">
import { useIntervalFn } from '@vueuse/core';
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '@/api.ts';
import FormField from '@/components/FormField.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { usePageTitle } from '@/composables/usePageTitle.ts';
import { useSave } from '@/composables/useSave.ts';
import { useUnlock } from '@/composables/useUnlock.ts';
import { openAddress } from '@/open.ts';
import { takeNotice } from './notice.ts';

const titles = {
    error: 'That didn’t work',
    locked: 'This is hidden',
    limit: 'You search a lot',
    confirm: 'Run this command?',
};

const route = useRoute();
const router = useRouter();
const { save, busy } = useSave();
const { password, unlock, busy: unlocking } = useUnlock();
const q = ref(String(route.query.q ?? ''));
const notice = takeNotice();
const reason = notice?.reason ?? 'confirm';
const wait = ref(notice?.wait ?? 0);
const isLocked = computed(() => reason === 'locked');
usePageTitle(titles[reason]);

const { pause } = useIntervalFn(() => {
    wait.value -= 1;
    if (wait.value > 0) return;
    pause();
    if (notice?.wait) void run();
}, 1000);

async function run() {
    pause();
    wait.value = 0;
    const result = await save(() => api.command.$post({ json: { q: q.value } }));
    if (!result) return;
    if (result.to) openAddress(router, result.to);
    // Commands without a page bring people back to where they were.
    else if (history.length > 1) router.back();
    else await router.replace('/');
}

async function submit() {
    if (isLocked.value && !(await unlock())) return;
    await run();
}
</script>
<template>
    <form class="m-auto grid w-full max-w-md gap-5 py-12" @submit.prevent="submit">
        <div class="grid gap-2">
            <h1 class="text-2xl font-semibold tracking-tight">{{ titles[reason] }}</h1>
            <p v-if="notice" role="alert" class="text-muted-foreground">{{ notice.message }}</p>
        </div>
        <FormField v-slot="{ id }" label="Search or command">
            <Input :id="id" v-model="q" required autocomplete="off" spellcheck="false" />
        </FormField>
        <FormField v-if="isLocked" v-slot="{ id }" label="Password for hidden items">
            <Input
                :id="id"
                v-model="password"
                type="password"
                autocomplete="current-password"
                required
                autofocus
            />
        </FormField>
        <div class="flex justify-end gap-2">
            <Button as-child variant="outline"><RouterLink to="/">Cancel</RouterLink></Button>
            <Button type="submit" :disabled="wait > 0 || busy || unlocking">{{
                wait > 0 ? `Continues in ${wait}` : isLocked ? 'Unlock and open' : 'Continue'
            }}</Button>
        </div>
    </form>
</template>
