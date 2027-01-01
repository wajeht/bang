<script setup lang="ts">
import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import { api, readResponse } from '@/api.ts';
import ListPage from '@/components/list/ListPage.vue';
import MarkedText from '@/components/MarkedText.vue';
import { useDates } from '@/composables/useDates.ts';
import { useList } from '@/composables/useList.ts';
import { userSorts } from '../../../contracts/users.ts';

const labels = {
    username: 'Username',
    email: 'Email',
    isAdmin: 'Admin',
    verifiedAt: 'Email confirmed',
    createdAt: 'Created',
};

const { dateTime } = useDates();
const list = useList('users', userSorts);
const query = useQuery({
    queryKey: ['users', list.query],
    queryFn: () => readResponse(api.users.$get({ query: list.query.value })),
    placeholderData: keepPreviousData,
});
</script>
<template>
    <ListPage
        title="Users"
        text="Everyone with an account. Deleting one also deletes what belongs to it."
        noun="user"
        :list="list"
        :query="query"
        :labels="labels"
        :widths="{ username: 'w-1/2', email: 'w-1/2' }"
        :brief="['email']"
        :name-of="(user) => user.username"
        :remove-rows="(ids) => api.users.$delete({ json: { ids } })"
        :is-removable="(user) => !user.isAdmin"
    >
        <template #cell-username="{ row, q }"><MarkedText :text="row.username" :q="q" /></template>
        <template #cell-email="{ row, q }"><MarkedText :text="row.email" :q="q" /></template>
        <template #cell-isAdmin="{ row }">{{ row.isAdmin ? 'Yes' : '' }}</template>
        <template #cell-verifiedAt="{ row }">{{
            row.verifiedAt ? dateTime(row.verifiedAt) : 'No'
        }}</template>
        <template #cell-createdAt="{ row }">{{ dateTime(row.createdAt) }}</template>
    </ListPage>
</template>
