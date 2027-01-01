<script setup lang="ts">
import { reactive } from 'vue';
import { api } from '@/api.ts';
import FormField from '@/components/FormField.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSave } from '@/composables/useSave.ts';
import type { Account } from '@/types.ts';

const props = defineProps<{ account: Account }>();
const { save, busy } = useSave();
const values = reactive({ username: props.account.username, email: props.account.email });
</script>
<template>
    <form
        class="grid gap-5"
        @submit.prevent="save(() => api.account.$patch({ json: values }), 'Profile saved')"
    >
        <FormField v-slot="{ id }" label="Username">
            <Input
                :id="id"
                v-model="values.username"
                required
                maxlength="50"
                autocapitalize="off"
                autocomplete="username"
            />
        </FormField>
        <FormField v-slot="{ id }" label="Email">
            <Input :id="id" v-model="values.email" type="email" required autocomplete="email" />
        </FormField>
        <Button type="submit" class="justify-self-start" :disabled="busy">Save</Button>
    </form>
</template>
