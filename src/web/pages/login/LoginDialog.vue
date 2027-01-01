<script setup lang="ts">
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { useLoginDialog } from '@/composables/useLoginDialog.ts';
import LoginForm from './LoginForm.vue';

const { open } = useLoginDialog();
</script>
<template>
    <Dialog v-model:open="open">
        <DialogContent><LoginForm /></DialogContent>
    </Dialog>
</template>
