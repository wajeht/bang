import { HTTPException } from 'hono/http-exception';

/** These messages are meant for the person using the app. */
export function rejectInvalid(message: string): never {
    throw new HTTPException(400, { message });
}

/** Also covers rows of someone else, so nobody can probe for them. */
export function rejectMissing(thing: string): never {
    throw new HTTPException(404, { message: `This ${thing} doesn’t exist.` });
}

export function rejectConflict(message: string): never {
    throw new HTTPException(409, { message });
}

export function rejectLocked(): never {
    throw new HTTPException(403, { message: 'Enter your password for hidden items first.' });
}
