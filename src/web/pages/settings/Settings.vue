<script setup lang="ts">
import { computed } from 'vue';
import PageHeader from '@/components/PageHeader.vue';
import SectionTabs from '@/components/SectionTabs.vue';
import { useLogin } from '@/composables/useLogin.ts';

const { account } = useLogin();
const tabs = computed(() => [
    { to: '/settings/account', label: 'Account' },
    { to: '/settings/preferences', label: 'Preferences' },
    { to: '/settings/data', label: 'Data' },
    { to: '/settings/danger-zone', label: 'Danger zone' },
    ...(account.value?.isAdmin
        ? [
              { to: '/settings/users', label: 'Users' },
              { to: '/settings/site', label: 'Site' },
          ]
        : []),
]);
</script>
<template>
    <div class="mx-auto w-full max-w-3xl">
        <PageHeader title="Settings" />
        <SectionTabs label="Settings" :tabs="tabs" />
        <RouterView />
    </div>
</template>
