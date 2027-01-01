<script setup lang="ts">
import { Images } from '@lucide/vue';
import { toast } from 'vue-sonner';
import { api } from '@/api.ts';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { useSave } from '@/composables/useSave.ts';
import { countText } from '@/format.ts';
import type { PreviewSection } from '../../../contracts/previews.ts';

const props = defineProps<{ section: PreviewSection }>();
const { save, busy } = useSave();

async function prepare() {
    const result = await save(() => api.previews.$post({ json: { section: props.section } }));
    if (result) toast.success(`Preparing ${countText(result.count, 'preview')}`);
}
</script>
<template>
    <DropdownMenuItem :disabled="busy" @select="prepare"
        ><Images />Prepare all previews</DropdownMenuItem
    >
</template>
