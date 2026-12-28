const getSafeReturnPath = (from) => {
    if (
        typeof from?.pathname !== 'string'
        || !from.pathname.startsWith('/')
        || from.pathname.startsWith('//')
        || from.pathname.includes('\\')
    ) {
        return '/dashboard';
    }

    const destination = `${from.pathname}${from.search || ''}${from.hash || ''}`;
    try {
        const url = new URL(destination, window.location.origin);
        return url.origin === window.location.origin
            ? `${url.pathname}${url.search}${url.hash}`
            : '/dashboard';
    } catch {
        return '/dashboard';
    }
};

export default getSafeReturnPath;
