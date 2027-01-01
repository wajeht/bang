<script setup lang="ts">
import { Download, Upload } from '@lucide/vue';
import { computed, ref } from 'vue';
import { toast } from 'vue-sonner';
import { api } from '@/api.ts';
import Checklist from '@/components/Checklist.vue';
import FormField from '@/components/FormField.vue';
import SettingsSection from '@/components/SettingsSection.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSave } from '@/composables/useSave.ts';
import { countText } from '@/format.ts';
import { dataSections, type DataSection } from '../../../contracts/data.ts';

const labels = {
    bookmarks: 'Bookmarks',
    actions: 'Actions',
    notes: 'Notes',
    tabs: 'Tab groups',
    reminders: 'Reminders',
    preferences: 'Preferences',
};

const { save, busy } = useSave();
const sections = ref<readonly DataSection[]>(dataSections);
const exportUrl = computed(() => '/api/account/export?sections=' + sections.value.join(','));
const file = ref<File>();

function pick(event: Event) {
    file.value = (event.target as HTMLInputElement).files?.[0];
}

async function importFile() {
    if (!file.value) return;
    let json;
    try {
        json = JSON.parse(await file.value.text());
    } catch {
        toast.error('This isn’t a file exported from Bang.');
        return;
    }
    // The server checks what is in the file.
    const added = await save(() => api.account.import.$post({ json }));
    if (!added) return;
    const counts = [
        countText(added.bookmarks, 'bookmark'),
        countText(added.actions, 'action'),
        countText(added.notes, 'note'),
        countText(added.tabs, 'tab group'),
        countText(added.reminders, 'reminder'),
    ].filter((text) => !text.startsWith('0 '));
    toast.success(counts.length ? `Added ${counts.join(', ')}` : 'Everything was here already');
}
</script>
<template>
    <SettingsSection
        title="Export"
        text="A file with your data, which can be imported again. It leaves out your email, API keys and passwords."
    >
        <Checklist
            v-model="sections"
            label="What to export"
            :names="dataSections"
            :labels="labels"
        />
        <div class="flex flex-wrap gap-2">
            <Button v-if="sections.length" as-child
                ><a :href="exportUrl"><Download />Export</a></Button
            >
            <Button v-else disabled><Download />Export</Button>
            <Button as-child variant="outline"
                ><a href="/api/bookmarks/export"><Download />Bookmarks for browsers</a></Button
            >
        </div>
    </SettingsSection>
    <SettingsSection title="Import" text="Adds what isn’t here yet and keeps everything else.">
        <form class="grid gap-5" @submit.prevent="importFile">
            <FormField v-slot="{ id }" label="Exported file">
                <Input
                    :id="id"
                    type="file"
                    accept=".json,application/json"
                    required
                    @change="pick"
                />
            </FormField>
            <Button type="submit" class="justify-self-start" :disabled="busy"
                ><Upload />Import</Button
            >
        </form>
    </SettingsSection>
</template>
