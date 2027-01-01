<script setup lang="ts">
import { Eye, EyeOff } from '@lucide/vue';
import { ref } from 'vue';
import UnlockDialog from '@/components/UnlockDialog.vue';
import IconButton from '@/components/IconButton.vue';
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
    <IconButton
        :label="hidden ? 'Leave out hidden items' : 'Show hidden items'"
        :aria-pressed="hidden"
        @click="toggle"
        ><Eye v-if="hidden" /><EyeOff v-else
    /></IconButton>
    <UnlockDialog v-model:open="asking" @unlocked="$emit('show', true)" />
</template>
