<script setup lang="ts">
import { Eye, EyeOff } from '@lucide/vue';
import { ref } from 'vue';
import UnlockDialog from '@/components/UnlockDialog.vue';
import { Button } from '@/components/ui/button';
import { useLogin } from '@/composables/useLogin.ts';

const props = defineProps<{ hidden: boolean }>();
const emit = defineEmits<{ show: [hidden: boolean] }>();
const { unlocked } = useLogin();
const asking = ref(false);

function toggle() {
    if (props.hidden || unlocked.value) emit('show', !props.hidden);
    else asking.value = true;
}
</script>
<template>
    <Button
        variant="outline"
        size="icon"
        :aria-label="hidden ? 'Leave out hidden items' : 'Show hidden items'"
        :aria-pressed="hidden"
        @click="toggle"
        ><Eye v-if="hidden" /><EyeOff v-else
    /></Button>
    <UnlockDialog v-model:open="asking" @unlocked="$emit('show', true)" />
</template>
