const TOKEN_KEY = 'smartlogix_token';

export function getToken() {
    return typeof window === 'undefined' ? null : localStorage.getItem(TOKEN_KEY);
}

/** Only decides which page to show. The API checks the token on every request. */
export function isAuthenticated() {
    try {
        const payload = getToken().split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
        return JSON.parse(atob(payload)).exp * 1000 > Date.now();
    } catch {
        return false;
    }
}

export function saveSession(token) {
    localStorage.setItem(TOKEN_KEY, token);
}

export function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem('smartlogix_auth'); // left over from the old login
}
