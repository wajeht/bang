<script setup lang="ts">
defineProps<{ title: string; text?: string }>();
</script>
<template>
    <section
        class="grid gap-4 border-b py-8 first-of-type:pt-2 last-of-type:border-0 md:grid-cols-[16rem_1fr] md:gap-10"
    >
        <div>
            <h2 class="font-semibold">{{ title }}</h2>
            <p v-if="text" class="text-muted-foreground mt-1 text-sm">{{ text }}</p>
        </div>
        <div class="grid w-full max-w-lg min-w-0 content-start gap-5"><slot /></div>
    </section>
</template>
