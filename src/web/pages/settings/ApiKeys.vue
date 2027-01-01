<script setup lang="ts">
import { Copy, Plus, Trash2 } from '@lucide/vue';
import { useQuery } from '@tanstack/vue-query';
import { useClipboard } from '@vueuse/core';
import { ref } from 'vue';
import { toast } from 'vue-sonner';
import { api, readResponse } from '@/api.ts';
import FormDialog from '@/components/FormDialog.vue';
import FormField from '@/components/FormField.vue';
import QueryState from '@/components/QueryState.vue';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useConfirm } from '@/composables/useConfirm.ts';
import { useDates } from '@/composables/useDates.ts';
import { useSave } from '@/composables/useSave.ts';

const confirm = useConfirm();
const { dateTime } = useDates();
const { save, busy } = useSave();
const { copy } = useClipboard();
const adding = ref(false);
const name = ref('');
const newKey = ref('');
const keys = useQuery({
    queryKey: ['api-keys'],
    queryFn: () => readResponse(api['api-keys'].$get()),
});

async function add() {
    const added = await save(() => api['api-keys'].$post({ json: { name: name.value } }));
    if (!added) return;
    newKey.value = added.key;
    name.value = '';
    adding.value = false;
}

async function copyKey() {
    await copy(newKey.value);
    toast.success('Key copied');
}

async function remove(id: number, label: string) {
    const confirmed = await confirm({
        title: `Delete “${label}”?`,
        message: 'Whatever uses this key loses its access right away.',
        action: 'Delete',
    });
    if (!confirmed) return;
    await save(() => api['api-keys'][':id'].$delete({ param: { id: String(id) } }), 'Key deleted');
}
</script>
<template>
    <Alert v-if="newKey">
        <AlertTitle>Copy your new key now</AlertTitle>
        <AlertDescription class="grid justify-items-start gap-3">
            It’s only shown this once.
            <code class="bg-muted text-foreground rounded px-2 py-1 wrap-anywhere">{{
                newKey
            }}</code>
            <Button variant="outline" size="sm" @click="copyKey"><Copy />Copy</Button>
        </AlertDescription>
    </Alert>
    <QueryState v-slot="{ data }" :query="keys">
        <ul v-if="data.length" class="divide-y rounded-lg border">
            <li v-for="key in data" :key="key.id" class="flex items-center gap-3 py-2 pr-2 pl-4">
                <div class="min-w-0 flex-1">
                    <p class="font-medium wrap-anywhere">{{ key.name }}</p>
                    <p class="text-muted-foreground text-sm">
                        Ends in {{ key.ending }} ·
                        {{
                            key.lastUsedAt ? `Last used ${dateTime(key.lastUsedAt)}` : 'Never used'
                        }}
                    </p>
                </div>
                <Button
                    variant="ghost"
                    size="icon"
                    :aria-label="`Delete ${key.name}`"
                    @click="remove(key.id, key.name)"
                    ><Trash2
                /></Button>
            </li>
        </ul>
    </QueryState>
    <div class="flex items-center gap-4">
        <Button variant="outline" @click="adding = true"><Plus />New key</Button>
        <RouterLink to="/api-docs" class="text-sm underline underline-offset-4"
            >Read the API docs</RouterLink
        >
    </div>
    <FormDialog
        v-model:open="adding"
        title="New API key"
        action="Create"
        :busy="busy"
        @submit="add"
    >
        <FormField v-slot="{ id }" label="Name" hint="What will you use it for?">
            <Input :id="id" v-model="name" required maxlength="80" />
        </FormField>
    </FormDialog>
</template>
