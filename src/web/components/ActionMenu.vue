<script setup lang="ts">
import { EllipsisVertical } from '@lucide/vue';
import { Button } from './ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from './ui/dropdown-menu';

defineProps<{ label: string }>();
</script>
<template>
    <DropdownMenu>
        <DropdownMenuTrigger as-child>
            <Button variant="ghost" size="icon" :aria-label="label"><EllipsisVertical /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" class="w-auto min-w-40 *:whitespace-nowrap"
            ><slot
        /></DropdownMenuContent>
    </DropdownMenu>
</template>
