<script setup lang="ts">
import SettingsSection from '@/components/SettingsSection.vue';
import { useLogin } from '@/composables/useLogin.ts';
import ApiKeys from './ApiKeys.vue';
import HiddenPassword from './HiddenPassword.vue';
import Profile from './Profile.vue';

const { account } = useLogin();
</script>
<template>
    <template v-if="account">
        <SettingsSection title="Profile" text="Login links and reminders go to your email.">
            <Profile :account="account" />
        </SettingsSection>
        <SettingsSection
            title="Hidden items"
            text="Notes, bookmarks and actions you hide can only be seen with this password."
        >
            <HiddenPassword :account="account" />
        </SettingsSection>
        <SettingsSection title="API keys" text="Use Bang from scripts and other apps.">
            <ApiKeys />
        </SettingsSection>
    </template>
</template>
