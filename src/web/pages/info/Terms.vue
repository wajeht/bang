<script setup lang="ts">
import { useSite } from '@/composables/useLogin.ts';
import InfoPage from './InfoPage.vue';

const site = useSite();
</script>
<template>
    <InfoPage title="Terms of service" text="Effective January 1, 2027">
        <p>
            By using {{ site?.name }} (the “service”) you agree to these terms. If you don’t agree
            with them, please don’t use it.
        </p>
        <h2>Who can use it</h2>
        <p>
            You have to be at least 13 years old and able to agree to these terms. If you use the
            service for an organization, you need to be allowed to agree for it.
        </p>
        <h2>What it does</h2>
        <p>
            {{ site?.name }} sends searches to other websites, opens your own shortcuts, and keeps
            your bookmarks, notes, tab groups and reminders. For some of this you need an account,
            which you log in to with a link we email you.
        </p>
        <h2>What you may not do</h2>
        <p>
            Don’t use the service for anything unlawful. You’re responsible for what you do with it
            and for what you save in it.
        </p>
        <h2>Open source</h2>
        <p>
            You can read, change and share the code under the terms of its
            <a
                href="https://github.com/wajeht/bang/blob/main/LICENSE"
                target="_blank"
                rel="noreferrer"
                >license</a
            >, as long as you keep the license and name its authors.
        </p>
        <h2>No warranty</h2>
        <p>
            The service is provided as it is, without any warranty. We don’t promise that it’s
            always there or free of mistakes. As far as the law allows, we aren’t liable for
            indirect, incidental, special, consequential or punitive damages from using it.
        </p>
        <h2>Changes and questions</h2>
        <p>
            When these terms change, the new ones appear here, and using the service afterwards
            means you agree with them. If you have a question, write to
            <a href="mailto:mail@jaw.dev">mail@jaw.dev</a>.
        </p>
    </InfoPage>
</template>
