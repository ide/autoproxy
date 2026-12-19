declare function autoproxy<T extends (...args: any[]) => any>(decorator: T): T;

export = autoproxy;
