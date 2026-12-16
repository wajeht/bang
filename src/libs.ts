import { createRequire } from 'node:module';
import { z } from 'zod';
import knex from 'knex';
import cors from 'cors';
import { Eta } from 'eta';
import bcrypt from 'bcrypt';
import helmet from 'helmet';
import cron from 'node-cron';
import express from 'express';
import dayjsBase from 'dayjs';
import jwt from 'jsonwebtoken';
import { Marked, Renderer } from 'marked';
import hljs from 'highlight.js';
import crypto from 'node:crypto';
import flash from 'connect-flash';
import utc from 'dayjs/plugin/utc.js';
import nodemailer from 'nodemailer';
import { csrfSync } from 'csrf-sync';
import session from 'express-session';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import timezone from 'dayjs/plugin/timezone.js';
import dompurify from 'isomorphic-dompurify';
import type { Application } from 'express';

dayjsBase.extend(utc);

dayjsBase.extend(timezone);

export const dayjs = dayjsBase;

type ExpressJSDocSwaggerFactory = (app: Application) => <TOptions>(options: TOptions) => void;

function isExpressJSDocSwaggerFactory(value: unknown): value is ExpressJSDocSwaggerFactory {
    return value != null && Object(value) === value && 'call' in Object(value);
}

const expressJSDocSwaggerModule: unknown = createRequire(import.meta.url)('express-jsdoc-swagger');

if (!isExpressJSDocSwaggerFactory(expressJSDocSwaggerModule)) {
    throw new Error('express-jsdoc-swagger did not export a factory function');
}

export const libs = {
    expressJSDocSwagger: expressJSDocSwaggerModule,
    z,
    // Core utilities
    jwt,
    dayjs,
    bcrypt,
    crypto,
    nodemailer,

    // Markdown & syntax highlighting
    hljs,
    Marked,
    Renderer,
    dompurify,

    // Scheduling
    cron,

    // Database
    knex,

    // Express & middleware
    Eta,
    cors,
    flash,
    helmet,
    express,
    session,
    csrfSync,
    rateLimit,
    compression,
} as const;

export type Libs = typeof libs;
