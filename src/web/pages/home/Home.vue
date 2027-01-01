<script setup lang="ts">
import AppLogo from '@/components/AppLogo.vue';
import { useSite } from '@/composables/useLogin.ts';
import { usePageTitle } from '@/composables/usePageTitle.ts';
import SearchBox from './SearchBox.vue';

usePageTitle();
const site = useSite();
</script>
<template>
    <section class="mx-auto grid w-full max-w-xl justify-items-center gap-8 pt-[18vh]">
        <h1 class="flex items-center gap-2 text-4xl font-bold tracking-tight">
            <AppLogo class="size-9" />{{ site?.name }}
        </h1>
        <SearchBox />
    </section>
</template>
