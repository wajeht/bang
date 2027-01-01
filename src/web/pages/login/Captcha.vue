<script setup lang="ts">
import '@cap.js/widget';

defineProps<{ endpoint: string }>();
/** The answer to the puzzle, once it is solved. */
const answer = defineModel<string>({ required: true });

// The widget runs a script of its own, which the page's rules only allow with this.
Object.assign(window, {
    CAP_SCRIPT_NONCE: document.querySelector<HTMLMetaElement>('meta[property=csp-nonce]')?.nonce,
});

function saveAnswer(event: CustomEvent<{ token: string }>) {
    answer.value = event.detail.token;
}
</script>
<template>
    <cap-widget
        class="block w-full"
        :data-cap-api-endpoint="endpoint"
        @solve="saveAnswer"
        @reset="answer = ''"
        @error="answer = ''"
    />
</template>
<style scoped>
cap-widget {
    --cap-widget-width: 100%;
    --cap-background: var(--background);
    --cap-border-color: var(--border);
    --cap-border-radius: var(--radius-md);
    --cap-color: var(--foreground);
    --cap-checkbox-background: var(--muted);
    --cap-checkbox-border: 1px solid var(--input);
    --cap-spinner-color: var(--foreground);
    --cap-spinner-background-color: var(--muted);
    --cap-font: inherit;
}
</style>
