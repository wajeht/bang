<script setup lang="ts">
import { defineAsyncComponent } from 'vue';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from './ui/dialog';

const UsageGuide = defineAsyncComponent(() => import('./UsageGuide.vue'));
</script>
<template>
    <Dialog>
        <DialogTrigger class="hover:text-foreground cursor-pointer underline underline-offset-4"
            >How to use it</DialogTrigger
        >
        <DialogContent class="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-3xl">
            <DialogHeader>
                <DialogTitle>How to use Bang</DialogTitle>
                <DialogDescription>What you can type into the search box.</DialogDescription>
            </DialogHeader>
            <UsageGuide />
        </DialogContent>
    </Dialog>
</template>
