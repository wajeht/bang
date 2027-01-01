import { computed } from 'vue';
import { dateText, dateTimeText, timeText } from '../format.ts';
import { useLogin } from './useLogin.ts';

/** Dates in the timezone of the account. */
export function useDates() {
    const { account } = useLogin();
    const timeZone = computed(() => account.value?.timezone ?? 'UTC');
    return {
        dateTime: (time: number) => dateTimeText(time, timeZone.value),
        date: (time: number) => dateText(time, timeZone.value),
        time: (time: number) => timeText(time, timeZone.value),
    };
}
