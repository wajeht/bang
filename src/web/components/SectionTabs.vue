<script setup lang="ts">
defineProps<{ label: string; tabs: readonly { to: string; label: string }[] }>();
</script>
<template>
    <nav :aria-label="label" class="mb-6 flex gap-1 overflow-x-auto overflow-y-hidden border-b">
        <RouterLink
            v-for="tab in tabs"
            :key="tab.to"
            :to="tab.to"
            class="text-muted-foreground hover:text-foreground -mb-px border-b-2 border-transparent px-3 py-2 text-sm font-medium whitespace-nowrap"
            exact-active-class="border-foreground! text-foreground!"
            >{{ tab.label }}</RouterLink
        >
    </nav>
</template>
