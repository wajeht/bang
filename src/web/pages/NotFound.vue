<script setup lang="ts">
import { Button } from '@/components/ui/button';
import { usePageTitle } from '@/composables/usePageTitle.ts';

usePageTitle('Page not found');
</script>
<template>
    <div class="grid justify-items-center gap-4 py-20 text-center">
        <h1 class="text-2xl font-semibold tracking-tight">This page doesn’t exist</h1>
        <p class="text-muted-foreground">It may have been moved or deleted.</p>
        <Button as-child><RouterLink to="/">Go to the start page</RouterLink></Button>
    </div>
</template>
