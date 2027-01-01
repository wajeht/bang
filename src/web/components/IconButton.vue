<script setup lang="ts">
import { Button } from './ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip';

defineOptions({ inheritAttrs: false });
/** Says what the icon does, to screen readers and while pointing at it. */
defineProps<{ label: string }>();
</script>
<template>
    <Tooltip>
        <TooltipTrigger as-child>
            <Button v-bind="$attrs" variant="outline" size="icon" :aria-label="label"
                ><slot
            /></Button>
        </TooltipTrigger>
        <TooltipContent side="bottom" :side-offset="6">{{ label }}</TooltipContent>
    </Tooltip>
</template>
