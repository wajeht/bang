<script setup lang="ts">
import { useSite } from '@/composables/useLogin.ts';
import InfoPage from './InfoPage.vue';

const site = useSite();
</script>
<template>
    <InfoPage title="Privacy policy" text="Effective January 1, 2027">
        <p>This explains what {{ site?.name }} (“we”) knows about you and what happens with it.</p>
        <h2>What we keep</h2>
        <ul>
            <li>
                Your email address and username, and when your logins and API keys were last used.
            </li>
            <li>What you save: bookmarks, actions, tab groups, notes, reminders and settings.</li>
            <li>How often and when you last used each of your actions.</li>
        </ul>
        <p>
            We don’t keep what you search for. Searches go to the search engine or website you
            choose, which has its own rules.
        </p>
        <h2>What we use it for</h2>
        <p>
            To run the service, to email you login links and reminders, and to find out why
            something failed. We count visits with our own copy of Umami, without cookies.
        </p>
        <h2>Who else sees it</h2>
        <p>
            We don’t sell or trade your information. Icons and previews of pages come from our own
            services, which get the addresses of those pages. Our email provider delivers the
            emails. Otherwise we only share something when the law requires it.
        </p>
        <h2>How we protect it</h2>
        <p>
            Connections are encrypted, and login links, API keys and the password for hidden items
            are only stored as hashes. Your notes and bookmarks aren’t encrypted, so whoever runs
            this site could read them.
        </p>
        <h2>Your choices</h2>
        <p>
            You can change, export and delete everything in your
            <RouterLink to="/settings/data">settings</RouterLink>. Deleting your account deletes
            what belongs to it right away. It can stay in backups for a while.
        </p>
        <h2>Changes and questions</h2>
        <p>
            When this policy changes, the new one appears here. If you have a question, write to
            <a href="mailto:mail@jaw.dev">mail@jaw.dev</a>.
        </p>
    </InfoPage>
</template>
