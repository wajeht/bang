<script setup lang="ts">
import { reactive } from 'vue';
import { api } from '@/api.ts';
import FormField from '@/components/FormField.vue';
import SelectField from '@/components/SelectField.vue';
import SettingsSection from '@/components/SettingsSection.vue';
import SwitchField from '@/components/SwitchField.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useLogin } from '@/composables/useLogin.ts';
import { useSave } from '@/composables/useSave.ts';
import { timezoneText } from '@/format.ts';
import {
    defaultPreferences,
    frequencies,
    searchProviders,
    themes,
    timezones,
} from '../../../contracts/preferences.ts';

const providerLabels = {
    duckduckgo: 'DuckDuckGo',
    google: 'Google',
    yahoo: 'Yahoo',
    bing: 'Bing',
};
const themeLabels = { system: 'Like the system', light: 'Light', dark: 'Dark' };
const frequencyLabels = { daily: 'Every day', weekly: 'Every week', monthly: 'Every month' };
const timezoneLabels = Object.fromEntries(
    timezones.map((name) => [name, timezoneText(name)]),
) as Record<(typeof timezones)[number], string>;

const { account } = useLogin();
const { save, busy } = useSave();
const values = reactive({
    searchProvider: account.value?.searchProvider ?? 'duckduckgo',
    autocomplete: account.value?.autocomplete ?? true,
    timezone: account.value?.timezone ?? 'UTC',
    theme: account.value?.theme ?? 'system',
});
const reminders = reactive({
    ...defaultPreferences.reminders,
    ...account.value?.preferences.reminders,
});
</script>
<template>
    <SettingsSection title="General">
        <form
            class="grid gap-5"
            @submit.prevent="save(() => api.account.$patch({ json: values }), 'Preferences saved')"
        >
            <SelectField
                v-model="values.searchProvider"
                label="Search with"
                hint="Where searches without a bang go."
                :names="searchProviders"
                :labels="providerLabels"
            />
            <SwitchField
                v-model="values.autocomplete"
                label="Suggestions"
                hint="Shows your own things and built-in bangs while you type on the start page."
            />
            <SelectField
                v-model="values.timezone"
                label="Timezone"
                hint="For reminders and all dates."
                :names="timezones"
                :labels="timezoneLabels"
            />
            <SelectField
                v-model="values.theme"
                label="Theme"
                :names="themes"
                :labels="themeLabels"
            />
            <Button type="submit" class="justify-self-start" :disabled="busy">Save</Button>
        </form>
    </SettingsSection>
    <SettingsSection title="Reminders" text="What counts when a reminder doesn’t say when.">
        <form
            class="grid gap-5"
            @submit.prevent="
                save(
                    () => api.account.preferences.$patch({ json: { reminders } }),
                    'Reminder preferences saved',
                )
            "
        >
            <SelectField
                v-model="reminders.frequency"
                label="How often"
                :names="frequencies"
                :labels="frequencyLabels"
            />
            <FormField v-slot="{ id }" label="Time of day">
                <Input :id="id" v-model="reminders.time" type="time" required />
            </FormField>
            <Button type="submit" class="justify-self-start" :disabled="busy">Save</Button>
        </form>
    </SettingsSection>
</template>
