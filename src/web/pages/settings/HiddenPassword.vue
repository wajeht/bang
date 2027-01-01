<script setup lang="ts">
import { computed, reactive } from 'vue';
import { api } from '@/api.ts';
import FormField from '@/components/FormField.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useConfirm } from '@/composables/useConfirm.ts';
import { useSave } from '@/composables/useSave.ts';
import type { Account } from '@/types.ts';

defineProps<{ account: Account }>();
const confirm = useConfirm();
const { save, busy } = useSave();
const values = reactive({ current: '', password: '', repeated: '' });
const differs = computed(() => !!values.repeated && values.repeated !== values.password);

function clear() {
    Object.assign(values, { current: '', password: '', repeated: '' });
}

async function submit() {
    const json = { current: values.current || undefined, password: values.password };
    const request = () => api.account['hidden-password'].$put({ json });
    if (await save(request, 'Password saved')) clear();
}

async function remove() {
    const confirmed = await confirm({
        title: 'Remove the password?',
        message: 'Everything you hid becomes visible again.',
        action: 'Remove',
    });
    if (!confirmed) return;
    const json = { current: values.current };
    const request = () => api.account['hidden-password'].$delete({ json });
    if (await save(request, 'Password removed')) clear();
}
</script>
<template>
    <form class="grid gap-5" @submit.prevent="submit">
        <FormField v-if="account.hasHiddenPassword" v-slot="{ id }" label="Current password">
            <Input
                :id="id"
                v-model="values.current"
                type="password"
                required
                autocomplete="current-password"
            />
        </FormField>
        <FormField v-slot="{ id }" label="New password" hint="At least 4 characters.">
            <Input
                :id="id"
                v-model="values.password"
                type="password"
                required
                minlength="4"
                maxlength="200"
                autocomplete="new-password"
            />
        </FormField>
        <FormField
            v-slot="{ id }"
            label="Repeat the new password"
            :hint="differs ? 'The passwords are different.' : undefined"
        >
            <Input
                :id="id"
                v-model="values.repeated"
                type="password"
                required
                autocomplete="new-password"
                :aria-invalid="differs"
            />
        </FormField>
        <div class="flex gap-2">
            <Button type="submit" :disabled="busy || differs">{{
                account.hasHiddenPassword ? 'Change password' : 'Set password'
            }}</Button>
            <Button
                v-if="account.hasHiddenPassword"
                variant="outline"
                :disabled="busy || !values.current"
                @click="remove"
                >Remove password</Button
            >
        </div>
    </form>
</template>
