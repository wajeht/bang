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
import crypto from 'node:crypto';
import flash from 'connect-flash';
import utc from 'dayjs/plugin/utc.js';
import nodemailer from 'nodemailer';
import { csrfSync } from 'csrf-sync';
import session from 'express-session';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import timezone from 'dayjs/plugin/timezone.js';

dayjsBase.extend(utc);

dayjsBase.extend(timezone);

export const dayjs = dayjsBase;

const require = createRequire(import.meta.url);

const expressJSDocSwagger: typeof import('express-jsdoc-swagger').default = require('express-jsdoc-swagger');

function loadHighlighter(): typeof import('highlight.js').default {
    return require('highlight.js');
}

function loadDompurify() {
    return import('isomorphic-dompurify');
}

export const libs = {
    expressJSDocSwagger,
    z,
    // Core utilities
    jwt,
    dayjs,
    bcrypt,
    crypto,
    nodemailer,

    // Markdown & syntax highlighting
    Marked,
    Renderer,
    loadHighlighter,
    loadDompurify,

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
