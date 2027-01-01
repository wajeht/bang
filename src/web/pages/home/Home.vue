<script setup lang="ts">
import { ref } from 'vue';
import AppLogo from '@/components/AppLogo.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSite } from '@/composables/useLogin.ts';
import { usePageTitle } from '@/composables/usePageTitle.ts';

usePageTitle();
const site = useSite();
const q = ref('');

/** The server decides where a search goes. */
function search() {
    if (q.value.trim()) location.assign('/?' + new URLSearchParams({ q: q.value }).toString());
}
</script>
<template>
    <section class="mx-auto grid w-full max-w-xl justify-items-center gap-8 pt-[18vh]">
        <h1 class="flex items-center gap-2 text-4xl font-bold tracking-tight">
            <AppLogo class="size-9" />{{ site?.name }}
        </h1>
        <form role="search" class="flex w-full gap-2" @submit.prevent="search">
            <Input v-model="q" aria-label="Search" placeholder="Search" autofocus class="h-11" />
            <Button type="submit" class="h-11 px-4">Search</Button>
        </form>
    </section>
</template>
