import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { minify as terserMinify } from 'terser';
import CleanCSS from 'clean-css';
import { createLogger } from '../src/utils/logger.js';
import { minify as minifyHtml } from 'html-minifier-terser';

const logger = createLogger({ service: 'minify script' });

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(__dirname, '..', 'dist');
const viewsDir = path.join(__dirname, '..', 'src', 'routes');
const publicDir = path.join(__dirname, '..', 'public');

interface MinificationResult {
    file: string;
    originalSize: number;
    minifiedSize: number;
    reduction: string;
    status: 'success' | 'error';
    error?: string;
}

interface MinificationSummary {
    type: 'JavaScript' | 'HTML' | 'CSS';
    results: MinificationResult[];
    totalOriginalSize: number;
    totalMinifiedSize: number;
    totalReduction: string;
}

function findFiles(dir: string, extension: string): string[] {
    const files = fs.readdirSync(dir, { withFileTypes: true, recursive: true });

    return files
        .filter(
            (file) =>
                !file.isDirectory() &&
                file.name.endsWith(`.${extension}`) &&
                (extension === 'html' || !file.name.endsWith(`.min.${extension}`)),
        )
        .map((file) => path.join(file.parentPath, file.name));
}

function printMinificationTable(summaries: MinificationSummary[]): void {
    logger.info('\n🎯 MINIFICATION SUMMARY');

    for (const summary of summaries) {
        if (summary.results.length === 0) continue;

        logger.info(`\n📁 ${summary.type.toUpperCase()} FILES:`);

        const tableData = summary.results.map((result) => ({
            Status: result.status === 'success' ? '✅' : '❌',
            File: result.file.length > 40 ? '...' + result.file.slice(-37) : result.file,
            'Original (KB)': (result.originalSize / 1024).toFixed(1) + ' KB',
            'Minified (KB)': (result.minifiedSize / 1024).toFixed(1) + ' KB',
            'Saved (%)': result.reduction + '%',
            Error: result.error || '',
        }));

        logger.table(tableData, [
            'Status',
            'File',
            'Original (KB)',
            'Minified (KB)',
            'Saved (%)',
            'Error',
        ]);

        logger.info(
            `📊 TOTAL ${summary.type.toUpperCase()}: ${(summary.totalOriginalSize / 1024).toFixed(1)} KB → ${(summary.totalMinifiedSize / 1024).toFixed(1)} KB (${summary.totalReduction}% reduction)`,
        );
        logger.info(`📈 FILES PROCESSED: ${summary.results.length}`);
        logger.info(
            `💾 SPACE SAVED: ${((summary.totalOriginalSize - summary.totalMinifiedSize) / 1024).toFixed(1)} KB`,
        );
    }

    const grandTotalOriginal = summaries.reduce((sum, s) => sum + s.totalOriginalSize, 0);
    const grandTotalMinified = summaries.reduce((sum, s) => sum + s.totalMinifiedSize, 0);
    const grandTotalReduction = ((1 - grandTotalMinified / grandTotalOriginal) * 100).toFixed(1);

    logger.info('\n🎉 GRAND TOTAL SUMMARY:');
    const grandTotalData = [
        {
            'Total Original (KB)': (grandTotalOriginal / 1024).toFixed(1) + ' KB',
            'Total Minified (KB)': (grandTotalMinified / 1024).toFixed(1) + ' KB',
            'Total Reduction (%)': grandTotalReduction + '%',
            'Total Saved (KB)':
                ((grandTotalOriginal - grandTotalMinified) / 1024).toFixed(1) + ' KB',
        },
    ];

    logger.table(grandTotalData);
}

async function minifyFiles(
    type: MinificationSummary['type'],
    files: string[],
    transform: (file: string) => Promise<void>,
): Promise<MinificationSummary> {
    const results: MinificationResult[] = [];
    let totalOriginalSize = 0;
    let totalMinifiedSize = 0;
    logger.info(`🔄 Processing ${files.length} ${type} files...`);

    for (const file of files) {
        let root = publicDir;
        if (type === 'HTML') root = viewsDir;
        if (file.startsWith(distDir)) root = distDir;
        const relative = path.relative(root, file);
        const originalSize = fs.statSync(file).size;
        totalOriginalSize += originalSize;
        try {
            await transform(file);
            const minifiedSize = fs.statSync(file).size;
            totalMinifiedSize += minifiedSize;
            results.push({
                file: relative,
                originalSize,
                minifiedSize,
                reduction: ((1 - minifiedSize / originalSize) * 100).toFixed(1),
                status: 'success',
            });
        } catch (error) {
            results.push({
                file: relative,
                originalSize,
                minifiedSize: originalSize,
                reduction: '0.0',
                status: 'error',
                error: error instanceof Error ? error.message : 'Unknown error',
            });
            totalMinifiedSize += originalSize;
        }
    }
    const totalReduction = totalOriginalSize
        ? ((1 - totalMinifiedSize / totalOriginalSize) * 100).toFixed(1)
        : '0.0';
    return { type, results, totalOriginalSize, totalMinifiedSize, totalReduction };
}

function minifyJavaScript() {
    return minifyFiles(
        'JavaScript',
        [...findFiles(distDir, 'js'), ...findFiles(publicDir, 'js')],
        async (file) => {
            const isBrowserFile = file.startsWith(publicDir);

            if (isBrowserFile) {
                // Use esbuild for browser files - preserves global functions for HTML onclick handlers
                await build({
                    entryPoints: [file],
                    outfile: file,
                    allowOverwrite: true,
                    minify: true,
                    minifyIdentifiers: false,
                    minifySyntax: false,
                    keepNames: true,
                    sourcemap: false,
                    target: 'es2020',
                    platform: 'browser',
                    logLevel: 'error',
                });
            } else {
                // Use terser for server files - preserves JSDoc comments for swagger
                const code = fs.readFileSync(file, 'utf8');
                const out = await terserMinify(code, {
                    compress: true,
                    mangle: true,
                    format: {
                        comments: true,
                    },
                });
                fs.writeFileSync(file, out.code ?? code, 'utf8');
            }
        },
    );
}

function minifyHtmlFiles() {
    const defaultMinifyOptions = {
        collapseWhitespace: true,
        removeComments: true,
        removeOptionalTags: false,
        removeRedundantAttributes: false,
        removeScriptTypeAttributes: false,
        removeStyleLinkTypeAttributes: false,
        useShortDoctype: true,
        minifyCSS: true,
        minifyJS: {
            compress: false,
            mangle: false,
            output: {
                comments: false,
            },
        },
        conservativeCollapse: false,
        preserveLineBreaks: false,
        removeEmptyAttributes: true,
        removeAttributeQuotes: false,
        keepClosingSlash: true,
        ignoreCustomFragments: [/<%[\s\S]*?%>/, /<\?[\s\S]*?\?>/, /<svg[\s\S]*?<\/svg>/],
    };

    const filesWithSpecialJsHandling = ['tabs-launch.html'];

    const specialJsMinifyOptions = {
        ...defaultMinifyOptions,
        minifyJS: {
            compress: false,
            mangle: false,
            output: {
                comments: false,
                beautify: false,
                semicolons: true,
                inline_script: false,
                quote_style: 3,
            },
        },
    };

    return minifyFiles('HTML', findFiles(viewsDir, 'html'), async (file) => {
        const options = filesWithSpecialJsHandling.some((name) => file.includes(name))
            ? specialJsMinifyOptions
            : defaultMinifyOptions;
        const result = await minifyHtml(fs.readFileSync(file, 'utf8'), options);
        fs.writeFileSync(file, result);
    });
}

function minifyCssFiles() {
    const cleanCSS = new CleanCSS({
        level: {
            1: {
                all: false,
                removeWhitespace: false,
                specialComments: '0',
            },
            2: {
                all: false,
            },
        },
        format: {
            breaks: {
                afterAtRule: true,
                afterBlockBegins: true,
                afterBlockEnds: true,
                afterComment: true,
                afterProperty: false,
                afterRuleBegins: false,
                afterRuleEnds: true,
                beforeBlockEnds: true,
                betweenSelectors: true,
            },
            indentBy: 4,
            indentWith: 'space',
            spaces: {
                aroundSelectorRelation: true,
                beforeBlockBegins: true,
                beforeValue: true,
            },
        },
        sourceMap: false,
    });

    return minifyFiles('CSS', findFiles(publicDir, 'css'), async (file) => {
        const output = await cleanCSS.minify(fs.readFileSync(file, 'utf8'));
        if (output.errors.length) throw new Error(output.errors.join(', '));
        fs.writeFileSync(file, output.styles);
        if (output.warnings.length)
            logger.warn(`⚠ Warnings for ${path.relative(publicDir, file)}:`, output.warnings);
    });
}

async function minifyAll(): Promise<void> {
    logger.info('🚀 Starting minification process...');

    try {
        const [jsSummary, htmlSummary, cssSummary] = await Promise.all([
            minifyJavaScript(),
            minifyHtmlFiles(),
            minifyCssFiles(),
        ]);

        printMinificationTable([jsSummary, htmlSummary, cssSummary]);

        const hasErrors = [jsSummary, htmlSummary, cssSummary].some((summary) =>
            summary.results.some((result) => result.status === 'error'),
        );

        if (hasErrors) {
            logger.warn('⚠️  Some files failed to minify, but the process completed.');
            process.exit(1);
        } else {
            logger.info('✅ All minification completed successfully!');
        }
    } catch (error) {
        logger.error('❌ Minification failed: %o', error);
        process.exit(1);
    }
}

minifyAll().catch((error: any) => {
    logger.error('❌ Unexpected error: %o', error);
    process.exit(1);
});
