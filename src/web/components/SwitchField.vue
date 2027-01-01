<script setup lang="ts">
import { useId } from 'vue';
import { Field, FieldContent, FieldDescription, FieldLabel } from './ui/field';
import { Switch } from './ui/switch';

defineProps<{ label: string; hint?: string; disabled?: boolean }>();
const value = defineModel<boolean>({ required: true });
const id = useId();
</script>
<template>
    <Field orientation="horizontal" :data-disabled="disabled">
        <FieldContent>
            <FieldLabel :for="id">{{ label }}</FieldLabel>
            <FieldDescription v-if="hint || $slots.hint"
                ><slot name="hint">{{ hint }}</slot></FieldDescription
            >
        </FieldContent>
        <Switch :id="id" v-model="value" :disabled="disabled" />
    </Field>
</template>
