// ─── Platform Detection ───────────────────────────────────────────────────────

export const isIOS = (): boolean =>
    typeof navigator !== 'undefined' &&
    /iPad|iPhone|iPod/i.test(navigator.userAgent);

export const isAndroid = (): boolean =>
    typeof navigator !== 'undefined' &&
    /Android/i.test(navigator.userAgent);

export const isMobile = (): boolean => isIOS() || isAndroid();

// ─── Email ───────────────────────────────────────────────────────────────────
// Mobile  → mailto: (opens native Mail / Gmail app)
// Desktop → Gmail compose tab (no mail client needed on Windows/Mac)

export function openEmail(to: string, subject: string, body: string): void {
    const s = encodeURIComponent(subject);
    const b = encodeURIComponent(body);

    if (isMobile()) {
        // Native mail app on Android & iOS
        window.location.href = `mailto:${to}?subject=${s}&body=${b}`;
    } else {
        // Gmail web compose — works on Windows Chrome, Mac Safari, etc.
        window.open(
            `https://mail.google.com/mail/?view=cm&fs=1&to=${to}&su=${s}&body=${b}`,
            '_blank',
            'noopener,noreferrer'
        );
    }
}

// ─── WhatsApp ─────────────────────────────────────────────────────────────────
// wa.me already handles all platforms:
//   Mobile  → opens WhatsApp app
//   Desktop → opens WhatsApp Web
// Just call openWhatsApp() and let wa.me do the redirect.

export function getWhatsAppUrl(phoneWithCountryCode: string, text: string): string {
    return `https://wa.me/${phoneWithCountryCode}?text=${encodeURIComponent(text)}`;
}

// ─── Share ───────────────────────────────────────────────────────────────────
// Uses native Web Share API (Android, iOS, Windows 10+ Edge/Chrome, Mac Safari)
// Falls back to clipboard copy if not supported

export async function shareContent(data: {
    title: string;
    text: string;
    url?: string;
}): Promise<'shared' | 'copied' | 'error'> {
    try {
        if (navigator.share) {
            await navigator.share(data);
            return 'shared';
        } else {
            // Fallback: copy text/url to clipboard
            const copyText = data.url || data.text;
            await navigator.clipboard.writeText(copyText);
            return 'copied';
        }
    } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') return 'error'; // user cancelled
        // Last resort
        try {
            await navigator.clipboard.writeText(data.url || data.text);
            return 'copied';
        } catch {
            return 'error';
        }
    }
}

// ─── Download ────────────────────────────────────────────────────────────────
// iOS Safari does NOT support the `download` attribute — opens in new tab instead
// Android, Windows, Mac → standard anchor download

export function downloadFile(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);

    if (isIOS()) {
        // iOS: open in new tab so user can long-press → Save Image / Save to Files
        window.open(url, '_blank');
    } else {
        // Android, Windows, Mac: trigger download
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    }

    // Revoke object URL after a short delay
    setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// ─── Download from Data URL (e.g. canvas.toDataURL) ──────────────────────────

export function downloadDataUrl(dataUrl: string, filename: string): void {
    if (isIOS()) {
        window.open(dataUrl, '_blank');
    } else {
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    }
}