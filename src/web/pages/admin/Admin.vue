<script setup lang="ts">
import SectionTabs from '@/components/SectionTabs.vue';

const tabs = [
    { to: '/admin/users', label: 'Users' },
    { to: '/admin/site', label: 'Site' },
];
</script>
<template>
    <SectionTabs label="Admin" :tabs="tabs" />
    <RouterView />
</template>
