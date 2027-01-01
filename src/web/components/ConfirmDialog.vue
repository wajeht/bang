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
            <ul
                v-if="shown?.items"
                class="max-h-48 list-disc overflow-y-auto rounded-md border py-2 pr-3 pl-7 text-sm"
            >
                <li v-for="(item, i) in shown.items" :key="i" class="wrap-anywhere">{{ item }}</li>
            </ul>
            <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <Button variant="destructive" @click="confirm?.answer(true)">{{
                    shown?.action
                }}</Button>
            </AlertDialogFooter>
        </AlertDialogContent>
    </AlertDialog>
</template>
