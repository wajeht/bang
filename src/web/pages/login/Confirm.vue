<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router';
import { api } from '@/api.ts';
import { Spinner } from '@/components/ui/spinner';
import { askLogin } from '@/composables/useLoginDialog.ts';
import { usePageTitle } from '@/composables/usePageTitle.ts';
import { useSave } from '@/composables/useSave.ts';

usePageTitle('Logging in');
const route = useRoute();
const router = useRouter();
const { save } = useSave();

/** Emailed links end with the token, as browsers don’t send this part to servers. */
async function confirm(token: string) {
    const login =
        token &&
        (await save(() => api.auth.login.confirm.$post({ json: { token } }), 'Welcome back!'));
    await router.replace(login ? login.next : askLogin('/actions'));
}
void confirm(route.hash.slice(1));
</script>
<template>
    <div class="m-auto grid justify-items-center gap-4" role="status">
        <Spinner class="size-6" />
        <p>Logging you in</p>
    </div>
</template>
