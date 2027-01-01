<script setup lang="ts">
import { usePageTitle } from '@/composables/usePageTitle.ts';
import { useUnlock } from '@/composables/useUnlock.ts';
import FormField from './FormField.vue';
import { Button } from './ui/button';
import { Input } from './ui/input';

/** Takes the place of a page that is about something hidden. */
const { password, unlock, busy } = useUnlock();
usePageTitle('Hidden');
</script>
<template>
    <form class="m-auto grid w-full max-w-sm gap-5 py-12" @submit.prevent="unlock">
        <div class="grid gap-2">
            <h1 class="text-2xl font-semibold tracking-tight">This is hidden</h1>
            <p class="text-muted-foreground">
                Hidden items stay visible in this browser for 30 minutes.
            </p>
        </div>
        <FormField v-slot="{ id }" label="Password for hidden items">
            <Input
                :id="id"
                v-model="password"
                type="password"
                autocomplete="current-password"
                required
                autofocus
            />
        </FormField>
        <Button type="submit" :disabled="busy">Unlock</Button>
    </form>
</template>
