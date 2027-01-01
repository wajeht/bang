<script setup lang="ts">
import { ArrowUp } from '@lucide/vue';
import { useWindowScroll } from '@vueuse/core';
import { Button } from './ui/button';

const { y } = useWindowScroll({ behavior: 'smooth' });
</script>
<template>
    <Transition
        enter-active-class="transition-opacity"
        leave-active-class="transition-opacity"
        enter-from-class="opacity-0"
        leave-to-class="opacity-0"
    >
        <Button
            v-if="y > 400"
            variant="outline"
            size="icon"
            aria-label="Scroll to the top"
            class="fixed right-4 bottom-20 z-30 md:bottom-4"
            @click="y = 0"
            ><ArrowUp
        /></Button>
    </Transition>
</template>
