export const SCAN_ERROR_MESSAGES = Object.freeze({
    GENERIC: 'Analysis failed. Please try again.',
    TIMEOUT: 'Analysis took too long.',
});

const ALLOWED_SCAN_ERROR_MESSAGES = new Set(Object.values(SCAN_ERROR_MESSAGES));

export const sanitizeScanErrorMessage = (message) => {
    if (!message) return undefined;
    return ALLOWED_SCAN_ERROR_MESSAGES.has(message)
        ? message
        : SCAN_ERROR_MESSAGES.GENERIC;
};
