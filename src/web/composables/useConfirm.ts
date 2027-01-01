import { inject, readonly, shallowRef, type InjectionKey } from 'vue';

interface Question {
    title: string;
    message: string;
    /** What it is about, when there is more than one thing. */
    items?: string[];
    action: string;
}

export const confirmKey: InjectionKey<ReturnType<typeof createConfirm>> = Symbol('confirm');

export function createConfirm() {
    const question = shallowRef<Question>();
    let settle: (confirmed: boolean) => void = () => {};

    return {
        question: readonly(question),
        ask(next: Question) {
            settle(false);
            question.value = next;
            return new Promise<boolean>((resolve) => {
                settle = resolve;
            });
        },
        answer(confirmed: boolean) {
            settle(confirmed);
            question.value = undefined;
        },
    };
}

/** Asks before something is deleted for good. */
export function useConfirm() {
    const confirm = inject(confirmKey);
    if (!confirm) throw new Error('Missing confirm provider');
    return confirm.ask;
}
