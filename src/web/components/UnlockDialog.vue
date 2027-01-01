<script setup lang="ts">
import FormDialog from './FormDialog.vue';
import FormField from './FormField.vue';
import { Input } from './ui/input';
import { useUnlock } from '@/composables/useUnlock.ts';

const open = defineModel<boolean>('open', { required: true });
const emit = defineEmits<{ unlocked: [] }>();
const { password, unlock, busy } = useUnlock();

async function submit() {
    if (!(await unlock())) return;
    open.value = false;
    emit('unlocked');
}
</script>
<template>
    <FormDialog
        v-model:open="open"
        title="Show hidden items"
        text="They stay visible in this browser for 30 minutes."
        action="Unlock"
        :busy="busy"
        @submit="submit"
    >
        <FormField v-slot="{ id }" label="Password for hidden items">
            <Input
                :id="id"
                v-model="password"
                type="password"
                autocomplete="current-password"
                required
            />
        </FormField>
    </FormDialog>
</template>
