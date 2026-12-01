import type { Request, Response } from 'express';
import type { AppContext, Note } from '../../type.js';

export function createNotesRouter(ctx: AppContext) {
    const router = ctx.libs.express.Router();
    const NOTE_CONTENT_PREVIEW_LENGTH = 200;
    const NOTE_CONTENT_PREVIEW_SOURCE_LIMIT = 4000;
    const NOTE_PREVIEW_CACHE_SIZE = 2048;
    const NOTE_RENDER_CACHE_SIZE = 4;
    const NOTE_RENDER_CACHE_ENTRY_LIMIT = 512 * 1024;
    const notePreviews = new Map<number, { source: string; text: string }>();
    const renderedNotes = new Map<number, { source: string; html: string }>();

    const noteRenderer = new ctx.libs.Renderer();
    noteRenderer.code = function ({ text, lang }) {
        const highlighter = lang ? ctx.libs.loadHighlighter() : undefined;

        if (lang && highlighter?.getLanguage(lang)) {
            const highlighted = highlighter.highlight(text, { language: lang }).value;

            return `<pre><code class="hljs language-${lang}">${highlighted}</code></pre>`;
        }

        return `<pre><code>${text}</code></pre>`;
    };

    const sharedMarked = new ctx.libs.Marked({
        renderer: noteRenderer,
        breaks: true,
        gfm: true,
        pedantic: false,
        silent: false,
    });

    /**
     * A note
     * @typedef {object} Note
     * @property {string} id - note id
     * @property {string} title.required - note title
     * @property {string} content.required - note content
     * @property {string} created_at - creation timestamp
     * @property {string} updated_at - last update timestamp
     */

    /**
     * GET /api/notes
     *
     * @tags Notes
     * @summary Get all notes
     *
     * @security BearerAuth
     *
     * @return {object} 200 - success response - application/json
     * @return {object} 400 - Bad request response - application/json
     */
    router.get('/api/notes', ctx.middleware.authentication, getNotesHandler);
    router.get('/notes', ctx.middleware.authentication, getNotesHandler);

    async function getNotesHandler(req: Request, res: Response) {
        const user = ctx.utils.request.requireUser(req.user);

        const { perPage, page, search, sortKey, direction } =
            ctx.utils.request.extractPaginationParams(req, 'notes');

        const { canViewHidden, hasVerifiedPassword } = ctx.utils.request.canViewHiddenItems(
            req,
            user,
        );

        const isApi = ctx.utils.request.isApiRequest(req);

        const { data, pagination } = await ctx.models.notes.all({
            user,
            perPage,
            page,
            search,
            sortKey,
            direction,
            excludeHidden: !canViewHidden,
            // Read one more character to know when the Markdown preview needs an ellipsis.
            contentPreviewBytes: isApi ? undefined : (NOTE_CONTENT_PREVIEW_SOURCE_LIMIT + 1) * 4,
        });

        if (isApi) {
            await ctx.utils.html.applyHighlightingWithYields(data, ['title', 'content'], search);
            res.json({ data, pagination, search, sortKey, direction });

            return;
        }

        const limitedData = data.slice(0, perPage);

        const markdownRemovedData = await Promise.all(
            limitedData.map(async (d: any) => {
                const content = String(d.content ?? '');
                const isSourceTruncated = content.length > NOTE_CONTENT_PREVIEW_SOURCE_LIMIT;

                const source = content.slice(0, NOTE_CONTENT_PREVIEW_SOURCE_LIMIT);
                const cached = d.hidden ? undefined : notePreviews.get(d.id);
                let preview = cached?.source === source ? cached.text : undefined;

                if (preview === undefined) {
                    preview = await ctx.utils.util.convertMarkdownToPlainText(
                        source,
                        NOTE_CONTENT_PREVIEW_LENGTH,
                    );

                    if (!d.hidden && preview) {
                        notePreviews.set(d.id, { source, text: preview });

                        if (notePreviews.size > NOTE_PREVIEW_CACHE_SIZE) {
                            const oldest = notePreviews.keys().next().value;

                            if (oldest != null) notePreviews.delete(oldest);
                        }
                    }
                }

                if (isSourceTruncated && preview && !preview.endsWith('...')) {
                    preview = `${preview}...`;
                }

                return {
                    ...d,
                    content: preview,
                };
            }),
        );

        ctx.utils.html.applyHighlighting(markdownRemovedData, ['title', 'content'], search);

        return res.render('notes/notes-index.html', {
            user: req.session?.user,
            title: 'Notes',
            path: '/notes',
            layout: '_layouts/auth.html',
            data: markdownRemovedData,
            search,
            pagination,
            sortKey,
            direction,
            showHidden: canViewHidden,
            hiddenItemsVerified: hasVerifiedPassword,
        });
    }

    router.get(
        '/notes/create',
        ctx.middleware.authentication,
        async (_req: Request, res: Response) => {
            return res.render('notes/notes-new.html', {
                title: 'Notes / Create',
                path: '/notes/create',
                layout: '_layouts/auth.html',
            });
        },
    );

    router.get(
        '/notes/:id/edit',
        ctx.middleware.authentication,
        async (req: Request, res: Response) => {
            const user = ctx.utils.request.requireUser(req.user);

            const note = await ctx.models.notes.read(
                parseInt(String(req.params.id ?? '')),
                user.id,
            );

            if (!note) {
                throw new ctx.errors.NotFoundError('Note not found');
            }

            ctx.utils.request.assertCanAccessHiddenItem(req, note, 'note');

            return res.render('notes/notes-edit.html', {
                title: 'Notes / Edit',
                path: '/notes/edit',
                layout: '_layouts/auth.html',
                note,
            });
        },
    );

    /**
     * GET /api/notes/{id}
     *
     * @tags Notes
     * @summary Get a specific note
     *
     * @security BearerAuth
     *
     * @param {string} id.path.required - note id
     *
     * @return {Note} 200 - success response - application/json
     * @return {object} 400 - Bad request response - application/json
     * @return {object} 404 - Not found response - application/json
     *
     */
    router.get('/api/notes/:id', ctx.middleware.authentication, getNoteHandler);
    router.get('/notes/:id', ctx.middleware.authentication, getNoteHandler);

    async function getNoteHandler(req: Request, res: Response) {
        const user = ctx.utils.request.requireUser(req.user);
        const noteId = parseInt(String(req.params.id ?? ''));

        let note = await ctx.models.notes.read(noteId, user.id);

        if (!note) {
            throw new ctx.errors.NotFoundError('Note not found');
        }

        if (!ctx.utils.request.canAccessHiddenItem(req, note, 'note')) {
            if (ctx.utils.request.isApiRequest(req)) {
                ctx.utils.request.assertCanAccessHiddenItem(req, note, 'note');
            }

            const csrfToken = res.locals.csrfToken || '';

            return res.set({ 'Content-Type': 'text/html' }).status(200).send(`
                    <!DOCTYPE html>
                    <html>
                    <head><title>Password Required</title></head>
                    <body>
                    <script>
                        const password = prompt("This note is protected. Please enter your password:");
                        if (password) {
                            const form = document.createElement('form');
                            form.method = 'POST';
                            form.action = '/verify-hidden-password';

                            const csrfInput = document.createElement('input');
                            csrfInput.type = 'hidden';
                            csrfInput.name = 'csrfToken';
                            csrfInput.value = '${csrfToken}';

                            const passwordInput = document.createElement('input');
                            passwordInput.type = 'hidden';
                            passwordInput.name = 'password';
                            passwordInput.value = password;

                            const typeInput = document.createElement('input');
                            typeInput.type = 'hidden';
                            typeInput.name = 'resource_type';
                            typeInput.value = 'note';

                            const idInput = document.createElement('input');
                            idInput.type = 'hidden';
                            idInput.name = 'resource_id';
                            idInput.value = '${note.id}';

                            const urlInput = document.createElement('input');
                            urlInput.type = 'hidden';
                            urlInput.name = 'redirect_url';
                            urlInput.value = '/notes/${note.id}';

                            form.appendChild(csrfInput);
                            form.appendChild(passwordInput);
                            form.appendChild(typeInput);
                            form.appendChild(idInput);
                            form.appendChild(urlInput);
                            document.body.appendChild(form);
                            form.submit();
                        } else {
                            window.history.back();
                        }
                    </script>
                    </body>
                    </html>
                `);
        }

        if (ctx.utils.request.isApiRequest(req)) {
            res.status(200).json({
                message: 'note retrieved successfully',
                data: note,
            });

            return;
        }

        const cached = note.hidden ? undefined : renderedNotes.get(noteId);
        let content = '';

        try {
            if (cached?.source === note.content) {
                content = cached.html;
            } else {
                const escapedContent = note.content
                    .replace(/<script/g, '&lt;script')
                    .replace(/<\/script>/g, '&lt;/script&gt;')
                    .replace(/<template/g, '&lt;template')
                    .replace(/<\/template>/g, '&lt;/template&gt;');

                content = sharedMarked.parse(escapedContent, { async: false });

                if (
                    !note.hidden &&
                    note.content.length + content.length <= NOTE_RENDER_CACHE_ENTRY_LIMIT
                ) {
                    renderedNotes.set(noteId, { source: note.content, html: content });

                    if (renderedNotes.size > NOTE_RENDER_CACHE_SIZE) {
                        const oldest = renderedNotes.keys().next().value;

                        if (oldest != null) renderedNotes.delete(oldest);
                    }
                }
            }
        } catch (_error) {
            content = '';
            ctx.logger.error(`cannot parse content into markdown`, { error: _error });
        }

        note = {
            ...note,
            content,
        };

        return res.render('notes/notes-show.html', {
            title: `Notes / ${note.title}`,
            path: `/notes/${note.id}`,
            layout: '_layouts/auth.html',
            note,
        });
    }

    /**
     * POST /api/notes
     *
     * @tags Notes
     * @summary Create a new note
     *
     * @security BearerAuth
     *
     * @param {Note} request.body.required - note info
     *
     * @return {object} 201 - success response - application/json
     * @return {object} 400 - Bad request response - application/json
     *
     */
    router.post('/api/notes', ctx.middleware.authentication, postNoteHandler);
    router.post('/notes', ctx.middleware.authentication, postNoteHandler);

    async function postNoteHandler(req: Request, res: Response) {
        const { title, content, pinned, hidden } = req.body;

        if (!title) {
            throw new ctx.errors.ValidationError({ title: 'Title is required' });
        }

        if (!content) {
            throw new ctx.errors.ValidationError({ content: 'Content is required' });
        }

        if (!ctx.utils.validation.formFlag.safeParse(pinned).success) {
            throw new ctx.errors.ValidationError({
                pinned: 'Pinned must be a boolean or checkbox value',
            });
        }

        if (!ctx.utils.validation.formFlag.safeParse(hidden).success) {
            throw new ctx.errors.ValidationError({
                hidden: 'Hidden must be a boolean or checkbox value',
            });
        }

        const user = ctx.utils.request.requireUser(req.user);

        if (hidden === 'on' || hidden === true) {
            const dbUser = await ctx.db('users').where({ id: user.id }).first();

            if (!dbUser?.hidden_items_password) {
                throw new ctx.errors.ValidationError({
                    hidden: 'You must set a global password in settings before hiding items',
                });
            }
        }

        const note = await ctx.models.notes.create({
            user_id: user.id,
            title: title.trim(),
            content: content.trim(),
            pinned: pinned === 'on' || pinned === true,
            hidden: hidden === 'on' || hidden === true,
        });

        if (ctx.utils.request.isApiRequest(req)) {
            res.status(201).json({ message: `Note ${note.title} created successfully!` });

            return;
        }

        req.flash('success', 'Note created successfully');

        return res.redirect(`/notes/${note.id}`);
    }

    /**
     * PUT /api/notes/{id}
     *
     * @tags Notes
     * @summary Update a note
     *
     * @security BearerAuth
     *
     * @param {string} id.path.required - note id
     * @param {Note} request.body.required - note info
     *
     * @return {object} 200 - success response - application/json
     * @return {object} 400 - Bad request response - application/json
     * @return {object} 404 - Not found response - application/json
     *
     */
    router.put('/api/notes/:id', ctx.middleware.authentication, updateNoteHandler);
    router.post('/notes/:id/update', ctx.middleware.authentication, updateNoteHandler);

    function readNoteFlags(id: number, userId: number) {
        return ctx
            .db<Note>('notes')
            .select('id', 'user_id', 'hidden', 'pinned')
            .where({ id, user_id: userId })
            .first();
    }

    async function updateNoteHandler(req: Request, res: Response) {
        const { title, content, pinned, hidden } = req.body;

        if (!title) {
            throw new ctx.errors.ValidationError({ title: 'Title is required' });
        }

        if (!content) {
            throw new ctx.errors.ValidationError({ content: 'Content is required' });
        }

        if (!ctx.utils.validation.formFlag.safeParse(pinned).success) {
            throw new ctx.errors.ValidationError({
                pinned: 'Pinned must be a boolean or checkbox value',
            });
        }

        if (!ctx.utils.validation.formFlag.safeParse(hidden).success) {
            throw new ctx.errors.ValidationError({
                hidden: 'Hidden must be a boolean or checkbox value',
            });
        }

        const user = ctx.utils.request.requireUser(req.user);
        const noteId = parseInt(String(req.params.id ?? ''));

        if (hidden === 'on' || hidden === true) {
            const dbUser = await ctx.db('users').where({ id: user.id }).first();

            if (!dbUser?.hidden_items_password) {
                throw new ctx.errors.ValidationError({
                    hidden: 'You must set a global password in settings before hiding items',
                });
            }
        }

        const currentNote = await readNoteFlags(noteId, user.id);

        if (!currentNote) {
            throw new ctx.errors.NotFoundError('Note not found');
        }

        ctx.utils.request.assertCanAccessHiddenItem(req, currentNote, 'note');

        const updatedNote = await ctx.models.notes.update(noteId, user.id, {
            title: title.trim(),
            content: content.trim(),
            pinned: pinned === 'on' || pinned === true,
            hidden: hidden === 'on' || hidden === true,
        });

        if (ctx.utils.request.isApiRequest(req)) {
            res.status(200).json({ message: 'note updated successfully' });

            return;
        }

        req.flash('success', `Note ${updatedNote.title} updated successfully`);

        if (updatedNote.hidden && !currentNote.hidden) {
            req.flash('success', 'Note hidden successfully');

            return res.redirect('/notes');
        }

        return res.redirect(`/notes/${updatedNote.id}`);
    }

    /**
     * DELETE /api/notes/{id}
     *
     * @tags Notes
     * @summary Delete a note
     *
     * @security BearerAuth
     *
     * @param {string} id.path.required - note id
     *
     * @return {object} 200 - success response - application/json
     * @return {object} 404 - Not found response - application/json
     *
     */
    router.delete('/api/notes/:id', ctx.middleware.authentication, deleteNoteHandler);
    router.post('/api/notes/delete', ctx.middleware.authentication, deleteNoteHandler);
    router.post('/notes/:id/delete', ctx.middleware.authentication, deleteNoteHandler);
    router.post('/notes/delete', ctx.middleware.authentication, deleteNoteHandler);

    async function deleteNoteHandler(req: Request, res: Response) {
        const user = ctx.utils.request.requireUser(req.user);
        const noteIds = ctx.utils.request.extractIdsForDelete(req);
        const deletedCount = await ctx.models.notes.delete(noteIds, user.id);

        if (!deletedCount) {
            throw new ctx.errors.NotFoundError('Note not found');
        }

        if (ctx.utils.request.isApiRequest(req)) {
            res.status(200).json({
                message: `${deletedCount} note${deletedCount !== 1 ? 's' : ''} deleted successfully`,
                data: { deletedCount },
            });

            return;
        }

        req.flash(
            'success',
            `${deletedCount} note${deletedCount !== 1 ? 's' : ''} deleted successfully`,
        );

        return res.redirect('/notes');
    }

    /**
     * POST /api/notes/{id}/pin
     *
     * @tags Notes
     * @summary Toggle pin status of a note
     *
     * @security BearerAuth
     *
     * @param {string} id.path.required - note id
     *
     * @return {object} 200 - success response - application/json
     * @return {object} 404 - Not found response - application/json
     *
     */
    router.post('/api/notes/:id/pin', ctx.middleware.authentication, toggleNotePinHandler);
    router.post('/notes/:id/pin', ctx.middleware.authentication, toggleNotePinHandler);

    async function toggleNotePinHandler(req: Request, res: Response) {
        const user = ctx.utils.request.requireUser(req.user);
        const noteId = parseInt(String(req.params.id ?? ''));

        const currentNote = await readNoteFlags(noteId, user.id);

        if (!currentNote) {
            throw new ctx.errors.NotFoundError('Note not found');
        }

        ctx.utils.request.assertCanAccessHiddenItem(req, currentNote, 'note');

        const updatedNote = await ctx.models.notes.update(noteId, user.id, {
            pinned: !currentNote.pinned,
        });

        if (ctx.utils.request.isApiRequest(req)) {
            res.status(200).json({
                message: `Note ${updatedNote.pinned ? 'pinned' : 'unpinned'} successfully`,
                data: updatedNote,
            });

            return;
        }

        req.flash('success', `Note ${updatedNote.pinned ? 'pinned' : 'unpinned'} successfully`);

        return res.redirect('/notes');
    }

    /**
     * GET /notes/{id}/download
     *
     * @tags Notes
     * @summary Download a note as markdown file
     *
     * @security BearerAuth
     *
     * @param {string} id.path.required - note id
     *
     * @return {string} 200 - markdown file
     * @return {object} 404 - Not found response - application/json
     *
     */
    router.get(
        '/notes/:id/download',
        ctx.middleware.authentication,
        async (req: Request, res: Response) => {
            const user = ctx.utils.request.requireUser(req.user);

            const note = await ctx.models.notes.read(
                parseInt(String(req.params.id ?? '')),
                user.id,
            );

            if (!note) {
                throw new ctx.errors.NotFoundError('Note not found');
            }

            ctx.utils.request.assertCanAccessHiddenItem(req, note, 'note');

            const fileName = note.title
                .toLowerCase()
                .trim()
                .replace(/[^\w\s-]/g, '') // Remove special characters
                .replace(/\s+/g, '-') // Replace spaces with dashes
                .replace(/-+/g, '-') // Replace multiple dashes with single dash
                .replace(/^-|-$/g, ''); // Remove leading/trailing dashes

            res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
            res.setHeader('Content-Disposition', `attachment; filename="${fileName}.md"`);

            res.send(note.content);
        },
    );

    /**
     * POST /api/notes/render-markdown
     *
     * @tags Notes
     * @summary Render markdown content to html
     *
     * @security BearerAuth
     *
     * @param {string} request.body.required - request body
     *
     * @return {object} 200 - success response - application/json
     * @return {object} 400 - Bad request response - application/json
     * @return {object} 404 - Not found response - application/json
     */
    router.post(
        '/api/notes/render-markdown',
        ctx.middleware.authentication,
        async (req: Request, res: Response) => {
            const { content } = req.body;

            if (!content || content.trim() === '') {
                throw new ctx.errors.ValidationError({ content: 'Content is required' });
            }

            const markdown = sharedMarked.parse(content, { async: false });
            const { sanitize } = await ctx.libs.loadDompurify();
            const sanitized = sanitize(markdown);

            res.json({ content: sanitized });
        },
    );

    return router;
}
