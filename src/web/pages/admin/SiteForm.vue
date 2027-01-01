<script setup lang="ts">
import { reactive } from 'vue';
import { api } from '@/api.ts';
import FormField from '@/components/FormField.vue';
import SettingsSection from '@/components/SettingsSection.vue';
import SwitchField from '@/components/SwitchField.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSite } from '@/composables/useLogin.ts';
import { usePageTitle } from '@/composables/usePageTitle.ts';
import { useSave } from '@/composables/useSave.ts';

usePageTitle('Site');
const site = useSite();
const { save, busy } = useSave();
const values = reactive({
    name: site.value?.name ?? '',
    url: site.value?.url ?? '',
    showFooter: site.value?.showFooter ?? true,
    showSearch: site.value?.showSearch ?? true,
    showAbout: site.value?.showAbout ?? true,
});

async function submit() {
    // The configured address stays in charge until someone changes it here.
    const url = values.url === site.value?.url ? undefined : values.url;
    await save(() => api.site.$patch({ json: { ...values, url } }), 'Site saved');
}
</script>
<template>
    <form class="mx-auto w-full max-w-3xl" @submit.prevent="submit">
        <SettingsSection title="Identity" text="What this site is called, also in its emails.">
            <FormField v-slot="{ id }" label="Name">
                <Input :id="id" v-model="values.name" required maxlength="50" />
            </FormField>
            <FormField
                v-slot="{ id }"
                label="Address"
                hint="For links in emails. Leave it empty to use the configured one."
            >
                <Input :id="id" v-model="values.url" type="url" />
            </FormField>
        </SettingsSection>
        <SettingsSection title="What to show">
            <SwitchField v-model="values.showFooter" label="Footer" />
            <SwitchField
                v-model="values.showSearch"
                label="Link to the search"
                hint="The name in the top left corner."
            />
            <SwitchField v-model="values.showAbout" label="Link to the about page" />
            <Button type="submit" class="justify-self-start" :disabled="busy">Save</Button>
        </SettingsSection>
    </form>
</template>
