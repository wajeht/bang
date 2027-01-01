<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { api, readResponse } from '@/api.ts';
import PageHeader from '@/components/PageHeader.vue';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Spinner } from '@/components/ui/spinner';
import UrlLink from '@/components/UrlLink.vue';

const props = defineProps<{ id: string }>();
const router = useRouter();
const group = ref<{ title: string; items: { id: number; title: string; url: string }[] }>();
const blocked = ref(false);
const error = ref('');

/** Opens a page on its own, and says whether the browser allowed it. */
function openTab(url: string) {
    const tab = window.open(url, '_blank');
    if (tab) tab.opener = null;
    return !!tab;
}

onMounted(async () => {
    try {
        group.value = await readResponse(api.tabs[':id'].$get({ param: { id: props.id } }));
    } catch (failure) {
        error.value = failure instanceof Error ? failure.message : String(failure);
        return;
    }
    const { items } = group.value;
    if (items.length === 0) return;
    blocked.value = items.map(({ url }) => openTab(url)).includes(false);
    if (blocked.value) return;
    // The pages are open, so people continue where they were.
    if (history.length > 1) router.back();
    else await router.replace('/');
});
</script>
<template>
    <div class="mx-auto w-full max-w-lg">
        <PageHeader
            :title="group?.title ?? 'Opening pages'"
            :back="{ label: 'Tab groups', to: '/tabs' }"
        />
        <p v-if="error" role="alert">{{ error }}</p>
        <Spinner v-else-if="!group" />
        <p v-else-if="group.items.length === 0">This group doesn’t have any pages yet.</p>
        <div v-else class="grid gap-5">
            <Alert v-if="blocked">
                <AlertTitle>Your browser blocked some pages</AlertTitle>
                <AlertDescription
                    >Allow pop-ups for this site and try again, or open the pages from
                    here.</AlertDescription
                >
            </Alert>
            <ul class="divide-y rounded-lg border">
                <li v-for="item in group.items" :key="item.id" class="px-4 py-3">
                    <UrlLink :url="item.url" :text="item.title" />
                </li>
            </ul>
        </div>
    </div>
</template>
