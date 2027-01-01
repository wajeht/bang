<script setup lang="ts">
import { Button } from './ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from './ui/dialog';
import { Spinner } from './ui/spinner';

withDefaults(
    defineProps<{
        title: string;
        text?: string;
        action?: string;
        busy?: boolean;
        disabled?: boolean;
    }>(),
    {
        text: '',
        action: 'Save',
    },
);
defineEmits<{ submit: [] }>();
const open = defineModel<boolean>('open', { required: true });
</script>
<template>
    <Dialog v-model:open="open">
        <DialogContent class="max-h-[calc(100dvh-2rem)] overflow-y-auto">
            <form class="grid gap-5" @submit.prevent="$emit('submit')">
                <DialogHeader>
                    <DialogTitle>{{ title }}</DialogTitle>
                    <DialogDescription :class="{ 'sr-only': !text }">{{
                        text || title
                    }}</DialogDescription>
                </DialogHeader>
                <slot />
                <DialogFooter>
                    <slot name="actions" />
                    <Button type="submit" :disabled="busy || disabled"
                        ><Spinner v-if="busy" />{{ action }}</Button
                    >
                </DialogFooter>
            </form>
        </DialogContent>
    </Dialog>
</template>
