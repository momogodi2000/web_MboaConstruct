"use client";

/**
 * Last-resort boundary (the root layout itself failed): no translations or styles can be relied
 * on here, so the message is bilingual and inline-styled.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="fr">
      <body style={{ fontFamily: "Segoe UI, Arial, sans-serif", margin: 0, padding: 32, color: "#111827" }}>
        <main style={{ maxWidth: 640, margin: "0 auto" }}>
          <h1>Une erreur est survenue</h1>
          <p>La page n&apos;a pas pu s&apos;afficher. Réessayez dans quelques instants.</p>
          <h2 lang="en" style={{ fontSize: "1.1rem" }}>Something went wrong</h2>
          <p lang="en">The page could not be displayed. Please try again in a moment.</p>
          {error.digest && <p style={{ fontSize: 13, color: "#4b5563" }}>Référence / Reference: {error.digest}</p>}
          <button type="button" onClick={reset} style={{ padding: "10px 18px", background: "#05488c", color: "#fff", border: 0, borderRadius: 8, cursor: "pointer" }}>
            Réessayer / Try again
          </button>
        </main>
      </body>
    </html>
  );
}
