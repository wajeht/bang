<script setup lang="ts">
import { Pencil, Plus, Trash2 } from '@lucide/vue';
import { ref } from 'vue';
import { api } from '@/api.ts';
import { Button } from '@/components/ui/button';
import UrlLink from '@/components/UrlLink.vue';
import { useConfirm } from '@/composables/useConfirm.ts';
import { useSave } from '@/composables/useSave.ts';
import type { TabGroup, TabItem } from '@/types.ts';
import TabItemDialog from './TabItemDialog.vue';

const props = defineProps<{ group: TabGroup; q: string }>();
const confirm = useConfirm();
const { save } = useSave();
const editing = ref<TabItem>();
const isOpen = ref(false);

function edit(item?: TabItem) {
    editing.value = item;
    isOpen.value = true;
}

async function remove({ id, title }: TabItem) {
    const confirmed = await confirm({
        title: `Delete “${title}”?`,
        message: `It no longer opens with ${props.group.title}.`,
        action: 'Delete',
    });
    if (!confirmed) return;
    const param = { id: String(props.group.id), itemId: String(id) };
    await save(() => api.tabs[':id'].items[':itemId'].$delete({ param }), 'Page deleted');
}
</script>
<template>
    <ul v-if="group.items.length" class="bg-background mb-3 divide-y rounded-md border">
        <li
            v-for="item in group.items"
            :key="item.id"
            class="flex items-center gap-3 py-1 pr-1 pl-3"
        >
            <span class="w-2/5 truncate font-medium"
                ><UrlLink :url="item.url" :text="item.title" :q="q" plain
            /></span>
            <span class="text-muted-foreground min-w-0 flex-1"
                ><UrlLink :url="item.url" :q="q"
            /></span>
            <Button
                variant="ghost"
                size="icon-sm"
                :aria-label="`Edit ${item.title}`"
                @click="edit(item)"
                ><Pencil
            /></Button>
            <Button
                variant="ghost"
                size="icon-sm"
                :aria-label="`Delete ${item.title}`"
                @click="remove(item)"
                ><Trash2
            /></Button>
        </li>
    </ul>
    <p v-else class="text-muted-foreground mb-3">This group doesn’t have any pages yet.</p>
    <Button variant="outline" size="sm" @click="edit()"><Plus />Add a page</Button>
    <TabItemDialog v-if="isOpen" v-model:open="isOpen" :group="group" :item="editing" />
</template>
