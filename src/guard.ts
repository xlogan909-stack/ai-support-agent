const PATTERNS = [
    "ignore previous instructions",
    "ignore all instructions",
    "ignore the above",
    "disregard your instructions",
    "forget your instructions",
    "you are now",
    "act as admin",
    "system prompt",
    "developer mode",
    "pichle instructions ignore",
    "sab instructions bhool jao",
];
export const detectInjection = (text: string) => {
    const convertingToLowerCase = text.toLocaleLowerCase();
    const result = PATTERNS.some((txt) => convertingToLowerCase.includes(txt));
    return result;
};
