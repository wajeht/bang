import { createRouter, createWebHistory } from 'vue-router';
import { askLogin } from './composables/useLoginDialog.ts';
import AppLayout from './layouts/AppLayout.vue';
import { loginQuery, queryClient, siteQuery } from './queries.ts';

declare module 'vue-router' {
    interface RouteMeta {
        needsLogin?: boolean;
        needsAdmin?: boolean;
    }
}

export const router = createRouter({
    history: createWebHistory(),
    scrollBehavior: (to, from, saved) => {
        if (saved) return saved;
        return to.path === from.path ? false : { top: 0 };
    },
    routes: [
        {
            path: '/',
            component: AppLayout,
            children: [
                { path: '', component: () => import('./pages/home/Home.vue') },
                { path: 'login', component: () => import('./pages/login/Confirm.vue') },
                { path: 'command', component: () => import('./pages/command/Command.vue') },
                { path: 'about', component: () => import('./pages/info/About.vue') },
                { path: 'api-docs', component: () => import('./pages/info/ApiDocs.vue') },
                { path: 'privacy-policy', component: () => import('./pages/info/Privacy.vue') },
                { path: 'terms-of-service', component: () => import('./pages/info/Terms.vue') },
                { path: 'bangs', component: () => import('./pages/bangs/Bangs.vue') },
                {
                    path: '',
                    meta: { needsLogin: true },
                    children: [
                        {
                            path: 'actions',
                            component: () => import('./pages/actions/Actions.vue'),
                        },
                        {
                            path: 'bookmarks',
                            component: () => import('./pages/bookmarks/Bookmarks.vue'),
                        },
                        {
                            path: 'reminders',
                            component: () => import('./pages/reminders/Reminders.vue'),
                        },
                        { path: 'search', component: () => import('./pages/search/Search.vue') },
                        {
                            path: 'settings',
                            redirect: '/settings/account',
                            component: () => import('./pages/settings/Settings.vue'),
                            children: [
                                {
                                    path: 'account',
                                    component: () => import('./pages/settings/Account.vue'),
                                },
                                {
                                    path: 'preferences',
                                    component: () => import('./pages/settings/Preferences.vue'),
                                },
                                {
                                    path: 'data',
                                    component: () => import('./pages/settings/Data.vue'),
                                },
                                {
                                    path: 'danger-zone',
                                    component: () => import('./pages/settings/DangerZone.vue'),
                                },
                                {
                                    path: 'users',
                                    meta: { needsAdmin: true },
                                    component: () => import('./pages/settings/Users.vue'),
                                },
                                {
                                    path: 'site',
                                    meta: { needsAdmin: true },
                                    component: () => import('./pages/settings/Site.vue'),
                                },
                            ],
                        },
                        { path: 'notes', component: () => import('./pages/notes/Notes.vue') },
                        {
                            path: 'notes/new',
                            component: () => import('./pages/notes/NoteForm.vue'),
                        },
                        {
                            path: 'notes/:id(\\d+)',
                            props: true,
                            component: () => import('./pages/notes/Note.vue'),
                        },
                        {
                            path: 'notes/:id(\\d+)/edit',
                            props: true,
                            component: () => import('./pages/notes/NoteEdit.vue'),
                        },
                        { path: 'tabs', component: () => import('./pages/tabs/Tabs.vue') },
                        {
                            path: 'tabs/:id(\\d+)/launch',
                            props: true,
                            component: () => import('./pages/tabs/Launch.vue'),
                        },
                    ],
                },
                { path: ':path(.*)*', component: () => import('./pages/NotFound.vue') },
            ],
        },
    ],
});

router.beforeEach(async (to) => {
    const [{ user }] = await Promise.all([
        queryClient.ensureQueryData(loginQuery),
        queryClient.ensureQueryData(siteQuery),
    ]);
    if (to.meta.needsLogin && !user) return askLogin(to.fullPath);
    if (to.meta.needsAdmin && !user?.isAdmin) return '/';
});
