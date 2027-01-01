<script setup lang="ts">
import { EllipsisVertical, Trash2 } from '@lucide/vue';
import { Button } from './ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from './ui/dropdown-menu';

/** What people can do with one thing. Deleting it is always last, and apart from the rest. */
defineProps<{ label: string }>();
defineEmits<{ remove: [] }>();
</script>
<template>
    <DropdownMenu>
        <DropdownMenuTrigger as-child>
            <Button variant="ghost" size="icon" :aria-label="label"><EllipsisVertical /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" class="w-auto min-w-40 *:whitespace-nowrap">
            <slot />
            <DropdownMenuSeparator class="first:hidden" />
            <DropdownMenuItem @select="$emit('remove')"><Trash2 />Delete</DropdownMenuItem>
        </DropdownMenuContent>
    </DropdownMenu>
</template>
