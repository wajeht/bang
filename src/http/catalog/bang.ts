/** A search shortcut that comes with the app. The names are those of the Kagi and DuckDuckGo lists. */
export interface Bang {
    /** Trigger, without the exclamation mark. */
    readonly t: string;
    /** Other triggers. */
    readonly ts?: readonly string[];
    /** Name. */
    readonly s: string;
    readonly d: string;
    readonly ad?: string;
    /** Address. `{{{s}}}` stands for the search. */
    readonly u: string;
    readonly c?: string;
    readonly sc?: string;
    /** Popularity. */
    readonly r?: number;
    readonly fmt?: readonly string[];
    readonly x?: string;
    readonly skip_tests?: boolean;
}
