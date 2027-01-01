import { BellRing, Bookmark, PanelsTopLeft, StickyNote, Zap } from '@lucide/vue';

export const sections = [
    { to: '/actions', label: 'Actions', icon: Zap },
    { to: '/bookmarks', label: 'Bookmarks', icon: Bookmark },
    { to: '/reminders', label: 'Reminders', icon: BellRing },
    { to: '/tabs', label: 'Tabs', icon: PanelsTopLeft },
    { to: '/notes', label: 'Notes', icon: StickyNote },
] as const;
