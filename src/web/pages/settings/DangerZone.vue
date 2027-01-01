<script setup lang="ts">
import { ref } from 'vue';
import { api } from '@/api.ts';
import Checklist from '@/components/Checklist.vue';
import FormDialog from '@/components/FormDialog.vue';
import FormField from '@/components/FormField.vue';
import SettingsSection from '@/components/SettingsSection.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSave } from '@/composables/useSave.ts';
import {
    removableSections,
    removeAccountText,
    removeDataText,
    type RemovableSection,
} from '../../../contracts/data.ts';

const sectionLabels = {
    actions: 'All actions',
    tabs: 'All tab groups',
    bookmarks: 'All bookmarks',
    notes: 'All notes',
    reminders: 'All reminders',
    apiKeys: 'All API keys',
};
const exportNames = ['json', 'html'] as const;
const exportLabels = {
    json: 'Everything, to import it again',
    html: 'Bookmarks, for browsers',
};

const { save, busy } = useSave();
const removing = ref<'data' | 'account'>();
const sections = ref<readonly RemovableSection[]>([]);
const exports = ref<readonly (typeof exportNames)[number][]>([]);
const confirmation = ref('');

function ask(target: 'data' | 'account') {
    removing.value = target;
    sections.value = [];
    exports.value = [];
    confirmation.value = '';
}

async function removeData() {
    const json = { sections: [...sections.value], confirmation: confirmation.value };
    if (await save(() => api.account.data.$delete({ json }), 'Your data is deleted')) {
        removing.value = undefined;
    }
}

async function removeAccount() {
    const json = { exports: [...exports.value], confirmation: confirmation.value };
    // A fresh start also clears everything that was loaded.
    if (await save(() => api.account.$delete({ json }))) location.assign('/');
}
</script>
<template>
    <SettingsSection title="Delete data" text="Your account stays.">
        <Button variant="outline" class="justify-self-start" @click="ask('data')"
            >Delete data…</Button
        >
    </SettingsSection>
    <SettingsSection title="Delete account" text="Along with everything that belongs to it.">
        <Button variant="outline" class="justify-self-start" @click="ask('account')"
            >Delete account…</Button
        >
    </SettingsSection>
    <FormDialog
        :open="removing === 'data'"
        title="Delete data"
        text="This can’t be undone."
        action="Delete"
        :busy="busy"
        :disabled="sections.length === 0 || confirmation !== removeDataText"
        @update:open="removing = undefined"
        @submit="removeData"
    >
        <Checklist
            v-model="sections"
            label="What to delete"
            :names="removableSections"
            :labels="sectionLabels"
        />
        <FormField v-slot="{ id }" :label="`Type ${removeDataText} to confirm`">
            <Input :id="id" v-model="confirmation" required autocomplete="off" />
        </FormField>
    </FormDialog>
    <FormDialog
        :open="removing === 'account'"
        title="Delete account"
        text="This can’t be undone."
        action="Delete my account"
        :busy="busy"
        :disabled="confirmation !== removeAccountText"
        @update:open="removing = undefined"
        @submit="removeAccount"
    >
        <Checklist
            v-model="exports"
            label="What to email you before"
            :names="exportNames"
            :labels="exportLabels"
        />
        <FormField v-slot="{ id }" :label="`Type ${removeAccountText} to confirm`">
            <Input :id="id" v-model="confirmation" required autocomplete="off" />
        </FormField>
    </FormDialog>
</template>
