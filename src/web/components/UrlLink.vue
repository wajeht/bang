<script setup lang="ts">
import { computed } from 'vue';
import MarkedText from './MarkedText.vue';
import { HoverCard, HoverCardContent, HoverCardTrigger } from './ui/hover-card';

const props = defineProps<{
    url: string;
    text?: string;
    q?: string;
    /** Flows like text, without the icon of the page. */
    plain?: boolean;
}>();
const favicon = computed(
    () => 'https://favicon.jaw.dev/?url=' + encodeURIComponent(new URL(props.url).hostname),
);
const screenshot = computed(
    () => 'https://screenshot.jaw.dev/?url=' + encodeURIComponent(props.url),
);
</script>
<template>
    <HoverCard :open-delay="300" :close-delay="50">
        <HoverCardTrigger as-child>
            <a
                :href="url"
                target="_blank"
                rel="noreferrer"
                class="underline-offset-4 hover:underline"
                :class="{
                    'inline-flex max-w-full min-w-0 items-center gap-2 align-middle': !plain,
                }"
            >
                <img
                    v-if="!plain"
                    :src="favicon"
                    alt=""
                    loading="lazy"
                    referrerpolicy="no-referrer"
                    class="size-4 shrink-0 rounded-sm grayscale"
                />
                <span :class="{ truncate: !plain }"><MarkedText :text="text ?? url" :q="q" /></span>
            </a>
        </HoverCardTrigger>
        <HoverCardContent class="w-80 overflow-hidden p-0" side="bottom" align="start">
            <img
                :src="screenshot"
                :alt="`Preview of ${url}`"
                referrerpolicy="no-referrer"
                class="bg-muted aspect-16/10 w-full object-cover object-top text-xs grayscale"
            />
        </HoverCardContent>
    </HoverCard>
</template>
