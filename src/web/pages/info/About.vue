<script setup lang="ts">
import UsageGuide from '@/components/UsageGuide.vue';
import { useSite } from '@/composables/useLogin.ts';
import InfoPage from './InfoPage.vue';

const site = useSite();
</script>
<template>
    <InfoPage
        :title="`How to use ${site?.name}`"
        text="A search box that knows your bookmarks, notes, reminders and shortcuts."
        ><UsageGuide
    /></InfoPage>
</template>
