<script setup lang="ts">
import { useId } from 'vue';
import { Field, FieldDescription, FieldLabel } from './ui/field';

defineProps<{ label: string; hint?: string }>();
const id = useId();
</script>
<template>
    <Field class="gap-2">
        <FieldLabel :for="id">{{ label }}</FieldLabel>
        <slot :id="id" />
        <FieldDescription v-if="hint">{{ hint }}</FieldDescription>
    </Field>
</template>
