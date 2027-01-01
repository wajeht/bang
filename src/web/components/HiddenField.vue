<script setup lang="ts">
import SwitchField from './SwitchField.vue';
import { useLogin } from '@/composables/useLogin.ts';

const hidden = defineModel<boolean>({ required: true });
const { account } = useLogin();
</script>
<template>
    <SwitchField v-model="hidden" label="Hidden" :disabled="!account?.hasHiddenPassword">
        <template #hint>
            <template v-if="account?.hasHiddenPassword"
                >Stays out of searches and needs your password to be seen.</template
            >
            <template v-else
                >First
                <RouterLink to="/settings/account">set a password for hidden items</RouterLink
                >.</template
            >
        </template>
    </SwitchField>
</template>
