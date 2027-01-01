<script setup lang="ts">
import { Bookmark, CalendarSync, Pencil } from '@lucide/vue';
import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import { ref } from 'vue';
import { toast } from 'vue-sonner';
import { api, readResponse } from '@/api.ts';
import ListPage from '@/components/list/ListPage.vue';
import MarkedText from '@/components/MarkedText.vue';
import SwitchField from '@/components/SwitchField.vue';
import TextOrLink from '@/components/TextOrLink.vue';
import { Button } from '@/components/ui/button';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { useConfirm } from '@/composables/useConfirm.ts';
import { useDates } from '@/composables/useDates.ts';
import { useList } from '@/composables/useList.ts';
import { useSave } from '@/composables/useSave.ts';
import { countText } from '@/format.ts';
import type { Reminder } from '@/types.ts';
import { isWebUrl } from '../../../contracts/fields.ts';
import { reminderSorts } from '../../../contracts/reminders.ts';
import BookmarkDialog from '../bookmarks/BookmarkDialog.vue';
import ReminderDialog from './ReminderDialog.vue';

const labels = {
    title: 'Title',
    content: 'Details',
    schedule: 'Schedule',
    dueAt: 'Next due',
    createdAt: 'Created',
};
const names = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' };

const confirm = useConfirm();
const { dateTime, time } = useDates();
const { save, busy } = useSave();
const list = useList('reminders', reminderSorts, 'asc');
const query = useQuery({
    queryKey: ['reminders', list.query],
    queryFn: () => readResponse(api.reminders.$get({ query: list.query.value })),
    placeholderData: keepPreviousData,
});
const editing = ref<Reminder>();
const isOpen = ref(false);
const source = ref<Reminder>();
const deletesSource = ref(false);

function edit(reminder?: Reminder) {
    editing.value = reminder;
    isOpen.value = true;
}

async function reschedule() {
    const confirmed = await confirm({
        title: 'Reschedule all repeating reminders?',
        message: 'They move to your usual time, starting from today. Reminders for one day stay.',
        action: 'Reschedule',
    });
    if (!confirmed) return;
    const result = await save(() => api.reminders.reschedule.$post());
    if (result) toast.success(`Rescheduled ${countText(result.count, 'reminder')}`);
}

async function finishBookmark() {
    const id = source.value?.id;
    source.value = undefined;
    if (!deletesSource.value || !id) return;
    await save(() => api.reminders.$delete({ json: { ids: [id] } }), 'Reminder deleted');
}
</script>
<template>
    <ListPage
        title="Reminders"
        text="What we email you about when it’s due"
        noun="reminder"
        :list="list"
        :query="query"
        :labels="labels"
        :sorts="{ schedule: 'frequency' }"
        :name-of="(reminder) => reminder.title"
        :remove-rows="(ids) => api.reminders.$delete({ json: { ids } })"
        previews="reminders"
        can-create
        @create="edit()"
    >
        <template #actions>
            <Button
                variant="outline"
                size="icon"
                aria-label="Reschedule repeating reminders"
                :disabled="busy"
                @click="reschedule"
                ><CalendarSync
            /></Button>
        </template>
        <template #empty
            >Type <code>!remind tomorrow | take out the trash</code> in the search box, or</template
        >
        <template #cell-title="{ row, q }"><TextOrLink :text="row.title" :q="q" /></template>
        <template #cell-content="{ row, q }"
            ><TextOrLink v-if="row.content" :text="row.content" :q="q" /><template v-else
                >–</template
            ></template
        >
        <template #cell-schedule="{ row, q }"
            ><template v-if="row.frequency"
                ><MarkedText :text="names[row.frequency]" :q="q" /> at
                {{ time(row.dueAt) }}</template
            ><template v-else>Once</template></template
        >
        <template #cell-dueAt="{ row }">{{ dateTime(row.dueAt) }}</template>
        <template #cell-createdAt="{ row }">{{ dateTime(row.createdAt) }}</template>
        <template #menu="{ row }">
            <DropdownMenuItem @select="edit(row)"><Pencil />Edit</DropdownMenuItem>
            <DropdownMenuItem @select="source = row"
                ><Bookmark />Create a bookmark</DropdownMenuItem
            >
        </template>
    </ListPage>
    <ReminderDialog v-if="isOpen" v-model:open="isOpen" :reminder="editing" />
    <BookmarkDialog
        v-if="source"
        open
        :title="source.title"
        :url="[source.content, source.title].find(isWebUrl)"
        @update:open="source = undefined"
        @saved="finishBookmark"
    >
        <SwitchField v-model="deletesSource" label="Delete the reminder afterwards" />
    </BookmarkDialog>
</template>
