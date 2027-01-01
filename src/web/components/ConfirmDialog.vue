<script setup lang="ts">
import { inject, ref, watch } from 'vue';
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { confirmKey } from '@/composables/useConfirm.ts';

const confirm = inject(confirmKey);
// Keeps the text while the dialog fades out.
const shown = ref(confirm?.question.value);
watch(
    () => confirm?.question.value,
    (question) => {
        if (question) shown.value = question;
    },
);
</script>
<template>
    <AlertDialog :open="!!confirm?.question.value" @update:open="!$event && confirm?.answer(false)">
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>{{ shown?.title }}</AlertDialogTitle>
                <AlertDialogDescription>{{ shown?.message }}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <Button variant="destructive" @click="confirm?.answer(true)">{{
                    shown?.action
                }}</Button>
            </AlertDialogFooter>
        </AlertDialogContent>
    </AlertDialog>
</template>
