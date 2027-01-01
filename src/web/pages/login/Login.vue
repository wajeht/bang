<script setup lang="ts">
import { MailCheck } from '@lucide/vue';
import { useLocalStorage } from '@vueuse/core';
import { computed, defineAsyncComponent, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { toast } from 'vue-sonner';
import { api } from '@/api.ts';
import AppLogo from '@/components/AppLogo.vue';
import FormField from '@/components/FormField.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { useSite } from '@/composables/useLogin.ts';
import { usePageTitle } from '@/composables/usePageTitle.ts';
import { useSave } from '@/composables/useSave.ts';

const Captcha = defineAsyncComponent(() => import('./Captcha.vue'));

usePageTitle('Log in');
const route = useRoute();
const router = useRouter();
const site = useSite();
const { save, busy } = useSave();
/** Filled in again next time. */
const lastEmail = useLocalStorage('bang-email', '');
const email = ref(lastEmail.value);
const captcha = ref('');
const sent = ref(false);
const confirming = ref(false);
const next = computed(() => {
    const { next: page } = route.query;
    return typeof page === 'string' ? page : '/actions';
});

/** Emailed links end with the token, as browsers don’t send this part to servers. */
async function confirm(token: string) {
    if (!token) return;
    confirming.value = true;
    const login = await save(
        () => api.auth.login.confirm.$post({ json: { token } }),
        'Welcome back!',
    );
    if (login) await router.replace(login.next);
    else await router.replace({ path: '/login', hash: '' });
    confirming.value = false;
}
watch(() => route.hash.slice(1), confirm, { immediate: true });

async function sendLink() {
    const json = { email: email.value, next: next.value, captcha: captcha.value || undefined };
    const answer = await save(() => api.auth.login.$post({ json }));
    captcha.value = '';
    if (!answer) return;
    lastEmail.value = answer.email;
    sent.value = true;
    toast.success('Link sent');
}
</script>
<template>
    <div class="m-auto grid w-full max-w-sm gap-6 py-12">
        <div v-if="confirming" class="grid justify-items-center gap-4" role="status">
            <Spinner class="size-6" />
            <p>Logging you in</p>
        </div>
        <div v-else-if="sent" class="grid justify-items-center gap-4 text-center">
            <MailCheck class="size-10" />
            <h1 class="text-2xl font-semibold tracking-tight">Check your email</h1>
            <p class="text-muted-foreground">
                We sent a link to <strong class="text-foreground">{{ email }}</strong>. It works
                once, within 15 minutes.
            </p>
            <Button variant="outline" @click="sent = false">Use another email</Button>
        </div>
        <template v-else>
            <div class="grid justify-items-center gap-3 text-center">
                <AppLogo class="size-10" />
                <h1 class="text-2xl font-semibold tracking-tight">Log in to {{ site?.name }}</h1>
                <p class="text-muted-foreground">
                    Enter your email and we’ll send you a link. New here? This creates your account
                    too.
                </p>
            </div>
            <form class="grid gap-4" @submit.prevent="sendLink">
                <FormField v-slot="{ id }" label="Email">
                    <Input
                        :id="id"
                        v-model="email"
                        type="email"
                        autocomplete="email"
                        placeholder="you@example.com"
                        required
                        autofocus
                    />
                </FormField>
                <Captcha v-if="site?.captcha" v-model="captcha" :endpoint="site.captcha" />
                <Button type="submit" size="lg" :disabled="busy || (!!site?.captcha && !captcha)"
                    ><Spinner v-if="busy" />Send link</Button
                >
            </form>
        </template>
    </div>
</template>
