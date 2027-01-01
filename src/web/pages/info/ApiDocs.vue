<script setup lang="ts">
import InfoPage from './InfoPage.vue';

const groups = [
    {
        name: 'Bookmarks',
        endpoints: [
            ['GET', '/bookmarks', 'List them'],
            ['GET', '/bookmarks/{id}', 'Get one'],
            ['POST', '/bookmarks', 'Create one: url, title?, pinned?, hidden?'],
            ['PATCH', '/bookmarks/{id}', 'Change any of these'],
            ['DELETE', '/bookmarks', 'Delete several: ids'],
            ['GET', '/bookmarks/export', 'Get a file for browsers'],
        ],
    },
    {
        name: 'Actions',
        endpoints: [
            ['GET', '/actions', 'List them'],
            ['GET', '/actions/{id}', 'Get one'],
            [
                'POST',
                '/actions',
                'Create one: name, trigger, url, type (redirect or search), hidden?',
            ],
            ['PATCH', '/actions/{id}', 'Change any of these'],
            ['DELETE', '/actions', 'Delete several: ids'],
        ],
    },
    {
        name: 'Notes',
        endpoints: [
            ['GET', '/notes', 'List them, with the start of their text'],
            ['GET', '/notes/{id}', 'Get one with its whole text'],
            ['POST', '/notes', 'Create one: title, content, pinned?, hidden?'],
            ['PATCH', '/notes/{id}', 'Change any of these'],
            ['DELETE', '/notes', 'Delete several: ids'],
        ],
    },
    {
        name: 'Tab groups',
        endpoints: [
            ['GET', '/tabs', 'List them with their pages'],
            ['GET', '/tabs/{id}', 'Get one'],
            ['POST', '/tabs', 'Create one: title, trigger'],
            ['PATCH', '/tabs/{id}', 'Change any of these'],
            ['DELETE', '/tabs', 'Delete several: ids'],
            ['POST', '/tabs/{id}/items', 'Add a page: title, url'],
            ['PATCH', '/tabs/{id}/items/{itemId}', 'Change a page'],
            ['DELETE', '/tabs/{id}/items/{itemId}', 'Delete a page'],
        ],
    },
    {
        name: 'Reminders',
        endpoints: [
            ['GET', '/reminders', 'List them'],
            ['GET', '/reminders/{id}', 'Get one'],
            ['POST', '/reminders', 'Create one: title, content?, schedule'],
            ['PATCH', '/reminders/{id}', 'Change any of these'],
            ['DELETE', '/reminders', 'Delete several: ids'],
            ['POST', '/reminders/reschedule', 'Move repeating ones to your usual time'],
        ],
    },
    {
        name: 'Everything else',
        endpoints: [
            ['GET', '/search?q={text}', 'Look through all of your lists'],
            ['GET', '/search/suggestions?q={text}', 'Get what the search box suggests'],
            ['POST', '/command', 'Do what the search box does: q. Answers where to go next'],
            ['GET', '/bangs', 'List the built-in bangs. Works without a key'],
            ['POST', '/previews', 'Prepare the screenshots of a list: section'],
        ],
    },
] as const;
const url = location.origin + '/api';
const schedules = `{ "frequency": "weekly", "time": "09:00" }
{ "date": "2030-02-15", "time": "18:30" }`;
</script>
<template>
    <InfoPage title="API docs" text="Use your data from scripts and other apps.">
        <h2>Authentication</h2>
        <p>
            Create a key in your <RouterLink to="/settings/account">settings</RouterLink> and send
            it with every request. It can read and change everything in your lists, hidden items
            too, so keep it private. Only your account and your keys are out of its reach.
        </p>
        <pre><code>curl -H "Authorization: Bearer YOUR_KEY" {{ url }}/bookmarks</code></pre>
        <h2>Requests and answers</h2>
        <p>
            Every path starts with <code>{{ url }}</code>. Bodies and answers are JSON, and times
            are in milliseconds since 1970. When something goes wrong, <code>error</code> says why.
        </p>
        <p>
            Lists take <code>q</code>, <code>page</code>, <code>perPage</code> (500 at most),
            <code>sort</code>, <code>direction</code> (<code>asc</code> or <code>desc</code>) and
            <code>hidden=true</code>. They answer with <code>rows</code>, <code>total</code> and
            <code>pages</code>.
        </p>
        <p>A schedule is one of these. Without a time, your usual one counts.</p>
        <pre><code>{{ schedules }}</code></pre>
        <section v-for="group in groups" :key="group.name">
            <h2>{{ group.name }}</h2>
            <dl class="not-prose divide-y rounded-lg border text-sm">
                <div
                    v-for="[method, path, text] in group.endpoints"
                    :key="method + path"
                    class="px-4 py-2"
                >
                    <dt class="font-mono wrap-anywhere">
                        <strong>{{ method }}</strong> {{ path }}
                    </dt>
                    <dd class="text-muted-foreground">{{ text }}</dd>
                </div>
            </dl>
        </section>
    </InfoPage>
</template>
