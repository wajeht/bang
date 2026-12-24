import path from 'node:path';
import type { AppContext } from '../type.js';

interface RenderOptions {
    readonly defaultLayout?: string;
    readonly layout?: string | false;
}

export function createTemplate(context: AppContext) {
    const { libs, config } = context;

    const viewsDir = path.join(process.cwd(), 'src/routes');

    const eta = new libs.Eta({
        views: viewsDir,
        cache: config.app.env === 'production',
        defaultExtension: '.html',
    });

    type TemplateLocals = Parameters<typeof eta.render>[1];

    function render(filePath: string, options: TemplateLocals) {
        const template = eta.config.cache ? eta.templatesSync.get(filePath) : undefined;

        if (template) {
            return eta.render(template, options, { filepath: filePath });
        }

        return eta.render(`./${path.relative(viewsDir, filePath)}`, options);
    }

    return {
        engine(
            filePath: string,
            opts: TemplateLocals,
            callback: (err: Error | null, html?: string) => void,
        ) {
            try {
                const body = render(filePath, opts);
                const renderOptions: RenderOptions = opts;
                const { defaultLayout, layout, ...locals } = renderOptions;

                if (!defaultLayout || layout === false) {
                    callback(null, body);

                    return;
                }

                callback(
                    null,
                    render(path.join(viewsDir, layout || defaultLayout), { ...locals, body }),
                );
            } catch (error) {
                callback(
                    error instanceof Error
                        ? error
                        : new Error('Template rendering failed', { cause: error }),
                );
            }
        },
    };
}
