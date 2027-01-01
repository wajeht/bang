<script setup lang="ts" generic="T extends string">
import { Checkbox } from './ui/checkbox';
import { FieldLegend, FieldSet } from './ui/field';

const props = defineProps<{ label: string; names: readonly T[]; labels: Record<T, string> }>();
/** What is checked, in the order of the names. */
const checked = defineModel<readonly T[]>({ required: true });

function toggle(name: T, isOn: boolean | 'indeterminate') {
    checked.value = props.names.filter((other) =>
        other === name ? isOn : checked.value.includes(other),
    );
}
</script>
<template>
    <FieldSet class="gap-3">
        <FieldLegend variant="label">{{ label }}</FieldLegend>
        <label v-for="name in names" :key="name" class="flex items-center gap-2.5 text-sm">
            <Checkbox
                :model-value="checked.includes(name)"
                @update:model-value="toggle(name, $event)"
            />
            {{ labels[name] }}
        </label>
    </FieldSet>
</template>
