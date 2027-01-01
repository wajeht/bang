<script setup lang="ts" generic="T extends string">
import FormField from './FormField.vue';
import { NativeSelect, NativeSelectOption } from './ui/native-select';

defineProps<{
    label: string;
    hint?: string;
    names: readonly T[];
    labels: Record<T, string>;
}>();
const value = defineModel<T>({ required: true });
</script>
<template>
    <FormField v-slot="{ id }" :label="label" :hint="hint">
        <NativeSelect :id="id" v-model="value" class="w-full">
            <NativeSelectOption v-for="name in names" :key="name" :value="name">{{
                labels[name]
            }}</NativeSelectOption>
        </NativeSelect>
    </FormField>
</template>
