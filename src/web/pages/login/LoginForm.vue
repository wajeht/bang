<script setup lang="ts">
import { useLocalStorage } from '@vueuse/core';
import { defineAsyncComponent, ref } from 'vue';
import { api } from '@/api.ts';
import FormField from '@/components/FormField.vue';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { useSite } from '@/composables/useLogin.ts';
import { useLoginDialog } from '@/composables/useLoginDialog.ts';
import { useSave } from '@/composables/useSave.ts';

const Captcha = defineAsyncComponent(() => import('./Captcha.vue'));

const site = useSite();
const { next } = useLoginDialog();
const { save, busy } = useSave();
/** Filled in again next time. */
const lastEmail = useLocalStorage('bang-email', '');
const email = ref(lastEmail.value);
const captcha = ref('');
const sent = ref(false);

async function sendLink() {
    const json = { email: email.value, next: next.value, captcha: captcha.value || undefined };
    const answer = await save(() => api.auth.login.$post({ json }));
    captcha.value = '';
    if (!answer) return;
    lastEmail.value = answer.email;
    sent.value = true;
}
</script>
<template>
    <template v-if="sent">
        <DialogHeader>
            <DialogTitle>Check your email</DialogTitle>
            <DialogDescription>
                We sent a link to <strong class="text-foreground">{{ email }}</strong>. It works
                once, within 15 minutes.
            </DialogDescription>
        </DialogHeader>
        <DialogFooter>
            <Button variant="outline" @click="sent = false">Use another email</Button>
        </DialogFooter>
    </template>
    <form v-else class="grid gap-5" @submit.prevent="sendLink">
        <DialogHeader>
            <DialogTitle>Log in to {{ site?.name }}</DialogTitle>
            <DialogDescription>
                Enter your email and we’ll send you a link. New here? This creates your account too.
            </DialogDescription>
        </DialogHeader>
        <FormField v-slot="{ id }" label="Email">
            <Input
                :id="id"
                v-model="email"
                type="email"
                autocomplete="email"
                placeholder="you@example.com"
                required
            />
        </FormField>
        <Captcha v-if="site?.captcha" v-model="captcha" :endpoint="site.captcha" />
        <DialogFooter>
            <Button type="submit" :disabled="busy || (!!site?.captcha && !captcha)"
                ><Spinner v-if="busy" />Send link</Button
            >
        </DialogFooter>
    </form>
</template>
