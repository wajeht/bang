<script setup lang="ts">
import NoteForm from './NoteForm.vue';
import NoteLoader from './NoteLoader.vue';

defineProps<{ id: string }>();
</script>
<template>
    <NoteLoader :id="id" v-slot="{ note }"><NoteForm :note="note" /></NoteLoader>
</template>
