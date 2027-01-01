<script setup lang="ts">
import { BellRing, Bookmark, PanelsTopLeft, Pin, StickyNote, Zap } from '@lucide/vue';
import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import { onClickOutside, refDebounced, useEventListener } from '@vueuse/core';
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue';
import { useRouter } from 'vue-router';
import { api, readResponse } from '@/api.ts';
import MarkedText from '@/components/MarkedText.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useLogin } from '@/composables/useLogin.ts';
import { openAddress } from '@/open.ts';
import type { Suggestion } from '../../../contracts/search.ts';

const icons = {
    action: Zap,
    bookmark: Bookmark,
    note: StickyNote,
    tab: PanelsTopLeft,
    reminder: BellRing,
};

const router = useRouter();
const { account } = useLogin();
const box = useTemplateRef<HTMLElement>('box');
const list = useTemplateRef<HTMLElement>('list');
/** What is in the field, which may be the trigger of the selected suggestion. */
const text = ref('');
/** What the person typed themselves. */
const typed = ref('');
const open = ref(false);
const selected = ref(-1);

const q = refDebounced(
    computed(() => typed.value.trim()),
    80,
);
const { data } = useQuery({
    queryKey: ['suggestions', q],
    queryFn: () => readResponse(api.search.suggestions.$get({ query: { q: q.value } })),
    enabled: () => !!account.value?.autocomplete && !!q.value,
    placeholderData: keepPreviousData,
});
const suggestions = computed(() => (open.value && q.value && data.value) || []);
watch(data, () => (selected.value = -1));

function change(value: string | number) {
    text.value = typed.value = String(value);
    open.value = true;
    selected.value = -1;
}

async function move(step: number) {
    const { length } = suggestions.value;
    if (!length) return;
    selected.value =
        (selected.value + step + length + (selected.value < 0 && step < 0 ? 1 : 0)) % length;
    text.value = suggestions.value[selected.value]?.trigger ?? typed.value;
    await nextTick();
    list.value?.children[selected.value]?.scrollIntoView({ block: 'nearest' });
}

function close() {
    open.value = false;
    selected.value = -1;
}
onClickOutside(box, close);

function choose({ to }: Suggestion) {
    close();
    openAddress(router, to);
}

/** The server decides where a search goes. */
function submit() {
    const suggestion = suggestions.value[selected.value];
    // Words after a trigger are what to search for.
    if (suggestion && text.value === (suggestion.trigger ?? typed.value)) return choose(suggestion);
    const query = text.value.trim();
    if (query) location.assign('/?q=' + encodeURIComponent(query));
}

useEventListener('keydown', (event) => {
    if (!(event.metaKey || event.ctrlKey) || event.key !== 'k') return;
    event.preventDefault();
    box.value?.querySelector('input')?.focus();
});
</script>
<template>
    <form ref="box" role="search" class="relative flex w-full gap-2" @submit.prevent="submit">
        <Input
            :model-value="text"
            role="combobox"
            aria-label="Search"
            aria-autocomplete="list"
            aria-controls="suggestions"
            :aria-expanded="suggestions.length > 0"
            :aria-activedescendant="selected >= 0 ? `suggestion-${selected}` : undefined"
            placeholder="Search"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            autofocus
            class="h-11"
            @update:model-value="change"
            @keydown.down.prevent="move(1)"
            @keydown.up.prevent="move(-1)"
            @keydown.esc="close"
        />
        <Button type="submit" class="h-11 px-4">Search</Button>
        <ul
            v-if="suggestions.length"
            id="suggestions"
            ref="list"
            role="listbox"
            aria-label="Suggestions"
            class="bg-popover text-popover-foreground absolute inset-x-0 top-full z-20 mt-2 max-h-88 overflow-y-auto rounded-md border p-1 shadow-md"
        >
            <li
                v-for="(suggestion, i) in suggestions"
                :id="`suggestion-${i}`"
                :key="suggestion.kind + suggestion.id"
                role="option"
                :aria-selected="i === selected"
                class="flex cursor-pointer items-center gap-2.5 rounded-sm px-2.5 py-2 text-sm"
                :class="{ 'bg-accent text-accent-foreground': i === selected }"
                @mousemove="selected = i"
                @click="choose(suggestion)"
            >
                <component
                    :is="icons[suggestion.kind]"
                    class="text-muted-foreground size-4 shrink-0"
                />
                <Pin v-if="suggestion.pinned" class="size-3.5 shrink-0" aria-label="Pinned" />
                <span class="max-w-3/5 shrink-0 truncate font-medium"
                    ><MarkedText :text="suggestion.title" :q="q"
                /></span>
                <span class="text-muted-foreground min-w-0 flex-1 truncate"
                    ><MarkedText :text="suggestion.detail" :q="q"
                /></span>
                <span class="text-muted-foreground text-xs">{{ suggestion.kind }}</span>
            </li>
        </ul>
    </form>
</template>
