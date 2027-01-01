<script setup lang="ts">
import PageHeader from '@/components/PageHeader.vue';
import SectionTabs from '@/components/SectionTabs.vue';

const tabs = [
    { to: '/settings/account', label: 'Account' },
    { to: '/settings/preferences', label: 'Preferences' },
    { to: '/settings/data', label: 'Data' },
    { to: '/settings/danger-zone', label: 'Danger zone' },
];
</script>
<template>
    <PageHeader title="Settings" />
    <SectionTabs label="Settings" :tabs="tabs" />
    <RouterView />
</template>
