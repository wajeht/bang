<script setup lang="ts">
import { computed, reactive } from 'vue';
import { api } from '@/api.ts';
import FormDialog from '@/components/FormDialog.vue';
import FormField from '@/components/FormField.vue';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { useLogin } from '@/composables/useLogin.ts';
import { useSave } from '@/composables/useSave.ts';
import { dateInput, timeInput } from '@/format.ts';
import type { Reminder } from '@/types.ts';
import { frequencies, type Frequency } from '../../../contracts/preferences.ts';

const props = defineProps<{ reminder?: Reminder }>();
const open = defineModel<boolean>('open', { required: true });
const { account } = useLogin();
const { save, busy } = useSave();
const timeZone = computed(() => account.value?.timezone ?? 'UTC');
const usual = computed(() => account.value?.preferences.reminders);
const tomorrow = Date.now() + 86_400_000;
const values = reactive({
    title: props.reminder?.title ?? '',
    content: props.reminder?.content ?? '',
    when: (props.reminder
        ? (props.reminder.frequency ?? 'date')
        : (usual.value?.frequency ?? 'daily')) as Frequency | 'date',
    date: dateInput(props.reminder?.dueAt ?? tomorrow, timeZone.value),
    time: props.reminder
        ? timeInput(props.reminder.dueAt, timeZone.value)
        : (usual.value?.time ?? '09:00'),
});
const names = { daily: 'Every day', weekly: 'Every week', monthly: 'Every month' };

async function submit() {
    const { title, content, when, date, time } = values;
    const schedule = when === 'date' ? { date, time } : { frequency: when, time };
    const { reminder } = props;
    if (!reminder) {
        const json = { title, content, schedule };
        if (await save(() => api.reminders.$post({ json }), 'Reminder created')) open.value = false;
        return;
    }
    // Saving the same schedule again would move the next date.
    const isSame =
        when === (reminder.frequency ?? 'date') &&
        time === timeInput(reminder.dueAt, timeZone.value) &&
        (when !== 'date' || date === dateInput(reminder.dueAt, timeZone.value));
    const json = { title, content, ...(!isSame && { schedule }) };
    const param = { id: String(reminder.id) };
    if (await save(() => api.reminders[':id'].$patch({ param, json }), 'Reminder updated')) {
        open.value = false;
    }
}
</script>
<template>
    <FormDialog
        v-model:open="open"
        :title="reminder ? 'Edit reminder' : 'New reminder'"
        :busy="busy"
        @submit="submit"
    >
        <FormField v-slot="{ id }" label="Title">
            <Input
                :id="id"
                v-model="values.title"
                required
                maxlength="255"
                placeholder="Take out the trash"
            />
        </FormField>
        <FormField v-slot="{ id }" label="Details" hint="An address or anything else. Optional.">
            <Textarea :id="id" v-model="values.content" maxlength="10000" />
        </FormField>
        <FormField v-slot="{ id }" label="When">
            <NativeSelect :id="id" v-model="values.when" class="w-full">
                <NativeSelectOption v-for="name in frequencies" :key="name" :value="name">{{
                    names[name]
                }}</NativeSelectOption>
                <NativeSelectOption value="date">On one day</NativeSelectOption>
            </NativeSelect>
        </FormField>
        <div class="grid grid-cols-2 gap-4">
            <FormField v-if="values.when === 'date'" v-slot="{ id }" label="Day">
                <Input :id="id" v-model="values.date" type="date" required />
            </FormField>
            <FormField v-slot="{ id }" label="Time">
                <Input :id="id" v-model="values.time" type="time" required />
            </FormField>
        </div>
    </FormDialog>
</template>
