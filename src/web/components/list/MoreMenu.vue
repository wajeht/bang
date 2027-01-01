<script setup lang="ts">
import { Ellipsis } from '@lucide/vue';
import IconButton from '@/components/IconButton.vue';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
</script>
<template>
    <DropdownMenu>
        <DropdownMenuTrigger as-child>
            <IconButton label="More"><Ellipsis /></IconButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" class="w-auto *:whitespace-nowrap"
            ><slot
        /></DropdownMenuContent>
    </DropdownMenu>
</template>
